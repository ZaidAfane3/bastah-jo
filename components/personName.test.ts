/* A person's name is always written "Sara Ahmad", however it was typed (owner, 1 Jan 2027): the helper, and each place
   the server takes a name or an email says one. Stores, products and companies are never changed. */
import { describe, expect, it } from "vitest";
import { contactMessageEmail, firstName, returnRequestedEmail, siteContactEmail, staffChangeEmail } from "@/server/emailWords";
import { readSiteMessage } from "@/server/siteContact";
import { bellParams } from "@/server/storeContact";
import { nameKeys, nameSearchKeys } from "@/server/crypto";
import { cleanStaff } from "./diwan/staffRules";
import { personName } from "./safe";
import { cleanProfile, cleanSetup, profileChanges, profileFollows } from "./safeAccount";
import { checkCheckout } from "./safeOrder";

describe("the helper", () => {
  it.each([
    ["sara AHMAD", "Sara Ahmad"],
    ["SARA ahmad", "Sara Ahmad"],
    ["Sara Ahmad", "Sara Ahmad"],
    ["sara", "Sara"],
    ["", ""],
    /* hyphens, and an apostrophe after one letter */
    ["al-masri", "Al-Masri"],
    ["AL-MASRI", "Al-Masri"],
    ["o'neil", "O'Neil"],
    ["O’NEIL", "O’Neil"],
    ["d`angelo", "D`Angelo"],
    /* the sound inside an Arabic name written in English is not a new word */
    ["ala'a RA’ED", "Ala'a Ra’ed"],
    ["a'isha", "A'isha"],
    /* a title and initials */
    ["dr. j.r. SMITH", "Dr. J.R. Smith"],
    ["M.A. ali", "M.A. Ali"],
    /* digits are letters to many here, and stay; an emoji stays */
    ["mo2men 7ASAN", "Mo2men 7asan"],
    ["🌸sara 👨‍👩‍👧 ALI🌸", "🌸Sara 👨‍👩‍👧 Ali🌸"],
    /* no capitals in these */
    ["سارة أحمد", "سارة أحمد"],
    ["مُحمّد الـمصري", "مُحمّد الـمصري"],
    ["王小明 ნინო שרה", "王小明 ნინო שרה"],
    ["سارة AHMAD", "سارة Ahmad"],
    /* accents, whole or as a letter and its mark; other alphabets */
    ["élodie ÉTIENNE", "Élodie Étienne"],
    ["e\u0301lodie JOSE\u0301", "E\u0301lodie Jose\u0301"],
    ["ÑUÑO öZGÜR", "Ñuño Özgür"],
    ["анна ПЕТРОВА", "Анна Петрова"],
    ["ΝΙΚΟΣ", "Νικος"],
    ["ßeta STRAßE", "ßeta Straße"],
    /* the same on every computer, whatever its language */
    ["istanbul IŞIK", "Istanbul Işik"],
    ["İPEK", "İpek"],
    /* spaces stay as they came, an email address too */
    ["  sara   ali ", "  Sara   Ali "],
    ["sara@Example.test ALI (ali@x.test)", "sara@Example.test Ali (ali@x.test)"],
  ])("%j is %j", (typed, written) => {
    expect(personName(typed)).toBe(written);
    expect(personName(written)).toBe(written);
  });
});

describe("where the server takes a name", () => {
  it("the website's Contact us form", () => {
    expect(readSiteMessage({ name: " sara  AHMAD ", email: "Sara@Example.test", message: "HELLO from sara", took: 9000 })).toEqual({ message: { name: "Sara Ahmad", email: "sara@example.test", message: "HELLO from sara", lang: "ar" } });
  });
  it("a member of Diwan's team", () => expect(cleanStaff({ name: "sara al-masri", email: "s@example.test" })?.name).toBe("Sara Al-Masri"));
  it("the checkout", () => {
    const r = checkCheckout({ name: "sara AHMAD", phone: "0791234567", email: "s@example.test", fulfil: "pickup", pay: "cash", note: "for SARA" }, { pickup: true });
    expect(r).toMatchObject({ ok: true, value: { customer: "Sara Ahmad", note: "for SARA" } });
  });
  it("never a store's name or a delivery company's", () => {
    const s = cleanSetup({ name: "IKEA amman", shipping: { mode: "own", kind: 0, name: "aramex JO", phone: "", city: "", address: "" } });
    expect([s?.name, s?.shipping?.name]).toEqual(["IKEA amman", "aramex JO"]);
  });
});

it("the settings page has nothing unsaved after saving a name typed in small letters", () => {
  const was = cleanProfile({ name: "Omar", email: "o@example.test", phone: "", city: "" });
  const typed = { ...was, name: "sara" };
  expect(profileChanges(typed, was, cleanProfile(typed))).toEqual({ name: "Sara" });
  /* the server's answer, put in the form */
  const kept = cleanProfile({ ...was, name: "Sara" });
  expect(profileFollows(typed, typed, kept)).toEqual(kept);
  /* a name saved before: the form and what it is compared with read the same */
  expect(cleanProfile({ ...was, name: "sara AHMAD" }).name).toBe("Sara Ahmad");
});

it("staff find an owner by what was typed or by what was saved", () => {
  for (const typed of ["sara AL-MASRI", "ALİYE işik", "o'NEIL"]) for (const k of [...nameSearchKeys(typed), ...nameSearchKeys(personName(typed))]) expect(nameKeys(personName(typed))).toContain(k);
});

describe("a name saved before, in an email or a notice", () => {
  const values = (e: { details?: { value: string }[] }) => e.details?.map((d) => d.value);
  it.each(["en", "ar"] as const)("%s", (lang) => {
    expect(values(siteContactEmail(lang, { name: "sara AHMAD", email: "s@example.test", message: "i am SARA" }))).toEqual(["Sara Ahmad", "s@example.test", "i am SARA"]);
    expect(values(contactMessageEmail(lang, { name: "SARA ahmad", message: "i am SARA" }))).toEqual(["Sara Ahmad", "i am SARA"]);
    expect(returnRequestedEmail(lang, { number: 7, name: "SARA", count: 1 }).text).toMatch(/Sara\b/);
    const e = staffChangeEmail(lang, { change: "added", target: "sara AHMAD (sara@example.test)", by: "OMAR", at: new Date() });
    expect(e.text).toContain("Sara Ahmad (sara@example.test)");
    expect(e.details?.[0].value).toContain("Omar");
  });
  it("the greeting", () => expect([firstName("sara AHMAD"), firstName("سارة أحمد"), firstName("evil.example hi")]).toEqual(["Sara", "سارة", ""]));
  it("the bell: a person's name, never a product's or a document's", () => {
    for (const kind of ["contactMessage", "orderPlaced", "returnRequested"]) expect(bellParams(kind, { name: "sara AHMAD" })).toMatchObject({ name: "Sara Ahmad" });
    for (const kind of ["lowStock", "documentStatus"]) expect(bellParams(kind, { name: "oud OIL" })).toEqual({ name: "oud OIL" });
  });
});
