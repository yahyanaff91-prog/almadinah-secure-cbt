import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        navy: {
          50: "#EEF3FA",
          100: "#D5E1F2",
          200: "#ACC3E5",
          300: "#7DA0D4",
          400: "#4F7AC0",
          500: "#2B56A3",
          600: "#1E407A",
          700: "#163260",
          800: "#0F2447",
          900: "#0A1933",
          950: "#061022",
        },
      },
      fontFamily: {
        sans: ["var(--font-inter)", "system-ui", "-apple-system", "sans-serif"],
      },
    },
  },
  plugins: [],
};

export default config;
