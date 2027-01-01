import { monthsOfPeriod, monthOf, periodFigures, bestSellers, type MonthSource, type PageFigures } from "@/components/closedMonths";
import { searchMatches } from "@/components/foldText";
import { dayNumberOfKey, dayNumberStart, jordanDayKey, storeToday } from "@/components/jordanTime";
import { partsOf } from "@/components/orderFacts";
import { STATUS_KEYS, type StatusKey } from "@/components/orderKeys";
import { feeIsOpen } from "@/components/feeOpen";
import { noticeWay } from "@/components/orderNoticeRules";
import { payWord } from "@/components/orderWords";
import type { Order, OrderItem, Product } from "@/components/records";
import { colourStock, inBin, inLang, isUnlimited, KNOWN_CITIES, productColours } from "@/components/safeOrder";
import { storeAddress } from "@/components/siteAddress";
import { savedCategories } from "@/components/store/categories";
import { categorySearchNames } from "@/components/storefront/categories";
import { mapSteps } from "@/components/steps";
import { handFactsOf, localRows, serverRows, type StoreOrderRow } from "@/components/storeOrderRows";
import { STORE_ORDERS_CAP } from "@/components/orderCut";
import { backEntries, cleanPeriod, fromFils, isPaid, toFils, type Period } from "@/components/storeNumbers";
import { ownOrdersIn, productsIn } from "../closedMonths";
import { db } from "../db";
import { monthSource } from "../periodSource";
import { paced, pause } from "../pause";
import { ordersPaused, planEnded, planOf, reportsStart } from "../plans";
import { orderFactsFor } from "../reportData";
import { readSetting } from "../settings";
import { savedValue } from "../store/values";
import { lastStoreOrders, plainStoreOrders, sumStoreOrders } from "../storeOrders";
import type { Q } from "../wallet";

/* What an app the merchant connected can ask of his store (app/api/mcp): five questions, each only read. The numbers come
   from the same functions as his Orders, Products and Reports pages, so they always agree.
   EVERY ANSWER IS BUILT FIELD BY FIELD, never by copying a saved order or product: a customer's name, mobile, email,
   address and notes, and the merchant's costs, are never in one (tools.test.ts). */

type Json = Record<string, unknown>;
type Tool = { name: string; title: string; description: string; inputSchema: Json; run: (accountId: string, args: Json) => Promise<Json> };

/** Something the app asked wrongly, told to it in words so it can ask again */
export class AskAgain extends Error {}

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const PAGE = 50;

/* ---------- reading what was asked ---------- */

const textArg = (a: Json, k: string): string => {
  const v = a[k];
  if (v === undefined || v === null) return "";
  if (typeof v !== "string") throw new AskAgain(`"${k}" must be text.`);
  return v.trim().slice(0, 100);
};
const oneOfArg = <T extends string>(a: Json, k: string, list: readonly T[]): T | null => {
  const v = textArg(a, k);
  if (!v) return null;
  if (!list.includes(v as T)) throw new AskAgain(`"${k}" must be one of: ${list.join(", ")}.`);
  return v as T;
};
const dayArg = (a: Json, k: string): string => {
  const v = textArg(a, k);
  if (v && (!DAY.test(v) || Number.isNaN(Date.parse(v)) || new Date(v).toISOString().slice(0, 10) !== v)) throw new AskAgain(`"${k}" must be a day like 2026-12-31.`);
  return v;
};
const numberArg = (a: Json, k: string, from: number, to: number, usual: number): number => {
  const v = a[k];
  if (v === undefined || v === null) return usual;
  if (typeof v !== "number" || !Number.isInteger(v) || v < from || v > to) throw new AskAgain(`"${k}" must be a whole number from ${from} to ${to}.`);
  return v;
};

