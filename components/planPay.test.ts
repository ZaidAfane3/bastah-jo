import { describe, expect, it } from "vitest";
import { cleanPlanCliq, cleanReference, payMonths, payOutcome } from "./planPay";
import { PLANS_DEFAULT as S } from "./plans";

describe("one month of a plan, paid today", () => {
  const today = "2026-12-28";
  it("starts a first plan for a month", () => {
    expect(payOutcome(S, { plan: null, paidUntil: null, planDay: null }, "basic", today)).toEqual({ kind: "start", until: "2027-01-28", planDay: 28, credit: 0 });
  });
  it("adds a month to the same plan, from its last paid day or from today when that passed", () => {
    expect(payOutcome(S, { plan: "growth", paidUntil: "2027-01-05", planDay: 5 }, "growth", today)).toMatchObject({ kind: "renew", until: "2027-02-05" });
    expect(payOutcome(S, { plan: "growth", paidUntil: "2026-12-20", planDay: 20 }, "growth", today)).toMatchObject({ kind: "renew", until: "2027-01-28" });
  });
  it("a renewal sent in time and confirmed late goes on from the old last day: no free days, no lost ones", () => {
    const late = { plan: "growth", paidUntil: "2026-12-20", planDay: 20, sentInTime: true } as const;
    expect(payOutcome(S, late, "growth", today)).toEqual({ kind: "renew", until: "2027-01-20", planDay: 20, credit: 0 });
    /* confirmed the same day it ended, a day later or a week later: the same date */
    for (const d of ["2026-12-20", "2026-12-21", "2026-12-27"]) expect(payOutcome(S, late, "growth", d).until, d).toBe("2027-01-20");
    /* the 31st stays the 31st */
    expect(payOutcome(S, { ...late, paidUntil: "2027-02-28", planDay: 31 }, "growth", "2027-03-02")).toMatchObject({ until: "2027-03-31", planDay: 31 });
    expect(payMonths(S, late, "growth", 3, today)).toEqual({ until: "2027-03-20", planDay: 20, credit: 0 });
    /* another plan starts the day it is confirmed, as ever */
    expect(payOutcome(S, late, "pro", today)).toMatchObject({ kind: "change", until: "2027-01-28", credit: 0 });
    expect(payMonths(S, late, "pro", 2, today).until).toBe("2027-02-28");
    /* a plan not ended yet is not touched by it */
    expect(payOutcome(S, { ...late, paidUntil: "2027-01-05", planDay: 5 }, "growth", today).until).toBe("2027-02-05");
  });
  it("starts another plan today and keeps the worth of the days left, never the days themselves", () => {
    /* 20 days of Growth are worth 9 days of Pro */
    expect(payOutcome(S, { plan: "growth", paidUntil: "2027-01-17", planDay: 17 }, "pro", today)).toEqual({ kind: "change", until: "2027-02-06", planDay: null, credit: 9 });
    /* a year of Basic does not become a year of Pro */
    expect(payOutcome(S, { plan: "basic", paidUntil: "2027-12-28", planDay: 28 }, "pro", today).credit).toBe(91);
    /* down: the days left are worth more of the cheaper plan */
    expect(payOutcome(S, { plan: "pro", paidUntil: "2027-01-07", planDay: 7 }, "basic", today).credit).toBe(40);
    expect(payOutcome(S, { plan: "growth", paidUntil: "2026-12-01", planDay: 1 }, "pro", today)).toMatchObject({ until: "2027-01-28", credit: 0 });
    expect(payOutcome(S, { plan: "growth", paidUntil: null, planDay: null }, "pro", today)).toMatchObject({ until: "2027-01-28", credit: 0 });
  });
  it("several months at once: the first as one month gives it, the others on from there", () => {
    const growth = { plan: "growth", paidUntil: "2027-01-17", planDay: 17 } as const;
    expect(payMonths(S, growth, "pro", 1, today)).toEqual({ until: "2027-02-06", planDay: null, credit: 9 });
    expect(payMonths(S, growth, "pro", 3, today)).toEqual({ until: "2027-04-06", planDay: 6, credit: 9 });
    /* the 31st stays the 31st after a short month */
    expect(payMonths(S, { plan: "growth", paidUntil: "2027-01-31", planDay: 31 }, "growth", 2, today)).toEqual({ until: "2027-03-31", planDay: 31, credit: 0 });
    expect(payMonths(S, { plan: null, paidUntil: null, planDay: null }, "basic", 12, today)).toEqual({ until: "2027-12-28", planDay: 28, credit: 0 });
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
