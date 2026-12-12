/**
 * Frontend client for Astrea Mission Copilot with streaming Server-Sent Events (SSE).
 */

export interface SourceChip {
  text: string;
  label?: string;
  norad_id?: number;
  tca_hours?: number;
  tca_utc?: string;
}

export interface UIAction {
  type: 'select_satellite' | 'set_time' | 'switch_event' | 'open_panel';
  payload: any;
}

export interface CopilotMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  sourceChips?: SourceChip[];
  toolsCalled?: string[];
  groundingPassed?: boolean;
}

export interface StreamCallbacks {
  onDelta: (text: string) => void;
  onToolStart: (toolName: string, input: any) => void;
  onToolResult: (toolName: string, result: any) => void;
  onUIAction: (action: UIAction) => void;
  onSourceChips: (chips: SourceChip[]) => void;
  onDone: (data: { ok: boolean; grounding_passed?: boolean }) => void;
  onError: (errorMsg: string) => void;
}

const API_BASE = (import.meta as any).env?.VITE_API_BASE || (
  typeof window !== "undefined" && window.location.hostname !== "localhost" && window.location.hostname !== "127.0.0.1"
    ? ""
    : "http://localhost:8000"
);

export async function streamCopilotChat(
  messages: Array<{ role: string; content: string }>,
  eventId: string,
  callbacks: StreamCallbacks,
  signal?: AbortSignal
): Promise<void> {
  const url = `${API_BASE}/api/copilot/chat`;

  let response: Response;
  try {
    response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'text/event-stream'
      },
      body: JSON.stringify({
        messages,
        event_id: eventId
      }),
      signal
    });
  } catch (err: any) {
    if (err.name === 'AbortError') return;
    // Fallback without /api prefix
    try {
      response = await fetch(`${API_BASE}/copilot/chat`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'text/event-stream'
        },
        body: JSON.stringify({
          messages,
          event_id: eventId
        }),
        signal
      });
    } catch (fallbackErr: any) {
      if (fallbackErr.name === 'AbortError') return;
      callbacks.onError(fallbackErr.message || 'Failed to connect to Astrea Copilot service.');
      return;
    }
  }

  if (!response.ok) {
    let errorText = `HTTP error ${response.status}`;
    try {
      const errJson = await response.json();
      errorText = errJson.detail || errJson.error || errorText;
    } catch {
      // ignore json parse failure
    }
    callbacks.onError(errorText);
    return;
  }

  if (!response.body) {
    callbacks.onError('Empty response body received from server');
    return;
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '';

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const parts = buffer.split('\n\n');
      buffer = parts.pop() || '';

      for (const part of parts) {
        if (!part.trim()) continue;

        let eventType = 'message';
        let dataStr = '';

        const lines = part.split('\n');
        for (const line of lines) {
          if (line.startsWith('event: ')) {
            eventType = line.replace('event: ', '').trim();
          } else if (line.startsWith('data: ')) {
            dataStr += line.replace('data: ', '').trim();
          }
        }

        if (!dataStr) continue;

        try {
          const parsed = JSON.parse(dataStr);

          switch (eventType) {
            case 'delta':
              if (parsed.text) callbacks.onDelta(parsed.text);
              break;
            case 'tool_start':
              callbacks.onToolStart(parsed.tool, parsed.input);
              break;
            case 'tool_result':
              callbacks.onToolResult(parsed.tool, parsed.result);
              break;
            case 'ui_action':
              callbacks.onUIAction(parsed as UIAction);
              break;
            case 'source_chips':
              if (Array.isArray(parsed)) callbacks.onSourceChips(parsed);
              break;
            case 'done':
              callbacks.onDone(parsed);
              break;
            case 'error':
              callbacks.onError(parsed.error || 'Server error occurred');
              break;
          }
        } catch (parseErr) {
          console.warn('Failed to parse SSE JSON chunk:', dataStr, parseErr);
        }
      }
    }
  } catch (readErr: any) {
    if (readErr.name === 'AbortError') return;
    callbacks.onError(readErr.message || 'Stream connection interrupted');
  }
}
