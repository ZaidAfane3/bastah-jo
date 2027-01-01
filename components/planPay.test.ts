import { describe, expect, it } from "vitest";
import { cleanPlanCliq, cleanReference, payOutcome } from "./planPay";
import { nextPlanOf } from "./plans";

describe("one month of a plan, paid today", () => {
  const today = "2026-12-28";
  it("starts a first plan for a month", () => {
    expect(payOutcome({ plan: null, paidUntil: null, planDay: null }, "basic", today)).toEqual({ kind: "start", until: "2027-01-28", planDay: 28, starts: null });
  });
  it("adds a month to the same plan, from its last paid day or from today when that passed", () => {
    expect(payOutcome({ plan: "growth", paidUntil: "2027-01-05", planDay: 5 }, "growth", today)).toMatchObject({ kind: "renew", until: "2027-02-05" });
    expect(payOutcome({ plan: "growth", paidUntil: "2026-12-20", planDay: 20 }, "growth", today)).toMatchObject({ kind: "renew", until: "2027-01-28" });
  });
  it("a renewal sent in time and confirmed late goes on from the old last day: no free days, no lost ones", () => {
    const late = { plan: "growth", paidUntil: "2026-12-20", planDay: 20, sentInTime: true } as const;
    expect(payOutcome(late, "growth", today)).toEqual({ kind: "renew", until: "2027-01-20", planDay: 20, starts: null });
    /* confirmed the same day it ended, a day later or a week later: the same date */
    for (const d of ["2026-12-20", "2026-12-21", "2026-12-27"]) expect(payOutcome(late, "growth", d).until, d).toBe("2027-01-20");
    /* the 31st stays the 31st */
    expect(payOutcome({ ...late, paidUntil: "2027-02-28", planDay: 31 }, "growth", "2027-03-02")).toMatchObject({ until: "2027-03-31", planDay: 31 });
    expect(payOutcome(late, "growth", today, 3)).toMatchObject({ until: "2027-03-20", planDay: 20 });
    /* another plan starts the day it is confirmed: the one before it ended */
    expect(payOutcome(late, "pro", today)).toMatchObject({ kind: "change", until: "2027-01-28", starts: null });
    expect(payOutcome(late, "pro", today, 2).until).toBe("2027-02-28");
    /* a plan not ended yet is not touched by it */
    expect(payOutcome({ ...late, paidUntil: "2027-01-05", planDay: 5 }, "growth", today).until).toBe("2027-02-05");
  });
  it("another plan, bigger or smaller, starts the day after the last paid day of the one he is on: no day is turned into another plan's", () => {
    for (const [now, to] of [["growth", "pro"], ["pro", "basic"]] as const)
      expect(payOutcome({ plan: now, paidUntil: "2027-01-17", planDay: 17 }, to, today)).toEqual({ kind: "change", until: "2027-02-17", planDay: 17, starts: "2027-01-18" });
    /* a year of Start is a year of Start, and free days on Growth are days on Growth */
    expect(payOutcome({ plan: "basic", paidUntil: "2027-12-28", planDay: 28 }, "pro", today)).toMatchObject({ until: "2028-01-28", starts: "2027-12-29" });
    /* today is the last day: tomorrow */
    expect(payOutcome({ plan: "growth", paidUntil: today, planDay: 28 }, "pro", today)).toMatchObject({ until: "2027-01-28", starts: "2026-12-29" });
    /* the old one ended, or has no last day: it starts today */
    for (const paidUntil of ["2026-12-01", null]) expect(payOutcome({ plan: "growth", paidUntil, planDay: 1 }, "pro", today)).toEqual({ kind: "change", until: "2027-01-28", planDay: 28, starts: null });
  });
  it("the plan that waits moves with the last day of the one before it", () => {
    const next = { plan: "basic", months: 2 } as const;
    expect(nextPlanOf({ paidUntil: "2027-01-31", planDay: 31, next })).toEqual({ plan: "basic", from: "2027-02-01", until: "2027-03-31" });
    expect(nextPlanOf({ paidUntil: "2027-02-05", planDay: 5, next })).toEqual({ plan: "basic", from: "2027-02-06", until: "2027-04-05" });
    expect(nextPlanOf({ paidUntil: "2027-02-05", planDay: 5, next: null })).toBeNull();
  });
  it("several months at once", () => {
    const growth = { plan: "growth", paidUntil: "2027-01-17", planDay: 17 } as const;
    expect(payOutcome(growth, "pro", today, 3)).toMatchObject({ until: "2027-04-17", planDay: 17, starts: "2027-01-18" });
    /* the 31st stays the 31st after a short month */
    expect(payOutcome({ plan: "growth", paidUntil: "2027-01-31", planDay: 31 }, "growth", today, 2)).toMatchObject({ until: "2027-03-31", planDay: 31 });
    expect(payOutcome({ plan: null, paidUntil: null, planDay: null }, "basic", today, 12)).toMatchObject({ until: "2027-12-28", planDay: 28 });
  });
});

describe("what is typed", () => {
  it("takes a CliQ name with its holder, or neither", () => {
    expect(cleanPlanCliq({ cliq: " BASTAH.JO ", name: " Bastah  Co " })).toEqual({ cliq: "BASTAH.JO", name: "Bastah Co" });
    expect(cleanPlanCliq({ cliq: "", name: "" })).toEqual({ cliq: "", name: "" });
    for (const bad of [{ cliq: "BASTAH", name: "" }, { cliq: "", name: "x" }, { cliq: "a b", name: "x" }, { cliq: "<b>", name: "x" }, { cliq: "a".repeat(41), name: "x" }, null, "x"]) expect(cleanPlanCliq(bad), JSON.stringify(bad)).toBeNull();
  });
  it("takes a transfer's number whole or not at all", () => {
    expect(cleanReference(" 1234567 ")).toBe("1234567");
    for (const bad of ["", "12", "1".repeat(41), 5, null]) expect(cleanReference(bad), String(bad)).toBeNull();
  });
});
