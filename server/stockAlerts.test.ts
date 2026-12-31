/* Only the products an order names are cleaned to tell whether its stock crossed a line (server/stockAlerts.ts). The answer
   must be the one of cleaning the whole list, as it was done before: compared here over many made-up stores and orders,
   with ids twice or odd, sizes, colours, products in the bin and broken saved data. */
import { describe, expect, it, vi } from "vitest";
import * as records from "@/components/records";
import { inBin, productId, takeStock } from "@/components/safeOrder";
import { stockCrossings, type StockAlert } from "./stockAlerts";

/* the way it was: every product of both lists cleaned */
function whole(before: readonly unknown[], after: readonly unknown[], ids: readonly unknown[]): StockAlert[] {
  const byId = (list: readonly unknown[]) => {
    const out = new Map<number, { name: string; left: number; lowAt: number }>();
    for (const raw of list) {
      if (!raw || typeof raw !== "object" || Array.isArray(raw)) continue;
      const p = records.cleanProduct(raw as Record<string, unknown>);
      if (!p || out.has(p.id) || p.unlimited || inBin(p) || p.alertsOff) continue;
      out.set(p.id, { name: p.name, left: p.quantity, lowAt: p.lowAt });
    }
    return out;
  };
  const was = byId(before);
  const now = byId(after);
  const seen = new Set<number>();
  const out: StockAlert[] = [];
  for (const raw of ids) {
    const id = productId(raw);
    if (id === null || seen.has(id)) continue;
    seen.add(id);
    const a = was.get(id);
    const b = now.get(id);
    if (!a || !b || b.left >= a.left) continue;
    if (b.left <= 0 && a.left > 0) out.push({ kind: "outOfStock", id, name: b.name, left: 0 });
    else if (b.left > 0 && b.left <= b.lowAt && a.left > b.lowAt) out.push({ kind: "lowStock", id, name: b.name, left: b.left });
  }
  return out;
}

/* the same numbers every run */
function dice(seed: number) {
  let s = seed;
  const next = () => ((s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff) / 0x7fffffff);
  return { below: (n: number) => Math.floor(next() * n), one: <T,>(l: readonly T[]): T => l[Math.min(l.length - 1, Math.floor(next() * l.length))] };
}

const IDS = [1, 2, 3, 4, 5, 6, 7, 8, "3", " 4 ", 0, -0, -2, 1.5, NaN, null, undefined, "x", 2 ** 53, true, [1], { id: 1 }];

function product(d: ReturnType<typeof dice>): unknown {
  if (d.below(14) === 0) return d.one([null, 7, "text", [], [{ id: 1 }], {}]);
  const n = () => d.one([0, 1, 2, 3, 5, 6, 7, 12, 40, -1, 2.5, "4", null, undefined, 9999]);
  const sizes = Array.from({ length: d.below(4) }, () => d.one<unknown>([{ name: d.one(["S", "M", "m ", "42"]), quantity: n() }, null, "M"]));
  const colours = Array.from({ length: d.below(3) }, (_, i) => d.one<unknown>([{ id: `c${i}`, ar: "أحمر", en: "Red", hex: "#ff0000", quantity: n(), ...(d.below(2) ? { sizes: { S: n(), M: n() } } : {}) }, 5]));
  return {
    id: d.below(3) ? 1 + d.below(8) : d.one(IDS),
    name: d.one(["Oud", " <b>عود</b>  ", "", 5, null]),
    price: d.one([10, "x", null]),
    quantity: n(),
    kind: d.one(["standard", "clothing", "shoes", "digital", "nope", undefined]),
    ...(d.below(2) ? { sizes } : {}),
    ...(d.below(3) === 0 ? { colours } : {}),
    ...(d.below(3) ? { lowAt: d.one([0, 1, 3, 5, "2", -1, null]) } : {}),
    ...(d.below(6) === 0 ? { unlimited: d.one([true, false, "yes"]) } : {}),
    ...(d.below(6) === 0 ? { deletedAt: d.one([0, "", null, 1_760_000_000_000, "soon"]) } : {}),
    ...(d.below(6) === 0 ? { alertsOff: d.one([true, false, 1]) } : {}),
  };
}

describe("stock notices", () => {
  it("are the same as when every product was cleaned", () => {
    let told = 0;
    for (let seed = 1; seed <= 9000; seed++) {
      const d = dice(seed * 7919);
      const before = Array.from({ length: d.below(9) }, () => product(d));
      const lines = Array.from({ length: d.below(5) }, () => ({ id: d.below(3) ? 1 + d.below(8) : d.one(IDS), qty: d.one([1, 2, 3, 6, 50]), size: d.one(["S", "M", "42", undefined]), colour: d.one([undefined, { id: "c0" }]) }) as { id: unknown; qty: number; size?: string });
      /* what the order left, or (nearly never) a list that is not it at all */
      const after = d.below(10) ? takeStock(before, lines) : Array.from({ length: d.below(9) }, () => product(d));
      const ids = lines.map((l) => l.id);
      const right = whole(before, after, ids);
      told += right.length;
      expect(stockCrossings(before, after, ids), `seed ${seed}`).toEqual(right);
    }
    expect(told).toBeGreaterThan(1000);
  });

  it("clean only the products the order names", () => {
    const list = Array.from({ length: 500 }, (_, i) => ({ id: i + 1, name: `P${i}`, price: 5, quantity: 6, lowAt: 5 }));
    const clean = vi.spyOn(records, "cleanProduct");
    expect(stockCrossings(list, takeStock(list, [{ id: 7, qty: 1 }, { id: 9, qty: 6 }]), [7, 9, 7])).toEqual([
      { kind: "lowStock", id: 7, name: "P6", left: 5 },
      { kind: "outOfStock", id: 9, name: "P8", left: 0 },
    ]);
    expect(clean.mock.calls.length).toBeLessThanOrEqual(4);
    clean.mockRestore();
  });
});
