import type { Config } from "tailwindcss";
import animate from "tailwindcss-animate";

const config: Config = {
  darkMode: ["class"],
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        espresso: "#4B2E2A",
        "roasted-brown": "#7A4A3A",
        "warm-tan": "#B98B6A",
        "soft-beige": "#E9D8C6",
        "warm-cream": "#F7F2EC",
        background: "#F7F2EC",
        foreground: "#4B2E2A",
        card: {
          DEFAULT: "#E9D8C6",
          foreground: "#4B2E2A",
        },
        popover: {
          DEFAULT: "#F7F2EC",
          foreground: "#4B2E2A",
        },
        primary: {
          DEFAULT: "#4B2E2A",
          foreground: "#F7F2EC",
        },
        secondary: {
          DEFAULT: "#7A4A3A",
          foreground: "#F7F2EC",
        },
        accent: {
          DEFAULT: "#B98B6A",
          foreground: "#4B2E2A",
        },
        muted: {
          DEFAULT: "#E9D8C6",
          foreground: "#7A4A3A",
        },
        border: "#D9C3AE",
        input: "#D9C3AE",
        ring: "#7A4A3A",
        destructive: {
          DEFAULT: "#8F2D22",
          foreground: "#F7F2EC",
        },
      },
      borderRadius: {
        lg: "0.75rem",
        md: "0.5rem",
        sm: "0.375rem",
      },
    },
  },
  plugins: [animate],
};

export default config;
