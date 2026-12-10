module.exports = {
  "darkMode": "class",
  "theme": {
    "extend": {
      "colors": {
        "brand": {
          "primary": "#18181b",
          "secondary": "#52525b",
          "muted": "#71717a",
          "dark": "#0e0e10",
          "card": "#18181c"
        }
      },
      "fontFamily": {
        "sans": [
          "\"Plus Jakarta Sans\"",
          "Inter",
          "-apple-system",
          "BlinkMacSystemFont",
          "sans-serif"
        ],
        "mono": [
          "\"JetBrains Mono\"",
          "\"Fira Code\"",
          "monospace"
        ]
      },
      "boxShadow": {
        "glow-cyan": "0 0 20px rgba(56, 189, 248, 0.25)",
        "glow-emerald": "0 0 20px rgba(16, 185, 129, 0.25)",
        "luxury": "0 10px 30px -5px rgba(0, 0, 0, 0.5), 0 0 0 1px rgba(255, 255, 255, 0.05)"
      }
    }
  },
  "content": [
    "./client/**/*.{html,js}"
  ],
  "safelist": [
    "hidden",
    "flex",
    "grid",
    "block"
  ]
};
