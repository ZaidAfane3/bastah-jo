import { createHash } from "node:crypto";

/* The stores' share cards already drawn (app/[slug]/og.png), kept in this server's memory. Drawing one takes up to
   a second or more of the processor and holds other visitors up meanwhile, and the same card is asked for again and
   again, by every app that shows its link.

   A card is kept under a hash of everything that is drawn on it (its facts), never under the store's address, so nothing
   has to be cleared when something changes: a new price, name, logo, colour or language is another hash, drawn on the
   next request, and the old card is simply never asked for again. The route reads the store afresh for every request and
   asks whether each picture may still be shown (server/media.ts shownMedia) before it looks here; a picture's place in
   the facts is its own hash, so a card with a picture that was deleted or taken down can't be found.

   Only a cache: lost on a restart, at most MAX_BYTES (the card asked for longest ago goes first). A card that came out
   without one of its pictures (it could not be read just now) is sent but not kept, so it is drawn whole next time. */

/* how the cards are drawn: raise it when the drawing changes in a way its facts don't say. (The memory is empty after an
   update anyway; this is for a store of cards that outlives one.) */
const DRAWN_AS = 1;
/* about 50 cards of 650 KB */
const MAX_BYTES = 32_000_000;

/** A card as it was drawn; whole: with every picture it should have */
export type DrawnCard = { png: Buffer; whole: boolean };

/* Letters the drawing engine finds in our own font (public/og/readex-pro-bold.ttf), so it asks no outside host for them:
   English and Western European ones, Arabic ones, digits and everyday marks. Only what was tried with the engine
   (app/[slug]/og.png/letters.test.ts tries each again); the font has a few more, which only means they are not kept. */
const OWN = /^[ -~\u00a0-\u00ff\u060c\u061b\u061f\u0621-\u063a\u0640-\u0652\u0660-\u066c\u2013\u2014\u2018\u2019\u201c\u201d\u2022\u2026\u2122]*$/;
/** Whether a card with this text is drawn without asking an outside host for letters. Only such cards are kept here. */
export const ownLetters = (text: string): boolean => OWN.test(text);

const kept = new Map<string, Buffer>();
let bytes = 0;

function keep(key: string, png: Buffer) {
  if (png.length > MAX_BYTES) return;
  kept.set(key, png);
  bytes += png.length;
  for (const [k, old] of kept) {
    if (bytes <= MAX_BYTES) break;
    kept.delete(k);
    bytes -= old.length;
  }
}

/* At most two cards are drawn at a time; the others wait their turn. Twenty at once held up every other request for two
   seconds; in turns the twenty take about a third longer, and the others hardly wait. */
let drawing = 0;
const waiting: (() => void)[] = [];
/* A drawing not done by then fails and gives its place to the next one, so a stuck one can't hold up every other store's
   cards. Its pictures have 3 seconds of these (app/[slug]/og.png). */
const DRAW_LIMIT = 8000;
async function turn<T>(job: () => Promise<T>): Promise<T> {
  /* a finished job hands its place to the first one waiting, so a newcomer can't take it in between */
  if (drawing >= 2) await new Promise<void>((go) => waiting.push(go));
  else drawing++;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    /* the place is given back once, here, whichever comes first: what a late drawing ends with is thrown away */
    return await Promise.race([job(), new Promise<never>((_, no) => (timer = setTimeout(() => no(new Error("the drawing took too long")), DRAW_LIMIT)))]);
  } finally {
    clearTimeout(timer);
    const next = waiting.shift();
    if (next) next();
    else drawing--;
  }
}

/* the same card asked for by many at once is drawn once */
const pending = new Map<string, Promise<DrawnCard>>();

/** The card with these facts (everything drawn on it, the pictures by their hash), kept or drawn now. Fails when the
    drawing does, and then nothing is kept. */
export function shareCard(facts: object, draw: () => Promise<DrawnCard>): Promise<DrawnCard> {
  const key = createHash("sha256").update(JSON.stringify([DRAWN_AS, facts])).digest("base64");
  const have = kept.get(key);
  if (have) {
    /* asked for last: the last to go */
    kept.delete(key);
    kept.set(key, have);
    return Promise.resolve({ png: have, whole: true });
  }
  const running = pending.get(key);
  if (running) return running;
  const job = turn(draw)
    .then((card) => {
      if (card.whole) keep(key, card.png);
      return card;
    })
    .finally(() => pending.delete(key));
  pending.set(key, job);
  return job;
}
