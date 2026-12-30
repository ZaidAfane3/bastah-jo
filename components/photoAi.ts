import { bi } from "./site/words";
import type { CreditKind } from "./photoCredits";
import { PLAN_IDS, type PlanId } from "./plans";

/* «حسّن الصورة» / "Improve photo" (owner, 30 Dec 2026): a product's photo is sent to an outside AI service, which gives a
   more professional version of it in one of three styles; the merchant looks at both and adds the new one if he likes it.
   Here: what the page, Diwan's settings and the server (server/photoAi.ts) all use. No prompt is here: only the server
   writes to the model. */

export const PHOTO_STYLES = ["clean", "studio", "real"] as const;
export type PhotoStyle = (typeof PHOTO_STYLES)[number];
export const isPhotoStyle = (v: unknown): v is PhotoStyle => PHOTO_STYLES.includes(v as PhotoStyle);

/** Diwan's setting: whether merchants have it, the model's name at OpenRouter, the photos a month each plan gets, the
    most free ones for all of Bastah, and the days a photo nobody used is kept (then its picture goes and its record stays). Every
    photo the model made counts ("Try again" too), one that failed doesn't. */
export type PhotoAiSetting = { on: boolean; model: string; total: number; limits: Record<PlanId, number>; keepDays: number };

/** Off until staff switch it on; the limits are the owner's (30 Dec 2026) */
export const PHOTO_AI_DEFAULT: PhotoAiSetting = { on: false, model: "meta/muse-image-2", total: 3_000, limits: { basic: 30, growth: 75, pro: 300 }, keepDays: 30 };

/** The most Diwan can set: a plan's photos in a month, Bastah's, and the days */
export const PHOTO_LIMIT_MAX = 10_000;
export const PHOTO_TOTAL_MAX = 1_000_000;
export const PHOTO_KEEP_MAX = 365;

export const PHOTO_MODEL_MAX = 100;

/** A model's name as OpenRouter writes it: maker/model, with an optional ":variant" */
export const okPhotoModel = (v: unknown): v is string => typeof v === "string" && v.length <= PHOTO_MODEL_MAX && /^[a-z0-9][a-z0-9._-]*\/[a-z0-9][a-z0-9._-]*(:[a-z0-9._-]+)?$/i.test(v);

const whole = (v: unknown, max: number): v is number => typeof v === "number" && Number.isInteger(v) && v >= 0 && v <= max;

/** The setting as it is saved, or null when any part of it is wrong */
export function cleanPhotoAi(v: unknown): PhotoAiSetting | null {
  if (!v || typeof v !== "object" || Array.isArray(v)) return null;
  const { on, model, total, limits, keepDays } = v as Record<string, unknown>;
  const l = limits as Record<string, unknown> | null | undefined;
  if (typeof on !== "boolean" || typeof model !== "string" || !okPhotoModel(model.trim()) || !whole(total, PHOTO_TOTAL_MAX) || !l || typeof l !== "object") return null;
  if (!PLAN_IDS.every((p) => whole(l[p], PHOTO_LIMIT_MAX)) || !whole(keepDays, PHOTO_KEEP_MAX) || keepDays < 1) return null;
  return { on, model: model.trim(), total, limits: { basic: l.basic as number, growth: l.growth as number, pro: l.pro as number }, keepDays };
}

/** What the merchant accepts once, before his first photo (owner's words, 30 Dec 2026); the server keeps the date */
export const PHOTO_ACCEPT = bi(
  "I have the right to use this photo, and I will check that the result shows my real product.",
  "لديّ الحق في استخدام هذه الصورة، وسأتحقق من أن النتيجة تُظهر منتجي الحقيقي.",
);

/** A new photo on its way or waiting for his answer. `photo`: the address of the one it was made from; `refused`: it
    failed because the service would not take the photo, and the same one again would fail again */
export type PhotoEdit = { id: string; photo: string; style: PhotoStyle; status: "running" | "done" | "used" | "dropped" | "failed"; refused?: true };

/** What the editor reads (GET /api/photo-edits) */
export type PhotoAiInfo =
  | { on: false }
  | {
      on: true;
      /** his plan's photos this month, and how many he has made */
      limit: number;
      used: number;
      /** Bastah's photos for the month are used up */
      full: boolean;
      /** the ones he bought (components/photoCredits.ts), used once there is no free one */
      credits: number;
      /** his CliQ payment for some waits to be confirmed */
      paying: boolean;
      accepted: boolean;
      /** the days a photo he doesn't use is kept, told before he accepts */
      keepDays: number;
      /** the last one of each photo, while it is being made or waits for his answer */
      open: PhotoEdit[];
    };

/* ---------------- Diwan's Photos page (app/diwan/(console)/photos) ---------------- */

/** The dinar's rate is fixed by Jordan's central bank: what a photo cost in dollars is this in dinars */
const JOD_PER_USD = 0.709;
/** What OpenRouter adds when its credit is bought (5.5%, read 29 Dec 2026) */
const CREDIT_FEE = 1.055;
/** What a photo costs when the service's answer didn't say (its price on 29 Dec 2026) */
export const PHOTO_USD = 0.01;
/** What photos cost Bastah in dinars, about: `usd` is what the service said */
export const photoJod = (usd: number): number => usd * CREDIT_FEE * JOD_PER_USD;

/** The list's filter: what became of a photo. "unused": it is there and nobody used it, or he pressed Cancel */
export const PHOTO_FATES = ["used", "unused", "failed", "running"] as const;
export type PhotoFate = (typeof PHOTO_FATES)[number];
export const fateOf = (status: PhotoEdit["status"]): PhotoFate => (status === "done" || status === "dropped" ? "unused" : status);

/** `made`: free ones, out of Bastah's `total`; `paid`: with a credit a store bought; `incomeJod`: packs confirmed this month */
export type PhotoOverview = { made: number; paid: number; incomeJod: number; total: number; failed: number; costUsd: number; keepDays: number; on: boolean; ready: boolean };
export type PhotoStoreRow = { id: string; shop: string; owner: string; storeNumber: number | null; used: number; limit: number; /** credits left, and bought since the start */ credits: number; bought: number; all: number; last: string | null };
/** A line of the credit history: `by`: the staff member who confirmed the payment or changed the credits, and `reason` why by
    hand; `paid`: the payment; `product`: the photo's */
export type PhotoCreditRow = { id: string; shopId: string; shop: string; owner: string; storeNumber: number | null; kind: CreditKind; amount: number; balance: number; at: string; by: string | null; reason: string | null; paid: { jod: number; reference: string } | null; product: string };
export type PhotoRow = {
  id: string;
  shopId: string;
  shop: string;
  owner: string;
  storeNumber: number | null;
  product: string;
  style: PhotoStyle;
  prompt: string;
  model: string;
  fate: PhotoFate;
  /** made with a credit he bought, not a free one */
  paid: boolean;
  problem: string;
  costUsd: number | null;
  /** the new photo can still be seen */
  kept: boolean;
  at: string;
};
