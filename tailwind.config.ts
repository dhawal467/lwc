import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: 'class',
  content: [
    "./src/pages/**/*.{ts,tsx}",
    "./src/components/**/*.{ts,tsx}",
    "./src/app/**/*.{ts,tsx}",
    "./src/**/*.{ts,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        background: "rgb(var(--rgb-bg) / <alpha-value>)",
        surface: {
          DEFAULT: "rgb(var(--rgb-surface) / <alpha-value>)",
          raised: "rgb(var(--rgb-surface-raised) / <alpha-value>)",
        },
        border: {
          DEFAULT: "rgb(var(--rgb-border) / <alpha-value>)",
          focus: "rgb(var(--rgb-border-focus) / <alpha-value>)",
        },
        primary: {
          DEFAULT: "rgb(var(--rgb-primary) / <alpha-value>)",
          hover: "rgb(var(--rgb-primary-hover) / <alpha-value>)",
          soft: "rgb(var(--rgb-primary-soft) / <alpha-value>)",
          text: "rgb(var(--rgb-primary-text) / <alpha-value>)",
        },
        accent: {
          DEFAULT: "rgb(var(--rgb-accent) / <alpha-value>)",
          hover: "rgb(var(--rgb-accent-hover) / <alpha-value>)",
          soft: "rgb(var(--rgb-accent-soft) / <alpha-value>)",
        },
        success: {
          DEFAULT: "rgb(var(--rgb-success) / <alpha-value>)",
          soft: "rgb(var(--rgb-success-soft) / <alpha-value>)",
        },
        warning: {
          DEFAULT: "rgb(var(--rgb-warning) / <alpha-value>)",
          soft: "rgb(var(--rgb-warning-soft) / <alpha-value>)",
        },
        danger: {
          DEFAULT: "rgb(var(--rgb-danger) / <alpha-value>)",
          soft: "rgb(var(--rgb-danger-soft) / <alpha-value>)",
        },
        info: {
          DEFAULT: "rgb(var(--rgb-info) / <alpha-value>)",
          soft: "rgb(var(--rgb-info-soft) / <alpha-value>)",
        },
        text: {
          primary: "rgb(var(--rgb-text-primary) / <alpha-value>)",
          secondary: "rgb(var(--rgb-text-secondary) / <alpha-value>)",
          muted: "rgb(var(--rgb-text-muted) / <alpha-value>)",
          inverse: "rgb(var(--rgb-text-inverse) / <alpha-value>)",
        },
      },
      fontFamily: {
        display: ["var(--font-display)", "sans-serif"],
        body: ["var(--font-body)", "sans-serif"],
        mono: ["var(--font-mono)", "monospace"],
      },
      borderRadius: {
        sm: "var(--radius-sm)",
        md: "var(--radius-md)",
        lg: "var(--radius-lg)",
        xl: "var(--radius-xl)",
        "2xl": "var(--radius-2xl)",
      },
      boxShadow: {
        xs: "var(--shadow-xs)",
        sm: "var(--shadow-sm)",
        md: "var(--shadow-md)",
        lg: "var(--shadow-lg)",
        pop: "var(--shadow-pop)",
      },
      keyframes: {
        shimmer: {
          "0%": { backgroundPosition: "-200% 0" },
          "100%": { backgroundPosition: "200% 0" },
        },
      },
      animation: {
        shimmer: "shimmer 1.5s infinite",
      },
    },
  },
  plugins: [require("tailwindcss-animate")],
};
export default config;
