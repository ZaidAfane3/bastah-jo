import localFont from "next/font/local";

/* Bastah's own font, on the website, the dashboard and Diwan: Thmanyah Sans, Arabic and Latin. Its licence lets a website
   use it but not pass the files on, so they are never in git (.gitignore): see the README's Typography before a build.
   The files are used as they came: the licence forbids changing them, so they are not cut into Arabic and Latin parts.
   PageFont asks for it early: preload here would ask for it on every store's page too, whatever the store's own font.
   In its own file because app/global-error.tsx, which replaces the whole document, needs it too. */
export const sans = localFont({
  src: [
    { path: "./fonts/thmanyah/thmanyahsans-Light.woff2", weight: "300", style: "normal" },
    { path: "./fonts/thmanyah/thmanyahsans-Regular.woff2", weight: "400", style: "normal" },
    { path: "./fonts/thmanyah/thmanyahsans-Medium.woff2", weight: "500", style: "normal" },
    { path: "./fonts/thmanyah/thmanyahsans-Bold.woff2", weight: "700", style: "normal" },
    { path: "./fonts/thmanyah/thmanyahsans-Black.woff2", weight: "900", style: "normal" },
  ],
  variable: "--font-sans",
  preload: false,
});
