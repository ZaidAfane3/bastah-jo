/* The two corner pieces of every email's card (owner, 2026-12-14: "on top right, the bottom-left part of the D of
   Bastah, and bottom left, the upper-right part of the D"; the «D» is Bastah's box since 1 Jan 2027).
   Run:  node scripts/email-corners.mjs
   It writes four PNGs to public/brand/, drawn at twice their size in the email (120px) so they stay sharp on phones, as if a
   big box sat just past the card's corner and only that part of it reached in:
   - bastah-email-2027-corner-top-en.png: its bottom-left part, for the card's top-right corner;
   - bastah-email-2027-corner-bottom-en.png: its upper-right part, for the card's bottom-left corner;
   - the same for Arabic (-ar), where the corners swap sides: its bottom-right part and its upper-left part. Other parts of
     the box, never the English ones mirrored: the logo is never mirrored.
   They are PNGs, not SVG, because Gmail and Outlook don't show SVG. server/emailLayout.ts loads them from the site's own
   address, like the logo. Emails already sent load the pictures of before (bastah-email-corner-*.png), which stay.

   The shape is the brand's box, read from public/brand/bastah-box-purple.svg, so a change to the logo needs only this script
   run again (under new file names). It is drawn in Lavender tint fading to Lavender wash towards the middle of the card (it
   sits under nothing, so it never makes text harder to read). */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = path.join(ROOT, "public", "brand");

const src = fs.readFileSync(path.join(ROOT, "public", "brand", "bastah-box-purple.svg"), "utf8");
const D = src.match(/ d="([^"]+)"/)?.[1];
if (!D) throw new Error("the box's path was not found in public/brand/bastah-box-purple.svg");

const PX = 240; // the PNG's side: 120px in the email, twice over
const SPAN = 86; // how much of the box's own units (it is 100×100) shows across one side
const SCALE = PX / SPAN;
/* the card's corner is rounded (16px, less its 1px border); the piece is cut to the same curve so it never pokes out */
const RADIUS = 15 * 2;

/* `x0, y0`: the point of the box (in its own units) at the picture's top-left. `corner`: which corner of the picture
   is the card's own corner, to round. The gradient runs from the card's corner (Lavender tint) inwards (Lavender wash), in the box's own units. */
function svgOf({ x0, y0, corner }) {
  const right = corner.includes("right");
  const top = corner.includes("top");
  /* a rounded square with only the card's corner rounded */
  const r = RADIUS;
  const clip = top
    ? right
      ? `M0 0H${PX - r}A${r} ${r} 0 0 1 ${PX} ${r}V${PX}H0Z`
      : `M${r} 0H${PX}V${PX}H0V${r}A${r} ${r} 0 0 1 ${r} 0Z`
    : right
      ? `M0 0H${PX}V${PX - r}A${r} ${r} 0 0 1 ${PX - r} ${PX}H0Z`
      : `M0 0H${PX}V${PX}H${r}A${r} ${r} 0 0 1 0 ${PX - r}Z`;
  const g = { x1: right ? 1 : 0, y1: top ? 0 : 1, x2: right ? 0 : 1, y2: top ? 1 : 0 };
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${PX}" height="${PX}" viewBox="0 0 ${PX} ${PX}">
<defs>
<clipPath id="c"><path d="${clip}"/></clipPath>
<linearGradient id="g" gradientUnits="userSpaceOnUse" x1="${x0 + g.x1 * SPAN}" y1="${y0 + g.y1 * SPAN}" x2="${x0 + g.x2 * SPAN}" y2="${y0 + g.y2 * SPAN}"><stop offset="0" stop-color="#DCC6FF"/><stop offset="1" stop-color="#F3ECFF"/></linearGradient>
</defs>
<g clip-path="url(#c)"><g transform="scale(${SCALE}) translate(${-x0} ${-y0})">
<path d="${D}" fill="url(#g)" fill-rule="evenodd"/>
</g></g></svg>`;
}

const PIECES = [
  ["bastah-email-2027-corner-top-en.png", { x0: -8, y0: 22, corner: "top-right" }],
  ["bastah-email-2027-corner-top-ar.png", { x0: 22, y0: 22, corner: "top-left" }],
  ["bastah-email-2027-corner-bottom-en.png", { x0: 22, y0: -8, corner: "bottom-left" }],
  ["bastah-email-2027-corner-bottom-ar.png", { x0: -8, y0: -8, corner: "bottom-right" }],
];

for (const [file, piece] of PIECES) {
  await sharp(Buffer.from(svgOf(piece))).png({ compressionLevel: 9, palette: true, quality: 90 }).toFile(path.join(OUT, file));
  console.log(path.join(OUT, file));
}
