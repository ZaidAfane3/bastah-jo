/* The Wallet asks the database only for the orders with one of their moments in the period (server/wallet.ts
   periodOrderIds). That is right only while the day an order counts on is always one of those moments, so it is checked
   here against the real rules, over many made-up histories: a rule that one day counts an order on another moment fails
   this, before an order can go missing from the Wallet. No database (server/walletPeriod.pg.test.ts checks the SQL). */
import { expect, it } from "vitest";
import type { WalletPay } from "@/components/bastahCard";
import { markedAt, monthSpan, type MarkBook } from "@/components/closedMonths";
import { walletSaleAt } from "./wallet";

const DAY = 86_400_000;
const FIRST = Date.parse("2026-01-01T00:00:00+03:00");
const MONTHS = ["2026-01", "2026-02", "2026-03", "2026-04", "2026-05"];
const STATUSES = ["pending", "processing", "shipping", "delivered", "cancelled", "refunded"];

it("an order counts only on the day it was placed, delivered or changed, or on the closing that moved a change on", () => {
  let s = 20_261_231;
  const below = (n: number) => (s = (s * 48271) % 2147483647) % n;
  /* up to `n` days, to the millisecond (in two throws: one gives at most 2^31, 24 days of milliseconds) */
  const days = (n: number) => below(n) * DAY + below(DAY);
  const pick = <T>(list: readonly T[]): T => list[below(list.length)];
  const seen = { never: 0, placed: 0, delivered: 0, changed: 0, moved: 0 };
  for (let n = 0; n < 60_000; n++) {
    /* the months closed at any time after they ended, with any mark */
    const book: MarkBook = MONTHS.filter(() => below(4)).map((month) => ({ month, closedAt: monthSpan(month).to + days(80) - DAY, marks: { h: below(100), r: 0, u: [] } }));
    const placed = FIRST + days(150);
    let at = placed;
    const rows = Array.from({ length: below(7) }, () => {
      const field = below(3) ? ("status" as const) : ("payment" as const);
      const value = () => (field === "status" ? pick(STATUSES) : pick(["test", "unpaid", "paid"]));
      at += below(3) ? days(40) : 0;
      return { id: below(110), field, from: below(5) ? value() : null, to: value(), own: at };
    });
    const delivered = below(3) ? placed + days(60) : null;
    const saleAt = walletSaleAt({
      id: "1", number: 1, status: pick(STATUSES), pay: pick<WalletPay>(["cash", "cliq", "card"]), payment: pick(["test", "unpaid", "paid"]), total: 1, placed, delivered,
      history: rows.map((r) => ({ field: r.field, from: r.from, to: r.to, at: markedAt(book, "h", r.id, r.own) })),
    });
    /* what periodOrderIds asks for, moment by moment */
    const closings = (r: (typeof rows)[number]) =>
      book.flatMap((b) => {
        const moved = Math.max(b.closedAt, monthSpan(b.month).to);
        return r.id > b.marks.h && r.own < moved ? [moved] : [];
      });
    if (saleAt === null) seen.never++;
    else if (saleAt === placed) seen.placed++;
    else if (rows.some((r) => r.own === saleAt)) seen.changed++;
    else if (rows.some((r) => closings(r).includes(saleAt))) seen.moved++;
    else if (!rows.length && saleAt === delivered) seen.delivered++;
    else expect.fail(`order ${n} counts on ${new Date(saleAt).toISOString()}, which is none of its moments: ${JSON.stringify({ placed, delivered, rows, book })}`);
  }
  /* each kind really came up */
  for (const count of Object.values(seen)) expect(count).toBeGreaterThan(500);
});
