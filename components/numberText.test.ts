/* Amounts and counts are written with formatters that are kept (arCount.ts): the same text, letter for letter, as a new one
   for each number gave */
import { describe, expect, it, vi } from "vitest";
import { arCount, countNum } from "./arCount";
import { moneyDecimals, moneyText, roundFils } from "./moneyText";

const fresh = (n: number, d?: number) => n.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d ?? 3 });
const freshMoney = (n: number, style = {}) => {
  const v = Number.isFinite(n) ? roundFils(n) : 0, d = moneyDecimals(v, style);
  return v.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
};
const ODD = [0, -0, NaN, Infinity, -Infinity, 0.0005, -0.0004, 0.5025, 1.005, 999.9995, 1e6, 1e15, 1e21, 1.7976931348623157e308, 5e-324, Number.MAX_SAFE_INTEGER, -1234567.891];
/* the same made-up numbers every time: of every size, both signs, whole and not */
let seed = 11;
const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
const some = Array.from({ length: 4000 }, () => { const n = (rnd() - 0.3) * 10 ** Math.floor(rnd() * 10); return rnd() < 0.3 ? Math.round(n) : rnd() < 0.6 ? Math.round(n * 1000) / 1000 : n; });

describe("a number as text", () => {
  it("is what a new formatter for each number wrote", () => {
    for (const n of [...ODD, ...some]) for (const d of [undefined, 0, 1, 2, 3]) expect(countNum(n, d)).toBe(fresh(n, d));
    for (const n of [...ODD, ...some]) for (const style of [{}, { fixed: true }, { fils: true }]) expect(moneyText(n, style)).toBe(freshMoney(n, style));
  }, 60_000);
  it("what is no number comes out as it did", () => {
    for (const v of ["1234.5", "", "abc", BigInt(12345)]) expect(countNum(v as never)).toBe(fresh(v as never));
    for (const v of [null, undefined]) expect(() => countNum(v as never)).toThrow(TypeError);
    for (const v of ["1234.5", null, undefined]) expect(moneyText(v as never)).toBe("0");
    expect(() => countNum(1, -1)).toThrow(RangeError);
  });
  it("makes no formatter of its own for each number", () => {
    const words = { one: "", two: "", few: "", many: "" };
    [undefined, 0, 1, 2, 3].forEach((d) => countNum(1, d));
    const made = vi.spyOn(Intl, "NumberFormat"), local = vi.spyOn(Number.prototype, "toLocaleString");
    for (let i = 0; i < 500; i++) { moneyText(i * 1.37); countNum(i); arCount(i, words); }
    expect(made).not.toHaveBeenCalled();
    expect(local).not.toHaveBeenCalled();
    vi.restoreAllMocks();
  });
});
