/* The waitlist form's values as the server reads them (server/waitlist.ts readWaitlistEntry) */
import { describe, expect, it } from "vitest";
import { CONTACT_HUMAN_MS } from "@/components/limits";
import { SETTING_DEFAULTS, PUBLIC_KEYS } from "@/components/diwan/platformSettings";
import { readWaitlistEntry } from "./waitlist";

const good = { name: "Sara Ahmad", email: "Sara@Example.com", phone: "", sells: "Perfumes and oud", lang: "en", website: "", took: CONTACT_HUMAN_MS + 10 };

describe("the waitlist", () => {
  it("is on until the launch, and the sign-up page may read it", () => {
    expect(SETTING_DEFAULTS.waitlist).toEqual({ on: true });
    expect(PUBLIC_KEYS).toContain("waitlist");
  });
  it("keeps a name, the email in small letters, a Jordanian mobile if given, what they sell and the language", () => {
    expect(readWaitlistEntry(good)).toEqual({ entry: { name: "Sara Ahmad", email: "sara@example.com", phone: "", sells: "Perfumes and oud", lang: "en" } });
    expect(readWaitlistEntry({ ...good, phone: "0791234567" })).toMatchObject({ entry: { phone: "+962791234567" } });
  });
  it("names every box to correct: no name, no email or a wrong one, a mobile that isn't Jordanian, nothing sold", () => {
    expect(readWaitlistEntry({ ...good, name: " ", email: "nope", phone: "12", sells: "" })).toEqual({ bad: ["name", "email", "phone", "sells"] });
  });
  it("takes a script for one: the hidden box filled, or sent faster than a person types", () => {
    expect(readWaitlistEntry({ ...good, website: "x" })).toBe("trap");
    expect(readWaitlistEntry({ ...good, took: 100 })).toBe("trap");
  });
});
