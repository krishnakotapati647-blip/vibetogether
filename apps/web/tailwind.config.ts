import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  darkMode: "class",
  theme: {
    extend: {
      colors: {
        background: "#07060d",
        backgroundSecondary: "#0b0f24",
        accentPurple: "#7c5cff",
        accentBlue: "#3ea6ff",
      },
    },
  },
  plugins: [],
};

export default config;
