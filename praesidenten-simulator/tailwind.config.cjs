/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      colors: {
        fg: "var(--c-fg)",
        mute: "var(--c-mute)",
        acc: "var(--c-acc)",
        good: "var(--c-good)",
        warn: "var(--c-warn)",
        bad: "var(--c-bad)",
      },
    },
  },
  plugins: [],
};
