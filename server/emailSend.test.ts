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

describe("what an email says about replies", () => {
  it.each(["ar", "en"] as const)("no longer says they aren't read (%s)", async (lang) => {
    await sendEmail(email({ lang }));
    const sent = JSON.stringify(calls[0].body);
    expect(sent).not.toMatch(/aren't read|لا يُستقبل الرد/);
    expect(sent).toMatch(lang === "ar" ? /يصل ردّك إلى فريق بسطة/ : /Replies go to Bastah's team/);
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
});