/** "2026-12", "2026-Q4" or "2026"; nothing: this month */
export function periodArg(v: string, now: number): Period {
  const cur = monthOf(now);
  const m = /^(\d{4})(?:-(?:Q([1-4])|(\d{2})))?$/.exec(v || cur);
  const year = Number(m?.[1]);
  const p = m && cleanPeriod(m[2] ? { kind: "quarter", year, quarter: Number(m[2]) } : m[3] ? { kind: "month", year, month: Number(m[3]) } : { kind: "year", year });
  if (!p || !monthsOfPeriod(p, now).length) throw new AskAgain(`"period" must be a month like ${cur}, a quarter like ${cur.slice(0, 4)}-Q1 or a year like ${cur.slice(0, 4)}, and not in the future.`);
  return p;
}

/* ---------- what an answer holds ---------- */

type Placed = Order & { placed?: number; payment?: string; feeOpen?: boolean };
const placedAt = (o: Placed) => o.placed ?? o.created;

/* the money given back on an order, delivery included: its returns, and all of a refunded one that had been paid
   (one refunded before it was a sale gave nothing back) */
const givenBack = (o: Placed): number =>
  fromFils(o.status === "refunded" ? backEntries(o).reduce((n, b) => n + b.k * b.total, 0) : partsOf(o).reduce((n, p) => n + toFils(p.amount), 0));

/* the cities by both their names: the known ones, then those Diwan added for Bastah Ship */
type Cities = { en: string[]; ar: string[] };
async function cityList(): Promise<Cities> {
  const added = (await readSetting("dukkan_ship")).cities.filter((c) => !KNOWN_CITIES.en.includes(c.en));
  return { en: [...KNOWN_CITIES.en, ...added.map((c) => c.en)], ar: [...KNOWN_CITIES.ar, ...added.map((c) => c.ar)] };
}

/** One order as an app sees it */
export function orderOut(o: Placed, cities: Cities = KNOWN_CITIES): Json {
  const cameBack = (line: number) => partsOf(o).flatMap((p) => p.lines).reduce((n, x) => n + (x.i === line ? x.q : 0), 0);
  const back = givenBack(o);
  /* how it reaches him, as the Orders page says it ("none": only codes or services) */
  const way = noticeWay(o);
  return {
    number: o.id,
    day: jordanDayKey(placedAt(o)),
    status: o.status,
    /* (that it was, never his reason: free text) */
    ...(o.deletedWhy ? { deleted: true } : {}),
    from: o.channel === 1 ? "online store" : "added by the merchant",
    products: (o.items ?? []).map((i, at) => ({ name: i.name, quantity: i.qty, ...(cameBack(at) ? { returned: cameBack(at) } : {}), price: i.price, ...(i.size ? { size: i.size } : {}), ...(i.colour ? { colour: i.colour.en || i.colour.ar } : {}) })),
    ...(o.discount ? { discount: o.discount } : {}),
    ...(feeIsOpen({ feeOpen: o.feeOpen, delivery: o.delivery, ships: way === "delivery" })
      ? { delivery_fee: "not set yet: the store agrees it with the customer, and it is not in the total" }
      : o.delivery || (o.channel === 1 && way === "delivery") ? { delivery_fee: o.delivery ?? 0 } : {}),
    total: o.total,
    ...(back > 0 ? { refunded_amount: back } : {}),
    ...(o.pay ? { payment_method: payWord(o.pay, way, "en") } : {}),
    ...(o.channel === 1 ? { paid: isPaid(o.pay, o.status, o.payment) } : {}),
    ...(way === "none" ? { receiving: "nothing to deliver" } : o.fulfil ? { receiving: o.fulfil } : {}),
    ...(way === "delivery" && o.city ? { city: inLang(o.city, cities, "en") } : {}),
  };
}

