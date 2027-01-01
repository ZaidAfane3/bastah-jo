/* Codes by WhatsApp on the merchant's pages: nothing of it while it is off, and its words in both languages when on */
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";

const lang = vi.hoisted(() => ({ now: "en" as "en" | "ar" }));
vi.mock("./Prefs", () => ({ usePrefs: () => ({ lang: lang.now }), LangSwitch: () => null }));
const { ForgotPassword } = await import("./ForgotPassword");
const { PhoneCheckCard } = await import("./PhoneCheckCard");

const forgot = (whatsapp?: boolean) => renderToStaticMarkup(<ForgotPassword initial="" whatsapp={whatsapp} onBack={() => {}} onDone={() => {}} />);

it("forgotten password: where to send the code is asked only while WhatsApp codes are on, email first", () => {
  for (const [l, ask, email, app] of [["en", "Where should we send the code?", "Email", "WhatsApp"], ["ar", "أين نرسل الرمز؟", "البريد الإلكتروني", "واتساب"]] as const) {
    lang.now = l;
    for (const off of [forgot(), forgot(false)]) {
      expect(off).not.toContain(ask);
      expect(off).not.toContain(app);
      expect(off).not.toContain('type="radio"');
    }
    const on = forgot(true);
    for (const has of [ask, email, app]) expect(on).toContain(has);
    expect(on).toMatch(/<input(?=[^>]*value="email")(?=[^>]*checked)[^>]*>/);
    expect(on).not.toMatch(/<input(?=[^>]*value="whatsapp")(?=[^>]*checked)[^>]*>/);
  }
});

it("settings: an unconfirmed number has a button for its code, a confirmed one has none", () => {
  for (const [l, no, yes] of [["en", "Not confirmed", "Confirmed"], ["ar", "غير مؤكّد", "مؤكّد"]] as const) {
    lang.now = l;
    const draw = (checked: boolean) => renderToStaticMarkup(<PhoneCheckCard phone="+962791234567" checked={checked} onChecked={() => {}} className="" />);
    expect(draw(false)).toContain(`>${no}<`);
    expect(draw(false)).toContain("<button");
    expect(draw(true)).toContain(`>${yes}<`);
    expect(draw(true)).not.toContain("<button");
    expect(draw(true)).toContain("+962 791234567");
  }
});
