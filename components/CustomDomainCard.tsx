"use client";

import { useMsg, type Msg } from "./message";
import { refreshPlan, usePlan } from "./planClient";
import { PlanLock, planLockWords } from "./PlanLock";
import { isPlanId } from "./plans";
import { useCallback, useEffect, useRef, useState } from "react";
import { CopyButton } from "./CopyButton";
import { cleanDomain, domainForPeople, type DomainInfo, type DomainProblem, type DomainState } from "./customDomain";
import { type Lang } from "./content";
import { dateText } from "./jordanTime";
import { demoActive, demoOffText } from "./demoSandbox";
import { merchantCall, onServer } from "./merchantApi";
import { whyRefused } from "./whyRefused";
import { usePublicSettings } from "./platformPublic";
import { signInAddress } from "./safe";
import { useLeaveGuard } from "./leaveGuard";
import { Skeleton } from "./Skeleton";
import { useSaveState } from "./saveState";
import { StatefulButton } from "./StatefulButton";

/* «اربط نطاقك الخاص» / "Connect your own domain" (owner, 16 Dec 2026), the Store link page's card under the free address
   (StoreLink.tsx). A merchant who already owns a domain types it (example.com), adds the records shown here where he
   manages its DNS, and Bastah checks them (app/api/shop/domain, server/customDomains.ts): a CNAME naming a value that is
   this store's alone (on www of a root domain, on the name itself for shop.example.com). The store opens at
   www.example.com, and he forwards example.com to it where he bought it; only where Bastah has a public address
   (`ipv4`) does the root have an A record too, and open the store itself. «بانتظار ربط النطاق» until the records are seen, «تم العثور على السجل. نجهّز شهادة الأمان» once they are
   right, «يعمل» once the certificate is ready and the store opens there (server/domainCertificates.ts, never by a check), «خطأ» with the
   exact record to change. When no CNAME can be seen (Cloudflare's proxy hides it), he can ask for a one-time code and add
   it as a TXT record: «تم تأكيد الملكية», which is not yet "it works". While the page is open and the domain is not working
   yet it checks again every minute, for half an hour. Until the server is set up for domains the box is greyed, with a
   line that says so.

   Diwan can switch it off (platform setting custom_domains): the card is gone and the server refuses every call. Signed
   out ("continue without an account") or in the tour nothing reaches the server: the box shows, greyed, with a note. */