type StockWord = "in" | "low" | "out";
const stockWord = (p: Product): StockWord => (isUnlimited(p) ? "in" : p.quantity <= 0 ? "out" : p.quantity <= p.lowAt ? "low" : "in");
/** One product as an app sees it (never what it cost him) */
export function productOut(p: Product): Json {
  const colours = productColours(p);
  const left = (id: string, size?: string) => colourStock({ quantity: p.quantity, sizes: p.sizes, colours }, id, size);
  return {
    id: p.id,
    name: p.name,
    price: p.price,
    ...(p.sale !== null ? { sale_price: p.sale } : {}),
    stock: isUnlimited(p) ? "unlimited" : p.quantity,
    stock_level: stockWord(p),
    ...(p.sizes?.length ? { sizes: p.sizes.map((s) => ({ name: s.name, ...(isUnlimited(p) ? {} : { stock: s.quantity }) })) } : {}),
    ...(colours.length ? { colours: colours.map((c) => ({ name: c.en || c.ar, ...(isUnlimited(p) ? {} : { stock: left(c.id), ...(p.sizes?.length ? { stock_by_size: Object.fromEntries(p.sizes.map((s) => [s.name, left(c.id, s.name)])) } : {}) }) })) } : {}),
    categories: p.categories,
    ...(p.sku ? { sku: p.sku } : {}),
    shown_in_store: !p.hidden,
  };
}

/** The figures of a period as an app sees them: the Reports page's, without costs, profit or anyone's name */
export function figuresOut(f: PageFigures): Json {
  const s = f.sum.figures;
  return {
    net_sales: s.net,
    refunds: f.sum.refunds.net,
    net_sales_after_refunds: f.sum.afterRefunds,
    gross_sales: s.gross,
    discounts: s.discounts,
    delivery_fees: s.delivery,
    paid_by_customers: s.charged,
    sold_orders: s.orders,
    average_sold_order: s.average,
    placed_orders: f.o.all,
    placed_orders_by_status: f.o.byStatus,
    card_or_cliq_orders_not_paid_yet: f.o.test,
    pieces_sold: f.inv.sold,
    customers_who_bought: f.c.customers,
    new_customers_who_bought: f.c.newCustomers,
    customers_who_bought_more_than_once: f.c.repeat,
    ...(f.visits !== null ? { visits: f.visits } : {}),
  };
}

/* A question reads only what its answer needs: a store's whole history is gone through for its figures alone, never for
   one order, a page of them or its products. What is shown is read as the figures read it (server/closedMonths.ts
   storeInputs), so the same order says the same everywhere. */
const saved = async (id: string, key: string) => (await savedValue((await db()) as unknown as Q, id, key)) ?? undefined;
const productsOf = async (id: string) => productsIn(await saved(id, "seen-products"));
const ownOrders = async (id: string) => ownOrdersIn(await saved(id, "seen-orders"));
/* `some` of his own orders with what their history says (`all` his own: two saved with one number share it) */
async function ownRows(id: string, all: Order[], some: Order[]): Promise<StoreOrderRow[]> {
  const numbers = new Set(some.map((o) => o.id));
  const { hand } = await orderFactsFor((await db()) as never, id, [], all.filter((o) => numbers.has(o.id)));
  return localRows(some, handFactsOf(Object.fromEntries(hand)), false);
}
const ownOrder = async (id: string, n: number) => {
  const own = (await ownOrders(id)).filter((x) => x.id === n);
  return (await ownRows(id, own, own.slice(0, 1)))[0];
};

/* how many orders a search goes through at a time, with a pause between (server/pause.ts) */
const LOOK = 500;
/* how far down a list the database is asked for its orders; further, the search goes through them all */
const DEEP = 1000;
/** Every store order as a search needs it (server/storeOrders.ts plainStoreOrders), up to the most the figures read.
    `cutBefore`: as storeInputs gives it */
async function lookAt(id: string, want: { city: boolean; items: boolean }): Promise<{ orders: StoreOrderRow[]; cutBefore: number | null }> {
  const orders: StoreOrderRow[] = [];
  let before: string | null = null;
  for (let read = LOOK; ; read += LOOK) {
    const got = await plainStoreOrders(id, LOOK, before, want);
    for (const o of serverRows(got.orders)) orders.push(o);
    before = got.next;
    if (!before) return { orders, cutBefore: null };
    if (read >= STORE_ORDERS_CAP) return { orders, cutBefore: orders.reduce((t, o) => (o.created > 0 && o.created < t ? o.created : t), Date.now()) };
    await pause();
  }
}
/** The store orders a list with no city and no product may show, down to its first `max`, and how many it has in all;
    null when the database can't find them just as the list would: too far down, or more orders than the figures read */
