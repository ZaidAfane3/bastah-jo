import { latin } from "./digits";

/* Meta Pixel in a merchant's store (owner, 28 Dec 2026): his Pixel ID alone, never code he pastes. The dashboard page
   (MetaPixelForm.tsx), the server that keeps it (server/metaPixel.ts) and the public store (storefront/pixel.ts) check it
   with this one rule. The plans that have it: plans.ts metaPixel. */

export const PIXEL_ID = /^\d{10,20}$/;
/** What the box takes: the digits as typed or pasted, Arabic ones too, without the spaces around or between them */
export const typedPixelId = (v: string): string => latin(v).replace(/\s+/g, "").slice(0, 40);
/** The Pixel ID, or null when it is not one */
export const pixelIdOf = (v: unknown): string | null => (typeof v === "string" && PIXEL_ID.test(v) ? v : null);
