import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        oled: "#000000",
        ink: { 950: "#0b0b12", 900: "#12121c", 800: "#1a1a28", 700: "#262638", 600: "#34344c", 500: "#2b2b3a" },
        brand: { DEFAULT: "#8b5cf6", soft: "#a78bfa", hot: "#ec4899", cyan: "#22d3ee", 400: "#c084fc", 500: "#a855f7", 600: "#9333ea" },
        pink: { 450: "#ff4d8d" },
      },
      backgroundImage: {
        "ig-gradient": "linear-gradient(135deg,#7c3aed 0%,#db2777 55%,#f97316 100%)",
      },
      keyframes: {
        "slide-up": { from: { transform: "translateY(12px)", opacity: "0" }, to: { transform: "translateY(0)", opacity: "1" } },
        "fade-in": { from: { opacity: "0" }, to: { opacity: "1" } },
      },
      animation: { "slide-up": "slide-up .25s ease-out", "fade-in": ".2s ease-out" },
    },
  },
  plugins: [],
};
export default config;