async function lastAsked(id: string, max: number, status: StatusKey | null, from: string, to: string): Promise<{ orders: StoreOrderRow[]; total: number } | null> {
  const [first, last] = [from, to].map((d) => (d ? dayNumberOfKey(d) : null));
  if (max > DEEP || (from && first === null) || (to && last === null)) return null;
  const { orders, total, all } = await lastStoreOrders(id, max, { status, from: first === null ? null : dayNumberStart(first), until: last === null ? null : dayNumberStart(last + 1) });
  return all <= STORE_ORDERS_CAP ? { orders: serverRows(orders), total } : null;
}
const kept = (products: Product[]) => products.filter((p) => !inBin(p));
/* newest first, then by number: the same order on every page */
const newest = (orders: Placed[]) => [...orders].sort((a, b) => placedAt(b) - placedAt(a) || b.id - a.id);
/* a saved city is in the language of the checkout it came from: found by either name */
const inCity = (o: Placed, q: string, cities: Cities) => o.fulfil !== "pickup" && !!o.city && searchMatches([inLang(o.city, cities, "en"), inLang(o.city, cities, "ar")], q);
const page = (total: number, from: number, list: Json[]) => ({ total, ...(from + PAGE < total ? { next_start: from + PAGE } : {}), list });
/* not every order could be read (components/orderCut.ts) */
const cutNote = (before: number | null) => (before === null ? {} : { note: `Orders before ${jordanDayKey(before)} are not included.` });

async function report(id: string, asked: string, now = Date.now(), src?: MonthSource): Promise<Json> {
  const p = periodArg(asked, now);
  const plan = await planOf(id);
  const oldest = reportsStart(plan);
  if (oldest && [...monthsOfPeriod(p, now)].sort()[0] < oldest) throw new AskAgain(`This store's plan has reports from ${oldest} on.`);
  const { figures, prev, months, cutBefore } = await periodFigures(p, now, src ?? (await monthSource(id, now, "figures")));
  const open = months.some((m) => m.month === monthOf(now));
  return {
    period: asked || monthOf(now),
    ...(open ? { up_to: storeToday(), note_period: "This period has not ended. The period before is counted for the same number of first days." } : {}),
    figures: figuresOut(figures),
    period_before: figuresOut(prev),
    best_sellers: bestSellers(figures).map((b) => ({ product: b.name, pieces: b.qty })),
    ...(figures.o.byDay.length <= 31 ? { by_day: figures.o.byDay.filter((d) => d.orders || d.sales).map((d) => ({ day: jordanDayKey(d.day), placed_orders: d.orders, net_sales: d.sales })) } : {}),
    ...cutNote(cutBefore),
  };
}

/* ---------- the five questions ---------- */

const ORDER_WORDS = "An order's total and quantities are as sold: refunded_amount is the money given back since, and returned the pieces of a product that came back. paid: the money is in (cash: once delivered). deleted: the merchant took out an order he had added himself, so it is not a customer's cancelled one.";
const FIGURE_WORDS = "Sales, pieces and paid_by_customers are as sold, on the day of the sale; refunds are the net sales of what was refunded, returned or cancelled after its sale, on the day it was, and are already taken off in net_sales_after_refunds. customers_who_bought and new_customers_who_bought are only those whose order became a sale in the period (a cash order once it is delivered), not everyone who placed an order; customers_who_bought_more_than_once are those with two or more sold orders inside it, new customers too, not customers from before it. placed_orders (by day and by status too) leaves out the store's card and CliQ orders until their payment is marked received: card_or_cliq_orders_not_paid_yet counts those, so say both when asked how many orders came in.";

