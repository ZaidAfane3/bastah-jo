import type { Metadata } from "next";
import { LEGAL_DOCS, type LegalKind } from "./legalContent";
import { shareMeta } from "./shareMeta";
import { enPath, pageLanguages } from "./site/sitePages";

/** What Bastah's privacy policy or terms are sent with in one language (/privacy, /en/privacy): the title, the description, the
    address to keep, the same page in the other language, and the card shown when shared */
export function legalMeta(kind: LegalKind, lang: "ar" | "en"): Metadata {
  const doc = LEGAL_DOCS[kind];
  const title = lang === "en" ? `Bastah | ${doc.title.en}` : `بسطة | ${doc.title.ar}`;
  const description = doc.description[lang];
  const url = lang === "en" ? enPath(`/${kind}`) : `/${kind}`;
  return {
    title,
    description,
    alternates: { canonical: url, languages: pageLanguages(`/${kind}`) },
    ...shareMeta({ title, description, url, ...(lang === "en" ? { siteName: "Bastah", locale: "en_US" as const } : {}) }),
  };
}
