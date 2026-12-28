import { NextResponse } from "next/server";
import { answer } from "@/server/auth";
import { merchantRoute } from "@/server/tickets";
import { planHas, planOf, planRefusal, reportsStart } from "@/server/plans";
import { pause } from "@/server/pause";
import { monthSource } from "@/server/periodSource";
import type { Want } from "@/server/closedMonthRows";
import { monthsOfPeriod, periodFigures, periodFile, wholeMonths, withoutProfit, type PageFigures } from "@/components/closedMonths";
import { cleanPeriod } from "@/components/storeNumbers";
import { REPORT_TYPES, withoutProfitColumns } from "@/components/reportColumns";
import { langOr } from "@/components/langs";

export const dynamic = "force-dynamic";

/* A month, quarter or year of the signed-in merchant's reports (closed months, owner 20 Dec 2026): each month that has
   ended is read as it was saved when it closed (server/closedMonths.ts: closed the first time it is needed), the open
   month worked out now from the server's data, and the months added up (components/closedMonths.ts).
     GET /api/closed-months?period=<json>&part=figures          the Reports page's figures and the period before's:
                                                               { figures, prev, months }
     GET /api/closed-months?period=<json>&part=file&section=<0-7>&lang=<ar|en>
                                                               one report file with every column his plan has: { file, months }
   `period`: {"kind":"month","year":2026,"month":11}, {"kind":"quarter",…,"quarter":4} or {"kind":"year",…};
   `months`: each month and when it closed (null: not closed: the open month, or one whose data could not be read
   whole or that has not settled yet, served live from its own input; `before`: before the store was made). A period
   that has not begun answers 400; 403 "plan": older than his plan's reports go, or a file on a plan without them. `cutBefore`: not every store order could be read (components/orderCut.ts cutNote). Only the
   signed-in account's own store. */
export const GET = merchantRoute(async (req, me) => {
  const sp = req.nextUrl.searchParams;
  let raw: unknown;
  try {
    raw = JSON.parse(sp.get("period") ?? "");
  } catch {
    raw = null;
  }
  const period = cleanPeriod(raw);
  const now = Date.now();
  /* a month, quarter or year that has begun (a future one has no month to show) */
  if (!period || !wholeMonths(period) || !monthsOfPeriod(period, now).length) return answer({ result: "invalid" }, 400);
  const id = String(me.id);
  /* his plan (server/plans.ts): how far back his reports go, whether they show the profit, and the files */
  const plan = await planOf(id);
  const oldest = reportsStart(plan);
  if (oldest && [...monthsOfPeriod(period, now)].sort()[0] < oldest) return answer(planRefusal(plan, "reportHistory"), 403);
  const part = sp.get("part");
  const section = Number(sp.get("section"));
  const lang = langOr(sp.get("lang"));
  /* only what is asked for is read of a saved month (server/closedMonthRows.ts) */
  const want: Want = part === "file" ? { section, lang } : "figures";
  const src = await monthSource(id, now, want);
  if (part === "figures") {
    const got = await periodFigures(period, now, src);
    /* never the customers one by one: no page reads them, and a big store has thousands */
    const page = (f: PageFigures) => ({ ...(planHas(plan, "reportProfit") ? f : withoutProfit(f)), people: [] });
    return answer({ result: "ok", ...got, figures: page(got.figures), prev: page(got.prev) });
  }
  if (part === "file") {
    if (!planHas(plan, "reportFiles")) return answer(planRefusal(plan, "reportFiles"), 403);
    if (!Number.isInteger(section) || section < 0 || section >= REPORT_TYPES) return answer({ result: "invalid" }, 400);
    const got = await periodFile(period, section, lang, now, src);
    /* without «التكاليف والربح» in his plan, the file has none of those columns (components/reportColumns.ts) */
    return fileAnswer(planHas(plan, "reportProfit") ? got : { ...got, file: withoutProfitColumns(got.file) });
  }
  return answer({ result: "invalid" }, 400);
});

/* { result, …, file }, its rows written a few at a time: a year of a big store's orders is several megabytes, and writing
   it in one go keeps every other request waiting (server/pause.ts) */
function fileAnswer({ file: { cells, ...file }, ...rest }: Awaited<ReturnType<typeof periodFile>>): NextResponse {
  const text = new TextEncoder();
  const ROWS = 500;
  let at = 0;
  const body = new ReadableStream<Uint8Array>({
    start: (c) => c.enqueue(text.encode(`${JSON.stringify({ result: "ok", ...rest }).slice(0, -1)},"file":${JSON.stringify(file).slice(0, -1)},"cells":[`)),
    pull: async (c) => {
      await pause();
      const rows = cells.slice(at, at + ROWS);
      if (rows.length) c.enqueue(text.encode(`${at ? "," : ""}${JSON.stringify(rows).slice(1, -1)}`));
      at += ROWS;
      if (at < cells.length) return;
      c.enqueue(text.encode("]}}"));
      c.close();
    },
  });
  return new NextResponse(body, { headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
}
