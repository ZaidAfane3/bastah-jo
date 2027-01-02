import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import type { ThemeFont } from "@/components/storefront/config";

/* The files of the fonts app/layout.tsx names, so a page can ask for its own font early (components/PageFont.tsx).
   next/font can only ask for the same fonts on every page, so a store drawn in Cairo was made to load Readex Pro too, and
   it gives no file's address: they are read here from the styles the build made, once. None found (the dev server): no
   page asks early, and each font still loads as the styles name it. */

/** script "all": one file with every letter (Bastah's own font, which its licence doesn't let us cut into parts) */
export type Face = { family: string; weight: number; script: "arabic" | "latin" | "all"; file: string };

/** The upright faces a style sheet has, with the letters each is for. A variable font (one file for all its weights) counts
    as the regular weight. */
export function facesIn(css: string): Face[] {
  return (css.match(/@font-face\s*\{[^}]*\}/g) ?? []).flatMap((block) => {
    const said = (name: string) => new RegExp(`[{;]\\s*${name}:\\s*([^;}]*)`).exec(block)?.[1].trim().replace(/["']/g, "") ?? "";
    const file = /url\(["']?[^)"']*\/media\/([\w.~-]+\.woff2)/.exec(block)?.[1];
    const range = said("unicode-range");
    const script = !range ? "all" : /U\+0?6(\?\?|00-)/i.test(range) ? "arabic" : /U\+(\?\?|0+-0*FF)(,|$)/i.test(range) ? "latin" : null;
    if (!file || !script || said("font-style") !== "normal") return [];
    const [from, to] = said("font-weight").split(/\s+/).map(Number);
    return [{ family: said("font-family"), weight: to ? 400 : from, script, file }];
  });
}

/* the families each choice is drawn with, in order (fontFamily in storefront/config.ts) */
const FAMILIES: Record<ThemeFont, string[]> = {
  readex: ["Readex Pro"],
  plex: ["IBM Plex Sans Arabic"],
  elegant: ["Cormorant Garamond", "Amiri"],
  cairo: ["Cairo"],
  tajawal: ["Tajawal"],
  baloo: ["Baloo Bhaijaan 2", "Readex Pro"],
  messiri: ["El Messiri", "Readex Pro"],
  almarai: ["Almarai", "Readex Pro"],
  kufi: ["Noto Kufi Arabic", "Readex Pro"],
  fraunces: ["Fraunces", "Amiri"],
  instrument: ["Instrument Sans", "IBM Plex Sans Arabic"],
  inter: ["Inter", "IBM Plex Sans Arabic"],
  newsreader: ["Newsreader", "Amiri"],
  mono: ["Roboto Mono", "IBM Plex Sans Arabic"],
  prompt: ["Prompt", "Readex Pro"],
  work: ["Work Sans", "IBM Plex Sans Arabic"],
  geist: ["Geist", "IBM Plex Sans Arabic"],
  harmattan: ["Harmattan", "Readex Pro"],
  oswald: ["Oswald", "Cairo"],
  rubik: ["Rubik"],
  archivo: ["Archivo", "IBM Plex Sans Arabic"],
  vazir: ["Vazirmatn", "Readex Pro"],
  epilogue: ["Epilogue", "IBM Plex Sans Arabic"],
};

/** The files of a font's plain text: its regular weight (the nearest it has), for Arabic and for Latin letters */
export function filesOf(faces: Face[], font: ThemeFont): string[] {
  return (["arabic", "latin"] as const).flatMap((script) => {
    for (const family of FAMILIES[font]) {
      const own = faces.filter((f) => f.family === family && f.script === script).sort((a, b) => Math.abs(a.weight - 400) - Math.abs(b.weight - 400));
      if (own.length) return [`/_next/static/media/${own[0].file}`];
    }
    return [];
  });
}

/** The files Bastah's own pages ask for early: its text and its titles (regular and bold) */
export const bastahFilesOf = (faces: Face[]): string[] => [400, 700].flatMap((w) => faces.filter((f) => f.script === "all" && f.weight === w).slice(0, 1).map((f) => `/_next/static/media/${f.file}`));

let faces: Promise<Face[]> | null = null;
async function read(): Promise<Face[]> {
  const dir = path.join(/* turbopackIgnore: true */ process.cwd(), process.env.NEXT_DIST_DIR || ".next", "static", "chunks");
  const sheets = (await readdir(/* turbopackIgnore: true */ dir)).filter((f) => f.endsWith(".css"));
  return (await Promise.all(sheets.map(async (f) => facesIn(await readFile(/* turbopackIgnore: true */ path.join(dir, f), "utf8"))))).flat();
}

const builtFaces = async (): Promise<Face[]> => (process.env.NODE_ENV === "production" ? (faces ??= read().catch(() => [])) : []);

/** The files one of Bastah's own pages asks for early */
export const bastahFontFiles = async (): Promise<string[]> => bastahFilesOf(await builtFaces());

/** The files a store drawn in this font asks for early (a font we don't have: Readex Pro, as the store itself does) */
export async function fontFiles(font: unknown = "readex"): Promise<string[]> {
  return filesOf(await builtFaces(), typeof font === "string" && Object.hasOwn(FAMILIES, font) ? (font as ThemeFont) : "readex");
}
