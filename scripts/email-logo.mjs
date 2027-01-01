/* Bastah's logo in the emails (server/emailLayout.ts), as PNGs because Gmail and Outlook don't show SVG. Run:
     node scripts/email-logo.mjs
   It writes two pictures into public/brand/, from the brand files themselves, not redrawn:
   - bastah-email-2027-logo.png: the full logo (public/brand/bastah-logo-purple.svg), 438×168, drawn 146×56 in the email's
     header on the Neutral page;
   - bastah-email-2027-mark.png: the box alone without its thin mark (public/brand/bastah-box-small.svg), 90×90, drawn 14×14
     beside "Powered by Bastah" and 30×30 under the cart reminder's card.
   Each at three times its size or more, so it stays sharp on phones. Emails already sent load the pictures of before
   (bastah-email-logo.png, bastah-email-b.png, bastah-email-b-lavender.png), which stay: a new drawing takes new names. */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const BRAND = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "public", "brand");

for (const [from, to, w, h] of [
  ["bastah-logo-purple.svg", "bastah-email-2027-logo.png", 438, 168],
  ["bastah-box-small.svg", "bastah-email-2027-mark.png", 90, 90],
]) {
  /* only the outer <svg>'s size is added (its viewBox and path stay as they are) */
  const svg = fs.readFileSync(path.join(BRAND, from), "utf8").replace("<svg ", `<svg width="${w}" height="${h}" `);
  await sharp(Buffer.from(svg)).png().toFile(path.join(BRAND, to));
  console.log(`public/brand/${to}`);
}
