/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        bg: {
          deep: "var(--bg-deep)",
          navy: "var(--bg-navy)",
          vignette: "var(--bg-navy-vignette)",
        },
        navy: {
          map: "var(--navy-map)",
          surface: "var(--navy-surface)",
          card: "var(--navy-card)",
        },
        paper: {
          DEFAULT: "var(--paper)",
          border: "var(--paper-border)",
          shadow: "var(--paper-shadow)",
          dark: "var(--paper-dark)",
        },
        accent: {
          red: "var(--accent-red)",
          "red-hover": "var(--accent-red-hover)",
          gold: "var(--accent-gold)",
          green: "var(--accent-green)",
          blue: "var(--accent-blue)",
        },
        text: {
          hi: "var(--text-hi)",
          mid: "var(--text-mid)",
          ink: "var(--text-ink)",
          "ink-muted": "var(--text-ink-muted)",
        }
      },
      fontFamily: {
        display: ["Syne", "sans-serif"],
        body: ["Inter", "sans-serif"],
        mono: ["'JetBrains Mono'", "monospace"],
      },
      boxShadow: {
        'paper-sm': '0 2px 8px var(--paper-shadow)',
        'paper-md': '0 6px 18px var(--paper-shadow)',
        'paper-lg': '0 12px 32px var(--paper-shadow)',
        'paper-lifted': '0 18px 40px var(--paper-shadow), 0 4px 10px rgba(0,0,0,0.3)',
      }
    },
  },
  plugins: [],
}

