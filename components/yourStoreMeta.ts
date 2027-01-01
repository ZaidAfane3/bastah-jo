import type { Metadata } from "next";
import { shareMeta } from "./shareMeta";
import { enPath, pageLanguages } from "./site/sitePages";

/* What the page at the example store address is sent with (/your-store, /en/your-store): its words are in
   components/YourStore.tsx, and its titles are the same as the open page's there */
const WORDS = {
  ar: {
    title: "هنا يمكن أن يكون متجرك | بسطة",
    description: "هذا هو العنوان الذي نضعه مثالًا في كل مكان على بسطة. اختر اسمًا لمتجرك، وتحقق إن كان متاحًا، وأطلق متجرك في دقائق.",
  },
  en: {
    title: "This could be your store | Bastah",
    description: "This is the address Bastah shows as an example everywhere. Pick a name for your store, check if it's free, and open your store in minutes.",
  },
};

export function yourStoreMeta(lang: "ar" | "en"): Metadata {
  const { title, description } = WORDS[lang];
  const url = lang === "en" ? enPath("/your-store") : "/your-store";
  return {
    title,
    description,
    alternates: { canonical: url, languages: pageLanguages("/your-store") },
    robots: { index: true, follow: true },
    ...shareMeta({ title, description, url, ...(lang === "en" ? { siteName: "Bastah", locale: "en_US" as const } : {}) }),
  };
}