const copy = {
  en: {
    title: "Connect your own domain",
    lead: "Let customers open your store at a domain you own. Your free address keeps working.",
    label: "Your domain",
    connect: "Connect domain",
    connecting: "Connecting",
    hint: "Type your domain, like example.com. Your store will open at example.com and www.example.com. A sub-name like shop.example.com works too.",
    hintWww: "Type your domain, like example.com. Your store will open at www.example.com. A sub-name like shop.example.com works too.",
    why: {
      empty: "Type your domain.",
      shape: "That isn't a domain. Type only its name, like example.com, without https:// or a page after it.",
      long: "That domain is too long.",
      ours: "This is one of Bastah's own addresses.",
      reserved: "This name doesn't work on the internet: it's kept for tests and private networks.",
    } satisfies Record<DomainProblem, string>,
    failed: "Couldn't reach Bastah. Check your connection and try again.",
    slow: "Too many tries. Wait a few minutes and try again.",
    notReady: "Connecting a domain isn't available yet: Bastah is still setting it up. Your free address works as usual.",
    owned: "Ownership confirmed",
    state: {
      update: "Needs a DNS change",
      pending: "Waiting for your domain",
      found: "Record found. Preparing the security certificate",
      active: "Working",
      error: "Error",
    } satisfies Record<DomainState, string>,
    detail: {
      update: "Each store now has its own record. Change your domain's DNS as shown below, and your domain is connected again.",
      owned: (d: string) => `We found your code, so ${d} is yours on Bastah. It doesn't open your store yet: it must also point to Bastah with the records below.`,
      pending: "We can't see your record yet. Add it as shown below; it can take from a few minutes up to 48 hours to show.",
      found: "Your domain points to Bastah. Once its security certificate (https) is ready, your store opens at it. You don't need to do anything.",
      active: (d: string, www: boolean) => (www ? `Customers can open your store at https://${d} (www.${d} opens it too).` : `Customers can open your store at https://${d}`),
      wwwWaiting: (d: string) => `${d} points to Bastah. We can't see the www record yet: add it as shown below. It can take from a few minutes up to 48 hours to show.`,
    },
    problem: {
      elsewhere: (host: string, to: string, target: string) => `The CNAME record of ${host} points to ${to}, which isn't your store's value. Change it to ${target}.`,
      "other-server": (host: string, root: boolean) =>
        root
          ? `${host} points to another server's address. Make its A record (Name @) Bastah's address shown below, and delete any other A or AAAA record on @.`
          : `${host} has an address but no CNAME record we can see. Delete its A record and add the CNAME record below. If you use Cloudflare, set Proxy status to DNS only.`,
      moved: (host: string, target: string) => `This domain moved to another Bastah store, because its DNS names that store. If it's yours, change the CNAME record of ${host} to ${target}.`,
    },
    record: (n: number) => (n > 1 ? "Add these records where you manage your domain's DNS" : "Add this record where you manage your domain's DNS"),
    seen: "Found",
    type: "Type",
    name: "Name",
    value: "Value",
    copyName: "Copy name",
    copyValue: "Copy value",
    fullName: (h: string) => `Leave TTL as it is. If the Name box asks for the whole name, type ${h}.`,
    rootNames: (d: string) => `Leave TTL as it is. @ means ${d} itself; if the Name box asks for whole names, type ${d} and www.${d}. Delete any other A or AAAA record on @ (often a parking page) and any other record on www.`,
    wwwName: (d: string) => `Leave TTL as it is. If the Name box asks for the whole name, type www.${d}. Delete any other record on www.`,
    forward: (d: string) => `Forward ${d} to https://www.${d} where you bought it (look for "Forwarding" or "Redirect"), so customers who type it without www reach your store.`,
    codeAsk: "Can't use the CNAME record?",
    codeWhy: "If your DNS hides it (Cloudflare's proxy does), show that the domain is yours with a TXT record instead.",
    codeGet: "Get a TXT code",
    codeNew: "Get a new code",
    codeGetting: "Getting it",
    codeNote: (h: string, until: string) => `Add this TXT record in the same place. If the Name box asks for the whole name, type ${h}. The code works once, until ${until}.`,
    codeOld: "Your code has expired. Get a new one and put it in the TXT record.",
    tips: "Where do I add it?",
    godaddy: "GoDaddy: My Products → your domain → DNS → Add New Record → CNAME.",
    namecheap: "Namecheap: Domain List → Manage → Advanced DNS → Add New Record → CNAME Record.",
    cloudflare: "Cloudflare: DNS → Records → Add record → CNAME, with Proxy status set to DNS only (grey cloud).",
    rootTips: [
      "GoDaddy: My Products → your domain → DNS. Edit the A record named @ (or Add New Record → A), then edit or add the CNAME record named www.",
      "Namecheap: Domain List → Manage → Advanced DNS → Add New Record: A Record for @, then CNAME Record for www.",
      "Cloudflare: DNS → Records → Add record: A for @, then CNAME for www, both with Proxy status set to DNS only (grey cloud).",
    ],
    check: "Check now",
    checking: "Checking",
    checked: "Checked",
    lastChecked: (t: string) => `Last checked ${t}.`,
    auto: "We check again every minute while this page is open.",
    couldNot: "DNS didn't answer, so nothing has changed. Try again in a minute.",
    remove: "Remove domain",
    removeTitle: (d: string) => `Remove ${d}?`,
    removeText: "Your store stops opening at this domain. Your free address keeps working, and you can connect the domain again later. Connecting it again needs a DNS change: this record's value won't work a second time.",
    removeYes: "Yes, remove it",
    cancel: "Cancel",
    guest: "Sign in to connect a domain: it's kept on Bastah's server with your account.",
    signIn: "Sign in",
  },
  /* \u2066 \u2069 in the Arabic lines: a name with a "_" in front keeps its order */
  ar: {
    title: "اربط نطاقك الخاص",
    lead: "اجعل عملاءك يفتحون متجرك على نطاق تملكه. يبقى رابطك المجاني يعمل كما هو.",
    label: "نطاقك",
    connect: "ربط النطاق",
    connecting: "جارٍ الربط",
    hint: "اكتب نطاقك، مثل example.com. سيفتح متجرك على example.com وعلى www.example.com. ويمكنك أيضًا ربط اسم فرعي مثل shop.example.com.",
    hintWww: "اكتب نطاقك، مثل example.com. سيفتح متجرك على www.example.com. ويمكنك أيضًا ربط اسم فرعي مثل shop.example.com.",
    why: {
      empty: "اكتب نطاقك.",
      shape: "هذا ليس نطاقًا. اكتب اسمه فقط، مثل example.com، بدون https:// أو صفحة بعده.",
      long: "هذا النطاق طويل جدًا.",
      ours: "هذا عنوان من عناوين بسطة.",
      reserved: "هذا الاسم لا يعمل على الإنترنت: هو مخصص للتجارب والشبكات الخاصة.",
    } satisfies Record<DomainProblem, string>,
    failed: "تعذّر الوصول إلى بسطة. تحقّق من اتصالك وحاول مرة أخرى.",
    slow: "محاولات كثيرة. انتظر بضع دقائق ثم حاول مرة أخرى.",
    notReady: "ربط النطاقات غير متاح بعد: ما زالت بسطة تجهّزه. رابطك المجاني يعمل كالمعتاد.",
    owned: "تم تأكيد الملكية",
    state: {
      update: "يحتاج إلى تعديل DNS",
      pending: "بانتظار ربط النطاق",
      found: "تم العثور على السجل. نجهّز شهادة الأمان",
      active: "يعمل",
      error: "خطأ",
    } satisfies Record<DomainState, string>,
    detail: {
      update: "صار لكل متجر سجل خاص به. عدّل إعدادات DNS لنطاقك كما في الأسفل، فيعود نطاقك مرتبطًا.",
      owned: (d: string) => `وجدنا رمزك، فالنطاق ${d} لك على بسطة. لكنه لا يفتح متجرك بعد: يجب أن يشير إلى بسطة أيضًا بالسجلات الموضّحة في الأسفل.`,
      pending: "لم نجد السجل بعد. أضِفه كما في الأسفل، وقد يستغرق ظهوره من بضع دقائق حتى 48 ساعة.",
      found: "نطاقك يشير إلى بسطة. حين تجهز شهادة الأمان (https) يفتح متجرك عليه، ولا تحتاج إلى فعل شيء.",
      active: (d: string, www: boolean) => (www ? `يستطيع عملاؤك فتح متجرك على https://${d} (ويفتحه www.${d} أيضًا).` : `يستطيع عملاؤك فتح متجرك على https://${d}`),
      wwwWaiting: (d: string) => `${d} يشير إلى بسطة. لم نجد سجل www بعد: أضِفه كما في الأسفل، وقد يستغرق ظهوره من بضع دقائق حتى 48 ساعة.`,
    },
    problem: {
      elsewhere: (host: string, to: string, target: string) => `سجل CNAME للاسم ${host} يشير إلى \u2066${to}\u2069، وهي ليست قيمة متجرك. غيّرها إلى ${target}.`,
      "other-server": (host: string, root: boolean) =>
        root
          ? `${host} يشير إلى عنوان خادم آخر. اجعل سجل A (الاسم @) يشير إلى عنوان بسطة الموضّح في الأسفل، واحذف أي سجل A أو AAAA آخر على @.`
          : `للاسم ${host} عنوان، لكن لا يظهر له سجل CNAME. احذف سجل A الخاص به وأضِف سجل CNAME الموضّح في الأسفل. إن كنت تستخدم Cloudflare، فاجعل Proxy status على DNS only.`,
      moved: (host: string, target: string) => `انتقل هذا النطاق إلى متجر آخر على بسطة، لأن إعدادات DNS له تشير إلى ذلك المتجر. إن كان نطاقك، فغيّر سجل CNAME للاسم ${host} إلى ${target}.`,
    },
    record: (n: number) => (n > 1 ? "أضِف هذه السجلات في إعدادات DNS لنطاقك" : "أضِف هذا السجل في إعدادات DNS لنطاقك"),
    seen: "موجود",
    type: "النوع",
    name: "الاسم",
    value: "القيمة",
    copyName: "نسخ الاسم",
    copyValue: "نسخ القيمة",
    fullName: (h: string) => `اترك TTL كما هو. إن طلب حقل الاسم الاسمَ كاملًا، اكتب ${h}.`,
    rootNames: (d: string) => `اترك TTL كما هو. الرمز @ يعني ${d} نفسه؛ إن طلب حقل الاسم الأسماءَ كاملة، اكتب ${d} و www.${d}. احذف أي سجل A أو AAAA آخر على @ (غالبًا صفحة مؤقتة من مزوّد النطاق) وأي سجل آخر على www.`,
    wwwName: (d: string) => `اترك TTL كما هو. إن طلب حقل الاسم الاسمَ كاملًا، اكتب www.${d}. احذف أي سجل آخر على www.`,
    forward: (d: string) => `وجّه ${d} إلى https://www.${d} من حيث اشتريته (ابحث عن Forwarding أو Redirect)، ليصل إلى متجرك من يكتبه بدون www.`,
    codeAsk: "لا تستطيع استخدام سجل CNAME؟",
    codeWhy: "إن كانت إعدادات DNS تخفيه (كما يفعل Proxy في Cloudflare)، فأثبت أن النطاق لك بسجل TXT بدلًا منه.",
    codeGet: "احصل على رمز TXT",
    codeNew: "احصل على رمز جديد",
    codeGetting: "جارٍ التجهيز",
    codeNote: (h: string, until: string) => `أضِف سجل TXT هذا في المكان نفسه. إن طلب حقل الاسم الاسمَ كاملًا، اكتب \u2066${h}\u2069. يعمل الرمز مرة واحدة، حتى ${until}.`,
    codeOld: "انتهت صلاحية رمزك. احصل على رمز جديد وضعه في سجل TXT.",
    tips: "أين أضيفه؟",
    godaddy: "GoDaddy: من My Products افتح نطاقك، ثم DNS، ثم Add New Record واختر CNAME.",
    namecheap: "Namecheap: من Domain List اضغط Manage، ثم Advanced DNS، ثم Add New Record واختر CNAME Record.",
    cloudflare: "Cloudflare: من DNS ثم Records اضغط Add record واختر CNAME، واجعل Proxy status على DNS only (السحابة الرمادية).",
    rootTips: [
      "GoDaddy: من My Products افتح نطاقك، ثم DNS. عدّل سجل A الذي اسمه @ (أو Add New Record واختر A)، ثم عدّل سجل CNAME الذي اسمه www أو أضِفه.",
      "Namecheap: من Domain List اضغط Manage، ثم Advanced DNS، ثم Add New Record: اختر A Record للاسم @، ثم CNAME Record للاسم www.",
      "Cloudflare: من DNS ثم Records اضغط Add record: سجل A للاسم @ ثم سجل CNAME للاسم www، واجعل Proxy status لكليهما على DNS only (السحابة الرمادية).",
    ],
    check: "تحقّق الآن",
    checking: "جارٍ التحقق",
    checked: "تم التحقق",
    lastChecked: (t: string) => `آخر تحقق ${t}.`,
    auto: "نعيد التحقق كل دقيقة ما دامت هذه الصفحة مفتوحة.",
    couldNot: "لم يصلنا رد من DNS، فلم يتغيّر شيء. حاول مرة أخرى بعد دقيقة.",
    remove: "إزالة النطاق",
    removeTitle: (d: string) => `هل تريد إزالة ${d}؟`,
    removeText: "لن يفتح متجرك على هذا النطاق بعد الآن، ويبقى رابطك المجاني يعمل، ويمكنك ربط النطاق مرة أخرى لاحقًا. ربطه من جديد يحتاج إلى تعديل DNS: لن تعمل قيمة هذا السجل مرة ثانية.",
    removeYes: "نعم، أزِل النطاق",
    cancel: "إلغاء",
    guest: "سجّل الدخول لربط نطاق: يُحفظ على خادم بسطة مع حسابك.",
    signIn: "تسجيل الدخول",
  },
};

