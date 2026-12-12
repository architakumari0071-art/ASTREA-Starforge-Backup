import { useState, useRef, useEffect, type FC } from 'react';
import {
  streamCopilotChat, CopilotMessage, SourceChip, UIAction
} from '../../services/copilotApi';

interface AskAstreaCopilotProps {
  eventId: string;
  onSelectSatellite: (noradId: number) => void;
  onSeekTime: (hours: number) => void;
  onSwitchEvent?: (eventId: string) => void;
  onOpenPanel?: (panelName: string) => void;
}

const SUGGESTED_PROMPTS = [
  "Which objects are most likely to fragment and why?",
  "Which satellites need action in the next 24h?",
  "Explain the top threat in plain English",
  "Summarize this event for my manager",
  "What would a 1 m/s prograde burn do for the top satellite?"
];

export const AskAstreaCopilot: FC<AskAstreaCopilotProps> = ({
  eventId,
  onSelectSatellite,
  onSeekTime,
  onSwitchEvent,
  onOpenPanel
}) => {
  const [isOpen, setIsOpen] = useState<boolean>(false);
  const [messages, setMessages] = useState<CopilotMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      content: "Astrea Copilot online. I analyze cached mission screening telemetry and simulate avoidance burns. How can I assist with this breakup event?",
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    }
  ]);
  const [inputValue, setInputValue] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [activeTool, setActiveTool] = useState<string | null>(null);
  const [activeToast, setActiveToast] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    if (isOpen) {
      scrollToBottom();
    }
  }, [messages, isOpen, activeTool]);

  // Handle toast notifications
  const showToast = (msg: string) => {
    setActiveToast(msg);
    setTimeout(() => {
      setActiveToast((prev) => (prev === msg ? null : prev));
    }, 3500);
  };

  // Clear Chat Handler
  const handleClearChat = () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    setMessages([
      {
        id: 'welcome-' + Date.now(),
        role: 'assistant',
        content: "Chat cleared. What aspect of the conjunction screening would you like to investigate?",
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      }
    ]);
    setIsLoading(false);
    setActiveTool(null);
    setErrorMessage(null);
  };

  // Copy as briefing handler
  const handleCopyBriefing = (msg: CopilotMessage) => {
    const textToCopy = `ASTREA COPILOT MISSION BRIEFING\nEvent: ${eventId.toUpperCase()}\nGenerated: ${msg.timestamp}\n\n${msg.content}`;
    navigator.clipboard.writeText(textToCopy).then(() => {
      setCopiedId(msg.id);
      showToast("📋 Briefing copied to clipboard");
      setTimeout(() => {
        setCopiedId((prev) => (prev === msg.id ? null : prev));
      }, 2000);
    });
  };

  // Handle clicking a source chip
  const handleChipClick = (chip: SourceChip) => {
    if (chip.norad_id) {
      onSelectSatellite(chip.norad_id);
      showToast(`🎯 Selected satellite NORAD ${chip.norad_id}`);
    }
    if (chip.tca_hours !== undefined) {
      onSeekTime(chip.tca_hours);
      showToast(`⏱️ Jumped time scrubber to T+${chip.tca_hours.toFixed(1)}h`);
    }
  };

  // Handle Streamed UI Action
  const handleUIAction = (action: UIAction) => {
    switch (action.type) {
      case 'select_satellite':
        if (action.payload?.norad_id) {
          onSelectSatellite(Number(action.payload.norad_id));
          showToast(`🎯 Selected SAT-${action.payload.norad_id}`);
        }
        break;
      case 'set_time':
        if (action.payload?.hours !== undefined) {
          onSeekTime(Number(action.payload.hours));
          showToast(`⏱️ Jumped scrubber to T+${Number(action.payload.hours).toFixed(1)}h`);
        }
        break;
      case 'switch_event':
        if (action.payload?.event_id && onSwitchEvent) {
          onSwitchEvent(action.payload.event_id);
          showToast(`🔄 Switched active event to ${action.payload.event_id}`);
        }
        break;
      case 'open_panel':
        if (action.payload?.name && onOpenPanel) {
          onOpenPanel(action.payload.name);
          showToast(`📂 Opened panel: ${action.payload.name}`);
        }
        break;
    }
  };

  // Send message
  const handleSendMessage = async (userPrompt?: string) => {
    const text = (userPrompt || inputValue).trim();
    if (!text || isLoading) return;

    setInputValue('');
    setErrorMessage(null);

    const userMsg: CopilotMessage = {
      id: 'msg-' + Date.now(),
      role: 'user',
      content: text,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    };

    const assistantMsgId = 'msg-' + (Date.now() + 1);
    const initialAssistantMsg: CopilotMessage = {
      id: assistantMsgId,
      role: 'assistant',
      content: '',
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      sourceChips: [],
      toolsCalled: []
    };

    setMessages((prev) => [...prev, userMsg, initialAssistantMsg]);
    setIsLoading(true);

    abortControllerRef.current = new AbortController();

    const conversationHistory = [...messages, userMsg].map((m) => ({
      role: m.role,
      content: m.content
    }));

    await streamCopilotChat(
      conversationHistory,
      eventId,
      {
        onDelta: (chunk: string) => {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantMsgId
                ? { ...m, content: m.content + chunk }
                : m
            )
          );
        },
        onToolStart: (toolName: string) => {
          setActiveTool(toolName);
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantMsgId
                ? { ...m, toolsCalled: Array.from(new Set([...(m.toolsCalled || []), toolName])) }
                : m
            )
          );
        },
        onToolResult: () => {
          setActiveTool(null);
        },
        onUIAction: (action: UIAction) => {
          handleUIAction(action);
        },
        onSourceChips: (chips: SourceChip[]) => {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantMsgId
                ? { ...m, sourceChips: [...(m.sourceChips || []), ...chips] }
                : m
            )
          );
        },
        onDone: (data) => {
          setIsLoading(false);
          setActiveTool(null);
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantMsgId
                ? { ...m, groundingPassed: data.grounding_passed }
                : m
            )
          );
        },
        onError: (errMsg: string) => {
          setIsLoading(false);
          setActiveTool(null);
          setErrorMessage(errMsg);
        }
      },
      abortControllerRef.current.signal
    );
  };

  return (
    <>
      {/* Toast Notification Banner */}
      {activeToast && (
        <div className="fixed top-24 right-6 z-50 bg-[#0C1933]/95 border border-[#38bdf8]/50 text-[#F8FAFC] px-4 py-2 rounded-xs shadow-[0_10px_30px_rgba(0,0,0,0.8)] backdrop-blur-md flex items-center gap-2 font-mono text-xs animate-in fade-in slide-in-from-top-2 duration-200">
          <span className="w-2 h-2 rounded-full bg-[#38bdf8] animate-ping" />
          <span>{activeToast}</span>
        </div>
      )}

      {/* Floating Pill Button (Bottom Right) */}
      {!isOpen && (
        <button
          onClick={() => setIsOpen(true)}
          className="
            fixed bottom-24 right-6 z-40
            bg-gradient-to-r from-[#1B273D] via-[#0E1A2E] to-[#1B273D]
            hover:from-[#E23821] hover:to-[#B91C1C]
            text-[#F8FAFC] font-mono text-xs font-bold uppercase tracking-wider
            px-4 py-3 rounded-full border border-white/20
            shadow-[0_8px_30px_rgba(0,0,0,0.7)] hover:shadow-[0_0_25px_rgba(226,56,33,0.5)]
            transition-all duration-300 cursor-pointer flex items-center gap-2.5
            group
          "
        >
          <span className="w-2.5 h-2.5 rounded-full bg-[#10B981] group-hover:bg-[#F8FAFC] shadow-[0_0_8px_#10B981] animate-pulse" />
          <span>ASK ASTREA</span>
          <span className="text-[10px] bg-white/10 px-1.5 py-0.5 rounded-full text-[#38bdf8] group-hover:text-white font-mono">
            AI
          </span>
        </button>
      )}

      {/* Docked Chat Drawer Panel */}
      {isOpen && (
        <div
          className="
            fixed bottom-4 right-4 sm:right-6 z-50
            w-[390px] sm:w-[450px] max-w-[94vw] h-[640px] max-h-[85vh]
            bg-[#081224]/95 backdrop-blur-2xl border border-white/15
            shadow-[0_25px_60px_rgba(0,0,0,0.85)] rounded-2xl flex flex-col
            overflow-hidden animate-in fade-in zoom-in-95 duration-200
          "
        >
          {/* Header Bar */}
          <div className="p-3.5 bg-[#0A162C]/90 border-b border-white/10 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-[#10B981] shadow-[0_0_8px_#10B981]" />
              <div>
                <h3 className="font-display font-extrabold text-xs text-[#F8FAFC] tracking-wider flex items-center gap-1.5">
                  <span>ASK ASTREA</span>
                  <span className="text-[9px] font-mono px-1.5 py-0.2 bg-[#E5AC44]/20 border border-[#E5AC44]/40 text-[#E5AC44] rounded-2xs font-bold">
                    COPILOT
                  </span>
                </h3>
                <p className="font-mono text-[8px] text-[#94A3B8] uppercase tracking-wider">
                  Grounding Validated · Decision Support
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                onClick={handleClearChat}
                title="Clear conversation history"
                className="px-2 py-1 bg-white/5 hover:bg-white/10 text-[#94A3B8] hover:text-white font-mono text-[9px] uppercase rounded-xs border border-white/10 transition-colors cursor-pointer"
              >
                CLEAR
              </button>
              <button
                onClick={() => setIsOpen(false)}
                title="Minimize Copilot"
                className="w-7 h-7 flex items-center justify-center text-[#94A3B8] hover:text-white bg-white/5 hover:bg-white/10 rounded-full border border-white/10 transition-colors cursor-pointer text-xs"
              >
                ✕
              </button>
            </div>
          </div>

          {/* Active Tool Invocation Indicator Bar */}
          {activeTool && (
            <div className="bg-[#0E1F3D] px-3.5 py-1.5 border-b border-[#38bdf8]/30 flex items-center gap-2 text-[10px] font-mono text-[#38bdf8]">
              <span className="w-2 h-2 rounded-full border border-[#38bdf8] border-t-transparent animate-spin" />
              <span>Querying telemetry: <span className="font-bold underline">{activeTool}</span>...</span>
            </div>
          )}

          {/* Message Stream Scroll Area */}
          <div className="flex-1 overflow-y-auto p-4 space-y-3.5 font-sans text-xs">
            {messages.map((msg) => {
              const isAssistant = msg.role === 'assistant';
              return (
                <div
                  key={msg.id}
                  className={`flex flex-col ${isAssistant ? 'items-start' : 'items-end'}`}
                >
                  {/* Sender & Timestamp */}
                  <div className="flex items-center gap-2 mb-1 px-1">
                    <span className="font-mono text-[9px] text-[#64748B] uppercase">
                      {isAssistant ? 'ASTREA COPILOT' : 'FLIGHT OPERATOR'} · {msg.timestamp}
                    </span>
                  </div>

                  {/* Message Bubble */}
                  <div
                    className={`
                      p-3.5 rounded-xl max-w-[92%] leading-relaxed shadow-sm
                      ${isAssistant
                        ? 'bg-[#0E1A2E] text-[#F8FAFC] border border-white/10'
                        : 'bg-gradient-to-r from-[#1B273D] to-[#253754] text-white border border-[#38bdf8]/30'
                      }
                    `}
                  >
                    {/* Assistant Tools Pill */}
                    {isAssistant && msg.toolsCalled && msg.toolsCalled.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1 mb-2">
                        {msg.toolsCalled.map((tool, i) => (
                          <span
                            key={i}
                            className="px-1.5 py-0.5 bg-[#38bdf8]/15 border border-[#38bdf8]/30 text-[#38bdf8] font-mono text-[8px] rounded-2xs font-semibold"
                          >
                            ⚙️ {tool}
                          </span>
                        ))}
                      </div>
                    )}

                    {/* Text content with whitespace & paragraphs preserved */}
                    <div className="whitespace-pre-wrap leading-relaxed font-normal">
                      {msg.content || (isLoading && msg.id === messages[messages.length - 1].id ? (
                        <span className="flex items-center gap-1.5 text-[#94A3B8] font-mono text-[10px]">
                          <span className="w-1.5 h-1.5 rounded-full bg-[#38bdf8] animate-bounce" />
                          <span className="w-1.5 h-1.5 rounded-full bg-[#38bdf8] animate-bounce delay-150" />
                          <span className="w-1.5 h-1.5 rounded-full bg-[#38bdf8] animate-bounce delay-300" />
                          <span>Generating operational response...</span>
                        </span>
                      ) : null)}
                    </div>

                    {/* Source Chips Section */}
                    {isAssistant && msg.sourceChips && msg.sourceChips.length > 0 && (
                      <div className="mt-3 pt-2 border-t border-white/10 flex flex-wrap items-center gap-1.5">
                        <span className="font-mono text-[8px] text-[#94A3B8] uppercase block w-full mb-0.5 font-bold">
                          VERIFIED CONJUNCTION SOURCES (CLICK TO INSPECT):
                        </span>
                        {msg.sourceChips.map((chip, idx) => (
                          <button
                            key={idx}
                            onClick={() => handleChipClick(chip)}
                            title={`Inspect ${chip.label || 'satellite'} at T+${chip.tca_hours}h`}
                            className="
                              px-2 py-0.5 bg-[#101D36] hover:bg-[#162A4E]
                              border border-[#38bdf8]/40 hover:border-[#38bdf8]
                              text-[#38bdf8] hover:text-white font-mono text-[9px] font-bold
                              rounded-xs cursor-pointer transition-all flex items-center gap-1 shadow-2xs
                            "
                          >
                            <span>🎯</span>
                            <span>{chip.label ? `${chip.label}: ` : ''}{chip.text}</span>
                          </button>
                        ))}
                      </div>
                    )}

                    {/* Action Bar: Copy as Briefing */}
                    {isAssistant && msg.content && (
                      <div className="mt-2.5 pt-2 border-t border-white/[0.06] flex items-center justify-between text-[9px] font-mono">
                        <span className="text-[#64748B]">
                          {msg.groundingPassed === false ? '⚠️ Fallback telemetry' : '✓ Grounding passed'}
                        </span>
                        <button
                          onClick={() => handleCopyBriefing(msg)}
                          className="text-[#E5AC44] hover:text-white transition-colors cursor-pointer font-bold flex items-center gap-1"
                        >
                          <span>{copiedId === msg.id ? '✓ COPIED' : '📋 COPY BRIEFING'}</span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
            <div ref={messagesEndRef} />
          </div>

          {/* Suggested Prompts Shelf */}
          <div className="p-2.5 bg-[#060D1E]/80 border-t border-white/10">
            <span className="font-mono text-[8px] text-[#64748B] uppercase tracking-wider block mb-1.5">
              SUGGESTED OPERATOR INQUIRIES:
            </span>
            <div className="flex flex-wrap gap-1.5">
              {SUGGESTED_PROMPTS.map((prompt, i) => (
                <button
                  key={i}
                  disabled={isLoading}
                  onClick={() => handleSendMessage(prompt)}
                  className="
                    px-2 py-1 bg-white/[0.04] hover:bg-white/[0.08] disabled:opacity-40
                    border border-white/10 text-[#CBD5E1] hover:text-[#38bdf8]
                    font-mono text-[9px] rounded-xs cursor-pointer transition-all text-left
                  "
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>

          {/* Error Message Banner */}
          {errorMessage && (
            <div className="px-3.5 py-2 bg-[#E23821]/20 border-t border-[#E23821]/40 text-[#E23821] font-mono text-[10px] flex items-center justify-between">
              <span className="truncate max-w-[340px]">⚠️ {errorMessage}</span>
              <button
                onClick={() => setErrorMessage(null)}
                className="font-bold underline cursor-pointer hover:text-white"
              >
                DISMISS
              </button>
            </div>
          )}

          {/* Input Area */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSendMessage();
            }}
            className="p-3 bg-[#0A162C]/90 border-t border-white/10 flex items-center gap-2"
          >
            <input
              type="text"
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              placeholder="Ask about at-risk satellites, maneuvers, or threat posture..."
              disabled={isLoading}
              className="
                flex-1 px-3 py-2 bg-[#101D36] text-[#F8FAFC]
                border border-white/15 rounded-xs text-xs font-mono
                placeholder:text-[#64748B] focus:outline-none focus:border-[#38bdf8]
                disabled:opacity-50
              "
            />
            <button
              type="submit"
              disabled={isLoading || !inputValue.trim()}
              className="
                px-4 py-2 bg-gradient-to-r from-[#0284c7] to-[#38bdf8]
                hover:from-[#38bdf8] hover:to-[#0284c7] disabled:opacity-40
                text-[#070B16] font-mono text-xs font-bold uppercase rounded-xs
                cursor-pointer transition-all shadow-[0_0_12px_rgba(56,189,248,0.4)]
              "
            >
              SEND
            </button>
          </form>
        </div>
      )}
    </>
  );
};
