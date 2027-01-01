/* The chips over Diwan's two logs (logGroups.ts): every kind of line has its group, so a chip never leaves one out */
import { describe, expect, it } from "vitest";
import { MERCHANT_ACTIONS } from "@/server/merchantLog";
import { LOGGED_ACTIONS } from "./activityWords";
import { groupOf, MERCHANT_GROUPS, shownGroups, STAFF_GROUPS } from "./logGroups";
import { merchantActionWords } from "./merchantLogWords";

describe("the groups of the logs", () => {
  it("hold every kind of line", () => {
    expect(MERCHANT_ACTIONS.filter((a) => !groupOf(MERCHANT_GROUPS, a))).toEqual([]);
    expect(LOGGED_ACTIONS.filter((a) => !groupOf(STAFF_GROUPS, a))).toEqual([]);
    expect(MERCHANT_ACTIONS.filter((a) => merchantActionWords((en) => en, a).startsWith("Other action"))).toEqual([]);
  });
  it("put a line in the narrower group first", () => {
    expect(["signin", "signup", "store.pays", "store.name"].map((a) => groupOf(MERCHANT_GROUPS, a))).toEqual(["signin", "account", "paid", "store"]);
    expect(["staff.login_failed", "staff.add", "shop.payment_edit", "shop.note"].map((a) => groupOf(STAFF_GROUPS, a))).toEqual(["signin", "team", "payments", "stores"]);
  });
  it("are read from the address, unknown ones dropped", () => {
    expect(shownGroups("store,nope,account", MERCHANT_GROUPS)).toEqual(["account", "store"]);
    expect(shownGroups("all", MERCHANT_GROUPS)).toEqual([]);
  });
});
