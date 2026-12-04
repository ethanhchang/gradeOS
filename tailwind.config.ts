import type { Config } from "tailwindcss";

const v = (name: string) => `hsl(var(--${name}) / <alpha-value>)`;

export default {
  darkMode: "class",
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ["var(--font-geist-sans)", "Inter", "ui-sans-serif", "system-ui", "sans-serif"],
        mono: ["var(--font-geist-mono)", "ui-monospace", "SFMono-Regular", "monospace"],
      },
      colors: {
        background: v("background"),
        foreground: v("foreground"),
        sidebar: v("sidebar"),
        card: v("card"),
        elevated: v("elevated"),
        popover: v("popover"),
        muted: v("muted"),
        "muted-foreground": v("muted-foreground"),
        subtle: v("subtle"),
        border: v("border"),
        input: v("input"),
        ring: v("ring"),
        primary: v("primary"),
        "primary-foreground": v("primary-foreground"),
        cyan: { DEFAULT: "hsl(188 86% 53%)" },
        grade: {
          a: "hsl(var(--grade-a) / <alpha-value>)",
          b: "hsl(var(--grade-b) / <alpha-value>)",
          c: "hsl(var(--grade-c) / <alpha-value>)",
          d: "hsl(var(--grade-d) / <alpha-value>)",
          f: "hsl(var(--grade-f) / <alpha-value>)",
        },
      },
      borderRadius: { lg: "10px", md: "8px", sm: "6px" },
      fontSize: { "2xs": ["0.6875rem", { lineHeight: "1rem" }] },
      keyframes: {
        shimmer: { "100%": { transform: "translateX(100%)" } },
      },
    },
  },
  plugins: [],
} satisfies Config;