/* the page's re-checks: every minute while the domain is not working yet, at most 30 times (half an hour) */
const RECHECK_MS = 60_000;
const RECHECKS = 30;

/* the two-tone globe of the card's title (owner's icon rule: Dark outline, one Lavender-tint shape) */
const globeIcon = (
  <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="var(--icon-line)" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <circle cx="12" cy="12" r="9" fill="var(--icon-tint)" />
    <path d="M3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3Z" />
  </svg>
);

/* the card's labels are the home page's order-status rectangle (dashHome.css .dh-st), never a pill (owner, 30 Dec 2026) */
const LABEL = "rounded-[7px] px-[9px] py-0.5 text-[12px] font-semibold leading-[18px]";
/* each state's colours: amber while waiting, lavender once found, green working, red on a problem (status colours) */
const LABEL_COLOUR: Record<DomainState, string> = {
  update: "bg-dk-warn-tint text-dk-warn",
  pending: "bg-dk-warn-tint text-dk-warn",
  found: "bg-dk-tint text-dk-brand-ink",
  active: "bg-dk-good-tint text-dk-good",
  error: "bg-dk-bad-tint text-dk-bad",
};

/* what the server said about a call: its answer kept, or the line to show */
type Said = { domain: DomainInfo | null; ready: boolean; ipv4: string[]; ipv6: string[]; on: boolean; checked?: boolean } | { error: Msg };