const object = (properties: Json, required: string[] = []): Json => ({ type: "object", properties, ...(required.length ? { required } : {}), additionalProperties: false });
const start = { type: "integer", minimum: 0, description: "Where to start in the list, from next_start of the answer before. Something new since then moves the list down: count what comes twice once" };

export const TOOLS: readonly Tool[] = [
  {
    name: "store_summary",
    title: "Store summary",
    description: `The store's name and link, whether it is open and takes new orders, this month's figures so far, how many orders are in each status now, and how many products are low or out of stock. Start here. ${FIGURE_WORDS}`,
    inputSchema: object({}),
    run: async (id) => {
      const { rows } = await (await db()).query(`SELECT name, slug, published, paused FROM shops WHERE account_id = $1`, [id]);
      const s = rows[0];
      /* (the store is read once: the counts below are of the same orders and products as this month's figures) */
      const now = Date.now();
      const src = await monthSource(id, now, "figures");
      const [month, { orders, products, cutBefore }, plan] = [await report(id, "", now, src), await src.inputs(), await planOf(id)];
      const list = kept(products);
      /* orders he added himself and took out: "Deleted" on his page, kept as cancelled */
      const deleted = orders.filter((o) => (o as Placed).deletedWhy).length;
      const count = (w: StockWord) => list.filter((p) => stockWord(p) === w).length;
      return {
        store: s?.name || "",
        ...(s?.slug ? { link: `https://${storeAddress(s.slug)}` } : {}),
        open: !!s?.published && !s?.paused && !planEnded(plan),
        ...(planEnded(plan)
          ? { closed: `the store's plan ended on ${plan.paidUntil} and wasn't renewed, so customers can't open the store. It opens again once the payment is confirmed${s?.paused ? " and the merchant opens it, as he had closed it himself too" : ""}` }
          : ordersPaused(plan)
            ? { new_orders: "paused: the free orders are used, so customers can't order until a plan is paid and Bastah confirms the payment" }
            : {}),
        today: storeToday(),
        this_month: month.figures,
        orders_by_status: Object.fromEntries(STATUS_KEYS.map((k: StatusKey) => [k, orders.filter((o) => o.status === k).length])),
        ...(deleted ? { of_the_cancelled_deleted_by_the_merchant: deleted } : {}),
        products: { all: list.length, hidden: list.filter((p) => p.hidden).length, low_stock: count("low"), out_of_stock: count("out") },
        ...cutNote(cutBefore),
      };
    },
  },
  {
    name: "find_orders",
    title: "Find orders",
    description: `The store's orders, newest first, up to ${PAGE} at a time. Filter by status, by the days they were placed on, by a product's name or by city. ${ORDER_WORDS} Customers' names and contact details are never given.`,
    inputSchema: object({
      status: { type: "string", enum: [...STATUS_KEYS] },
      from: { type: "string", description: "First day, like 2026-12-01 (Jordan time)" },
      to: { type: "string", description: "Last day, included, like 2026-12-31" },
      product: { type: "string", description: "Part of a product's name, in Arabic or English" },
      city: { type: "string", description: `In English or Arabic, spelled like: ${KNOWN_CITIES.en.join(", ")}` },
      start,
    }),
    run: async (id, a) => {
      const [status, from, to, product, city, at] = [oneOfArg(a, "status", STATUS_KEYS), dayArg(a, "from"), dayArg(a, "to"), textArg(a, "product"), textArg(a, "city"), numberArg(a, "start", 0, 1_000_000, 0)];
      const last = product || city ? null : await lastAsked(id, at + PAGE, status, from, to);
      const { orders, cutBefore } = last ? { orders: last.orders, cutBefore: null } : await lookAt(id, { city: !!city, items: !!product });
      const [own, products, cities] = [await ownOrders(id), product ? await productsOf(id) : [], await cityList()];
      /* an order line keeps one name: its product has both */
      const names = new Map(products.map((p) => [p.id, [p.name, p.nameAr, p.nameEn]]));
      /* (a store sells the same few products over and over: each is looked at once) */
      const known = new Map<string, boolean>();
      const isOf = (i: OrderItem) => {
        const key = `${i.id} ${i.name}`;
        const yes = known.get(key) ?? searchMatches([i.name, ...(i.id === undefined ? [] : names.get(i.id) ?? [])], product);
        known.set(key, yes);
        return yes;
      };
      const fits = (o: Placed) => {
        const day = jordanDayKey(placedAt(o));
        return (!status || o.status === status) && (!from || day >= from) && (!to || day <= to) && (!product || !!o.items?.some(isOf)) && (!city || inCity(o, city, cities));
      };
      const found = newest(await paced(mapSteps([...orders, ...own], (o) => (fits(o) ? o : undefined)))) as StoreOrderRow[];
      const total = last ? last.total + found.filter((o) => !o.serverId).length : found.length;
      /* only the orders shown are read whole, and shown in their place (one changed since the search went by and no
         longer asked for is left out) */
      const shown = found.slice(at, at + PAGE);
      const ids = shown.flatMap((o) => o.serverId ?? []);
      const store = new Map(ids.length ? serverRows(await sumStoreOrders(id, { ids })).map((o) => [o.serverId, o]) : []);
      const mine = shown.filter((o) => !o.serverId);
      const mineNow = await ownRows(id, own, mine);
      const list = shown.map((o) => (o.serverId ? store.get(o.serverId) : mineNow[mine.indexOf(o)])).filter((o) => !!o && fits(o)) as Placed[];
      return { ...page(total, at, list.map((o) => orderOut(o, cities))), ...cutNote(cutBefore) };
    },
  },
  {
    name: "get_order",
    title: "One order",
    description: `One order by its number. ${ORDER_WORDS}`,
    inputSchema: object({ number: { type: "integer", minimum: 1 } }, ["number"]),
    run: async (id, a) => {
      const n = numberArg(a, "number", 1, 999_999_999, 0);
      /* a store order comes before one of his own with its number, as in the list of both */
      const o = serverRows(await sumStoreOrders(id, { number: n }))[0] ?? (await ownOrder(id, n));
      if (!o) throw new AskAgain(n ? `This store has no order ${n}.` : `"number" is needed.`);
      return orderOut(o as Placed, await cityList());
    },
  },
  {
    name: "find_products",
    title: "Find products",
    description: `The store's products, up to ${PAGE} at a time: price, stock, sizes, categories and whether each is shown. Filter by name, brand or code (SKU), by category or by stock.`,
    inputSchema: object({ text: { type: "string", description: "Part of the name (Arabic or English), the brand or a SKU" }, category: { type: "string", description: "Part of a category's name, in Arabic or English" }, stock: { type: "string", enum: ["in", "low", "out"] }, start }),
    run: async (id, a) => {
      const [text, category, stock, at] = [textArg(a, "text"), textArg(a, "category"), oneOfArg(a, "stock", ["in", "low", "out"] as const), numberArg(a, "start", 0, 1_000_000, 0)];
      const list = category ? savedCategories(await savedValue((await db()) as unknown as Q, id, "seen-categories")) : [];
      const found = kept(await productsOf(id)).filter(
        (p) => (!text || searchMatches([p.name, p.nameAr, p.nameEn, p.brand, p.sku, ...Object.values(p.skus ?? {})], text)) && (!category || categorySearchNames(p.categories, list).some((c) => searchMatches([c], category))) && (!stock || stockWord(p) === stock),
      );
      return page(found.length, at, found.slice(at, at + PAGE).map(productOut));
    },
  },
  {
    name: "sales_report",
    title: "Sales report",
    description: `The Reports page's figures of a month, a quarter or a year: sales, refunds, orders, customers counted, best sellers, day by day for a month, and the period before it to compare with. ${FIGURE_WORDS}`,
    inputSchema: object({ period: { type: "string", description: "A month like 2026-12, a quarter like 2026-Q4 or a year like 2026. This month when left out." } }),
    run: (id, a) => report(id, textArg(a, "period")),
  },
];
