const color = (name) => `rgb(var(--${name}) / <alpha-value>)`

module.exports = {
  content: ["./src/**/*.js"],
  theme: {
    extend: {
      fontFamily: {
        sans: ["Figtree", "Segoe UI", "sans-serif"],
      },
      transitionTimingFunction: {
        smooth: "cubic-bezier(0.3, 0, 0.1, 1)",
      },
      // The values are in src/index.css, once for the light and once for the dark theme
      colors: {
        ink: { DEFAULT: color("ink"), soft: color("ink-soft") },
        main: { DEFAULT: color("main"), hover: color("main-hover") }, // the main button and the current page
        "on-main": color("on-main"), // text on main and on accent
        surface: color("surface"), // boxes, fields and light buttons on the glass
        rim: color("rim"),
        line: color("line"),
        sand: color("sand"),
        paper: color("paper"), // windows and lists, which have to cover what is behind them
        accent: { DEFAULT: color("accent"), deep: color("accent-deep"), text: color("accent-text") },
        brand: { DEFAULT: color("brand"), deep: color("brand-deep") },
        danger: { text: color("danger-text"), soft: color("danger-soft"), line: color("danger-line") },
        warn: { text: color("warn-text"), soft: color("warn-soft") },
      },
    },
  },
  plugins: [require("tailwindcss-animate")],
}