/* a list of addresses from the server's answer */
const addrList = (x: unknown): string[] => (Array.isArray(x) && x.every((v) => typeof v === "string") ? (x as string[]) : []);

type DnsRecord = { type: string; name: string; value: string; ok: boolean };

/* the DNS records to add, one row each; the column names show once on wide screens, in every row on narrow ones */
function RecordTable({ c, records }: { c: (typeof copy)[Lang]; records: DnsRecord[] }) {
  return (
    <div className="divide-y divide-dk-line overflow-hidden rounded-[14px] border border-dk-line">
      {records.map((r, i) => (
        <dl key={`${r.type}-${r.name}-${r.value}`} className="grid divide-y divide-dk-line text-sm sm:grid-cols-[136px_minmax(0,1fr)_minmax(0,1.6fr)] sm:divide-x sm:divide-y-0 sm:rtl:divide-x-reverse">
          <div className="min-w-0 px-4 py-2.5">
            <dt className={`text-[11.5px] font-semibold text-muted ${i > 0 ? "sm:hidden" : ""}`}>{c.type}</dt>
            <dd className="mt-0.5 flex h-9 items-center gap-2">
              <span dir="ltr" className="font-mono text-[13px] font-semibold">{r.type}</span>
              {r.ok && (
                <span className={`${LABEL} inline-flex items-center gap-1 whitespace-nowrap bg-dk-good-tint text-dk-good`}>
                  <svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="m5 12 5 5 9-10" />
                  </svg>
                  {c.seen}
                </span>
              )}
            </dd>
          </div>
          <div className="min-w-0 px-4 py-2.5">
            <dt className={`text-[11.5px] font-semibold text-muted ${i > 0 ? "sm:hidden" : ""}`}>{c.name}</dt>
            <dd className="mt-0.5 flex items-center gap-1">
              <span dir="ltr" className="min-w-0 flex-1 truncate font-mono text-[13px] font-semibold rtl:text-right">{r.name}</span>
              <CopyButton value={r.name} size="icon" label={c.copyName} />
            </dd>
          </div>
          <div className="min-w-0 px-4 py-2.5">
            <dt className={`text-[11.5px] font-semibold text-muted ${i > 0 ? "sm:hidden" : ""}`}>{c.value}</dt>
            <dd className="mt-0.5 flex items-center gap-1">
              <span dir="ltr" className="min-w-0 flex-1 break-all font-mono text-[13px] font-semibold rtl:text-right">{r.value}</span>
              <CopyButton value={r.value} size="icon" label={c.copyValue} />
            </dd>
          </div>
        </dl>
      ))}
    </div>
  );
}

