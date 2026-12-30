/* Money paid to Bastah is recorded once, whichever way staff record it (server/planTransfers.ts): random days of real
   transfers, mistakes and presses at the same moment, checked against what really arrived, and each hole found before.
   On a real Postgres, with a database of its own:
   LOCAL_PG=1 DATABASE_URL=postgres://.../moneyrule_test npx vitest run server/moneyRule.pg.test.ts
   MONEY_SEED=123 runs one random day again (presses at the same moment may still land in another order). */
import { NextRequest, NextResponse } from "next/server";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { storeToday } from "@/components/jordanTime";
import { payOutcome } from "@/components/planPay";
import { nextPlanOf, planDayOf, PLANS_DEFAULT, type PlanId } from "@/components/plans";

vi.mock("./email", async (real) => ({ ...(await real<typeof import("./email")>()), emailOn: () => true, sendEmail: async () => undefined, sendEmailSoon: () => undefined, sendEmailBatch: async () => 200 }));

const ok = (() => {
  try {
    const u = new URL(process.env.DATABASE_URL ?? "");
    return process.env.LOCAL_PG === "1" && ["127.0.0.1", "localhost"].includes(u.hostname) && u.pathname.endsWith("_test");
  } catch {
    return false;
  }
})();
const HOST = "localhost:3999";
const PASSWORD = "Money-test-1!";
const SEED = Number(process.env.MONEY_SEED) || Date.now() % 1_000_000;
/* the random days go on for this long, then every transfer still open is recorded */
const RANDOM_MS = 30_000;

type Found = { id: string; other: boolean; amount: string; paidOn: string; method: string; reference: string; why: "number" | "amount"; months: number | null; plan: string | null };
type Said = { status: number; body: { result: string; payments?: Found[]; [k: string]: unknown } };
type Now = { plan: PlanId | null; until: string | null; day: number | null; /** another plan paid for, which starts when this one ends */ next?: { plan: PlanId; months: number } };

/** What `months` of a plan give a store, as the pages work it out */
const payMonths = (_plans: typeof PLANS_DEFAULT, now: Parameters<typeof payOutcome>[0], plan: PlanId, months: number, day: string) => payOutcome(now, plan, day, months);

