import { cut, wholeFile } from "./scripts/theme-styles.mjs";

/** @type {import('postcss-load-config').Config} */
const config = {
  /* Tailwind (by its name: Next loads it itself) between the two halves of the step that gives each store theme a file of
     its own */
  plugins: [wholeFile(), "tailwindcss", cut()],
};

export default config;