export function CustomDomainCard({ lang }: { lang: Lang }) {
  const c = copy[lang];
  const plan = usePlan();
  const on = usePublicSettings().custom_domains.on;
  /* where the page is: signed in (calls go to the server), the tour, or a guest/signed-out browser (nothing is sent) */
  const [mode, setMode] = useState<"server" | "tour" | "guest" | null>(null);
  const [loaded, setLoaded] = useState(false);
  /* the server's switch (the public settings may be a minute old) */
  const [serverOn, setServerOn] = useState(true);
  const [info, setInfo] = useState<DomainInfo | null>(null);
  /* the server is set up to connect domains (app/api/shop/domain `ready`) */
  const [ready, setReady] = useState(true);
  /* Bastah's server addresses a root domain's A (and AAAA) records name */
  const [ipv4, setIpv4] = useState<string[]>([]);
  const [ipv6, setIpv6] = useState<string[]>([]);
  const [draft, setDraft] = useState("");
  const [touched, setTouched] = useState(false);
  const [sayError, setSayError] = useMsg(lang);
  const [couldNot, setCouldNot] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const saving = useSaveState();
  const checking = useSaveState();
  const removing = useSaveState();
  const coding = useSaveState();
  const busy = useRef(false);
  useLeaveGuard(mode === "server" && !info && draft.trim() !== "");

  useEffect(() => {
    setMode(demoActive() ? "tour" : onServer() ? "server" : "guest");
  }, []);

  /* one call to app/api/shop/domain */
  const call = useCallback(
    async (method: "GET" | "PUT" | "POST" | "PATCH" | "DELETE", body?: unknown): Promise<Said> => {
      const r = await merchantCall("/api/shop/domain", method, body);
      if (!r) return { error: (l) => copy[l].failed };
      const d = r.data;
      if (r.status === 429) return { error: (l) => copy[l].slow };
      if (r.status === 403 && d.result === "off") return { domain: null, ready: true, ipv4: [], ipv6: [], on: false };
      /* not in his plan, which this page did not know yet or which changed since: read again, so the card says it too */
      if (r.status === 403 && d.result === "plan") {
        void refreshPlan();
        return { error: (l) => `${planLockWords[l].title("ownDomain", isPlanId(d.plan) ? d.plan : null)}.` };
      }
      if (r.status === 400 && d.result === "invalid") return { error: (l) => copy[l].why[d.why as DomainProblem] ?? copy[l].why.shape };
      /* no domain any more, not set up, or shown to be his meanwhile: the answer says where it stands */
      const known = r.status === 200 || (r.status === 404 && d.result === "none") || (r.status === 503 && d.result === "not-ready") || (r.status === 409 && d.result === "verified");
      if (!known) return { error: (l) => whyRefused(l, r) || copy[l].failed };
      return {
        domain: (d.domain as DomainInfo | null) ?? null,
        ready: d.ready !== false,
        ipv4: addrList(d.ipv4),
        ipv6: addrList(d.ipv6),
        on: d.on !== false,
        checked: d.checked as boolean | undefined,
      };
    },
    [],
  );
  const take = (s: Said): boolean => {
    if ("error" in s) {
      setSayError(s.error);
      return false;
    }
    setServerOn(s.on);
    setInfo(s.domain);
    setReady(s.ready);
    setIpv4(s.ipv4);
    setIpv6(s.ipv6);
    setSayError("");
    setCouldNot(s.checked === false);
    return true;
  };

  /* his domain, once the page knows it is signed in */
  useEffect(() => {
    if (mode === null) return;
    if (mode !== "server" || !on) {
      setLoaded(true);
      return;
    }
    let gone = false;
    void call("GET").then((s) => {
      if (gone) return;
      take(s);
      setLoaded(true);
    });
    return () => {
      gone = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, on]);

  /* the minute's own check while it runs (up to a few seconds): a press of Connect or Remove waits for it, shown as
     loading, instead of being dropped */
  const checkRunning = useRef<Promise<unknown> | null>(null);
  const afterCheck = async () => {
    const running = checkRunning.current;
    if (running) await running.catch(() => {});
  };

  const recheck = useCallback(
    async (byHand: boolean) => {
      if (busy.current) return;
      busy.current = true;
      if (byHand) checking.start();
      try {
        const asked = call("POST");
        checkRunning.current = asked;
        const s = await asked;
        const ok = take(s);
        if (byHand) checking.finish(ok && !("error" in s) && s.checked !== false);
      } finally {
        checkRunning.current = null;
        busy.current = false;
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [call],
  );

  /* the page's own re-checks while the domain is not working yet and the tab is in view */
  const status = info?.status;
  useEffect(() => {
    if (mode !== "server" || !ready || !info || status === "active") return;
    let n = 0;
    const t = setInterval(() => {
      if (document.visibilityState !== "visible" || ++n > RECHECKS) return;
      void recheck(false);
    }, RECHECK_MS);
    return () => clearInterval(t);
  }, [mode, ready, info?.domain, status, recheck]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!on || !serverOn) return null;

  const clean = cleanDomain(draft);
  const problem = !clean.ok ? clean.why : null;
  const showProblem = touched && problem && problem !== "empty";
  const live = mode === "server" && ready;
  const canConnect = live && clean.ok && saving.state !== "loading";

  const connect = async () => {
    setTouched(true);
    if (!canConnect || !clean.ok) return;
    saving.start();
    await afterCheck();
    if (busy.current) return saving.finish(false);
    busy.current = true;
    try {
      const ok = take(await call("PUT", { domain: clean.host }));
      saving.finish(ok);
      if (ok) {
        setDraft("");
        setTouched(false);
      }
    } finally {
      busy.current = false;
    }
  };

  const remove = async () => {
    if (removing.state === "loading") return;
    removing.start();
    await afterCheck();
    if (busy.current) return removing.finish(false);
    busy.current = true;
    try {
      const ok = take(await call("DELETE"));
      removing.finish(ok);
      if (ok) setConfirming(false);
    } finally {
      busy.current = false;
    }
  };

  /* a new code for the TXT record */
  const getCode = async () => {
    if (coding.state === "loading") return;
    coding.start();
    await afterCheck();
    if (busy.current) return coding.finish(false);
    busy.current = true;
    try {
      coding.finish(take(await call("PATCH")));
    } finally {
      busy.current = false;
    }
  };

  const shown = info ? domainForPeople(info.domain) : "";
  const target = info?.cname.target ?? null;
  /* the root points at Bastah's own address too; else its www is the one that opens the store */
  const rootToo = !!info?.root && ipv4.length > 0;
  const opens = info ? domainForPeople(info.opens) : "";
  /* shown to be his by the TXT code: his, but not yet pointing here as far as a check can tell */
  const owned = info?.status === "found" && info.proof === "txt";
  const stateWord = !info ? "" : owned ? c.owned : c.state[info.status];
  /* one CNAME (www's of a root domain, or the sub-name's), and with `rootToo` A (and AAAA) for "@". ok: the last check
     found it right */
  const records: DnsRecord[] =
    info && target
      ? [
          ...(rootToo ? [...ipv4.map((ip) => ({ type: "A", name: "@", value: ip, ok: info.rootOk })), ...ipv6.map((ip) => ({ type: "AAAA", name: "@", value: ip, ok: info.rootOk }))] : []),
          { type: "CNAME", name: info.cname.name, value: target, ok: info.cname.state === "found" },
        ]
      : [];
  /* the TXT way, only while the last check saw no CNAME at all */
  const codeWay = !!info && !info.verifiedAt && (info.cname.state === "none" || info.cname.state === "other-server");
  const when = (iso: string) => dateText(iso, lang, "dayMonthShortTime");
  const detail = !info
    ? ""
    : !ready
      ? c.notReady
      : info.status === "error"
        ? info.problem === "elsewhere"
          ? c.problem.elsewhere(domainForPeople(info.cname.host), info.pointsTo ?? "?", target ?? "?")
          : info.problem === "moved"
            ? c.problem.moved(domainForPeople(info.cname.host), target ?? "?")
            : info.problem === "www"
              ? c.problem["other-server"](domainForPeople(info.cname.host), false)
              : c.problem["other-server"](shown, info.root)
        : info.status === "active"
          ? c.detail.active(opens, rootToo)
          : owned
            ? c.detail.owned(shown)
            : info.status === "pending" && rootToo && info.rootOk
              ? c.detail.wwwWaiting(shown)
              : c.detail[info.status];

  return (
    <section aria-labelledby="domain-title" className="rounded-[18px] border border-dk-line bg-card p-5 animate-[sp-up_.7s_cubic-bezier(.22,1,.36,1)_.08s_both]">
      <div className="flex flex-wrap items-start gap-3">
        <span className="mt-0.5 flex-none">{globeIcon}</span>
        <div className="min-w-0 flex-[1_1_10rem]">
          <h2 id="domain-title" className="text-base font-semibold">{c.title}</h2>
          <p className="mt-1 max-w-[620px] text-[13px] text-muted">{c.lead}</p>
        </div>
        {info && (
          <span className={`${LABEL} inline-block ${LABEL_COLOUR[info.status]}`}>{stateWord}</span>
        )}
      </div>

      {!loaded ? (
        <>
          <Skeleton className="mt-4 h-12 w-full rounded-[14px] max-md:h-[48px]" />
          <div className="mt-2 grid h-[47px] content-evenly min-[410px]:h-[23px] ltr:h-[37px] md:hidden">
            <Skeleton className="h-3 w-full !rounded-md" />
            <Skeleton className="h-3 w-2/3 !rounded-md min-[410px]:rtl:hidden" />
          </div>
        </>
      ) : !info && plan && !plan.features.ownDomain ? (
        /* not in his plan; a domain already connected stays and works (app/api/shop/domain) */
        <PlanLock
          lang={lang}
          feature="ownDomain"
          plan={plan.from.ownDomain}
          text={lang === "ar" ? "اربط نطاقك مثل example.com بمتجرك. رابط متجرك على بسطة يعمل كما هو." : "Connect a domain like example.com to your store. Your store's Bastah link keeps working."}
          className="mt-4 !bg-dk-soft"
        />
      ) : !info ? (
        /* ---------- no domain yet: the box to type it ---------- */
        <div className="mt-4">
          <form
            data-demo-quiet={mode === "tour" ? "" : undefined}
            onSubmit={(e) => {
              e.preventDefault();
              void connect();
            }}
            dir="ltr"
            className={`flex items-center overflow-hidden rounded-[14px] border transition ${live ? "bg-card" : "bg-dk-soft"} focus-within:shadow-[0_0_0_3px_rgb(var(--primary)/.15)] ${showProblem ? "border-dk-bad/60" : "border-control focus-within:border-primary"}`}
          >
            <span className="flex-none bg-dk-soft px-3.5 py-3 text-sm text-muted">https://</span>
            <input
              value={draft}
              disabled={!live}
              readOnly={saving.state === "loading"}
              title={mode === "tour" ? demoOffText(lang) : undefined}
              onChange={(e) => {
                setDraft(e.target.value.slice(0, 260));
                setSayError("");
              }}
              onBlur={() => draft && setTouched(true)}
              placeholder="example.com"
              spellCheck={false}
              autoCapitalize="none"
              autoComplete="off"
              inputMode="url"
              aria-label={c.label}
              aria-invalid={!!showProblem}
              aria-describedby="domain-msg"
              className="h-[46px] min-w-0 flex-1 bg-transparent px-3 text-sm outline-none placeholder:text-muted/70"
            />
            <StatefulButton
              type="submit"
              state={saving.state}
              disabled={!canConnect}
              loadingText={c.connecting}
              title={mode === "tour" ? demoOffText(lang) : undefined}
              className="me-2 flex-none whitespace-nowrap rounded-full bg-btn-ink px-3.5 py-1.5 text-xs font-semibold text-white transition enabled:hover:bg-btn-ink-hover disabled:cursor-not-allowed disabled:opacity-40"
            >
              {c.connect}
            </StatefulButton>
          </form>
          <p id="domain-msg" role="status" className={sayError || showProblem ? "mt-2 text-[13px] font-semibold text-dk-bad" : "mt-2 text-[12.5px] text-muted"}>
            {sayError || (!ready ? c.notReady : showProblem ? c.why[problem] : ipv4.length ? c.hint : c.hintWww)}
          </p>
          {mode === "tour" && <p className="mt-1 text-[12.5px] text-muted">{demoOffText(lang)}</p>}
          {mode === "guest" && (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-[14px] bg-dk-soft px-4 py-3">
              <p className="text-[13px] text-muted">{c.guest}</p>
              <a href={signInAddress("/store-link")} className="rounded-full border border-dk-line bg-white px-4 py-1.5 text-[12.5px] font-semibold transition hover:bg-dk-soft">{c.signIn}</a>
            </div>
          )}
        </div>
      ) : (
        /* ---------- his domain: where it stands, the record to add, check and remove ---------- */
        <div className="mt-4 space-y-4">
          <div className={`rounded-[14px] px-4 py-3 ${info.status === "error" ? "bg-dk-bad-tint/60" : info.status === "active" ? "bg-dk-good-tint/60" : "bg-dk-soft"}`}>
            <p dir="ltr" className="truncate text-[15px] font-semibold rtl:text-right" title={shown}>{shown}</p>
            <p role="status" className="mt-1 text-[13px] text-fg/80 [overflow-wrap:anywhere]">
              <span className="font-semibold">{stateWord}:</span> {detail}
            </p>
          </div>

          {ready && info.status !== "active" && records.length > 0 && (
            <div>
              <h3 className="mb-2 text-[13.5px] font-semibold">{c.record(records.length)}</h3>
              <RecordTable c={c} records={records} />
              <p className="mt-2 text-[12.5px] text-muted">{rootToo ? c.rootNames(info.domain) : info.root ? c.wwwName(info.domain) : c.fullName(info.domain)}</p>
              <details className="group mt-3 rounded-[14px] bg-dk-soft px-4 py-2.5">
                <summary className="cursor-pointer list-none text-[13px] font-semibold marker:hidden [&::-webkit-details-marker]:hidden">
                  <span className="inline-flex items-center gap-1.5">
                    <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="transition-transform group-open:rotate-90 rtl:-scale-x-100">
                      <path d="m9 6 6 6-6 6" />
                    </svg>
                    {c.tips}
                  </span>
                </summary>
                <ul className="mt-2 space-y-1.5 text-[12.5px] text-fg/80">
                  {(rootToo ? c.rootTips : [c.godaddy, c.namecheap, c.cloudflare]).map((tip) => (
                    <li key={tip}>{tip}</li>
                  ))}
                </ul>
              </details>
              {codeWay && (
                <div className="mt-3 rounded-[14px] bg-dk-soft px-4 py-3">
                  <h3 className="text-[13px] font-semibold">{c.codeAsk}</h3>
                  <p className="mt-1 text-[12.5px] text-fg/80">{info.txt?.expired ? c.codeOld : c.codeWhy}</p>
                  {info.txt && !info.txt.expired && (
                    <div className="mt-3">
                      <RecordTable c={c} records={[{ type: "TXT", name: info.txt.name, value: info.txt.value, ok: false }]} />
                      <p className="mt-2 text-[12.5px] text-muted">{c.codeNote(info.txt.host, when(info.txt.expiresAt))}</p>
                    </div>
                  )}
                  <StatefulButton type="button" state={coding.state} onClick={() => void getCode()} loadingText={c.codeGetting} className="mt-3 h-10 rounded-full border border-dk-line bg-white px-5 text-[13px] font-semibold transition enabled:hover:bg-dk-soft">
                    {info.txt ? c.codeNew : c.codeGet}
                  </StatefulButton>
                </div>
              )}
            </div>
          )}

          {ready && info.root && !rootToo && <p className="text-[12.5px] text-fg/80 [overflow-wrap:anywhere]">{c.forward(shown)}</p>}

          {couldNot && ready && <p role="status" className="text-[13px] font-semibold text-dk-warn">{c.couldNot}</p>}
          {sayError && <p role="status" className="text-[13px] font-semibold text-dk-bad">{sayError}</p>}

          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            {ready && info.status !== "active" && (
              <StatefulButton
                type="button"
                state={checking.state}
                onClick={() => void recheck(true)}
                loadingText={c.checking}
                successText={c.checked}
                className="h-10 rounded-full bg-btn-ink px-5 text-[13px] font-semibold text-white transition enabled:hover:bg-btn-ink-hover"
              >
                {c.check}
              </StatefulButton>
            )}
            <p className="order-last w-full min-w-0 text-[12px] text-muted sm:order-none sm:w-auto sm:flex-1">
              {info.checkedAt ? c.lastChecked(when(info.checkedAt)) : ""} {ready && info.status !== "active" && c.auto}
            </p>
            {!confirming && (
              <button type="button" onClick={() => setConfirming(true)} className="h-10 rounded-full border border-dk-line bg-white px-4 text-[13px] font-semibold text-dk-bad transition hover:bg-dk-bad-tint/50">
                {c.remove}
              </button>
            )}
          </div>

          {confirming && (
            <div role="alertdialog" aria-labelledby="domain-rm-title" aria-describedby="domain-rm-text" className="rounded-[14px] bg-amber-500/10 px-4 py-4 ring-1 ring-amber-500/30 animate-[sp-up_.35s_cubic-bezier(.22,1,.36,1)_both]">
              <p id="domain-rm-title" className="text-sm font-bold">{c.removeTitle(shown)}</p>
              <p id="domain-rm-text" className="mt-1 text-sm text-fg/80">{c.removeText}</p>
              <div className="mt-4 flex flex-wrap gap-3">
                <StatefulButton type="button" autoFocus state={removing.state} onClick={() => void remove()} className="h-10 rounded-full bg-btn-ink px-5 text-[13px] font-semibold text-white transition enabled:hover:bg-btn-ink-hover">{c.removeYes}</StatefulButton>
                <button type="button" disabled={removing.state === "loading"} onClick={() => (setConfirming(false), setSayError(""))} className="h-10 rounded-full border border-dk-line bg-white px-5 text-[13px] font-semibold transition enabled:hover:bg-dk-soft disabled:opacity-60">{c.cancel}</button>
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
