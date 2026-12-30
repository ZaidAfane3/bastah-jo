import type { NextRequest, NextResponse } from "next/server";
import { accountBusy, answer, currentAccount, guarded, otherAccount, readJsonOr, sameOrigin, signedOut, tooManyFor, unreadable, type SessionAccount } from "@/server/auth";
import { readSetting } from "@/server/settings";
import { planHas, planOf, planRefusal } from "@/server/plans";
import { checkDomain, claimDomain, domainAddresses, domainInfo, domainsReady, newTxtCode, onlyTyped, removeDomain, storeDomain } from "@/server/customDomains";

export const dynamic = "force-dynamic";

/* «اربط نطاقك الخاص» / "Connect your own domain" (owner, 16 and 30 Dec 2026; components/CustomDomainCard.tsx,
   server/customDomains.ts): the store's own domain, shown to be its by the domain's own DNS.

   GET: { on, ready, ipv4, ipv6, domain: DomainInfo | null }: whether Diwan has it on; whether the server is set up for it
   (server/customDomains.ts domainsReady), Bastah's server addresses, if it has any, which a root domain's A (and AAAA) records must name
   (ipv6 empty: no AAAA record), and his domain with its records and where it stands.
   PUT { domain }: keeps the domain as the one he connects (in place of any he had; www.example.com is kept as
   example.com) and checks it at once. Refused: 400 "invalid" with why (components/customDomain.ts DomainProblem), 403
   "plan" (his plan has no own domain; POST and PATCH too, for a domain he only typed).
   POST: checks his domain with DNS now ("Check now", and the page's own re-checks).
   PATCH: a new one-time code for the TXT record (7 days), then a check. 409 "verified" when the domain is his already.
   PUT, POST and PATCH answer checked: false when DNS gave no full answer (nothing changed: he tries again), 404 "none"
   when he has no domain, and 503 "not-ready" while the server is not set up.
   DELETE: forgets his domain.

   Every call: signed in, the page's account is the session's (409 "other-account"), a change only from Bastah's own pages
   (403 "forbidden"), not suspended (423), within the merchant routes' ceiling and this route's limits (429 "slow-down"),
   and Diwan has it on (platform setting custom_domains; off: 403 "off", GET answers with on false). The checks only ask
   DNS, never open the domain. A guest ("continue without an account") gets 401 like any visitor. */

async function domainCall(req: NextRequest, limit: { name: string; max: number; minutes: number } | null, offOk = false): Promise<{ a: SessionAccount; on: boolean } | NextResponse> {
  if (req.method !== "GET" && !sameOrigin(req)) return answer({ result: "forbidden" }, 403);
  const a = await currentAccount(req);
  if (!a) return signedOut(req);
  if (otherAccount(req, a)) return answer({ result: "other-account" }, 409);
  if (accountBusy(a.id, req)) return answer({ result: "slow-down" }, 429);
  if (limit && tooManyFor(`${limit.name}:${a.id}`, limit.max, limit.minutes)) return answer({ result: "slow-down" }, 429);
  const { on } = await readSetting("custom_domains");
  if (!on && !offOk) return answer({ result: "off" }, 403);
  if (req.method !== "GET" && a.suspended) return answer({ result: "suspended" }, 423);
  return { a, on };
}

/* what every answer carries */
async function state(accountId: string | null) {
  const { v4, v6 } = domainAddresses();
  return { ready: domainsReady(), ipv4: v4, ipv6: v6, domain: accountId ? await domainInfo(accountId) : null };
}
/* checks his domain and answers with where it stands */
async function checkedNow(accountId: string) {
  const checked = await checkDomain(accountId);
  return answer({ result: checked === null ? "none" : "ok", on: true, checked: checked ?? false, ...(await state(accountId)) }, checked === null ? 404 : 200);
}
/* a domain he typed while his plan had it is not connected once it doesn't; one that is his goes on being checked */
async function planNeeded(accountId: string) {
  const plan = await planOf(accountId);
  return !planHas(plan, "ownDomain") && (await onlyTyped(accountId)) ? answer(planRefusal(plan, "ownDomain"), 403) : null;
}
const notReady = async (accountId: string) => answer({ result: "not-ready", on: true, ...(await state(accountId)) }, 503);

export const GET = guarded(async (req: NextRequest) => {
  const g = await domainCall(req, { name: "domain-read", max: 120, minutes: 10 }, true);
  if (!("a" in g)) return g;
  return answer({ result: "ok", on: g.on, ...(await state(g.on ? g.a.id : null)) });
});

export const PUT = guarded(async (req: NextRequest) => {
  const g = await domainCall(req, { name: "domain-save", max: 20, minutes: 15 });
  if (!("a" in g)) return g;
  /* connecting one needs a plan that has it (server/plans.ts); a domain already connected keeps working, is still
     checked and can be removed */
  const plan = await planOf(g.a.id);
  if (!planHas(plan, "ownDomain")) return answer(planRefusal(plan, "ownDomain"), 403);
  if (!domainsReady()) return notReady(g.a.id);
  const read = await readJsonOr(req, 2_000);
  if (!("body" in read)) return unreadable(read.why);
  const clean = storeDomain(read.body.domain);
  if (!clean.ok) return answer({ result: "invalid", why: clean.why }, 400);
  await claimDomain(g.a.id, clean.host);
  return checkedNow(g.a.id);
});

export const POST = guarded(async (req: NextRequest) => {
  /* "Check now" and the page's re-checks (every minute while it is open, for a while): each one asks DNS */
  const g = await domainCall(req, { name: "domain-check", max: 40, minutes: 15 });
  if (!("a" in g)) return g;
  if (!domainsReady()) return notReady(g.a.id);
  return (await planNeeded(g.a.id)) ?? checkedNow(g.a.id);
});

export const PATCH = guarded(async (req: NextRequest) => {
  const g = await domainCall(req, { name: "domain-save", max: 20, minutes: 15 });
  if (!("a" in g)) return g;
  if (!domainsReady()) return notReady(g.a.id);
  const refused = await planNeeded(g.a.id);
  if (refused) return refused;
  if (!(await newTxtCode(g.a.id))) {
    const s = await state(g.a.id);
    return answer({ result: s.domain ? "verified" : "none", on: true, ...s }, s.domain ? 409 : 404);
  }
  return checkedNow(g.a.id);
});

export const DELETE = guarded(async (req: NextRequest) => {
  const g = await domainCall(req, { name: "domain-save", max: 20, minutes: 15 });
  if (!("a" in g)) return g;
  await removeDomain(g.a.id);
  return answer({ result: "ok", on: true, ...(await state(null)) });
});
