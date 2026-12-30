/* What Resend is really sent (server/email.ts), for every kind of email: who it is from, where a reply goes, and what
   happens when Resend refuses. fetch is a stand-in: no email leaves the computer. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { sendEmail, sendEmailBatch, sendEmailSoon, type Email } from "./email";
import { sendCode } from "./sendCode";

const FROM = "Bastah <noreply@bastah.co>";
const HELLO = "hello@bastah.co";
const calls: { url: string; body: unknown }[] = [];
let status = 200;

beforeEach(() => {
  calls.length = 0;
  status = 200;
  vi.stubEnv("RESEND_API_KEY", "test-key");
  vi.stubEnv("EMAIL_FROM", FROM);
  vi.stubGlobal("fetch", async (url: string, o: { body: string }) => (calls.push({ url, body: JSON.parse(o.body) }), new Response("{}", { status })));
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const email = (more: Partial<Email> = {}): Email => ({ to: "sara@example.com", subject: "Hi", text: "Hello.", lang: "en", ...more });

describe("who an email is from, and where a reply goes", () => {
  it("a sign-in code: from noreply@bastah.co, replies to hello@bastah.co", async () => {
    await sendCode("email", "sara@example.com", "123456", "ar", 10);
    expect(calls).toHaveLength(1);
    expect(calls[0].body).toMatchObject({ from: FROM, reply_to: HELLO, to: ["sara@example.com"] });
  });

  it("a store's email: the store's name on the same address, and replies still to Bastah", async () => {
    await sendEmail(email({ sender: "Haqiba" }));
    expect(calls[0].body).toMatchObject({ from: '"Haqiba" <noreply@bastah.co>', reply_to: HELLO });
  });

  it("every email of a batch, with its own headers kept", async () => {
    const headers = { "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" };
    expect(await sendEmailBatch([email({ sender: "Haqiba", headers }), email({ to: "rami@example.com" })], "k1")).toBe(200);
    expect(calls[0].body).toMatchObject([
      { from: '"Haqiba" <noreply@bastah.co>', reply_to: HELLO, headers },
      { from: FROM, reply_to: HELLO },
    ]);
  });
});

describe("a store's own address (its marketing emails)", () => {
  const fromOf = async (more: Partial<Email>) => {
    calls.length = 0;
    await sendEmail(email(more));
    return (calls[0].body as { from: string }).from;
  };

  it("its link on Bastah's domain, one by one and in a batch, and replies still to Bastah", async () => {
    await sendEmail(email({ sender: "Sara Shop", mailbox: "sara-shop" }));
    expect(calls[0].body).toMatchObject({ from: '"Sara Shop" <sara-shop@bastah.co>', reply_to: HELLO });
    await sendEmailBatch([email({ sender: "Sara Shop", mailbox: "sara-shop" }), email({ sender: "Haqiba" })], "k1");
    expect(calls[1].body).toMatchObject([{ from: '"Sara Shop" <sara-shop@bastah.co>', reply_to: HELLO }, { from: '"Haqiba" <noreply@bastah.co>' }]);
  });

  it.each(["hello", "noreply", "postmaster", "admin", "support", "bastah", "x@evil.com", "a> , <b@evil.com", "sara\r\nBcc: b@evil.com", "Sara", "متجر", "ab", ""])("%j is no store's address: the normal one", async (mailbox) => {
    expect(await fromOf({ sender: "Sara Shop", mailbox })).toBe('"Sara Shop" <noreply@bastah.co>');
  });

  it("without a store's name nothing changes", async () => {
    expect(await fromOf({ mailbox: "sara-shop" })).toBe(FROM);
    expect(await fromOf({ sender: ' "<>" ', mailbox: "sara-shop" })).toBe(FROM);
  });

  it("STORE_EMAIL_DOMAIN moves the stores' addresses only; one badly written is not used", async () => {
    vi.stubEnv("STORE_EMAIL_DOMAIN", " News.bastah.co ");
    expect(await fromOf({ sender: "Sara Shop", mailbox: "sara-shop" })).toBe('"Sara Shop" <sara-shop@news.bastah.co>');
    expect(await fromOf({ sender: "Sara Shop" })).toBe('"Sara Shop" <noreply@bastah.co>');
    expect(await fromOf({ sender: "Sara Shop", mailbox: "hello" })).toBe('"Sara Shop" <noreply@bastah.co>');
    expect(await fromOf({})).toBe(FROM);
    for (const bad of ["", "bastah", "@news.bastah.co", "news.bastah.co>", "a b.co", "x.co\nBcc: y", "-a.co", "a..co"]) {
      vi.stubEnv("STORE_EMAIL_DOMAIN", bad);
      expect([bad, await fromOf({ sender: "Sara Shop", mailbox: "sara-shop" })]).toEqual([bad, '"Sara Shop" <sara-shop@bastah.co>']);
    }
  });

  it("EMAIL_FROM without a name works the same", async () => {
    vi.stubEnv("EMAIL_FROM", "noreply@bastah.co");
    expect(await fromOf({ sender: "Sara Shop", mailbox: "sara-shop" })).toBe('"Sara Shop" <sara-shop@bastah.co>');
  });

  it("an Arabic name goes whole; a long one is cut without half an emoji", async () => {
    expect(await fromOf({ sender: "متجر سارة للعطور 🌸", mailbox: "sara-shop" })).toBe('"متجر سارة للعطور 🌸" <sara-shop@bastah.co>');
    /* the emoji is the 60th and 61st unit */
    expect(await fromOf({ sender: `${"م".repeat(59)}🌸🌸`, mailbox: "sara-shop" })).toBe(`"${"م".repeat(59)}" <sara-shop@bastah.co>`);
    expect(await fromOf({ sender: `${"م".repeat(58)}🌸🌸`, mailbox: "sara-shop" })).toBe(`"${"م".repeat(58)}🌸" <sara-shop@bastah.co>`);
  });

  it("a name can't add an address, a header or turn the line around", async () => {
    expect(await fromOf({ sender: 'Sara" <x@evil.com>\r\nBcc: y@evil.com\u202e', mailbox: "sara-shop" })).toBe('"Sara x@evil.comBcc: y@evil.com" <sara-shop@bastah.co>');
  });
});

