import type { PhotoStyle } from "@/components/photoAi";

/* The outside AI service that makes the new photo («حسّن الصورة», server/photoAi.ts): OpenRouter's image API, called from
   the server only. The key is the server's (OPENROUTER_API_KEY, as the email key is), the model's name is Diwan's.
   What is sent: the picture (without its hidden data) and the words below. Never who the merchant is, his store or the
   product's name. The model's host is asked not to keep or train on it (data_collection "deny"). */

const API = "https://openrouter.ai/api/v1/images";
/* long enough for a slow answer; the page doesn't wait on this call (it asks again until it is done) */
const WAIT = 120_000;
/* an answer bigger than any picture asked for is not read to its end */
const ANSWER_MAX = 40_000_000;

/** Whether the server has the key: without it the feature is off, whatever Diwan says */
export const photoModelReady = (): boolean => !!process.env.OPENROUTER_API_KEY?.trim();

const KEEP =
  "This is a photo of a product for sale. Make a more professional version of the same photo. " +
  "The product must stay exactly the same: the same shape, proportions, size relations, colours, materials, patterns, logo, printed text and number of pieces. " +
  "Do not redraw, restyle, translate, correct, add or remove anything on the product. " +
  "Do not add any text, letters, numbers, logos, watermarks, borders, people, hands, faces or animals, and do not add other products. " +
  "Show the whole product, sharp and well lit, with true colours. Photorealistic. ";
const LOOKS: Record<PhotoStyle, string> = {
  clean: "Background: plain pure white, with only a soft natural shadow under the product. Nothing else in the picture.",
  studio: "Background: a professional studio set, a smooth light neutral backdrop with soft, even studio lighting and a gentle shadow. Nothing else in the picture.",
  real: "Background: a simple, tasteful real place where this product is normally used or shown, softly out of focus, in natural daylight. The product stays the clear centre of the picture.",
};
/** The exact words sent for a style */
export const photoPrompt = (style: PhotoStyle): string => KEEP + LOOKS[style];

const RATIOS = ["1:1", "2:3", "3:2", "3:4", "4:3", "4:5", "5:4", "9:16", "16:9"] as const;
/** The shape the API takes that is nearest to the picture's own */
export function nearestRatio(w: number, h: number): (typeof RATIOS)[number] {
  const off = (r: string) => {
    const [a, b] = r.split(":").map(Number);
    return Math.abs(Math.log(w / h / (a / b)));
  };
  return [...RATIOS].sort((a, b) => off(a) - off(b))[0];
}

/** Why there is no photo: "busy" (too many asked, or its host is down), "slow" (no answer in time), "setup" (the key, its
    credit or the model's name: Bastah's to fix), "refused" (the model won't do this picture), "answer" (not a picture) */
export type PhotoProblem = "busy" | "slow" | "setup" | "refused" | "answer";
export type PhotoMade = { picture: Buffer; cost: number | null } | { problem: PhotoProblem; said: string; cost: number | null };

async function textOf(r: Response): Promise<string | null> {
  const parts: Uint8Array[] = [];
  let size = 0;
  const from = r.body?.getReader();
  while (from) {
    const { done, value } = await from.read();
    if (done) break;
    size += value.length;
    if (size > ANSWER_MAX) {
      await from.cancel().catch(() => {});
      return null;
    }
    parts.push(value);
  }
  return Buffer.concat(parts).toString("utf8");
}

const problemOf = (status: number): PhotoProblem => ([401, 402, 404].includes(status) ? "setup" : [400, 403, 413, 415, 422].includes(status) ? "refused" : "busy");

/** One new photo from `jpeg`, or why there is none. Never throws. */
export async function askPhotoModel(o: { model: string; prompt: string; jpeg: Buffer; width: number; height: number }): Promise<PhotoMade> {
  try {
    const r = await fetch(process.env.OPENROUTER_URL?.trim() || API, {
      method: "POST",
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(WAIT),
      headers: { Authorization: `Bearer ${process.env.OPENROUTER_API_KEY?.trim() ?? ""}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: o.model,
        prompt: o.prompt,
        n: 1,
        input_references: [{ type: "image_url", image_url: { url: `data:image/jpeg;base64,${o.jpeg.toString("base64")}` } }],
        resolution: "1.5K",
        aspect_ratio: nearestRatio(o.width, o.height),
        output_format: "jpeg",
        provider: { data_collection: "deny" },
      }),
    });
    const text = await textOf(r);
    let data: { data?: { b64_json?: unknown }[]; usage?: { cost?: unknown }; error?: { message?: unknown } } | null = null;
    try {
      data = text === null ? null : JSON.parse(text);
    } catch {
      /* not JSON: told below */
    }
    const said = `${r.status} ${String(data?.error?.message ?? "").slice(0, 300)}`.trim();
    const took = data?.usage?.cost;
    const cost = typeof took === "number" && took >= 0 && took < 1_000 ? took : null;
    if (!r.ok) return { problem: problemOf(r.status), said, cost };
    const b64 = data?.data?.[0]?.b64_json;
    if (typeof b64 !== "string" || !b64) return { problem: data?.error ? "refused" : "answer", said: data?.error ? said : "no picture in the answer", cost };
    return { picture: Buffer.from(b64.replace(/^data:[^,]*,/, ""), "base64"), cost };
  } catch (e) {
    const slow = (e as Error)?.name === "TimeoutError";
    return { problem: slow ? "slow" : "busy", said: slow ? `no answer in ${WAIT / 1000} s` : "the service could not be reached", cost: null };
  }
}