describe.skipIf(!ok)("money is recorded once", () => {
  let pool: import("pg").Pool;
  let n = Date.now() % 1_000_000_000;
  let ipN = 0;
  let one = "";
  let two = "";
  const rowsOf = async (sql: string, v: unknown[] = []) => (await pool.query(sql, v)).rows;
  const today = storeToday();
  const at = (days: number) => new Date(Date.parse(`${today}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
  const price = (p: PlanId) => PLANS_DEFAULT.plans[p].price;

  const staff = async () => {
    const hash = await (await import("./auth")).hashPassword(PASSWORD);
    const s = await pool.query(`INSERT INTO staff (email, name, role, password_hash) VALUES ($1, 'Staff', 'owner', $2) RETURNING id`, [`mr${++n}@example.test`, hash]);
    const res = NextResponse.json({});
    await (await import("./staff")).startStaffSession(res, new NextRequest(`http://${HOST}/`, { headers: { host: HOST } }), String(s.rows[0].id), hash, true);
    return res.cookies.getAll().map((c) => `${c.name}=${c.value}`).join("; ");
  };
  const call = async (route: unknown, method: "POST" | "PATCH", body: object, cookie: string, id: string): Promise<Said> => {
    for (let i = 0; ; i++) {
      const ip = `10.${(++ipN >> 8) % 250}.7.${ipN % 250}`;
      const r = await (route as Record<string, (r: NextRequest, c: object) => Promise<Response>>)[method](
        new NextRequest(`http://${HOST}/api/diwan/x`, { method, headers: { host: HOST, origin: `http://${HOST}`, cookie, "content-type": "application/json", "x-forwarded-for": ip }, body: JSON.stringify({ myPassword: PASSWORD, ...body }) }),
        { params: Promise.resolve({ id }) },
      );
      const said = { status: r.status, body: await r.json() };
      if (r.status >= 500) throw new Error(`the server failed: ${JSON.stringify([method, id, body, said])}`);
      /* many presses at once by one staff member: asked to wait a moment */
      if (r.status !== 429 || i > 20) return said;
      await new Promise((go) => setTimeout(go, 100));
    }
  };
  const answerTo = async (id: string, body: object, who = one) => call(await import("@/app/api/diwan/plan-requests/[id]/route"), "POST", body, who, id);
  const record = async (shop: string, body: object, who = one) => call(await import("@/app/api/diwan/shops/[id]/payments/route"), "POST", body, who, shop);
  const correct = async (payment: string, body: object, who = one) => {
    const [p] = await rowsOf(`SELECT amount::text AS amount, method, reference, paid_on::text AS "paidOn", version FROM payments WHERE id = $1`, [payment]);
    return call(await import("@/app/api/diwan/payments/[id]/route"), "PATCH", { ...p, note: "", reason: "Recorded wrong", ...body }, who, payment);
  };

  const store = async (now: Now = { plan: null, until: null, day: null }) => {
    const k = ++n;
    const shop = String((await rowsOf(`INSERT INTO accounts (name, email, phone, password_hash) VALUES ('T', $1, $2, 'none') RETURNING id`, [`mr${k}@shop.test`, `+9628${k}`]))[0].id);
    await pool.query(`INSERT INTO shops (account_id, name) VALUES ($1, 'S') ON CONFLICT (account_id) DO NOTHING`, [shop]);
    await pool.query(`UPDATE shops SET plan = $2, plan_paid_until = $3, plan_day = $4 WHERE account_id = $1`, [shop, now.plan, now.until, now.day]);
    return shop;
  };
  /** The merchant's "I've paid", sent as his page sends it */
  const send = async (shop: string, plan: PlanId, reference: string): Promise<string> => {
    const receipt = ((await (await import("./transferReceipts")).keepReceipt(shop, "r.png", { bytes: Buffer.from("x"), mime: "image/png", size: 1 })) as { id: string }).id;
    const r = await (await import("./planPay")).askPlan(shop, { plan, price: price(plan), reference, receipt });
    if (r.result !== "ok") throw new Error(`not sent: ${JSON.stringify(r)}`);
    return r.request.id;
  };
  const nowOf = async (shop: string): Promise<Now> => {
    const [r] = await rowsOf(`SELECT plan, plan_paid_until::text AS until, plan_day, next_plan, next_months FROM shops WHERE account_id = $1`, [shop]);
    return { plan: r.plan, until: r.until, day: r.plan_day == null ? null : Number(r.plan_day), ...(r.next_plan ? { next: { plan: r.next_plan, months: Number(r.next_months) } } : {}) };
  };
  const gives = (now: Now, plan: PlanId, months = 1) => payMonths(PLANS_DEFAULT, { plan: now.plan, paidUntil: now.until, planDay: now.day }, plan, months, today);
  const paid = (shop: string) => rowsOf(`SELECT id::text AS id, amount::text AS amount, method, reference, months, plan, repeats FROM payments WHERE account_id = $1 ORDER BY payments.id`, [shop]);
  const requestNow = async (id: string) => (await rowsOf(`SELECT status, payment_id::text AS payment FROM plan_requests WHERE id = $1`, [id]))[0];
  /** "Mark as paid" as the form sends it for this store now */
  const form = async (shop: string, plan: PlanId, o: object = {}, months = 1) => {
    const now = await nowOf(shop);
    return { amount: (price(plan) * months).toFixed(2), method: "cliq", reference: "", paidOn: today, months, plan, was: { plan: now.plan, paidUntil: now.until }, until: gives(now, plan, months).until, key: `money-rule-${++n}-0000000`, ...o };
  };
  /** No number on two payments, unless staff said the second is other money */
  const sharedNumbers = async () => {
    const { foldReferenceSql } = await import("./planTransfers");
    return rowsOf(`SELECT ${foldReferenceSql("reference")} AS number, array_agg(id) AS ids FROM payments WHERE NOT repeats AND ${foldReferenceSql("reference")} <> '' GROUP BY 1 HAVING count(*) > 1`);
  };

  beforeAll(async () => {
    pool = (await (await import("./db")).db()) as import("pg").Pool;
    await pool.query(`DELETE FROM platform_settings WHERE key IN ('plans', 'plan_cliq')`);
    await pool.query(`INSERT INTO platform_settings (key, value) VALUES ('plan_cliq', $1)`, [JSON.stringify({ cliq: "BASTAHTEST", name: "Bastah Test" })]);
    one = await staff();
    two = await staff();
  }, 60_000);

  it(`random days, seed ${SEED}: every transfer that arrived is recorded once and gives its months once`, async () => {
    let s = SEED >>> 0;
    const rnd = () => {
      s = (s + 0x6d2b79f5) >>> 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
    };
    const pick = <T,>(list: readonly T[]): T => list[Math.floor(rnd() * list.length)];

    /* what really arrived at the bank: once each */
    type Real = { id: number; shop: string; number: string; plan: PlanId; months: number; amount: string; paidOn: string; payment: string | null; given: number };
    type Asked = { id: string; shop: string; plan: PlanId; real: Real | null; /** sent with its own number, not a mistyped one */ right: boolean };
    const real: Real[] = [];
    /* which money a payment is, and which request is about what */
    const moneyOf = new Map<string, Real>();
    const asked: Asked[] = [];
    const state = new Map<string, Now>();
    const trace: string[] = [];
    const say = (x: string) => void trace.push(x);

    const starts: Now[] = [{ plan: null, until: null, day: null }, { plan: "growth", until: at(20), day: null }, { plan: "pro", until: at(-3), day: null }, { plan: "basic", until: at(5), day: null }];
    for (const now of starts) state.set(await store(now), now);
    const shops = [...state.keys()];

    /** The model's own sum: a payment gave `months` of `plan`, from the store as staff saw it */
    const given: { shop: string; /** null: the plan that waited started */ r: Real | null; months: number; from: Now }[] = [];
    const settleGiven = () => {
      while (given.length) {
        /* two at the same moment: the one that saw the store as it was came first */
        const i = given.findIndex((g) => JSON.stringify(g.from) === JSON.stringify(state.get(g.shop)));
        if (i < 0) throw new Error(`months given from a store nobody saw: ${JSON.stringify([given, [...state]])}`);
        const [g] = given.splice(i, 1);
        if (!g.r) {
          const next = nextPlanOf({ paidUntil: at(-1), planDay: g.from.day, next: g.from.next })!;
          state.set(g.shop, { plan: next.plan, until: next.until, day: planDayOf(at(-1), at(-1), g.from.day) });
          continue;
        }
        g.r.given += g.months;
        if (g.r.given > g.r.months) throw new Error(`transfer ${g.r.id} gave ${g.r.given} months, paid for ${g.r.months}`);
        const to = gives(g.from, g.r.plan, g.months);
        state.set(g.shop, to.starts ? { ...g.from, next: { plan: g.r.plan, months: g.months } } : { plan: g.r.plan, until: to.until, day: to.planDay });
      }
    };
    /** Another plan of the store waits, so nothing more is paid for until it starts: the days pass, and it does */
    let turns = Promise.resolve();
    const nextStarts = (shop: string) => (turns = turns.then(async () => {
      const from = await nowOf(shop);
      if (!from.next) return;
      await pool.query(`UPDATE shops SET plan_paid_until = $2 WHERE account_id = $1`, [shop, at(-1)]);
      await (await import("./nextPlan")).startNextPlans(today);
      given.push({ shop, r: null, months: 0, from });
      say(`  the ${from.next.plan} plan of store ${shop} starts`);
    }));
    const recorded = (r: Real, payment: string) => {
      if (r.payment && r.payment !== payment) throw new Error(`transfer ${r.id} recorded twice: payments ${r.payment} and ${payment}`);
      if (moneyOf.has(payment) && moneyOf.get(payment) !== r) throw new Error(`payment ${payment} is two transfers`);
      r.payment = payment;
      moneyOf.set(payment, r);
    };
    /* staff look a payment up in the bank: which money it is (one recorded this moment by the other is known a moment later) */
    const bank = (payment: string): Promise<Real> => vi.waitFor(() => {
      const r = moneyOf.get(payment);
      if (!r) throw new Error(`payment ${payment} is no money that arrived`);
      return r;
    }, { timeout: 5_000, interval: 5 });
    /** What staff do about "same-payment": the payment that is this money, or the ids of the others */
    const judge = async (r: Real | null, found: Found[]): Promise<{ same: Found | null; others: string[] }> => {
      const others: string[] = [];
      for (const f of found) {
        if (r && (await bank(f.id)) === r) return { same: f, others };
        others.push(String(f.id));
      }
      return { same: null, others };
    };
    const number = (v: string) => {
      const how = Math.floor(rnd() * 5);
      if (how === 0) return v.toLowerCase();
      if (how === 1) return v.replace(/\d/g, (d) => "٠١٢٣٤٥٦٧٨٩"[Number(d)]);
      if (how === 2) return ` ${v.replace("-", " ")} `;
      if (how === 3) return v.replace("-", "\u2011").replace(/(\d{3})(?=\d)/g, "$1 ");
      return v;
    };

    const arrive = (shop = pick(shops), months = rnd() < 0.15 ? pick([2, 3]) : 1): Real => {
      const plan = pick(["basic", "growth", "pro"] as const);
      const r: Real = { id: real.length + 1, shop, number: `FT-${700_000_000 + ++n}`, plan, months, amount: (price(plan) * months).toFixed(2), paidOn: at(-Math.floor(rnd() * 3)), payment: null, given: 0 };
      real.push(r);
      say(`transfer ${r.id} arrives: store ${shop}, ${months} x ${plan}, ${r.number}, ${r.paidOn}`);
      return r;
    };
    const waiting = async (shop: string) => {
      const id = (await rowsOf(`SELECT id::text AS id FROM plan_requests WHERE account_id = $1 AND status = 'waiting'`, [shop]))[0]?.id;
      return id ? asked.find((a) => a.id === id)! : null;
    };

    /** Staff mark `r` as paid by hand; `how` they type it */
    const mark = async (r: Real, how: "right" | "none" | "wrong", o: { months0?: boolean; bank?: boolean; dayOff?: boolean; wrongPlan?: boolean; twice?: boolean } = {}, who = one) => {
      const typed = how === "right" ? number(r.number) : how === "none" ? "" : `WRONG-${++n}`;
      const key = `money-rule-${++n}-0000000`;
      const method = o.bank ? pick(["cash", "card"]) : "cliq";
      const paidOn = o.dayOff ? at(Math.round((Date.parse(r.paidOn) - Date.parse(today)) / 86_400_000) - 1) : r.paidOn;
      let plan: PlanId = o.wrongPlan ? pick((["basic", "growth", "pro"] as const).filter((p) => p !== r.plan)) : r.plan;
      let keep: string | undefined;
      let others: string[] = [];
      say(`mark transfer ${r.id} by hand (${how}${JSON.stringify(o)}), by ${who === one ? 1 : 2}`);
      for (let i = 0; i < 40; i++) {
        const now = await nowOf(r.shop);
        const months = o.months0 ? 0 : r.months;
        const body = {
          amount: r.amount, method, reference: typed, paidOn, key, months, ...(months ? { plan, was: { plan: now.plan, paidUntil: now.until }, until: gives(now, plan, months).until } : {}),
          ...(others.length ? { others } : {}), ...(keep ? { keep } : {}),
        };
        const sent = o.twice ? await Promise.all([record(r.shop, body, who), record(r.shop, body, who)]) : [await record(r.shop, body, who)];
        const said = sent.find((x) => x.body.result === "ok") ?? sent[0];
        if (sent.length > 1 && said.body.result === "ok" && sent.some((x) => x.body.result !== "ok")) throw new Error(`the same press answered twice: ${JSON.stringify(sent.map((x) => x.body))}`);
        const b = said.body;
        if (b.result === "ok") {
          const [p] = await rowsOf(`SELECT id::text AS id FROM payments WHERE account_id = $1 AND request_key = $2`, [r.shop, key]);
          recorded(r, p.id);
          if (months) given.push({ shop: r.shop, r, months, from: now });
          say(`  saved as payment ${p.id}`);
          /* the answer was lost: the same form pressed again */
          if (rnd() < 0.4) {
            const again = await record(r.shop, body, who);
            if (again.body.result !== "ok") throw new Error(`the same form pressed again: ${JSON.stringify([body, again])}`);
          }
          return;
        }
        if (b.result === "same-payment") {
          const { same, others: more } = await judge(r, b.payments!);
          say(`  asked about ${b.payments!.map((f) => `${f.id} (${f.why})`).join(", ")}: ${same ? `it is ${same.id}, nothing saved` : "other money"}`);
          if (same) return;
          if (!more.some((x) => !others.includes(x))) throw new Error(`asked again about what he answered: ${JSON.stringify([others, b])}`);
          others = [...new Set([...others, ...more])];
        } else if (b.result === "other-plan") {
          /* his request is this money: the plan it asks for. Another transfer's: this one is as typed. */
          const w = await waiting(r.shop);
          if (w?.real === r) plan = r.plan;
          else [keep, plan] = [String(b.plan), r.plan];
          say(`  asked for ${b.plan}: ${keep ? "keeps" : "picks"}`);
        } else if (b.result === "next") await nextStarts(r.shop);
        else if (b.result !== "changed" && b.result !== "date") throw new Error(`marking by hand: ${JSON.stringify([body, said])}`);
        /* "changed" and "date": the page is loaded again */
      }
      throw new Error("marking by hand never ended");
    };

    /** Whether a payment says this number: its own, or on a request it closed */
    const hasNumber = async (payment: string, number: string) => {
      const { foldReference } = await import("./planTransfers");
      const all = await rowsOf(`SELECT reference FROM payments WHERE id = $1 UNION ALL SELECT reference FROM plan_requests WHERE payment_id = $1`, [payment]);
      return all.some((x) => foldReference(x.reference) === foldReference(number));
    };

    /** Staff refuse a request */
    const refuse = async (a: Asked, who = one) => {
      const r = await answerTo(a.id, { refuse: true, reason: "No such transfer" }, who);
      say(`refuse request ${a.id}: ${r.body.result}`);
      if (!["ok", "decided", "not-found"].includes(r.body.result)) throw new Error(JSON.stringify(r));
    };
    /** Staff answer a request with the bank open: confirm the money that arrived, refuse the one that did not */
    const confirm = async (a: Asked, who = one) => {
      const money = a.real && a.real.shop === a.shop ? a.real : null;
      say(`confirm request ${a.id} (transfer ${a.real?.id ?? "none"}), by ${who === one ? 1 : 2}`);
      /* a number that is another store's: seen by staff only because it is asked about */
      const known = !money && a.real?.payment && (await hasNumber(a.real.payment, a.real.number)) ? a.real.payment : null;
      if (!money && !known) return refuse(a, who);
      let others: string[] = [];
      for (let i = 0; i < 40; i++) {
        const now = await nowOf(a.shop);
        const { until } = gives(now, a.plan);
        const { status, body: b } = await answerTo(a.id, { confirm: true, until, ...(others.length ? { others } : {}) }, who);
        if (b.result === "decided" || status === 404) return;
        if (b.result === "changed") continue;
        if (b.result === "next") {
          await nextStarts(a.shop);
          continue;
        }
        if (b.result === "ok") {
          if (!money) throw new Error(`request ${a.id} confirmed with the number of payment ${known}, and nobody asked`);
          const { payment } = await requestNow(a.id);
          recorded(money, payment);
          given.push({ shop: a.shop, r: money, months: 1, from: now });
          say(`  saved as payment ${payment}`);
          return;
        }
        if (b.result !== "same-payment") throw new Error(`confirming: ${JSON.stringify([status, b])}`);
        const { same, others: more } = await judge(money, b.payments!);
        say(`  asked about ${b.payments!.map((f) => `${f.id} (${f.why})`).join(", ")}: ${same ? `it is ${same.id}` : "other money"}`);
        if (!money) {
          if (b.payments!.some((f) => f.why === "number" && String(f.id) === known)) return refuse(a, who);
        } else if (same) {
          const no = same.months === 0;
          const r = await answerTo(a.id, { confirm: true, same: true, payment: same.id, ...(no ? { until } : {}) }, who);
          say(`  closed as it: ${JSON.stringify(r.body)}`);
          if (r.body.result === "ok") return void (no && given.push({ shop: a.shop, r: money, months: 1, from: now }));
          if (r.body.result === "decided" || r.status === 404) return;
          /* the server won't take one payment for two requests: this one is refused */
          if (r.body.result === "no-payment" && i > 3) return refuse(a, who);
          if (r.body.result === "next") await nextStarts(a.shop);
          else if (!["changed", "no-payment"].includes(r.body.result)) throw new Error(`"it is this payment": ${JSON.stringify([same, r])}`);
          continue;
        }
        if (!more.some((x) => !others.includes(x))) throw new Error(`asked again about what he answered: ${JSON.stringify([others, b])}`);
        others = [...new Set([...others, ...more])];
      }
      throw new Error("confirming never ended");
    };
    /** The merchant sends (again) a transfer of his; his mistakes: a digit typed wrong, another store's number */
    const sendIt = async (r: Real, how: "right" | "wrong" = "right", shop = r.shop) => {
      if (await waiting(shop)) return null;
      await nextStarts(shop);
      const id = await send(shop, r.plan, how === "right" ? number(r.number).trim() : `${r.number.slice(0, -1)}X${++n}`);
      const a = { id, shop, plan: r.plan, real: r, right: how === "right" };
      asked.push(a);
      say(`request ${id} sent for transfer ${r.id} (${how}) by store ${shop}`);
      return a;
    };
    const takeBack = async (a: Asked) => say(`request ${a.id} taken back: ${await (await import("./planPay")).withdrawPlan(a.shop, a.id)}`);
    /** Staff correct a payment: its number put right, or (their mistake) one that is another payment's */
    const fix = async (r: Real, to: Real | null, who = one) => {
      const id = r.payment!;
      const reference = number((to ?? r).number);
      let others: string[] = [];
      say(`correct payment ${id}: ${to ? `the number of payment ${to.payment}` : "its own number"}`);
      for (let i = 0; i < 40; i++) {
        const { body: b } = await correct(id, { reference, ...(others.length ? { others } : {}) }, who);
        if (b.result === "ok" || b.result === "same") {
          if (to) throw new Error(`payment ${id} was given the number of payment ${to.payment}, and nobody asked`);
          return;
        }
        if (b.result === "changed") continue;
        if (b.result !== "same-payment") throw new Error(`correcting: ${JSON.stringify(b)}`);
        if (b.payments!.some((f) => String(f.id) === id)) throw new Error("a payment asked about itself");
        if (to && b.payments!.some((f) => String(f.id) === to.payment && f.why === "number")) return;
        const { others: more } = await judge(null, b.payments!);
        if (!more.some((x) => !others.includes(x))) throw new Error(`asked again about what he answered: ${JSON.stringify([others, b])}`);
        others = [...new Set([...others, ...more])];
      }
      throw new Error("correcting never ended");
    };

    const check = async () => {
      settleGiven();
      const pays = await rowsOf(`SELECT id::text AS id, account_id::text AS shop, amount::text AS amount, months, plan FROM payments WHERE account_id = ANY($1::bigint[])`, [shops]);
      for (const p of pays) {
        const r = moneyOf.get(p.id);
        if (!r || r.payment !== p.id || r.shop !== p.shop) throw new Error(`payment ${p.id} is no money that arrived, or recorded already`);
        expect(Number(p.amount), `payment ${p.id}`).toBe(Number(r.amount));
        expect(Number(p.months ?? 0), `months of payment ${p.id}`).toBe(r.given);
        if (r.given) expect(p.plan, `plan of payment ${p.id}`).toBe(r.plan);
      }
      const sum = (list: { amount: string }[]) => Math.round(list.reduce((x, p) => x + Number(p.amount) * 1000, 0));
      expect(sum(pays), "money recorded").toBe(sum(real.filter((r) => r.payment)));
      for (const shop of shops) expect(await nowOf(shop), `store ${shop}`).toEqual(state.get(shop));
      expect(await sharedNumbers(), "one number on two payments").toEqual([]);
      for (const q of await rowsOf(`SELECT q.id::text AS id, q.plan, p.months, p.plan AS paid, p.id IS NULL AS unpaid FROM plan_requests q LEFT JOIN payments p ON p.id = q.payment_id WHERE q.status = 'received' AND q.account_id = ANY($1::bigint[])`, [shops])) {
        if (q.unpaid) throw new Error(`request ${q.id} closed with no payment`);
        if (!(Number(q.months) >= 1) || q.paid !== q.plan) throw new Error(`request ${q.id} closed, its plan never given: ${JSON.stringify(q)}`);
      }
    };

    /* his waiting request says this very transfer's number: only then is a plan picked wrong by hand asked about */
    const asksFor = async (r: Real) => {
      const a = await waiting(r.shop);
      return a?.real === r && a.right;
    };
    const some = (list: Real[]) => (list.length ? pick(list) : null);
    const step = async () => {
      const x = rnd();
      const open = real.filter((r) => !r.payment);
      const any = some(rnd() < 0.55 && open.length ? open : real) ?? arrive();
      const who = pick([one, two]);
      if (x < 0.14) return void arrive();
      if (x < 0.34) {
        /* never more than one month in a request; the same transfer sent again is his mistake */
        const r = any.months === 1 ? any : arrive(undefined, 1);
        const stranger = rnd() < 0.15 ? pick(shops) : r.shop;
        return void (await sendIt(r, stranger !== r.shop || rnd() < 0.7 ? "right" : "wrong", stranger));
      }
      const w = await waiting(pick(shops));
      if (x < 0.52) return w ? confirm(w, who) : undefined;
      if (x < 0.56) return w ? refuse(w, who) : undefined;
      if (x < 0.6) return w ? takeBack(w) : undefined;
      if (x < 0.8) {
        const how = pick(["right", "right", "none", "none", "wrong"] as const);
        return mark(any, how, { months0: any.months === 1 && rnd() < 0.15, bank: rnd() < 0.2, dayOff: rnd() < 0.2, wrongPlan: how === "right" && rnd() < 0.15 && (await asksFor(any)), twice: rnd() < 0.2 }, who);
      }
      const done = real.filter((r) => r.payment);
      if (x < 0.87) {
        const r = some(done);
        const to = some(done.filter((d) => d !== r && d.payment));
        if (!r) return;
        /* the other's number is told apart only when that payment has it, and this one has not already */
        const has = to && (await hasNumber(to.payment!, to.number)) && !(await hasNumber(r.payment!, to.number));
        return fix(r, has && rnd() < 0.5 ? to : null, who);
      }
      /* at the same moment, by two staff (and the merchant) */
      const a = w ?? (await waiting(any.shop));
      const r = a?.real && a.real.shop === a.shop ? a.real : any;
      const typed = () => pick(["right", "none", "wrong"] as const);
      const both: (() => Promise<unknown>)[] = a
        ? [() => confirm(a, two), pick([() => confirm(a, one), () => mark(r, typed(), {}, one), () => mark(any, typed(), {}, one), () => refuse(a, one), () => takeBack(a)])]
        : [() => mark(r, typed(), {}, two), () => mark(rnd() < 0.7 ? r : any, typed(), {}, one)];
      say("at the same moment:");
      const all = await Promise.allSettled(both.map((go) => go()));
      const failed = all.find((x) => x.status === "rejected");
      if (failed) throw (failed as PromiseRejectedResult).reason;
    };

    let steps = 0;
    try {
      for (const until = Date.now() + RANDOM_MS; Date.now() < until && steps < 1_500; steps++) {
        await step();
        await check();
      }
      say("the end of the day: everything still open is recorded");
      for (const r of real) {
        for (let a = await waiting(r.shop); a; a = await waiting(r.shop)) await (a.real === r || a.real?.payment ? confirm(a) : refuse(a));
        if (!r.payment) await mark(r, pick(["right", "none"]));
        if (!r.given && !given.some((g) => g.r === r)) {
          const a = (await sendIt(r))!;
          await confirm(a);
        }
        await check();
      }
      for (const r of real) if (!r.payment || r.given !== r.months) throw new Error(`transfer ${r.id}: payment ${r.payment}, ${r.given} of ${r.months} months`);
      console.log(`money rule, seed ${SEED}: ${steps} steps, ${real.length} transfers, ${asked.length} requests, no difference`);
    } catch (e) {
      throw new Error(`seed ${SEED}, step ${steps}: ${(e as Error).message}\n${trace.slice(-40).join("\n")}`, { cause: e });
    }
  }, 240_000);

  const asks = (r: Said) => [r.status, r.body.result, r.body.payments?.map((p) => [String(p.id), p.why, p.other])];

  it("marked by hand with no number, then typed or sent later: still that money, and it keeps the request's number", async () => {
    const [a, b] = [await store(), await store()];
    const k = 910_000_000 + (++n % 1_000_000);
    const id = await send(a, "basic", `FT-${String(k).slice(0, 3)} ${String(k).slice(3)}`);
    const first = await form(a, "basic");
    expect((await record(a, first)).body).toEqual({ result: "ok" });
    const [p, ...more] = await paid(a);
    expect(more).toEqual([]);
    expect(await requestNow(id)).toEqual({ status: "received", payment: p.id });
    const { foldReference } = await import("./planTransfers");
    expect([foldReference(p.reference), p.repeats]).toEqual([`ft${k}`, false]);
    /* its lost answer, asked for again */
    expect(await record(a, first)).toEqual({ status: 200, body: { result: "ok" } });
    expect(asks(await record(a, await form(a, "basic", { reference: `ft-${k}`, paidOn: at(-60), amount: "5" })))).toEqual([409, "same-payment", [[p.id, "number", false]]]);
    const q = await send(b, "basic", `FT${k}`);
    expect(asks(await answerTo(q, { confirm: true, until: gives(await nowOf(b), "basic").until }))).toEqual([409, "same-payment", [[p.id, "number", true]]]);
    expect(await paid(a)).toHaveLength(1);
    expect(await paid(b)).toEqual([]);
    /* and with no request at all: by its amount and day */
    expect((await record(b, await form(b, "growth"))).status).toBe(200);
    expect(asks(await record(b, await form(b, "growth", { reference: `FT-92${++n}`, paidOn: at(-3) })))).toEqual([409, "same-payment", [[(await paid(b))[0].id, "amount", false]]]);
  });

  it("the merchant typed his number wrong, or staff the way it came: confirming asks, and closes with one payment", async () => {
    for (const o of [{ reference: "FT-93000333" }, { method: "cash" }, { method: "cash", reference: "FT-94000444" }, { months: 0, plan: undefined, was: undefined, until: undefined }]) {
      const shop = await store({ plan: "growth", until: at(10), day: null });
      const id = await send(shop, "growth", `TYPO-${++n}`);
      expect((await record(shop, await form(shop, "growth", { ...o, ...(o.reference ? { reference: `${o.reference}${n}` } : {}) }))).status, JSON.stringify(o)).toBe(200);
      const [p] = await paid(shop);
      const before = await nowOf(shop);
      expect(await requestNow(id)).toEqual({ status: "waiting", payment: null });
      const { until } = gives(before, "growth");
      expect(asks(await answerTo(id, { confirm: true, until })), JSON.stringify(o)).toEqual([409, "same-payment", [[p.id, "amount", false]]]);
      expect((await answerTo(id, { confirm: true, same: true, payment: p.id, until })).status).toBe(200);
      expect(await requestNow(id)).toEqual({ status: "received", payment: p.id });
      expect(await paid(shop)).toMatchObject([{ id: p.id, months: 1, plan: "growth" }]);
      /* a payment that gave no month gives it now; the others gave theirs already */
      expect((await nowOf(shop)).until).toBe(o.months === 0 ? until : before.until);
    }
  });

  it("a correction to a number in use, or to money already there, is asked about; other corrections are not", async () => {
    const [a, b] = [await store(), await store()];
    const [x, y] = [`FT-95${++n}`, `FT-96${++n}`];
    expect((await record(a, await form(a, "basic", { reference: x }))).status).toBe(200);
    expect((await record(b, await form(b, "pro", { reference: y }))).status).toBe(200);
    const [[p], [q]] = [await paid(a), await paid(b)];
    expect(asks(await correct(q.id, { reference: x.toLowerCase().replace("-", " ") }))).toEqual([409, "same-payment", [[p.id, "number", true]]]);
    expect((await paid(b))[0]).toEqual(q);
    expect((await correct(q.id, { note: "Checked", method: "cash" })).status).toBe(200);
    expect((await correct(q.id, { reference: `${y}9` })).status).toBe(200);
    /* really other money with that number: kept, and marked so */
    expect((await correct(q.id, { reference: x, others: [p.id] })).status).toBe(200);
    expect((await paid(b))[0]).toMatchObject({ repeats: true });
    /* the amount and the day of another payment of the store */
    expect((await record(a, await form(a, "growth", { reference: `FT-97${++n}`, months: 1 }))).status).toBe(200);
    const g = (await paid(a))[1];
    expect(asks(await correct(g.id, { amount: price("basic").toFixed(2) }))).toEqual([409, "same-payment", [[p.id, "amount", false]]]);
    expect((await paid(a))[1]).toEqual(g);
  });

  it("one number, two stores, two staff at the same moment, each way of recording it: one is saved", async () => {
    for (let i = 0; i < 6; i++) {
      const [a, b] = [await store(), await store()];
      const number = `FT-98${++n}`;
      const [qa, qb] = [await send(a, "basic", number), await send(b, "basic", number.toLowerCase())];
      const until = gives(await nowOf(a), "basic").until;
      const [fa, fb] = [await form(a, "basic", { reference: number }), await form(b, "basic", { reference: number })];
      const left = i % 2 ? () => record(a, fa) : () => answerTo(qa, { confirm: true, until });
      const right = i % 3 ? () => record(b, fb, two) : () => answerTo(qb, { confirm: true, until }, two);
      expect((await Promise.all([left(), right()])).map((r) => r.body.result).sort()).toEqual(["ok", "same-payment"]);
      expect([...(await paid(a)), ...(await paid(b))]).toHaveLength(1);
    }
    /* a correction and a new payment */
    const [a, b] = [await store(), await store()];
    const number = `FT-99${++n}`;
    expect((await record(a, await form(a, "basic", { reference: `FT-100${n}` }))).status).toBe(200);
    const f = await form(b, "basic", { reference: number });
    const [p] = await paid(a);
    expect((await Promise.all([correct(p.id, { reference: number }), record(b, f, two)])).map((r) => r.body.result).sort()).toEqual(["ok", "same-payment"]);
    expect(await sharedNumbers()).toEqual([]);
  });

  it("a payment he was not shown, recorded between the question and his answer, is asked about", async () => {
    const shop = await store();
    const id = await send(shop, "basic", `FT-101${++n}`);
    const raw = async (reference: string) => String((await rowsOf(`INSERT INTO payments (account_id, amount, method, reference, paid_on, months) VALUES ($1, $2, 'cliq', $3, $4, 0) RETURNING id`, [shop, price("basic"), reference, today]))[0].id);
    const first = await raw(`FT-102${n}`);
    const go = { confirm: true, until: gives(await nowOf(shop), "basic").until };
    expect(asks(await answerTo(id, go))).toEqual([409, "same-payment", [[first, "amount", false]]]);
    const second = await raw(`FT-103${n}`);
    expect(asks(await answerTo(id, { ...go, others: [first] }))).toEqual([409, "same-payment", [[second, "amount", false]]]);
    const f = await form(shop, "basic", { reference: `FT-104${n}`, others: [second] });
    expect(asks(await record(shop, f))).toEqual([409, "same-payment", [[first, "amount", false]]]);
    /* saying only "another one", as pages opened before did, passes over nothing */
    expect((await answerTo(id, { ...go, again: true })).body.result).toBe("same-payment");
    expect((await answerTo(id, { ...go, others: [first, second] })).status).toBe(200);
    expect(await paid(shop)).toHaveLength(3);
  });

  it("another date than the page showed is never saved, by hand or confirming", async () => {
    const shop = await store({ plan: "growth", until: at(20), day: null });
    const { until, starts } = gives(await nowOf(shop), "pro", 2);
    expect(await record(shop, await form(shop, "pro", { until: at(400) }, 2))).toEqual({ status: 409, body: { result: "date", plan: "pro", until, starts } });
    const id = await send(shop, "pro", `FT-105${++n}`);
    expect(await answerTo(id, { confirm: true, until: at(400) })).toEqual({ status: 409, body: { result: "changed", until: gives(await nowOf(shop), "pro").until } });
    expect(await paid(shop)).toEqual([]);
    expect(await nowOf(shop)).toEqual({ plan: "growth", until: at(20), day: null });
    expect((await record(shop, await form(shop, "pro", {}, 2))).status).toBe(200);
    expect(await nowOf(shop)).toMatchObject({ plan: "growth", until: at(20), next: { plan: "pro", months: 2 } });
  });

  it("the database itself refuses a used number, however it is typed", async () => {
    const [a, b] = [await store(), await store()];
    const k = String(700_000_000 + ++n);
    const put = (shop: string, reference: string, repeats = false) => pool.query(`INSERT INTO payments (account_id, amount, method, reference, paid_on, repeats) VALUES ($1, 1, 'cliq', $2, $3, $4)`, [shop, reference, today, repeats]);
    await put(a, `FT-${k}`);
    for (const v of [`FT-${k}`, `ft ${k.slice(0, 4)} ${k.slice(4)}`, `FT${k.replace(/\d/g, (d) => "٠١٢٣٤٥٦٧٨٩"[Number(d)])}`]) await expect(put(b, v), v).rejects.toMatchObject({ code: "23505" });
    await put(b, `FT-${k}1`);
    await expect(pool.query(`UPDATE payments SET reference = $2 WHERE account_id = $1`, [b, `FT-${k}`])).rejects.toMatchObject({ code: "23505" });
    /* none typed is no number, and staff may say it is other money */
    for (const v of ["", "", "- -"]) await put(b, v);
    await put(b, `FT-${k}`, true);
    expect(await paid(b)).toHaveLength(5);
  });

  it("an older database holding one number twice starts, keeps every payment, and refuses the next", async () => {
    const [a, b] = [await store(), await store()];
    const k = `FT-106${++n}`;
    await pool.query(`ALTER TABLE payments DROP COLUMN repeats CASCADE`);
    const put = (shop: string, reference: string) => pool.query(`INSERT INTO payments (account_id, amount, method, reference, paid_on) VALUES ($1, 1, 'cliq', $2, $3)`, [shop, reference, today]);
    for (const [shop, v] of [[a, k], [b, k.toLowerCase()], [a, ` ${k} `]]) await put(shop, v);
    const { DIWAN_SCHEMA } = await import("./schema");
    for (let i = 0; i < 2; i++) await pool.query(DIWAN_SCHEMA);
    expect([...(await paid(a)), ...(await paid(b))].sort((x, y) => Number(x.id) - Number(y.id)).map((p) => p.repeats)).toEqual([false, true, true]);
    expect(await sharedNumbers()).toEqual([]);
    await expect(put(b, k)).rejects.toMatchObject({ code: "23505" });
  });
});