describe("when Resend refuses", () => {
  it("the caller hears it, and neither the error nor the log has the code", async () => {
    status = 403;
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const e = await sendCode("email", "sara@example.com", "123456", "en", 10).then(() => null, (x: Error) => x);
    expect(e?.message).toBe("Resend refused the email (403)");
    sendEmailSoon(email({ code: "123456" }), "a code");
    await vi.waitFor(() => expect(log).toHaveBeenCalled());
    expect(JSON.stringify(log.mock.calls)).not.toMatch(/123456|sara@/);
  });

  it("a notice refused for a moment is tried again under one key, and one that may have gone is not sent twice", async () => {
    vi.useFakeTimers();
    try {
      const log = vi.spyOn(console, "error").mockImplementation(() => {});
      const tries: { key: string; answer: number }[] = [];
      const answers = (...list: number[]) => {
        tries.length = 0;
        vi.stubGlobal("fetch", async (_: string, o: { headers: Record<string, string> }) => {
          const answer = list[tries.length] ?? list[list.length - 1];
          tries.push({ key: o.headers["Idempotency-Key"], answer });
          if (!answer) throw new TypeError("fetch failed");
          return new Response("{}", { status: answer });
        });
      };
      const send = async () => {
        log.mockClear();
        sendEmailSoon(email(), "a notice");
        await vi.advanceTimersByTimeAsync(5 * 60_000);
        expect(new Set(tries.map((t) => t.key)).size).toBe(1);
        return { tries: tries.length, failed: log.mock.calls.length };
      };
      answers(429, 503, 200);
      expect(await send()).toEqual({ tries: 3, failed: 0 });
      const first = tries[0].key;
      /* no answer, and then Resend says the key was used: the first one went */
      answers(0, 409);
      expect(await send()).toEqual({ tries: 2, failed: 0 });
      expect(tries[0].key).not.toBe(first);
      /* an address Resend won't take: once, and logged */
      answers(422);
      expect(await send()).toEqual({ tries: 1, failed: 1 });
      /* it never answers: a few tries, then logged */
      answers(503);
      expect(await send()).toEqual({ tries: 4, failed: 1 });
    } finally {
      vi.useRealTimers();
    }
  });
});
