import { AI_APP_IDS, type AiAppId } from "./aiApps";
import { KeptRoomScript } from "./keptRoom";
import { HOME_ROOM, ListTopShape, NoneShape, OrderCardsShape, ProductRowsShape, WalletCardShape } from "./listShapes";
import { Skeleton } from "./Skeleton";
import { MyThemeCardShape, ThemeCardShape } from "./ThemeSkeletons";

/* The merchant dashboard's loading screens (app/<page>/loading.tsx), one per page: the frame (sidebar and top bar) is the
   same everywhere and drawn with the real shell's own classes (DashboardBar.tsx: .dk-side, .dk-logo, .dk-nav, .dk-subs,
   .dk-side-foot, .dk-top in globals.css), so the menu rows and the bar's buttons sit exactly where the page puts them;
   each page then has its own body in its own <main> (the page's own width and padding), shaped like what it draws first,
   so nothing jumps when the page arrives. Greys only (the .skeleton shimmer, bg-soft, dk-line); no brand colour.
   Sizes in px come from the pages measured at 1440 x 900 (16 Dec 2026). */

export type DashVariant =
  | "home"
  | "onboarding"
  | "orders"
  | "archive"
  | "returns"
  | "invoice"
  | "products"
  | "reports"
  | "wallet"
  | "reminders"
  | "repurchase"
  | "delivery"
  | "themes"
  | "myThemes"
  | "discounts"
  | "support"
  | "campaigns"
  | "results"
  | "notices"
  | "abandoned"
  | "settings"
  | "notifications"
  | "plan"
  | "credits"
  | "payments"
  | "design"
  | "link"
  | "apps"
  | "app"
  | "appClaude"
  | "appChatgpt"
  | "appPerplexity"
  | "appPixel"
  | "policies"
  | "pages"
  | "fromBastah"
  | "fromBastahPage"
  /* the 2-step cover's plain page (TwoStepPrompt.tsx), for the pages without their own shape there */
  | "form";

/* ------------------------------------------------------------------ the frame */

/* the menu holding the open page starts open (DashboardBar openKey): its place among the 9 rows and how many
   sub-pages it has (dashMenu.tsx; apps.test.tsx checks they agree) */
export const GROUPS = { orders: [1, 3], products: [2, 2], marketing: [4, 6], store: [5, 5], pages: [6, 2] } as const;
type Group = keyof typeof GROUPS;
/* the 9 rows: Home, Orders, Products, Wallet, Marketing, Store, Info pages, Reports, Connect Apps (the 4 groups have a chevron) */
const NAV_W = ["w-11", "w-12", "w-16", "w-12", "w-16", "w-10", "w-[4.5rem]", "w-14", "w-20"];
const HAS_SUB = [false, true, true, false, true, true, true, false, false];
const SUB_W = ["w-28", "w-20", "w-24", "w-28", "w-32", "w-28"];
/* an empty character keeps each row at the real row's line height (14px x 1.55, 13px x 1.55 for sub-pages) */
const Z = "​";

function NavRow({ w, chev = false }: { w: string; chev?: boolean }) {
  return (
    <div className="dk-nav">
      <Skeleton className="h-5 w-5 shrink-0 !rounded-md" />
      <div className="flex min-w-0 flex-1 items-center">
        {Z}
        <Skeleton className={`h-3 !rounded-md ${w}`} />
      </div>
      {chev && <Skeleton className="h-3.5 w-3.5 shrink-0 !rounded" />}
    </div>
  );
}

function Frame({ main, group, crumb = "w-20", children }: { main: string; group?: Group; crumb?: string; children: React.ReactNode }) {
  const open = group ? GROUPS[group] : null;
  return (
    <div role="status" aria-label="Loading" className="dash min-h-screen bg-page">
      {/* the room the page itself will start with, known before this is painted */}
      <KeptRoomScript />
      {/* Sidebar: the logo (40px tall in its 4/8/14 padding), the 9 rows 3px apart with the open menu's sub-pages under its
          row, then Help and Settings, a line and the fold button at the foot */}
      <aside aria-hidden className="dk-side fixed inset-y-0 start-0 z-40 hidden w-[var(--side-w)] flex-col lg:flex">
        <div className="dk-logo">
          <Skeleton className="h-10 w-[104px] !rounded-lg" />
        </div>
        <div className="flex flex-1 flex-col gap-[3px] overflow-hidden">
          {NAV_W.map((w, i) => (
            <div key={i}>
              <NavRow w={w} chev={HAS_SUB[i]} />
              {open && open[0] === i && (
                <div className="dk-subs open">
                  <ul>
                    {Array.from({ length: open[1] }, (_, j) => (
                      <li key={j}>
                        <span>
                          {Z}
                          <Skeleton className={`h-2.5 !rounded-md ${SUB_W[j % SUB_W.length]}`} />
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          ))}
        </div>
        <div className="dk-side-foot">
          <NavRow w="w-12" />
          <NavRow w="w-16" />
          <div className="dk-sf-row">
            <Skeleton className="me-1.5 h-8 w-8 !rounded-[9px]" />
          </div>
        </div>
      </aside>

      {/* Top bar: the trail (Bastah / page) at the start; the search pill, support, bell and the account chip at the end.
          On a phone, as there: the page's name alone, the search a round button, the courier proof's room (globals.css
          .dk-proof-room, for a merchant who has one), the bell and the account */}
      <div className="dk-top sticky top-0 z-[35]">
        <div className="flex min-h-[62px] items-center gap-x-3 px-5 py-3 md:px-7">
          <Skeleton className="h-[38px] w-[38px] shrink-0 !rounded-full max-md:h-[44px] max-md:w-[44px] lg:hidden" />
          <div className="flex min-w-0 items-center gap-1.5">
            <Skeleton className="h-3 w-11 !rounded-md max-md:hidden" />
            <Skeleton className="h-3 w-1 !rounded-sm max-md:hidden" />
            <Skeleton className={`h-3 !rounded-md ${crumb}`} />
          </div>
          <Skeleton className="ms-auto h-[44px] w-[44px] flex-none !rounded-full md:h-[40px] md:w-[284px]" />
          <div className="flex shrink-0 items-center gap-1.5 md:gap-2.5">
            <span className="dk-proof-room md:!hidden">
              <Skeleton className="h-full w-full !rounded-lg" />
            </span>
            <Skeleton className="h-[38px] w-[38px] !rounded-full max-md:hidden" />
            <Skeleton className="h-[38px] w-[38px] !rounded-full max-md:h-[44px] max-md:w-[44px]" />
            <Skeleton className="h-[38px] w-[130px] !rounded-full max-md:h-[44px] max-md:w-[44px]" />
          </div>
        </div>
      </div>
      {/* (the tour's dark bar, on a phone: DemoBoot.tsx DemoStrip; /demo's own loading screen draws it itself) */}
      <div className="tour-room" />

      <main className={main}>{children}</main>
    </div>
  );
}

/* the pages' own <main> boxes */
const WIDE = "mx-auto max-w-[1720px] px-5 py-8 md:px-10";
const MID = "mx-auto max-w-[1280px] px-5 pb-[60px] pt-[26px] md:px-7";
const NARROW = "mx-auto max-w-[860px] px-5 py-8 md:px-10";
const THEMES = "mx-auto max-w-[1100px] px-5 py-8 md:px-10";

/* ------------------------------------------------------------------ shared pieces */

/** a line of text of height `h` (its line box) with a bar of `bar` in it */
/* Arabic words sit on taller lines than English ones (the Arabic fonts are taller): `ar` is the line's height in Arabic,
   by default 12px more for a title and 6px more for a line of words, as the pages measure */
/* `phone`: the line's own height on a phone, in English and Arabic; `icon`: the title has its page's 38px icon there */
function Line({ h, ar, w, bar = "h-4", phone, icon, className = "" }: { h: number; ar?: number; w: string; bar?: string; phone?: [number, number]; icon?: boolean; className?: string }) {
  const hAr = ar ?? h + (h >= 36 ? 12 : 6);
  /* a page's title (its bar is the tall one) is 26px on a phone, not 32 */
  const small = phone ? " max-md:h-[var(--ph)] max-md:rtl:h-[var(--ph-ar)]" : bar === "h-8" ? " max-md:h-[calc(var(--lh)*.81)] max-md:rtl:h-[calc(var(--lh-ar)*.81)]" : "";
  return (
    <div
      className={`flex h-[var(--lh)] items-center rtl:h-[var(--lh-ar)]${small} ${className}`}
      style={{ "--lh": `${h}px`, "--lh-ar": `${hAr}px`, ...(phone && { "--ph": `${phone[0]}px`, "--ph-ar": `${phone[1]}px` }) } as React.CSSProperties}
    >
      {icon && <Skeleton className="me-[11px] h-[38px] w-[38px] shrink-0 md:hidden" />}
      <Skeleton className={`${bar} ${w} max-w-full !rounded-md`} />
    </div>
  );
}

/** the eyebrow chip over a page title (12.5px words in 7/14 padding: 29px); a phone has none */
const Chip = ({ w = "w-24", className = "" }: { w?: string; className?: string }) => <Skeleton className={`h-[29px] ${w} !rounded-full max-md:hidden ${className}`} />;

/** A page head as most pages draw it (PageHead / .ob-head / .dk-phead / .pp-phead): the chip, then 10px under it the title
    (`th` tall) with its line(s) under it, and the page's buttons at the end of the row, on the title's last line.
    On a phone the buttons stand under the words; `phone` says what the page has of its own there, in px, each pair in
    English and in Arabic: the room over the head, under it and over its buttons, the title's and the words' heights
    (`h`, `lh`), the room between the two (`sub`), how many lines the words take, and, when the page's words leave its
    button a place beside them on a wide phone, how wide they are (`w`). `wrap`: under these screen widths the title takes
    a second line, as tall as `h2` */
type Pair = [number, number];
type PhoneHead = { mt?: number; mb?: number; gap?: number; h?: Pair; wrap?: Pair; h2?: Pair; lh?: Pair; sub?: number; lines?: Pair; w?: Pair; icon?: boolean };
function Head({
  chip,
  title,
  th = 42,
  tha,
  line,
  lines = 1,
  lh = 23,
  lha,
  end,
  mt = 10,
  mb = 22,
  phone = {},
}: {
  chip: string;
  title: string;
  th?: number;
  tha?: number;
  line?: string;
  lines?: number;
  lh?: number;
  lha?: number;
  end?: React.ReactNode;
  mt?: number;
  mb?: number;
  phone?: PhoneHead;
}) {
  const [said, saidAr] = phone.lines ?? [lines, lines];
  const [ph, phAr] = phone.lh ?? [lh, lha ?? lh + 6];
  const px = (name: string, pair: Pair | undefined, none = "0px") => ({ [`--${name}`]: pair ? `${pair[0]}px` : none, [`--${name}-ar`]: pair ? `${pair[1]}px` : none });
  return (
    <>
      <Chip w={chip} />
      <div
        className="mb-[var(--mb)] mt-[var(--mt)] flex flex-wrap items-end justify-between gap-4 max-md:mb-[var(--pmb)] max-md:mt-[var(--pmt)] max-md:gap-[var(--pg)]"
        style={{ "--mt": `${mt}px`, "--mb": `${mb}px`, "--pmt": `${phone.mt ?? mt}px`, "--pmb": `${phone.mb ?? mb}px`, "--pg": `${phone.gap ?? 15}px` } as React.CSSProperties}
      >
        <div className="min-w-0 max-w-[620px] flex-1 max-md:grow-0 max-md:basis-[var(--pw)] max-md:rtl:basis-[var(--pw-ar)]" style={px("pw", phone.w, "100%") as React.CSSProperties}>
          <Line h={th} ar={tha} w={title} bar="h-8" phone={phone.h} icon={phone.icon} />
          {phone.wrap && (
            <div
              className="flex h-[clamp(0px,calc((var(--at)-100vw)*999),var(--h2))] items-center overflow-hidden rtl:h-[clamp(0px,calc((var(--at-ar)-100vw)*999),var(--h2-ar))] md:hidden"
              style={{ ...px("at", phone.wrap), ...px("h2", phone.h2) } as React.CSSProperties}
            >
              <Skeleton className="h-6 w-2/5 !rounded-md" />
            </div>
          )}
          {line && (
            /* the words under the title: `lh` tall in English, `lha` in Arabic (often fewer, taller lines) */
            <div
              className="mt-1.5 flex h-[var(--lh)] flex-col justify-around rtl:h-[var(--lh-ar)] max-md:mt-[var(--ps)] max-md:h-[var(--plh)] max-md:rtl:h-[var(--plh-ar)]"
              style={{ "--lh": `${lh}px`, "--lh-ar": `${lha ?? lh + 6}px`, "--plh": `${ph}px`, "--plh-ar": `${phAr}px`, "--ps": `${phone.sub ?? 5.6}px` } as React.CSSProperties}
            >
              {Array.from({ length: Math.max(lines, said, saidAr) }, (_, i) => (
                <Skeleton
                  key={i}
                  className={`h-3.5 max-md:h-3 ${i === lines - 1 && lines > 1 ? "w-2/3" : line} max-w-full !rounded-md ${i >= lines ? "md:hidden" : ""} ${i >= said ? "max-md:ltr:hidden" : ""} ${i >= saidAr ? "max-md:rtl:hidden" : ""} ${i && i === said - 1 ? "max-md:ltr:w-3/5" : ""} ${i && i === saidAr - 1 ? "max-md:rtl:w-4/5" : ""}`}
                />
              ))}
            </div>
          )}
        </div>
        {end}
      </div>
    </>
  );
}

const Pill = ({ w, h = "h-[40px]", className = "" }: { w: string; h?: string; className?: string }) => <Skeleton className={`${h} ${w} shrink-0 !rounded-full ${className}`} />;

/** a white card with a thin line, as the pages' cards (border dk-line, 18px corners) */
const box = "rounded-[18px] border border-dk-line bg-card";

/* ------------------------------------------------------------------ the pages */

/* Home (components/Dashboard.tsx): the launch ribbon (LaunchRibbon: 26/36/18 padding, its 42px head and the 1328:176
   picture), the date chip with the greeting and the Monthly/Daily switch, then the month summary (8 of 12) with the
   visitors and abandoned carts beside it (4 of 12) and the latest orders under it. A phone has no picture of the setup's
   steps drawn here (most stores are past them): the room this browser remembers over the greeting is kept, as the page
   itself does (keptRoom.tsx). There the date and the switch share a row over the greeting, the figures stand two by two,
   and the latest orders come before the visitors */
function Home() {
  return (
    <>
      <div aria-hidden className="max-md:-mb-6 max-md:h-[var(--home-above,0px)]">
        <Skeleton className="h-[max(0px,calc(100%-24px))] !rounded-[18px] md:hidden" />
        <div className="skeleton rounded-[28px] px-9 pb-[18px] pt-[26px] max-md:hidden">
          <div className="h-[42px]" />
          <div className="mt-[18px] aspect-[1328/176] min-w-[680px]" />
        </div>
      </div>
      <div className="max-md:flex max-md:min-h-[var(--home-greet,0px)] max-md:flex-wrap max-md:content-start max-md:items-center max-md:justify-between max-md:gap-x-3 max-md:gap-y-2">
        <Pill w="w-48 max-md:w-[145px] max-md:ltr:w-[180px]" h="h-[33px]" />
        <div className="mb-1 mt-2.5 flex flex-wrap items-end justify-between gap-4 max-md:contents">
          <div className="max-md:order-last max-md:w-full">
            <Line h={38} w="w-64" bar="h-8" phone={[35.9, 48.3]} />
            <Line h={23} w="w-60" className="mt-1.5 max-md:hidden" />
          </div>
          <Pill w="w-[133px] max-md:rtl:w-[111px]" h="h-[35px] max-md:h-[44px]" />
        </div>
      </div>
      <div className="grid grid-cols-1 items-start gap-[18px] lg:grid-cols-12">
        <div className={`${box} !border-fg/10 p-5 lg:col-span-8`}>
          <div className="mb-3.5 flex h-[30px] items-center justify-between max-md:h-[32.8px] ltr:max-[383px]:h-[45px]">
            <Skeleton className="h-4 w-44 !rounded-md max-md:w-36" />
            <Skeleton className="h-[30px] w-24 !rounded-full" />
          </div>
          <div className="flex h-[118px] items-end gap-[9px]">
            {[30, 42, 38, 55, 47, 60, 52, 66, 58, 49, 71, 63, 77, 69, 58, 82, 74, 90, 68, 79, 85, 72, 95, 88].map((h, i) => (
              /* a phone starts with the year's twelve months, too, wide enough for a thumb */
              <div key={i} className={`flex-1 ${i > 11 ? "max-md:hidden" : ""}`} style={{ height: `${h}%` }}>
                <Skeleton className="h-full w-full !rounded-b-sm !rounded-t" />
              </div>
            ))}
          </div>
          <div className={`mt-[18px] grid h-16 grid-cols-4 gap-3.5 border-t border-fg/10 pt-4 max-md:grid-cols-2 ${HOME_ROOM.nums}`}>
            {Array.from({ length: 4 }, (_, i) => (
              <div key={i} className="flex items-center gap-2">
                <Skeleton className="h-7 w-7 shrink-0" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-3 w-16 !rounded-md" />
                  <Skeleton className="h-5 w-20" />
                </div>
              </div>
            ))}
          </div>
          <div className={`mt-4 h-[104px] border-t border-fg/10 pt-4 ${HOME_ROOM.goal}`}>
            <Skeleton className="h-12 w-full max-md:h-full" />
            <Skeleton className="mt-3 h-7 w-[115px] !rounded-full max-md:hidden" />
          </div>
          <Line h={23} w="w-28" bar="h-3.5" className="mt-3.5" phone={[28.5, 28.5]} />
        </div>
        <div className="grid content-start gap-[18px] max-md:order-last lg:col-span-4 lg:row-span-2">
          <div className={`${box} !border-fg/10 h-[206px] p-5 ${HOME_ROOM.hour}`}>
            <Skeleton className="h-3 w-32 !rounded-md" />
            <Skeleton className="h-[151px] w-full !rounded-[18px]" />
          </div>
          <div className={`h-[224px] rounded-[18px] bg-soft p-5 ${HOME_ROOM.carts}`}>
            <Line h={23} w="w-32" className="mb-3.5" />
            <Skeleton className="h-[151px] w-full !rounded-[18px]" />
          </div>
        </div>
        <div className={`${box} !border-fg/10 h-[213px] p-5 lg:col-span-8 ${HOME_ROOM.latest}`}>
          <div className="mb-3.5 flex h-[30px] items-center justify-between max-md:h-[32.8px]">
            <Skeleton className="h-4 w-28 !rounded-md" />
            <Skeleton className="h-4 w-24 !rounded-md" />
          </div>
          {/* five orders, on a phone two lines each */}
          <div className="space-y-2 md:hidden">
            {[0, 1, 2, 3, 4].map((i) => (
              <Skeleton key={i} className="h-[65.8px] w-full" />
            ))}
          </div>
          <Skeleton className="h-[125px] w-full !rounded-[18px] max-md:hidden" />
        </div>
      </div>
    </>
  );
}

/* Setup (components/Onboarding.tsx): the title with the 0/6 count, then the six task rows; the task he is on is open
   under its row (its fields beside its preview) */
function Onboarding() {
  return (
    <>
      <div className="flex items-end justify-between gap-4">
        <Line h={30} ar={35} w="w-[30rem]" bar="h-6 max-md:h-5" className="max-md:!h-[29px] max-md:min-w-0 max-md:ltr:!h-[53px] max-md:max-[375px]:!h-[58px] max-md:max-[375px]:ltr:!h-[53px]" />
        <Skeleton className="mb-1 h-5 w-10 !rounded-md max-md:shrink-0" />
      </div>
      <div className="mt-8 space-y-3">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i}>
            <div className={`flex h-[62px] items-center gap-3.5 border border-dk-line bg-card px-5 max-md:px-4 ${i ? "rounded-2xl" : "rounded-t-2xl"}`}>
              <Skeleton className="h-6 w-6 shrink-0 !rounded-md" />
              <Skeleton className="h-4 w-40 !rounded-md" />
              <Skeleton className="ms-auto h-6 w-6 shrink-0 !rounded-full" />
              <Skeleton className="h-8 w-8 shrink-0 !rounded-full" />
            </div>
            {i === 0 && (
              <div className="h-[876px] overflow-hidden rounded-b-2xl border border-t-0 border-dk-line bg-card px-7 pt-[19px] max-md:h-[1622px] max-md:px-4 max-md:ltr:h-[1543px] max-[375px]:h-[1702px] max-[375px]:ltr:h-[1617px]">
                {/* on a phone the fields come first: the store's language, its name, the words about it, then its logo and
                    colour; each name's height is the page's (it holds its line of help) */}
                <div className="md:hidden">
                  {[
                    ["h-[83px] ltr:h-[89px] max-[375px]:rtl:h-[108px]", "h-[45px]", "w-20", "w-64"],
                    ["mt-4 h-[40px] ltr:h-[34px]", "h-[45px]", "w-20", ""],
                    ["mt-8 h-[68px] ltr:h-[56px] max-[375px]:ltr:h-[75px]", "h-[153px] ltr:h-[100px]", "w-32", "w-56"],
                    ["mt-[62px] h-[100px] ltr:mt-[52px]", "h-[157px]", "w-32", "w-full"],
                    ["mt-8 h-[68px] ltr:h-[56px]", "h-[44px]", "w-28", "w-52"],
                  ].map(([name, field, w, help], j) => (
                    <div key={j}>
                      <div className={`flex flex-col gap-3.5 pt-1 ${name}`}>
                        <Skeleton className={`h-4 !rounded-md ${w}`} />
                        {help && <Skeleton className={`h-3 max-w-full !rounded-md ${help}`} />}
                      </div>
                      <Skeleton className={`w-full ${field}`} />
                    </div>
                  ))}
                </div>
                <div className="grid gap-8 max-md:hidden lg:grid-cols-[1fr_1.15fr]">
                  {/* the drawn store (its header and footer) comes first, the step's fields beside it */}
                  <Skeleton className="h-[560px] w-full !rounded-[22px]" />
                  <div className="space-y-6">
                    {Array.from({ length: 5 }, (_, j) => (
                      <div key={j}>
                        <Skeleton className="mb-2 h-4 w-32 !rounded-md" />
                        <Skeleton className={`${j === 2 ? "h-32" : "h-12"} w-full`} />
                      </div>
                    ))}
                    <Skeleton className="h-11 w-36 !rounded-full" />
                  </div>
                </div>
              </div>
            )}
          </div>
        ))}
      </div>
    </>
  );
}

/* Orders (components/Orders.tsx): the head with Filter, Select, Board/Table and + Manual order; the board of five status
   columns fitted to the window as the page fits it (100vh minus the head, the archive strip and the page's padding,
   240 to 640 px), each with its status pill and the page's own two loading cards; then the dashed archive strip.
   A phone has one stage across the screen, a bar with the four stages at its foot, and + Manual order across the page */
function Orders() {
  return (
    <>
      <Head
        chip="w-[90px]"
        title="w-[26rem] max-md:w-[290px]"
        th={38}
        tha={43}
        line="w-[27rem] max-md:w-[188px]"
        phone={{ mt: 0, mb: 14, gap: 12, h: [31.2, 34.9], wrap: [403.1, 364.3], h2: [31.2, 31.2], lh: [20.3, 25.6], sub: 2 }}
        end={
          <div className="with-orders flex flex-wrap items-center gap-2.5 max-md:w-full max-md:gap-2">
            <Pill w="w-[92px] max-md:w-[86px]" h="h-[40px] max-md:h-[44px]" />
            <Pill w="w-[72px] max-md:w-[66px] max-md:rtl:w-[60px]" h="h-[40px] max-md:h-[44px]" />
            <Pill w="w-[124px] max-md:ms-auto max-md:rtl:w-[111px]" h="h-[35px] max-md:h-[44px]" />
            <Pill w="w-[123px] max-md:w-full" h="h-[38px] max-md:h-[48px]" />
          </div>
        }
      />
      <NoneShape of="orders" />
      <div className="grid grid-cols-5 gap-3.5 pb-1.5 max-md:grid-cols-1 max-md:pb-0">
        {["w-11", "w-28", "w-20", "w-28", "w-[4.5rem]"].map((w, i) => (
          <div key={i} className={`h-[clamp(240px,calc(100vh-346px),640px)] overflow-hidden rounded-[18px] bg-soft p-3 max-md:h-auto ${i ? "max-md:hidden" : ""}`}>
            <div className="-mx-3 -mt-3 mb-2.5 px-4 pb-2.5 pt-3.5 max-md:-mx-[12px] max-md:-mt-[12px] max-md:mb-[10px] max-md:pb-[10px] max-md:pt-[14px]">
              <Skeleton className={`h-[22px] ${w} !rounded-[7px]`} />
            </div>
            <OrderCardsShape />
          </div>
        ))}
      </div>
      {/* (a store with a list longer than the screen: the bar stays at the screen's foot, as here) */}
      <div className="sticky bottom-[max(10px,env(safe-area-inset-bottom))] mt-3 h-[62px] rounded-[20px] ltr:max-[405px]:h-[69.5px] border border-dk-line bg-card p-[5px] md:hidden">
        <div className="grid h-full grid-cols-4 gap-1">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className={`grid content-center justify-items-center gap-1.5 rounded-[15px] ${i ? "" : "bg-soft"}`}>
              <Skeleton className="h-3.5 w-3 !rounded" />
              <Skeleton className="h-2.5 w-12 !rounded" />
            </div>
          ))}
        </div>
      </div>
      <div className="mt-3.5 flex min-h-[75px] items-center gap-4 rounded-[18px] border-2 border-dashed border-divider px-[22px] py-3 max-md:mt-[14px] max-md:min-h-[72px]">
        <Skeleton className="h-[30px] w-[30px] shrink-0" />
        <div className="flex-1 space-y-2">
          <Skeleton className="h-4 w-20 !rounded-md" />
          <Skeleton className="h-3 w-80 max-w-full !rounded-md max-md:hidden" />
        </div>
        <Skeleton className="h-4 w-28 !rounded-md" />
      </div>
    </>
  );
}

/* Orders > Archive (components/OrdersArchive.tsx): the head (its line runs to three lines) with Back to orders, the
   "move delivered orders" row with its choice, then the list box. On a phone, as that page there: the search, the month
   and the orders' cards. `returns`: the return requests (OrderReturns.tsx), the same shape but for the phone's: one line
   under the title, its settings button beside the way back, no month */
function Archive({ returns = false }: { returns?: boolean }) {
  return (
    <>
      <Head
        chip="w-[90px]"
        title={returns ? "w-40 max-md:w-[156px]" : "w-40 max-md:w-[104px]"}
        th={38}
        tha={38}
        line="w-[36rem]"
        lines={3}
        lh={68}
        lha={57}
        phone={{ mt: 0, mb: 14, gap: 12, h: [38, 38], lh: returns ? [40.5, 25.6] : [60.8, 51.3], sub: 2, lines: returns ? [2, 1] : [3, 2], icon: true }}
        end={
          <div className="flex gap-2 max-md:w-full">
            {returns && <Pill w="w-[120px] rtl:w-[106px]" h="h-[44px]" className="md:hidden" />}
            <Pill w="w-[139px] max-md:w-[138px] max-md:rtl:w-[141px]" h="h-[34px] max-md:h-[44px]" />
          </div>
        }
      />
      <ListTopShape month={!returns} />
      <div className="flex h-[74px] items-center gap-3.5 rounded-[14px] border border-dk-line bg-card p-3.5 max-md:hidden">
        <div className="flex-1 space-y-2">
          <Skeleton className="h-4 w-64 !rounded-md" />
          <Skeleton className="h-3 w-80 max-w-full !rounded-md" />
        </div>
        <Skeleton className="h-11 w-[194px] shrink-0" />
      </div>
      <div className={`${box} mt-3.5 h-[209px] space-y-3 p-5 max-md:mt-[14px] max-md:h-auto max-md:border-0 max-md:bg-transparent max-md:p-0`}>
        {Array.from({ length: 3 }, (_, i) => (
          <Skeleton key={i} className={`h-12 w-full max-md:!mt-[12px] max-md:!rounded-[18px] max-md:first:!mt-0 ${returns ? "max-md:h-[191.5px]" : "max-md:h-[195px]"}`} />
        ))}
      </div>
    </>
  );
}

/* Orders > Invoices (components/Invoices.tsx): the head with Restore defaults, then the settings cards on 5 of 12 columns
   and the sticky preview (its title, its line and the A4 sheet in a window-high frame) on the other 7 */
/** The form and the paper: also what the page itself shows until its settings are read (Invoices.tsx) */
export function InvoiceShape() {
  return (
    <div className="grid grid-cols-12 items-start gap-[18px]">
      <div className="col-span-5 grid content-start gap-[18px] max-[1100px]:col-span-12">
        {[534, 623].map((h, i) => (
          /* a phone's first card: what the invoice shows, as three lists of ticks (a long one has a line under it) */
          <div key={i} className={`${box} !border-fg/10 grid h-[var(--h)] content-start gap-[18px] p-[26px] max-md:p-[18px] ${i ? "max-md:h-[612px]" : "max-md:h-[524px] max-md:max-[389px]:h-[542px] rtl:max-md:min-[400px]:h-[504px]"}`} style={{ "--h": `${h}px` } as React.CSSProperties}>
            {!i &&
              [["h-[59px]", "h-[22px]", "h-[22px]", "h-[22px]", "h-[43px]"], ["h-[22px]", "h-[22px]"], ["h-[22px]", "h-[22px]"]].map((rows, g) => (
                <div key={g} className={`grid gap-[11.25px] md:hidden ${g ? "border-t border-fg/10 pt-[16px]" : ""}`}>
                  <div className="flex h-5 items-center">
                    <Skeleton className="h-3.5 w-28 !rounded-md" />
                  </div>
                  {rows.map((r, j) => (
                    <div key={j} className={`flex gap-[11px] ${r}`}>
                      <Skeleton className="h-[22px] w-[22px] shrink-0 !rounded-md" />
                      <div className="flex-1 space-y-2.5 pt-1">
                        <Skeleton className={`h-3.5 max-w-full !rounded-md ${["w-52", "w-36", "w-28", "w-44", "w-60"][j]}`} />
                        {r !== "h-[22px]" && <Skeleton className="h-3 w-full !rounded-md" />}
                      </div>
                    </div>
                  ))}
                </div>
              ))}
            <Skeleton className={`h-5 w-44 !rounded-md ${i ? "" : "max-md:hidden"}`} />
            {Array.from({ length: i ? 5 : 4 }, (_, j) => (
              <div key={j} className={`space-y-2.5 ${i ? "" : "max-md:hidden"}`}>
                <Skeleton className="h-4 w-36 !rounded-md" />
                <Skeleton className="h-11 w-full" />
                {j % 2 === 0 && <Skeleton className="h-11 w-full" />}
              </div>
            ))}
          </div>
        ))}
      </div>
      <div className="col-span-7 grid gap-2.5 rounded-[18px] bg-soft p-[19px] max-[1100px]:col-span-12">
        <Line h={24} w="w-24" />
        <Line h={18} w="w-72" bar="h-3" />
        <div className="h-[calc(100vh-190px)] overflow-hidden rounded-[18px] p-[15px]">
          <div className="mx-auto aspect-[210/297] w-full rounded-md border border-dk-line bg-card p-8">
            <div className="flex justify-between">
              <Skeleton className="h-12 w-12" />
              <Skeleton className="h-8 w-40" />
            </div>
            <Skeleton className="mt-10 h-4 w-1/2 !rounded-md" />
            <Skeleton className="mt-3 h-4 w-1/3 !rounded-md" />
            <Skeleton className="mt-10 h-48 w-full" />
          </div>
        </div>
      </div>
    </div>
  );
}

function Invoice() {
  return (
    <>
      <Head
        chip="w-[99px]"
        title="w-80 max-md:w-full"
        tha={59}
        line="w-[21rem]"
        phone={{ mt: 0, mb: 13.1, gap: 11.25, h: [34.2, 48.3], lh: [22.5, 28.5], w: [289.6, 169.8] }}
        end={<Pill w="w-[130px] max-md:rtl:w-[173px]" h="h-[40px] max-md:h-[44px]" />}
      />
      <InvoiceShape />
    </>
  );
}

/* Products (components/Products.tsx): the head with Import from Instagram and + New product, then the 370px list card
   (search, its second row, Select all, the rows) beside the dashed "pick a product" panel. A phone has the list alone,
   under + New product across the page and the other two buttons, with Select in the search's second row */
function Products() {
  return (
    <>
      <Head
        chip="w-[107px]"
        title="w-[27rem] max-md:w-[330px] max-md:rtl:w-[219px]"
        th={46}
        tha={46}
        line="w-[27rem] max-md:w-[290px] max-md:rtl:w-[219px]"
        phone={{ mt: 0, mb: 14, gap: 12, h: [37.2, 37.2], wrap: [395.3, 0], h2: [37.2, 0], lh: [20.3, 25.6], sub: 2 }}
        end={
          <div className="flex flex-wrap items-center gap-2 max-md:w-full">
            <Skeleton className="h-[44px] w-[calc(50%-46px)] !rounded-full ltr:w-[calc(50%-58.7px)] md:hidden" />
            <Pill w="w-[215px] max-md:w-0 max-md:flex-1" h="h-[40px] max-md:h-[44px]" />
            <Pill w="w-[127px] max-md:order-first max-md:w-full" h="h-[34px] max-md:h-[48px]" />
          </div>
        }
      />
      <NoneShape of="products" />
      <div className="grid grid-cols-[minmax(0,370px)_minmax(0,1fr)] items-start gap-5 max-md:grid-cols-1">
        <div className={`${box} !border-fg/10 flex h-[436px] flex-col overflow-hidden max-md:h-auto`}>
          <div className="grid gap-2.5 border-b border-dk-line px-3.5 pb-3 pt-3.5 max-md:gap-[10px] max-md:px-[14px] max-md:pb-[12px] max-md:pt-[14px]">
            <Skeleton className="h-[42px] w-full !rounded-full" />
            <div className="flex h-[38px] gap-2 max-md:h-[44px]">
              <Skeleton className="h-full w-[44px] !rounded-full md:hidden" />
              <Skeleton className="h-full flex-1 max-md:!rounded-full" />
              <Skeleton className="h-full w-[44px] !rounded-full md:hidden" />
              <Skeleton className="h-full w-24 max-md:w-[70px] max-md:!rounded-full" />
            </div>
          </div>
          <div className="flex min-h-[49px] items-center gap-2 border-b border-dk-line px-3.5 max-md:hidden">
            <Skeleton className="h-4 w-20 !rounded-md" />
            <Skeleton className="h-8 w-8 !rounded-full" />
          </div>
          <div className="space-y-3 px-5 py-5 max-md:space-y-0 max-md:p-0">
            <ProductRowsShape />
          </div>
        </div>
        <div className="grid h-[262px] place-content-center justify-items-center gap-3 rounded-[18px] border border-dashed border-divider px-6 py-16 max-md:hidden">
          <Skeleton className="h-12 w-12" />
          <Skeleton className="h-4 w-[19rem] max-w-full !rounded-md" />
          <Pill w="w-[127px]" h="h-[34px]" />
        </div>
      </div>
    </>
  );
}

/* Reports (components/Reports.tsx): the head, then its bar of switches and buttons on its own row (kept loose: it wraps,
   so a new control there only adds to it), the four figures in a row, then the charts: 8 + 4 columns, then 7 + 5 */
function Reports() {
  return (
    <>
      <Chip w="w-[100px]" />
      {/* on a phone: the title with the period's state beside it (under it where they don't fit), the period and the create
          button, then the tabs */}
      <div className="pt-[6px] md:hidden">
        <div className="flex flex-wrap items-center gap-x-3.5 gap-y-[6px]">
          <Skeleton className="my-[2px] h-[27px] w-[87px] !rounded-md ltr:w-[103px]" />
          <div className="flex h-[24px] items-center max-[375px]:w-full ltr:h-[19px] ltr:max-[409px]:w-full">
            <Skeleton className="h-3 w-[200px] !rounded-md" />
          </div>
        </div>
        <div className="mt-[6px] flex justify-end gap-2.5">
          <Pill w="w-[105px] ltr:w-[123px]" h="h-[44px]" />
          <Pill w="w-[150px] ltr:w-[172px]" h="h-[44px]" />
        </div>
        <div className="mb-[22px] mt-[14px] flex h-[45px] items-center gap-7 overflow-hidden border-b border-dk-line">
          {["w-[65px]", "w-[53px]", "w-[54px]", "w-[48px]"].map((w) => (
            <Skeleton key={w} className={`h-3.5 shrink-0 !rounded-md ${w}`} />
          ))}
        </div>
      </div>
      <div className="mb-[22px] mt-2.5 max-md:hidden">
        <Line h={42} ar={46} w="w-72" bar="h-8" />
        <Line h={23} w="w-80" bar="h-3.5" className="mt-1.5" />
        <div className="mt-[15px] flex min-h-10 flex-wrap items-center gap-2">
          <Pill w="w-[230px]" h="h-[34px]" />
          <Pill w="w-[180px]" h="h-[34px]" />
          <Pill w="w-[140px]" h="h-[34px]" />
          <Pill w="w-[120px]" h="h-[34px]" />
        </div>
      </div>
      <div className="mb-[18px] grid grid-cols-4 gap-3.5 max-md:grid-cols-2 max-md:gap-2.5">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className={`${box} flex h-[93px] items-center gap-3 p-5 max-md:block max-md:h-[119px] max-md:p-3.5 max-md:ltr:h-[114px]`}>
            <Skeleton className="h-9 w-9 shrink-0 max-md:mb-3 max-md:h-7 max-md:w-7" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-3 w-20 !rounded-md" />
              <Skeleton className="h-6 w-24" />
            </div>
          </div>
        ))}
      </div>
      <div className="grid grid-cols-12 gap-[18px]">
        {(
          [
            ["col-span-8", 220],
            ["col-span-4", 220],
            ["col-span-7", 235],
            ["col-span-5", 235],
          ] as const
        ).map(([span, h], i) => (
          <div key={i} className={`${box} ${span} h-[var(--h)] p-5 max-md:col-span-12 ${["max-md:h-[368px]", "max-md:h-[220px]", "max-md:h-[404px]", "max-md:hidden"][i]}`} style={{ "--h": `${h}px` } as React.CSSProperties}>
            <div className="flex items-center justify-between">
              <Skeleton className="h-4 w-32 !rounded-md" />
              {i !== 1 && <Skeleton className="h-6 w-40 !rounded-full max-md:hidden" />}
            </div>
            <Skeleton className="mt-5 h-[calc(100%-44px)] w-full !rounded-xl" />
          </div>
        ))}
      </div>
    </>
  );
}

/* Wallet (components/Wallet.tsx, wallet.css): the head with its round button, the month's card (the Bastah card's
   picture and its caption beside the month's sales, its figures), the payment methods (four
   cards), then the payments */
function Wallet() {
  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4 max-md:flex-nowrap max-md:items-start max-md:gap-[12px]">
        <div className="max-md:min-w-0 max-md:flex-1">
          <Chip w="w-[89px]" className="mb-3 rtl:h-[38px]" />
          <Line h={42} ar={59} w="w-[26rem] max-md:rtl:w-[208px]" bar="h-8" phone={[34.2, 48.3]} />
          {/* a phone narrower than 430px: the English title takes a second line, and so does the line under it */}
          <Line h={31.2} w="w-28" bar="h-6" className="hidden ltr:max-[429px]:flex" />
          <Line h={21} ar={27} w="w-72" bar="h-3.5" className="mt-1.5 max-md:mt-[2px]" phone={[21.6, 25.6]} />
          <Line h={21.6} w="w-32" bar="h-3.5" className="hidden ltr:max-[429px]:flex" />
          <div className="mt-[2px] flex h-[51.3px] flex-col justify-around ltr:h-[43.2px] ltr:max-[375px]:h-[64.8px] md:hidden">
            <Skeleton className="h-3 w-full !rounded-md" />
            <Skeleton className="h-3 w-3/5 !rounded-md" />
          </div>
        </div>
        <Skeleton className="mb-1 h-8 w-8 !rounded-full max-md:mb-0 max-md:h-[44px] max-md:w-[44px] max-md:shrink-0" />
      </div>
      <div className={`${box} p-10 max-md:p-[20px]`}>
        <WalletCardShape />
        <div className="grid grid-cols-[260px_minmax(0,1fr)] items-center gap-12 max-md:hidden">
          <div className="grid justify-items-center gap-4">
            <Skeleton className="h-[164px] w-full !rounded-2xl" />
            <Skeleton className="h-4 w-48 !rounded-md" />
          </div>
          <div className="grid min-w-0 gap-7">
            <div className="flex h-[35px] items-center justify-between gap-4">
              <Skeleton className="h-6 w-56 !rounded-md" />
              <div className="flex items-center gap-3">
                <Pill w="w-[120px]" h="h-[33px]" />
                <Skeleton className="h-8 w-8 !rounded-full" />
              </div>
            </div>
            <div className="grid h-[130px] grid-cols-[1.35fr_1fr] items-end gap-8">
              {[0, 1].map((i) => (
                <div key={i} className="space-y-2.5">
                  <Skeleton className="h-3.5 w-32 max-w-full !rounded-md" />
                  <Skeleton className={i ? "h-7 w-24" : "h-11 w-40"} />
                  <Skeleton className="h-3 w-36 max-w-full !rounded-md" />
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
      <div className={`${box} px-[30px] py-7 max-md:px-[22px]`}>
        <div className="mb-5 h-[46px] space-y-2.5">
          <Skeleton className="h-4 w-36 !rounded-md" />
          <Skeleton className="h-3 w-80 max-w-full !rounded-md" />
        </div>
        <div className="grid grid-cols-4 gap-4 max-md:grid-cols-1">
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i} className={`${box} h-[210px] px-[22px] pb-5 pt-[22px] max-md:h-[130px] max-md:overflow-hidden`}>
              <div className="flex justify-between">
                <Skeleton className="h-[34px] w-[38px]" />
                <Skeleton className="h-[22px] w-[38px] !rounded-full" />
              </div>
              <Skeleton className="mt-4 h-4 w-28 !rounded-md" />
              <Skeleton className="mt-3 h-3 w-full !rounded-md" />
              <Skeleton className="mt-2 h-3 w-2/3 !rounded-md" />
            </div>
          ))}
        </div>
      </div>
      <div className={`${box} h-[231px] px-[30px] py-7 max-md:px-[22px]`}>
        <div className="mb-5 h-[46px] space-y-2.5">
          <Skeleton className="h-4 w-24 !rounded-md" />
          <Skeleton className="h-3 w-96 max-w-full !rounded-md" />
        </div>
        <Skeleton className="h-11 w-full" />
        <Skeleton className="mt-3 h-11 w-full" />
      </div>
    </>
  );
}

/* Marketing > Automatic reminders and Repurchase reminders (components/Reminders.tsx): the head with + New reminder,
   then one card: the note, the search and the list (empty: its icon, words and button) */
/** The automatic reminders on a phone: on or off, when they go, what is in them: also what the page itself shows there
    until they are read (CartAutoReminders.tsx) */
export function AutoRemindersShape() {
  const card = `${box} overflow-hidden p-[18px]`;
  return (
    <div className="grid gap-5">
      <div className={`${card} h-[144px] ltr:h-[156px] ltr:max-[375px]:h-[174px] ltr:min-[410px]:h-[135px]`}>
        <div className="flex h-[23px] items-center justify-between">
          <Skeleton className="h-4 w-32 !rounded-md" />
          <Pill w="w-[46px]" h="h-[22px]" />
        </div>
        <Skeleton className="mt-3 h-3 w-52 !rounded-md" />
        <Skeleton className="mt-6 h-2.5 w-full !rounded-md" />
        <Skeleton className="mt-2.5 h-2.5 w-1/2 !rounded-md" />
      </div>
      <div className={`${card} h-[442px] max-[375px]:h-[540px] min-[410px]:h-[393px] ltr:h-[519px] ltr:max-[375px]:h-[538px] ltr:min-[410px]:h-[470px]`}>
        <Skeleton className="mt-1 h-4 w-20 !rounded-md" />
        {[
          [47, 67, 67, 66, 66],
          [46, 38, 50, 49, 49, 49],
          [46, 38, 50, 49, 49, 49],
        ].map((row, i) => (
          <div key={i}>
            <Skeleton className={`h-3 w-44 !rounded-md ${i ? "mt-[21px]" : "mt-7"}`} />
            <div className="mt-[13px] flex flex-wrap gap-[5px]">
              {row.map((w, j) => (
                <div key={j} style={{ width: w }}>
                  <Pill w="w-full" h="h-[44px]" />
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
      <div className={`${card} h-[344px] min-[410px]:rtl:h-[319px]`}>
        <Skeleton className="mb-6 mt-1 h-4 w-36 !rounded-md" />
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="flex items-center justify-between border-b border-dk-line py-5">
            <Skeleton className="h-3.5 w-44 !rounded-md" />
            <Pill w="w-[46px]" h="h-[22px]" />
          </div>
        ))}
      </div>
    </div>
  );
}
/* `auto`: on a phone, the automatic reminders' own cards (no button by the title) */
function Reminders({ lines = 1, auto = false }: { lines?: number; auto?: boolean }) {
  return (
    <>
      <Head
        chip="w-[106px]"
        title={`w-80 ${auto ? "max-md:rtl:w-[190px]" : "max-md:rtl:w-[206px]"}`}
        tha={59}
        line="w-[30rem]"
        lines={lines}
        lh={lines === 1 ? 23 : 45}
        lha={29}
        phone={auto ? { mt: 9, h: [34, 48], lh: [68, 57], lines: [3, 2] } : { mt: 9, gap: 6, h: [34, 48], lh: [0, 0], lines: [0, 0], sub: 0 }}
        end={
          auto ? (
            <Pill w="w-[213px]" h="h-[38px]" className="max-md:hidden" />
          ) : (
            <div className="flex flex-wrap gap-y-[15px] max-md:w-full">
              {/* on a phone the words' lines change with its width */}
              <div className="grid h-[57px] w-full content-around min-[410px]:h-[28px] ltr:h-[45px] ltr:max-[375px]:h-[67px] md:hidden">
                <Skeleton className="h-3 w-full !rounded-md" />
                <Skeleton className="hidden h-3 w-full !rounded-md ltr:max-[375px]:block" />
                <Skeleton className="h-3 w-1/4 !rounded-md min-[410px]:rtl:hidden" />
              </div>
              <Pill w="w-[213px] max-md:rtl:w-[136px]" h="h-[38px]" />
            </div>
          )
        }
      />
      {auto && (
        <div className="md:hidden">
          <AutoRemindersShape />
        </div>
      )}
      <div className={`${box} p-[18px] ${auto ? "max-md:hidden" : ""}`}>
        <Skeleton className="mb-4 h-11 w-full !rounded-xl max-md:mb-[14px] max-md:h-[72px] max-md:ltr:h-[86px] max-md:ltr:max-[375px]:h-[107px]" />
        <div className="grid h-[300px] max-md:h-[298px] max-md:ltr:h-[322px] content-center justify-items-center gap-3 rounded-[28px] bg-soft px-5">
          <Skeleton className="h-12 w-12" />
          <Skeleton className="h-4 w-36 !rounded-md" />
          <Skeleton className="h-3 w-80 max-w-full !rounded-md max-md:w-[250px]" />
          <Skeleton className="h-3 w-56 !rounded-md" />
          <Pill w="w-[213px] max-md:rtl:w-[136px]" h="h-[38px]" className="mt-2" />
        </div>
      </div>
    </>
  );
}

/* Delivery options (components/Delivery.tsx): one card at the start of a 42rem column: the title and its line, the
   question with its two choices, the pickup choice, then Save */
function Delivery() {
  return (
    <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,42rem)_minmax(0,26rem)]">
      <div className="max-w-2xl space-y-6 rounded-2xl bg-card p-5 shadow-sm ring-1 ring-fg/10 sm:p-7 max-md:h-[1385px] max-md:space-y-0 max-md:overflow-hidden max-md:max-[375px]:h-[1455px] max-md:min-[410px]:h-[1363px] max-md:ltr:h-[1398px] max-md:ltr:max-[375px]:h-[1517px] max-md:ltr:min-[410px]:h-[1355px]">
        <div className="max-md:hidden">
          <Line h={26} ar={40} w="w-44" bar="h-5" />
          <Line h={19} ar={29} w="w-80" bar="h-3.5" className="mt-1" />
          <Skeleton className="mt-3 h-[38px] w-full" />
        </div>
        <div className="space-y-3 max-md:hidden">
          <Skeleton className="mb-3 h-4 w-52 !rounded-md" />
          <Skeleton className="h-[68px] w-full !rounded-2xl" />
          <Skeleton className="h-[170px] w-full !rounded-2xl" />
        </div>
        <Skeleton className="h-[68px] w-full !rounded-2xl max-md:hidden" />
        <Skeleton className="h-11 w-32 max-md:hidden" />
        {/* on a phone: the title and its words, the two ways to deliver with their pictures, then the fields */}
        <div className="md:hidden">
          <Line h={36} ar={40} w="w-48" bar="h-6" />
          <div className="flex h-[52px] flex-col justify-around pt-2 ltr:h-[66px] ltr:max-[375px]:h-[94px] ltr:min-[410px]:h-[43px]">
            <Skeleton className="h-3 w-full !rounded-md" />
            <Skeleton className="h-3 w-2/3 !rounded-md" />
          </div>
          <div className="flex h-[69px] items-end pb-[18px]">
            <Skeleton className="h-5 w-44 !rounded-md" />
          </div>
          {["h-[194px] rtl:min-[410px]:h-[172px]", "mt-3.5 h-[341px] max-[375px]:h-[363px] ltr:h-[361px] ltr:max-[375px]:h-[405px] ltr:min-[410px]:h-[341px]"].map((h, i) => (
            <div key={i} className={`overflow-hidden rounded-[22px] border border-dk-line ${h}`}>
              <div className="skeleton h-[88px]" />
              <div className="flex gap-3 px-[18px] pt-4">
                <Skeleton className="h-6 w-6 shrink-0 !rounded-full" />
                <div className="flex-1 space-y-3 pt-1">
                  <Skeleton className="h-4 w-40 !rounded-md" />
                  <Skeleton className="h-3 w-full !rounded-md" />
                  <Skeleton className="h-3 w-1/2 !rounded-md" />
                </div>
              </div>
              {i === 1 && (
                <div className="mx-[18px] mt-4 border-t border-dk-line pt-5">
                  <Skeleton className="h-7 w-28" />
                  <Skeleton className="mt-4 h-3 w-56 max-w-full !rounded-md" />
                  <Skeleton className="mt-5 h-3.5 w-36 !rounded-md" />
                  <Skeleton className="mt-3 h-3.5 w-44 !rounded-md" />
                </div>
              )}
            </div>
          ))}
          {[0, 1, 2].map((i) => (
            <div key={i}>
              <div className="flex h-[41px] items-end pb-2.5 first:h-[45px]">
                <Skeleton className="h-3.5 w-24 !rounded-md" />
              </div>
              <Skeleton className={`w-full ${i === 2 ? "h-[85px]" : "h-[44px]"}`} />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/* Theme store (components/ThemeStore.tsx): the head in the 1100px column, then one wide card per theme (the picture on
   one side, the words, the list of what is inside and Buy / Preview on the other) */
function Themes() {
  return (
    <>
      <Chip w="w-[120px]" />
      <div className="mb-[22px] mt-2.5">
        <Line h={38} w="w-[30rem] max-md:w-[320px] max-md:rtl:w-[245px]" bar="h-8" />
        <Line h={22} ar={27} w="w-[26rem]" bar="h-3.5" className="mt-1.5 max-md:hidden" />
        {/* the English title's second line, on a narrow phone */}
        <Line h={38} w="w-[120px]" bar="h-8" className="md:hidden rtl:!hidden min-[422px]:hidden" />
      </div>
      {/* a phone or a small tablet: the Filters button, then the themes, two a row (as many as fit from 640px up) */}
      <Pill w="mb-[19px] w-[98px] rtl:w-[88px] md:hidden" h="h-[44px]" />
      <div className="grid grid-cols-2 gap-x-3 gap-y-6 sm:gap-x-8 sm:gap-y-10 sm:[grid-template-columns:repeat(auto-fill,minmax(300px,1fr))] md:hidden">
        {[0, 1, 2, 3].map((i) => (
          <ThemeCardShape key={i} />
        ))}
      </div>
      <div className="grid gap-[22px] max-md:hidden">
        {[0, 1].map((i) => (
          <div key={i} className="grid h-[558px] gap-[26px] rounded-[28px] border border-dk-line bg-card p-3.5 md:grid-cols-[minmax(0,1fr)_minmax(0,1.08fr)]">
            <Skeleton className="h-full w-full !rounded-[18px]" />
            <div className="flex flex-col px-3 pb-3 pt-[18px]">
              <div className="flex gap-2">
                <Pill w="w-28" h="h-[34px]" />
                <Pill w="w-20" h="h-[34px]" />
              </div>
              <Skeleton className="mt-4 h-4 w-72 !rounded-md" />
              <Skeleton className="mt-4 h-3 w-full !rounded-md" />
              <Skeleton className="mt-3 h-3 w-full !rounded-md" />
              <Skeleton className="mt-3 h-3 w-2/3 !rounded-md" />
              <Skeleton className="mt-8 h-3.5 w-28 !rounded-md" />
              <div className="mt-4 grid grid-cols-2 gap-x-[18px] gap-y-3">
                {Array.from({ length: 8 }, (_, j) => (
                  <Skeleton key={j} className="h-3.5 w-4/5 !rounded-md" />
                ))}
              </div>
              <div className="mt-auto flex gap-2.5 pt-[22px]">
                <Pill w="w-32" h="h-11" />
                <Pill w="w-28" h="h-11" />
              </div>
            </div>
          </div>
        ))}
      </div>
    </>
  );
}

/* My themes (components/MyThemes.tsx): the head with its save button, the four filter chips, the theme cards (300px and
   up) and the "want more designs" card */
function MyThemes() {
  return (
    <>
      <Chip w="w-[111px]" />
      <div className="mb-[22px] mt-2.5 flex flex-wrap items-end justify-between gap-4">
        <div>
          <Line h={38} w="w-72 max-md:w-[200px]" bar="h-8" />
          <Line h={22} w="w-96" bar="h-3.5" className="mt-1.5 max-md:hidden" />
          {/* on a phone the words under the title take two to four lines, by its width */}
          <div className="mt-1.5 flex h-[65px] w-[calc(100vw-37.5px)] flex-col justify-around rtl:h-[80px] ltr:max-[387px]:h-[87px] rtl:min-[438px]:h-[53px] md:hidden">
            <Skeleton className="h-3 w-full !rounded-md" />
            <Skeleton className="h-3 w-full !rounded-md rtl:min-[438px]:hidden" />
            <Skeleton className="h-3 w-full !rounded-md min-[388px]:hidden rtl:hidden" />
            <Skeleton className="h-3 w-1/3 !rounded-md" />
          </div>
        </div>
        <Pill w="w-[239px] max-md:rtl:w-[162px]" h="h-[40px] max-md:h-[44px]" />
      </div>
      {/* (on a phone the chips are one row that slides) */}
      <div className="mb-[18px] flex flex-wrap gap-2 max-sm:-mx-5 max-sm:flex-nowrap max-sm:overflow-hidden max-sm:px-5">
        {["w-[62px] max-md:rtl:w-[68px]", "w-[121px] max-md:rtl:w-[134px]", "w-[88px] max-md:w-[174px] max-md:rtl:w-[128px]", "w-[112px] max-md:rtl:w-[91px]"].map((w) => (
          <Pill key={w} w={w} h="h-[34px] max-md:h-[44px]" />
        ))}
      </div>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(min(300px,100%),1fr))] gap-[17px]">
        {[0, 1].map((i) => (
          <div key={i} className="flex h-[475px] flex-col rounded-[28px] border border-dk-line bg-card p-3 max-md:h-auto">
            <MyThemeCardShape first={i === 0} />
            <Skeleton className="h-[230px] w-full !rounded-[18px] max-md:hidden" />
            <div className="flex flex-1 flex-col px-2 pt-3.5 max-md:hidden">
              <Pill w="w-24" h="h-7" />
              <Skeleton className="mt-4 h-3 w-full !rounded-md" />
              <Skeleton className="mt-2 h-3 w-2/3 !rounded-md" />
              <div className="mt-auto flex gap-2 pb-1">
                <Pill w="w-28" />
                <Pill w="w-24" />
              </div>
            </div>
          </div>
        ))}
      </div>
      <div className="mt-[18px] flex h-[88px] items-center justify-between gap-4 rounded-[28px] border border-dk-line bg-card px-6 max-md:h-[172px] max-md:flex-wrap max-md:content-center">
        <div className="flex items-center gap-3.5">
          <Skeleton className="h-12 w-12" />
          <div className="space-y-2">
            <Skeleton className="h-4 w-40 !rounded-md" />
            <Skeleton className="h-3 w-72 !rounded-md max-md:w-[52vw]" />
          </div>
        </div>
        <Pill w="w-[154px]" h="h-[38px] max-md:h-[44px]" />
      </div>
    </>
  );
}

/* Marketing > Discounts (components/DiscountsPage.tsx): the head (title only), then the discounts box (with none yet:
   its icon, words and Create discount) */
/** The discounts on a phone: their kinds over a card of rows, each its name, its two lines, its state and its switch:
    also what the page itself shows there until they are read (DiscountsPage.tsx) */
export function DiscountsShape() {
  return (
    <div className="rounded-[28px] bg-silver px-3 py-3 max-[380px]:px-2.5">
      <div className="flex h-[50px] items-center gap-1 overflow-hidden ltr:max-[375px]:h-[96px] ltr:max-[375px]:items-start">
        <Skeleton className="ms-[3px] h-[44px] w-[47px] shrink-0 !rounded-full !bg-card" />
        {["w-8", "w-11", "w-9", "w-10"].map((w, i) => (
          <Skeleton key={i} className={`mx-2.5 h-3 shrink-0 !rounded-md ltr:max-[375px]:mt-4 ${w}`} />
        ))}
      </div>
      <div className="mt-[11px] rounded-[18px] bg-card px-4 py-1">
        {Array.from({ length: 5 }, (_, i) => (
          <div key={i} className={`h-[111px] py-[13px] ${i ? "border-t border-dk-line" : ""}`}>
            <div className="flex items-start justify-between">
              <div className="space-y-2 pt-1">
                <Skeleton className="h-3.5 w-24 !rounded-md" />
                <Skeleton className="h-2.5 w-28 !rounded-md" />
                <Skeleton className="h-2.5 w-36 !rounded-md" />
              </div>
              <Pill w="w-[38px]" h="h-[22px]" className="mt-4" />
            </div>
            <div className="mt-3 flex items-center justify-between">
              <Skeleton className="h-5 w-10 !rounded-full" />
              <Skeleton className="h-3 w-16 !rounded-md" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
function Discounts() {
  return (
    <>
      <Head
        chip="w-[105px]"
        title="w-[22rem] max-md:rtl:w-[230px]"
        tha={59}
        phone={{ mt: 9, gap: 6, h: [34, 48] }}
        end={
          /* on a phone the page's words and its button come with its head */
          <div className="flex w-full flex-wrap items-end justify-between gap-x-4 gap-y-[15px] md:hidden">
            <div className="grid h-[28px] w-[260px] content-around ltr:h-[45px] ltr:w-full">
              <Skeleton className="h-3 w-full !rounded-md" />
              <Skeleton className="h-3 w-1/2 !rounded-md rtl:hidden" />
            </div>
            <Pill w="w-[99px] ltr:w-[135px]" h="h-[44px]" />
          </div>
        }
      />
      <div className="md:hidden">
        <DiscountsShape />
      </div>
      <div className="max-md:hidden flex h-[261px] flex-col items-center justify-center gap-2.5 rounded-[28px] bg-soft">
        <Skeleton className="mb-1.5 h-12 w-12" />
        <Skeleton className="h-3.5 w-[22rem] max-w-full !rounded-md" />
        <Skeleton className="mb-2.5 h-3.5 w-60 !rounded-md" />
        <Pill w="w-[135px]" h="h-[38px]" />
      </div>
    </>
  );
}

/** On a phone the tickets are cards, under the row that picks their kind: also what the page itself shows there until they
    are read (Support.tsx) */
export function TicketsShape() {
  return (
    <div className="md:hidden">
      <div className="mt-[19px] flex gap-2">
        {["w-[58px]", "w-[72px]", "w-[90px]"].map((w) => (
          <Pill key={w} w={w} />
        ))}
      </div>
      <div className="mt-4 divide-y divide-dk-line rounded-[18px] border border-dk-line">
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-[155px] p-3.5">
            <Skeleton className="mt-1.5 h-4 w-40 !rounded-md" />
            <Skeleton className="mt-3 h-3 w-56 max-w-full !rounded-md" />
            <div className="mt-3 flex gap-3">
              <Skeleton className="h-4 w-12 !rounded-md" />
              <Skeleton className="h-4 w-14 !rounded-md" />
              <Skeleton className="h-4 w-20 !rounded-md" />
            </div>
            <div className="mt-3.5 flex gap-1.5">
              <Pill w="w-[54px]" h="h-[44px]" />
              <Pill w="w-[101px]" h="h-[44px]" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
/* Support (components/Support.tsx): the head with + New ticket, then one card: the reply-time chip and the tickets */
function Support() {
  return (
    <>
      <Head chip="w-[102px]" title="w-48" tha={51} line="w-[25rem]" lh={22} lha={22} end={<Pill w="w-[115px]" h="h-[40px] max-md:h-[44px]" />} phone={{ h: [34, 42], w: [330, 240], lh: [43, 22], lines: [2, 1] }} />
      <div className={`${box} h-[358px] p-[18px] max-md:h-auto max-md:p-5`}>
        <Pill w="w-52 max-md:rtl:w-[149px]" h="h-[23px] max-md:rtl:h-[29px]" />
        <TicketsShape />
        <div className="mt-5 space-y-3 max-md:hidden">
          {Array.from({ length: 3 }, (_, i) => (
            <Skeleton key={i} className="h-12 w-full" />
          ))}
        </div>
      </div>
    </>
  );
}

/** On a phone the campaigns stand in one grey panel: the three totals in a row, then a card for each campaign */
function CampaignsShape() {
  return (
    <div className="flex flex-col gap-3.5 rounded-[24px] bg-soft p-[24px]">
      <div className="grid grid-cols-3 gap-2">
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-[153px] rounded-[19px] bg-card px-2.5 py-[14px] min-[410px]:h-[134px]">
            <Skeleton className="h-3 w-full !rounded-md" />
            <Skeleton className={`mt-2 h-3 w-2/3 !rounded-md ${i === 2 ? "invisible" : ""}`} />
            <Skeleton className="mt-3 h-[22px] w-10" />
            <Skeleton className="mt-3 h-2.5 w-full !rounded-md" />
          </div>
        ))}
      </div>
      {[0, 1].map((i) => (
        <div key={i} className="flex h-[206px] overflow-hidden rounded-[19px] bg-card">
          <div className="skeleton w-[38px] shrink-0" />
          <div className="flex-1 p-3.5">
            <Skeleton className="mt-1.5 h-5 w-full !rounded-md" />
            <Skeleton className="mt-2 h-3.5 w-2/3 !rounded-md" />
            <div className="mt-6 flex justify-between pe-8">
              {[0, 1, 2].map((j) => (
                <Skeleton key={j} className="h-8 w-11" />
              ))}
            </div>
            <Pill w="w-[66px]" h="h-[44px]" className="mt-6" />
          </div>
        </div>
      ))}
    </div>
  );
}
/** The campaign results on a phone: the period, the numbers of all of them, then a card for each: also what the page
    itself shows there until they are read (CampaignResults.tsx) */
export function ResultsShape() {
  return (
    <div className="space-y-4">
      <Pill w="w-[334px] max-w-full" h="h-[46px]" />
      {["h-[200px]", "h-[419px] min-[410px]:h-[364px]"].map((h, i) => (
        <div key={i} className={`rounded-2xl border border-dk-line bg-card p-5 ${h}`}>
          <Skeleton className="mt-1 h-4 w-36 !rounded-md" />
          {i === 1 && (
            <>
              <Skeleton className="mt-3 h-3 w-28 !rounded-md" />
              <Pill w="w-[103px]" h="h-[44px]" className="mt-[15px] min-[410px]:hidden" />
            </>
          )}
          <div className="mt-6 grid grid-cols-2 gap-x-4 gap-y-[18px]">
            {["w-20", "w-14", "w-40"].map((w) => (
              <div key={w} className="last:col-span-2">
                <Skeleton className="h-2.5 w-12 !rounded-md" />
                <Skeleton className={`mt-2.5 h-6 ${w}`} />
              </div>
            ))}
          </div>
          {i === 1 && (
            <div className="mt-7 space-y-[23px] border-t border-dk-line pt-3">
              {[0, 1, 2, 3].map((r) => (
                <Skeleton key={r} className="h-3 w-full !rounded-md" />
              ))}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

/* Marketing > Campaigns (components/Campaigns.tsx): the head with + New campaign, the note, the campaign cards (the
   email's picture, name and status, three numbers, the buttons), the three totals and who stopped the emails */
/* on a phone: `results`, the campaign results' own numbers and cards instead of the campaigns' panel */
function Campaigns({ results = false }: { results?: boolean }) {
  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0 max-md:w-full">
          <Chip w="w-[112px]" />
          <Line h={42} ar={59} w={`w-[28rem] ${results ? "max-md:rtl:w-[216px]" : "max-md:rtl:w-[256px]"}`} bar="h-8" className="mt-2.5" phone={[34, 48]} />
          {!results && <Line h={34} w="w-1/2" bar="h-7" className="hidden ltr:max-[409px]:flex" />}
          <Line h={23} w="w-[26rem] max-md:rtl:w-[212px]" bar="h-3.5 max-md:h-3" className={`mt-1.5 ${results ? "max-md:hidden" : ""}`} phone={[23, 28]} />
          {results && (
            <div className="mt-1.5 grid h-[57px] content-around py-1 min-[410px]:h-[28px] ltr:h-[45px] md:hidden">
              <Skeleton className="h-3 w-full !rounded-md" />
              <Skeleton className="h-3 w-2/5 !rounded-md min-[410px]:rtl:hidden" />
            </div>
          )}
        </div>
        <Pill w="w-[129px] max-md:w-full" h="h-[38px] max-md:h-[44px]" />
      </div>
      <div className="md:hidden">{results ? <ResultsShape /> : <CampaignsShape />}</div>
      <Skeleton className="h-[41px] w-full rtl:h-[47px] max-md:hidden" />
      <div className={`${box} overflow-hidden max-md:hidden`}>
        {Array.from({ length: 3 }, (_, i) => (
          <div key={i} className={`flex h-[68.5px] items-center gap-6 px-[18px] ${i ? "border-t border-dk-line" : ""}`}>
            <div className="flex min-w-0 flex-1 items-center gap-3">
              <Skeleton className="h-4 w-40 !rounded-md" />
              <Pill w="w-12" h="h-5" />
            </div>
            <div className="grid w-[166px] shrink-0 grid-cols-3 gap-6">
              {Array.from({ length: 3 }, (_, j) => (
                <div key={j} className="space-y-1.5">
                  <Skeleton className="h-4 w-9 !rounded-md" />
                  <Skeleton className="h-3 w-9 !rounded-md" />
                </div>
              ))}
            </div>
            <Skeleton className="h-[34px] w-[50px] shrink-0 !rounded-lg" />
          </div>
        ))}
      </div>
      <div className="grid gap-4 max-md:hidden sm:grid-cols-3">
        {Array.from({ length: 3 }, (_, i) => (
          <div key={i} className="h-[116px] rounded-2xl bg-card p-5 shadow-sm ring-1 ring-fg/10">
            <Skeleton className="h-3.5 w-28 !rounded-md" />
            <Skeleton className="mt-3 h-8 w-16" />
            <Skeleton className="mt-2.5 h-3 w-36 !rounded-md" />
          </div>
        ))}
      </div>
      <div className="h-[206px] max-md:hidden rounded-2xl bg-card p-5 shadow-sm ring-1 ring-fg/10">
        <Skeleton className="h-4 w-60 !rounded-md" />
        <div className="mt-4 flex gap-8">
          {[0, 1].map((i) => (
            <div key={i} className="space-y-2">
              <Skeleton className="h-3.5 w-24 !rounded-md" />
              <Skeleton className="h-6 w-8" />
            </div>
          ))}
        </div>
        <Skeleton className="mt-5 h-3.5 w-32 !rounded-md" />
        <div className="mt-3 flex gap-2">
          {Array.from({ length: 3 }, (_, i) => (
            <Pill key={i} w="w-28" h="h-[23px]" />
          ))}
        </div>
      </div>
    </>
  );
}

/* Marketing > Customer notifications (components/CustomerEmails.tsx): the head, the five step cards in one row (icon,
   name, Edit and the switch), then what visitors left in the store (its two tabs and its list) */
/** What visitors left, on a phone: the note, the three counts and the languages: also what the page itself shows there
    until they are read (CustomerEmails.tsx) */
export function VisitorsShape() {
  return (
    <div className="mt-5 grid gap-[15px]">
      <Skeleton className="h-[72px] w-full ltr:h-[86px]" />
      <div className="grid grid-cols-3 gap-2">
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-[73px] w-full ltr:h-[88px]" />
        ))}
      </div>
      <Skeleton className="h-[107px] w-full" />
    </div>
  );
}
function Notices() {
  return (
    <>
      <div>
        <Chip w="w-[179px]" />
        <Line h={42} ar={59} w="w-[26rem] max-md:rtl:w-[204px]" bar="h-8" className="mt-2.5" phone={[34, 48]} />
        <Line h={34} w="w-1/2" bar="h-7" className="hidden ltr:max-[409px]:flex ltr:min-[376px]:h-[31px]" />
        <Line h={23} w="w-[30rem] max-md:w-[232px]" bar="h-3.5 max-md:h-3" className="mt-1.5" phone={[23, 28]} />
      </div>
      <div className="grid gap-[18px] max-md:gap-2.5 min-[1100px]:grid-cols-5">
        {Array.from({ length: 5 }, (_, i) => (
          /* on a phone each step is one row: its icon, its name, the edit link and the switch */
          <div key={i} className={`${box} h-[151px] p-5 max-md:flex max-md:h-[54.6px] max-md:items-center max-md:px-4 max-md:py-0`}>
            <Skeleton className="h-12 w-12 max-md:h-6 max-md:w-6 max-md:!rounded-md" />
            <Skeleton className="mt-4 h-4 w-28 !rounded-md max-md:ms-3.5 max-md:mt-0" />
            <div className="mt-3 flex items-center justify-between max-md:ms-auto max-md:mt-0 max-md:gap-2.5">
              <Skeleton className="h-3.5 w-12 !rounded-md" />
              <Skeleton className="h-[22px] w-[38px] !rounded-full max-md:w-[46px]" />
            </div>
          </div>
        ))}
      </div>
      <div className="h-[560px] max-md:h-auto rounded-2xl bg-card p-5 shadow-sm ring-1 ring-fg/10">
        <Skeleton className="mb-4 h-4 w-60 !rounded-md max-md:mb-[15px] max-md:mt-1" />
        <div className="flex gap-2">
          <Skeleton className="h-[38px] w-24 max-md:h-[44px]" />
          <Skeleton className="h-[38px] w-44 max-md:h-[44px] max-md:rtl:w-[150px]" />
        </div>
        <Skeleton className="mt-5 h-3.5 w-96 max-w-full !rounded-md max-md:mb-[29px] max-md:h-3 max-md:w-64 max-md:ltr:mb-[42px]" />
        <div className="md:hidden">
          <VisitorsShape />
        </div>
        <Skeleton className="mt-5 h-[66px] w-full max-md:hidden" />
        <Skeleton className="mt-5 h-11 w-full max-md:hidden" />
        <div className="mt-4 grid grid-cols-3 gap-3 max-md:hidden">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-[73px] w-full" />
          ))}
        </div>
        <div className="mt-4 grid grid-cols-2 gap-3 max-md:hidden">
          <Skeleton className="h-[111px] w-full" />
          <Skeleton className="h-[111px] w-full" />
        </div>
      </div>
    </>
  );
}

/* Marketing > Abandoned carts (components/AbandonedCarts.tsx, carts.css): the head with the period switch, the dark card
   (231px: its figure, words and buttons beside the ring), the cart's road, then the box with its tools and the cards */
/** The carts on a phone: the money waiting over the cart's road, a picture to a row, then the stages and a card for each
    cart: also what the page itself shows there until they are read (AbandonedCarts.tsx) */
export function CartsShape() {
  return (
    <>
      <div className="mb-[16px] overflow-hidden rounded-[28px] border border-dk-line bg-card">
        <Skeleton className="h-[272px] w-full !rounded-none" />
        <div className="grid gap-[10px] p-[16px]">
          {[0, 1, 2].map((i) => (
            <div key={i} className="flex items-center gap-[14px]">
              <Skeleton className="aspect-[96/70] w-[30%] shrink-0 !rounded-[22px]" />
              <Skeleton className="h-7 w-6 shrink-0 !rounded-md" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-4 w-20 !rounded-md" />
                <Skeleton className="h-3 w-full !rounded-md" />
              </div>
            </div>
          ))}
        </div>
      </div>
      <div className="mb-[14px] flex h-[54px] items-center gap-0.5 overflow-hidden rounded-full bg-soft px-[5px]">
        <Pill w="w-[95px]" h="h-[44px]" className="shrink-0" />
        <Skeleton className="mx-4 h-3.5 w-14 shrink-0 !rounded-md" />
        <Skeleton className="mx-4 h-3.5 min-w-0 max-w-[96px] flex-1 !rounded-md" />
      </div>
      <div className="divide-y divide-dk-line overflow-hidden rounded-[22px] border border-dk-line bg-card">
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-[167px] p-[15px]">
            <div className="flex items-center gap-3">
              <Skeleton className="h-10 w-10 shrink-0 !rounded-full" />
              <Skeleton className="h-4 w-24 !rounded-md" />
              <Skeleton className="ms-auto h-4 w-16 !rounded-md" />
            </div>
            <Skeleton className="mt-3.5 h-[30px] w-24" />
            <Skeleton className="mt-3 h-[28px] w-40 !rounded-full" />
          </div>
        ))}
      </div>
    </>
  );
}
function Abandoned() {
  return (
    <>
      <div className="mb-[22px] mt-1 flex flex-wrap items-end justify-between gap-4 max-md:gap-[17px]">
        <div className="max-w-[620px] flex-1 max-md:min-w-0 max-md:basis-full">
          <Chip w="w-[109px]" className="mb-3.5" />
          <Line h={42} ar={46} w="w-[27rem] max-md:rtl:w-[256px]" bar="h-8" phone={[34, 37]} />
          <Line h={31} w="w-1/2" bar="h-7" className="hidden ltr:max-[409px]:flex ltr:max-[375px]:h-[34px]" />
          <Line h={21} ar={27} w="w-full" bar="h-3.5 max-md:h-3" className="mt-1.5" />
          <Line h={21} w="w-full" bar="h-3" className="hidden ltr:max-[375px]:flex" />
          <Line h={21} ar={26} w="w-2/3 max-md:rtl:w-1/4" bar="h-3.5 max-md:h-3" className="md:rtl:hidden" />
        </div>
        <Pill w="w-[304px] max-md:rtl:w-[251px]" h="h-[42px] max-md:h-[50px]" />
      </div>
      {/* the summary card: the dark side (the figure, its words and Automatic reminders) and the cart's road in three
          pictures, each with its number and words under it */}
      <div className="mb-4 max-md:hidden flex h-[316px] overflow-hidden rounded-[28px] border border-dk-line bg-card">
        <Skeleton className="h-full w-[400px] shrink-0 !rounded-none" />
        <div className="grid flex-1 grid-cols-3 content-start gap-[30px] px-7 pt-[51px]">
          {[0, 1, 2].map((i) => (
            <div key={i}>
              <Skeleton className="h-[141px] w-full !rounded-[22px]" />
              <div className="mt-[13px] flex h-[58px] gap-2.5">
                <Skeleton className="h-6 w-5 !rounded-md" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-4 w-20 !rounded-md" />
                  <Skeleton className="h-3 w-full !rounded-md" />
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
      <div className="md:hidden">
        <CartsShape />
      </div>
      <div className={`${box} h-[240px] overflow-hidden px-[22px] py-5 max-md:hidden`}>
        <div className="mb-4 flex flex-wrap gap-2.5">
          <Skeleton className="h-10 min-w-[220px] flex-1 !rounded-full" />
          {Array.from({ length: 4 }, (_, i) => (
            <Pill key={i} w="w-24" />
          ))}
        </div>
        <div className="grid gap-3 [grid-template-columns:repeat(auto-fill,minmax(300px,1fr))]">
          {Array.from({ length: 3 }, (_, i) => (
            <Skeleton key={i} className="h-[190px] w-full !rounded-[18px]" />
          ))}
        </div>
      </div>
    </>
  );
}

/* The two settings pages (components/Settings.tsx, NotificationPrefs.tsx) in their 860px column: the chip, the title and
   the two tabs, then their own shape: Account details, Password under it and Save; or the events table (its line, its
   head row and the 6 events with 2 switches each) */
/* `two`: on the narrowest phones its English title runs to two lines */
function SettingsHead({ two = false }: { two?: boolean }) {
  return (
    <>
      <Chip w="w-[102px]" />
      <Line h={42} ar={51} w="w-80 max-md:w-[290px] max-md:rtl:w-[172px]" bar="h-8" className="mb-[22px] mt-2.5 max-md:mb-[23px]" />
      {two && <Line h={42} w="w-20" bar="h-8" className="-mt-[23px] mb-[23px] hidden ltr:max-[375px]:flex" />}
      {/* on a phone the tabs are narrower, as tall as a thumb, and on one row that runs past the edge in English */}
      <div className="mb-[18px] flex flex-wrap gap-2 max-md:-mx-5 max-md:flex-nowrap max-md:gap-1.5 max-md:overflow-hidden max-md:px-5">
        <Pill w="w-[131px] max-md:w-[116px] max-md:rtl:w-[102px]" h="h-[34px] max-md:h-[44px]" />
        <Pill w="w-[172px] max-md:w-[155px] max-md:rtl:w-[112px]" h="h-[34px] max-md:h-[44px]" />
        <Pill w="w-[150px] max-md:w-[135px] max-md:rtl:w-[93px]" h="h-[34px] max-md:h-[44px]" />
      </div>
    </>
  );
}
const setCard = "rounded-[28px] border border-fg/10 bg-card p-6";
/* a field: its 20px label, 7px, then the 46px box */
function SetField() {
  return (
    <div className="grid gap-[7px]">
      <Line h={20} w="w-24" bar="h-3.5" className="max-md:!h-[20px]" />
      <Skeleton className="h-[46px] w-full" />
    </div>
  );
}
const SetPair = () => (
  <div className="grid gap-3.5 sm:grid-cols-2">
    <SetField />
    <SetField />
  </div>
);
/** What is in the plan's card (PlanCard.tsx) on a phone: the plan and its price beside its dates (under them in English),
    what he used of it, then the buttons. Also what the card itself shows there until the plan is read. */
export function PlanCardShape() {
  return (
    <div className="grid gap-5">
      <div className="flex h-[68px] flex-wrap content-between items-start justify-between ltr:h-[102px] max-[375px]:h-[122px] max-[375px]:ltr:h-[133px] min-[410px]:ltr:h-[50px]">
        <div className="space-y-3">
          <Skeleton className="h-6 w-24" />
          <Skeleton className="h-3.5 w-28 !rounded-md" />
        </div>
        <div className="w-[165px] space-y-3 pt-1 ltr:w-[190px]">
          <Skeleton className="h-3 w-full !rounded-md" />
          <Skeleton className="h-3 w-full !rounded-md" />
        </div>
      </div>
      <div className="grid gap-4">
        {["w-14", "w-12", "w-32"].map((w) => (
          <div key={w}>
            <div className="mb-1.5 flex h-[20px] items-center justify-between">
              <Skeleton className={`h-3 !rounded-md ${w}`} />
              <Skeleton className="h-3 w-20 !rounded-md" />
            </div>
            <Skeleton className="h-2 w-full !rounded-full" />
          </div>
        ))}
      </div>
      <div className="flex h-[44px] items-center gap-3">
        <Pill w="w-[112px]" h="h-[44px]" />
        <Skeleton className="h-3.5 w-24 !rounded-md" />
      </div>
    </div>
  );
}
function Settings() {
  return (
    <>
      <SettingsHead />
      <div className={`${setCard} mb-[18px] md:hidden`}>
        <Line h={26} w="w-20" bar="h-5" className="mb-5 !h-[26px]" />
        <PlanCardShape />
      </div>
      <div className="grid gap-[18px]">
        <div className={setCard}>
          <Line h={26} w="w-40" bar="h-5" className="mb-5 max-md:!h-[26px]" />
          <div className="grid gap-[15px] max-md:gap-[13px]">
            <SetField />
            {/* the phone and email, and the 15px line that opens under them */}
            <div>
              <SetPair />
              <div className="h-[15px]" />
            </div>
            <SetPair />
            <div className="max-md:hidden">
              <SetPair />
            </div>
          </div>
        </div>
        {/* the password's card, folded to its title on a phone */}
        <div className={setCard}>
          <Line h={26} w="w-32" bar="h-5" className="mb-5 max-md:mb-0 max-md:!h-[26px]" />
          <div className="grid gap-[14.5px] max-md:hidden">
            <SetField />
            <SetField />
            <SetField />
            <Skeleton className="h-11 w-full !rounded-[14px]" />
          </div>
        </div>
      </div>
      <div className="mt-[18px] flex justify-end">
        <Skeleton className="h-[41px] w-[132px] !rounded-full" />
      </div>
    </>
  );
}
/* each row's height on a phone (Arabic, English) where its name takes one line, or two on a narrower one */
const PHONE_ROWS = [
  "max-md:h-[48px] max-md:ltr:h-[46px]",
  "max-md:h-[48px] max-md:ltr:h-[46px] max-[375px]:ltr:h-[64px]",
  "max-md:h-[48px] max-md:ltr:h-[46px] max-[409px]:ltr:h-[64px]",
  "max-md:h-[48px] max-md:ltr:h-[64px] max-[375px]:h-[73px] max-[375px]:ltr:h-[83px]",
  "max-md:h-[48px] max-md:ltr:h-[46px] max-[409px]:ltr:h-[63px]",
  "max-md:h-[48px] max-md:ltr:h-[46px] max-[375px]:h-[73px] max-[375px]:ltr:h-[63px]",
];
function Notifications() {
  const cols = (
    <span className="flex max-md:gap-1.5">
      <span className="grid w-[62px] place-items-center sm:w-[120px]">
        <Skeleton className="h-6 w-[42px] !rounded-full" />
      </span>
      <span className="grid w-[62px] place-items-center sm:w-[140px]">
        <Skeleton className="h-6 w-[42px] !rounded-full" />
      </span>
    </span>
  );
  return (
    <>
      <SettingsHead two />
      <div className="overflow-hidden rounded-[28px] border border-fg/10 bg-card">
        <div className="flex h-[57px] items-center px-[22px] max-md:h-[55px] max-md:px-3.5 max-md:ltr:h-[69px]">
          <Skeleton className="h-3.5 w-96 max-w-full !rounded-md" />
        </div>
        <div className="flex h-[58px] items-center gap-1.5 border-t border-fg/10 bg-soft/60 px-[22px] max-md:h-[60px] max-md:px-3.5 max-md:ltr:h-[76px]">
          <Skeleton className="h-4 w-32 !rounded-md" />
          <span className="ms-auto">{cols}</span>
        </div>
        {Array.from({ length: 6 }, (_, i) => (
          /* on a phone the longer names run to two lines */
          <div key={i} className={`flex h-[49.5px] items-center gap-3 border-t border-fg/10 px-[22px] max-md:gap-[9px] max-md:px-3.5 ${PHONE_ROWS[i]}`}>
            <Skeleton className="h-[22px] w-[22px] shrink-0 !rounded-md" />
            <Skeleton className="h-3.5 w-48 !rounded-md max-md:w-28" />
            <span className="ms-auto">{cols}</span>
          </div>
        ))}
      </div>
    </>
  );
}

/* «دفعاتك لبسطة» (BastahPayments.tsx): a row for each payment, its name over its date and numbers, the amount over its state */
/** The rows: also what the page itself shows on a phone until they are read (BastahPayments.tsx) */
export function PaymentsShape() {
  return (
    <div className="divide-y divide-fg/10 overflow-hidden rounded-[28px] border border-fg/10 bg-card">
      {[0, 1, 2, 3].map((i) => (
        /* on a phone: its icon first, then the date, the payment's number and the transfer's one under the other */
        <div key={i} className="flex items-start justify-between gap-4 px-6 py-4 max-md:h-[160px] max-md:px-5 max-md:ltr:h-[134px] max-[375px]:ltr:h-[175px] max-md:min-[430px]:rtl:h-[111px]">
          <Skeleton className="h-[22px] w-[22px] shrink-0 !rounded-md md:hidden" />
          <div className="max-md:min-w-0 max-md:flex-1">
            <Line h={22} w="w-44 max-md:w-32" bar="h-4" />
            <Line h={24} w="w-72 max-md:w-20" bar="h-3" className="max-w-[45vw] max-md:!h-[24px]" />
            <Line h={24} w="w-28" bar="h-3" className="!h-[24px] md:hidden" />
            <Line h={24} w="w-32" bar="h-3" className="!h-[24px] md:hidden min-[430px]:rtl:hidden" />
          </div>
          <div className="flex flex-col items-end gap-1.5">
            <Skeleton className="h-[22px] w-20 !rounded-md" />
            <Skeleton className="h-[22px] w-16 !rounded-full" />
          </div>
        </div>
      ))}
    </div>
  );
}
function Payments() {
  return (
    <>
      <SettingsHead />
      <PaymentsShape />
    </>
  );
}

/* Paying for a plan (PayPlan.tsx) */
/** The cards: also what the page itself shows on a phone until the plans are read */
export function PayPlanShape() {
  return (
    <div className="grid gap-[18px]">
      <div className={`${setCard} max-md:p-5`}>
        <Line h={26} w="w-48 max-md:w-32" bar="h-5" className="mb-5 max-md:mb-4 max-md:!h-[26px]" />
        {/* the three plans: beside each other from a tablet up, under each other on a phone (his own has two lines more) */}
        <Skeleton className="h-[62px] w-full !rounded-[14px] max-md:hidden" />
        <div className="grid gap-2.5 md:hidden">
          {["h-[51px]", "h-[51px]", "h-[84px] max-[375px]:ltr:h-[100px]"].map((h, i) => (
            <div key={i} className={`flex items-center justify-between rounded-[14px] border border-dk-line px-4 ${h}`}>
              <Skeleton className="h-4 w-20 !rounded-md" />
              <Skeleton className="h-3.5 w-24 !rounded-md" />
            </div>
          ))}
        </div>
        <div className="mt-4 h-[79px] rounded-[14px] bg-soft px-4 pt-5 ltr:h-[72px] max-[375px]:ltr:h-[93px] md:hidden">
          <Skeleton className="h-3 w-40 !rounded-md" />
          <Skeleton className="mt-4 h-3 w-56 max-w-full !rounded-md" />
        </div>
        <Skeleton className="mb-1 mt-5 h-3.5 w-20 !rounded-md md:hidden" />
        <div className="mt-5 space-y-3 max-md:hidden">
          {["w-72", "w-80", "w-56", "w-72"].map((w, i) => (
            <Skeleton key={i} className={`h-3.5 max-w-full !rounded-md ${w}`} />
          ))}
        </div>
      </div>
      <div className={`${setCard} max-md:p-5`}>
        <Line h={26} w="w-40" bar="h-5" className="mb-5 max-md:mb-4 max-md:!h-[26px]" />
        <Skeleton className="h-32 w-full" />
      </div>
    </div>
  );
}
function PayPlan() {
  return (
    <>
      <SettingsHead />
      <PayPlanShape />
    </>
  );
}

/* Photo credits (PhotoCredits.tsx): what he has, then the packs and the payment */
function PhotoCredits() {
  return (
    <>
      <SettingsHead />
      <div className="grid gap-[18px]">
        <div className={`${setCard} max-md:p-5`}>
          <Line h={26} w="w-40" bar="h-5" className="mb-4 max-md:mb-5 max-md:!h-[19px]" />
          <Skeleton className="h-[78px] w-full !rounded-[14px]" />
        </div>
        <div className={`${setCard} max-md:p-5`}>
          <Line h={26} w="w-32" bar="h-5" className="mb-4 max-md:mb-5 max-md:!h-[19px]" />
          <Skeleton className="h-[78px] w-full !rounded-[14px]" />
        </div>
        <div className={`${setCard} max-md:p-5`}>
          <Line h={26} w="w-40" bar="h-5" className="mb-5 max-md:!h-[19px]" />
          <Skeleton className="h-64 w-full" />
        </div>
      </div>
    </>
  );
}

/* the head of the store pages (StoreDesign.tsx, StoreLink.tsx): the chip, the 44px title and its line */
/* on a phone: `two`, its English title runs to two lines under 410px, and `long`, the line under it too on the narrowest;
   `mid`, the title and the line are the shared head's (dash/PageHead), a little shorter */
function StoreHead({ chip, two = false, long = false, mid = false }: { chip: string; two?: boolean; long?: boolean; mid?: boolean }) {
  return (
    <>
      <Chip w={chip} />
      <div className="mb-[22px] mt-2.5">
        <Line h={44} ar={59} w="w-[28rem] max-md:w-[248px] max-md:rtl:w-[202px]" bar="h-8" phone={mid ? [34, 42] : undefined} />
        {two && <Line h={36} w="w-32" bar="h-6" className="hidden ltr:max-[409px]:flex" />}
        <Line h={23} w="w-96 max-md:w-[270px]" bar="h-3.5 max-md:h-3" className="mt-1.5" phone={mid ? [22, 22] : undefined} />
        {long && <Line h={23} w="w-32" bar="h-3" className="hidden ltr:max-[375px]:flex" />}
      </div>
    </>
  );
}
/* Store design (components/StoreDesign.tsx): the head, the wide dark card (its words and button beside the drawn
   designer), and the two buttons under it */
function Design() {
  return (
    <>
      <StoreHead chip="w-[120px]" />
      <Skeleton className="h-[310px] w-full !rounded-[28px] max-md:h-[498px] max-md:max-[375px]:h-[534px] max-md:min-[410px]:h-[470px] max-md:ltr:h-[550px] max-md:ltr:min-[410px]:h-[518px]" />
      <div className="mt-[18px] flex gap-2.5">
        <Pill w="w-[103px] max-md:rtl:w-[66px]" />
        <Pill w="w-[113px] max-md:rtl:w-[102px]" />
      </div>
    </>
  );
}
/** The QR code's card under them on a phone: also what the page itself shows there until his link is read (StoreLink.tsx) */
export function QrShape() {
  return (
    <div className={`${box} h-[551px] p-5 ltr:max-[409px]:h-[568px]`}>
      <Skeleton className="mb-[15px] mt-1 h-4 w-28 !rounded-md" />
      <Skeleton className="mx-auto h-[245px] w-[190px] !rounded-[18px]" />
      <div className="mt-6 flex items-center justify-between">
        <Skeleton className="h-3.5 w-48 !rounded-md" />
        <Pill w="w-[38px]" h="h-[22px]" />
      </div>
      <Pill w="w-[131px]" h="h-[50px]" className="mt-10" />
      <Pill w="w-full" h="h-[44px]" className="mt-6" />
    </div>
  );
}
/* Store link (components/StoreLink.tsx): the head, the link card across the page (as the page draws it first, before it
   knows the link: the QR card joins beside it only then), and the own-domain card under it (CustomDomainCard.tsx) */
function StoreLinkBody() {
  return (
    <>
      <StoreHead chip="w-[103px]" two long />
      <div className="grid content-start gap-[18px] max-md:grid-cols-1">
        <div className={`${box} h-[147px] p-5 max-md:h-[153px] max-md:ltr:h-[148px]`}>
          <Skeleton className="mb-3 h-4 w-32 !rounded-md max-md:mb-[15px] max-md:mt-1" />
          <Skeleton className="h-[74px] w-full !rounded-[14px] max-md:h-[48px]" />
          <Skeleton className="mt-3.5 h-3 w-24 !rounded-md md:hidden" />
        </div>
        <div className={`${box} h-[240px] p-5 max-md:h-[233px] max-md:min-[410px]:h-[209px] max-md:ltr:h-[213px]`}>
          <div className="flex items-start gap-3 max-md:h-[75px] max-md:pt-1 max-md:ltr:h-[65px]">
            <Skeleton className="h-11 w-11 shrink-0 max-md:h-6 max-md:w-6 max-md:!rounded-full" />
            <div className="flex-1 space-y-2 max-md:min-w-0">
              <Skeleton className="h-4 w-48 !rounded-md" />
              <Skeleton className="h-3 w-96 max-w-full !rounded-md" />
            </div>
          </div>
          <Skeleton className="mt-6 h-12 w-full max-md:mt-[15px] max-md:h-[48px]" />
          <Skeleton className="mt-3 h-12 w-full max-md:mt-3.5 max-md:h-3 max-md:!rounded-md" />
          <Skeleton className="mt-2.5 h-3 w-2/3 !rounded-md md:hidden" />
        </div>
        <div className="md:hidden">
          <QrShape />
        </div>
      </div>
    </>
  );
}

/* Apps (components/Apps.tsx): the head and a card for each app */
function AppsBody() {
  return (
    <>
      <StoreHead chip="w-[84px]" mid />
      <div className="grid gap-[18px] sm:grid-cols-2 lg:grid-cols-3">
        {[0, 1, 2, 3, 4].map((i) => (
          /* on a phone the logo stands beside the name, and what the app does under a thin line */
          <div key={i} className={`${box} h-[236px] p-5 max-sm:grid max-sm:h-[144px] max-sm:grid-cols-[auto_minmax(0,1fr)] max-sm:content-start max-sm:gap-x-3.5 max-sm:!rounded-[28px] max-sm:ltr:h-[162px] sm:p-6`}>
            <Skeleton className="h-14 w-14 !rounded-2xl max-sm:row-span-2" />
            <Skeleton className="mt-5 h-4 w-32 !rounded-md max-sm:mt-1.5" />
            <Skeleton className="mt-3 h-3 w-24 !rounded-md" />
            <i className="col-span-2 mt-3.5 border-t border-fg/10 sm:hidden" />
            <Skeleton className="mt-8 h-3 w-full !rounded-md max-sm:col-span-2 max-sm:mt-[18px]" />
            <Skeleton className="mt-2.5 hidden h-3 w-1/2 !rounded-md max-sm:ltr:block" />
          </div>
        ))}
      </div>
    </>
  );
}

/* One app (components/Apps.tsx AppPage): the way back, the app beside its picture, then what it does and the help box */
/** What an app is set up with, on a phone, inside its card: a title, the field or the address, then the steps: also what
    the page itself shows there until it is read (ClaudeSettings.tsx, GoogleAnalyticsForm.tsx, MetaPixelForm.tsx) */
/* an AI app's steps on a phone, each as tall as its own words */
const AI_STEPS: Record<AiAppId, { tall: string; steps: number }> = {
  claude: { tall: "h-[549px] ltr:h-[567px]", steps: 4 },
  chatgpt: { tall: "h-[648px] min-[410px]:h-[575px] ltr:h-[607px] ltr:max-[375px]:h-[654px] ltr:min-[410px]:h-[566px]", steps: 5 },
  perplexity: { tall: "h-[649px] min-[410px]:h-[600px] ltr:h-[675px] ltr:min-[410px]:h-[608px]", steps: 5 },
};
export function SetupShape({ ai }: { ai?: AiAppId }) {
  return (
    <div className={`overflow-hidden ${ai ? AI_STEPS[ai].tall : "h-[383px] max-[375px]:h-[438px] min-[410px]:h-[346px] ltr:h-[356px] ltr:max-[375px]:h-[442px]"}`}>
      <Skeleton className="mt-1 h-[18px] w-48 max-w-full !rounded-md" />
      {ai ? (
        <>
          <Skeleton className="mt-4 h-3 w-full !rounded-md" />
          <Skeleton className="mt-2.5 hidden h-3 w-1/2 !rounded-md ltr:block" />
          <Skeleton className="mt-[21px] h-[128px] w-full" />
        </>
      ) : (
        <div className="mt-[18px] flex gap-2.5 max-[375px]:flex-wrap">
          <Skeleton className="h-[46px] flex-1 max-[375px]:basis-full" />
          <Pill w="w-[63px]" h="h-[44px]" />
        </div>
      )}
      <Skeleton className="mt-[18px] h-3 w-52 !rounded-md" />
      {!ai && <Skeleton className="mt-7 h-4 w-20 !rounded-md" />}
      <div className="mt-5 space-y-6">
        {Array.from({ length: ai ? AI_STEPS[ai].steps : 4 }, (_, i) => (
          <div key={i} className="flex items-start gap-3">
            <Skeleton className="h-6 w-6 shrink-0 !rounded-full" />
            <div className="flex-1 space-y-2.5 pt-1">
              <Skeleton className="h-3 w-full !rounded-md" />
              <Skeleton className="h-3 w-2/3 !rounded-md" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
/* on a phone each app's card and what it is set up with are as tall as its own (`app`; google-analytics unless said) */
function AppBody({ app }: { app?: AiAppId | "meta-pixel" }) {
  const ai = AI_APP_IDS.find((x) => x === app);
  const lines = ai ? "h-[28px] ltr:h-[48px]" : app ? "h-[57px] min-[410px]:h-[28px] ltr:h-[48px]" : "h-[28px] ltr:h-[48px] ltr:max-[375px]:h-[49px]";
  return (
    <>
      <Skeleton className="h-4 w-24 !rounded-md max-md:mb-[22px]" />
      <div className={`${box} mt-4 grid items-center gap-7 p-5 sm:p-6 min-[900px]:grid-cols-2 max-md:!rounded-[28px]`}>
        <div>
          <div className={`flex items-center gap-4 ${app ? "" : "max-[375px]:h-[87px] ltr:max-[375px]:h-[70px]"}`}>
            <Skeleton className="h-16 w-16 !rounded-2xl" />
            <Skeleton className="h-7 w-40 !rounded-md" />
          </div>
          <Pill w="w-[69px] ltr:w-[111px]" h="h-[23px]" className="mt-[15px] md:hidden" />
          <div className={`mt-[11px] grid content-around md:hidden ${lines}`}>
            <Skeleton className="h-3 w-full !rounded-md" />
            <Skeleton className={`h-3 w-1/2 !rounded-md ${app === "meta-pixel" ? "min-[410px]:rtl:hidden" : "rtl:hidden"}`} />
          </div>
          <Skeleton className="mt-6 h-4 w-72 max-w-full !rounded-md max-md:hidden" />
          <Skeleton className={`mt-6 h-10 w-40 !rounded-full ${ai ? "max-md:mt-[19px] max-md:h-[44px] max-md:w-[160px]" : "max-md:hidden"}`} />
        </div>
        <Skeleton className="h-[200px] w-full !rounded-[20px] max-md:h-[140px] min-[900px]:h-[260px]" />
      </div>
      <div className={`${box} mt-[18px] !rounded-[28px] p-5 md:hidden`}>
        <SetupShape ai={ai} />
      </div>
      <div className="mt-[18px] grid items-start gap-[18px] min-[900px]:grid-cols-[minmax(0,1fr)_300px]">
        <div className={`${box} h-[260px]`} />
        <div className={`${box} h-[140px]`} />
      </div>
    </>
  );
}

/** The policies on a phone: a row for each, its words under its name: also what the page itself shows there until they are
    read (InfoPages.tsx) */
export function PoliciesShape() {
  return (
    <div className="divide-y divide-dk-line rounded-2xl border border-dk-line bg-card py-1">
      {[0, 1, 2].map((i) => (
        <div key={i} className={`flex h-[81.5px] items-center gap-3 px-5 min-[410px]:rtl:h-[62.5px] ltr:max-[375px]:h-[99.5px] ${i === 2 ? "min-[376px]:rtl:h-[62.5px]" : ""}`}>
          <Skeleton className="h-6 w-6 shrink-0 !rounded-md" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-3.5 w-28 !rounded-md" />
            <Skeleton className="h-2.5 w-full !rounded-md" />
          </div>
          <Skeleton className="h-[23px] w-[50px] !rounded-[7px]" />
          <Skeleton className="h-3 w-2 !rounded-md" />
        </div>
      ))}
    </div>
  );
}
/** His pages on a phone: the search and the order, then a row for each: also what the page itself shows there until they
    are read (InfoPages.tsx) */
export function PagesShape() {
  return (
    <div className="overflow-hidden rounded-[18px] border border-dk-line bg-card">
      <div className="flex gap-2 border-b border-dk-line p-[12px]">
        <Skeleton className="h-[44px] flex-1" />
        <Skeleton className="h-[44px] w-[132px] ltr:w-[143px]" />
      </div>
      <div className="px-[20px] py-[3.75px]">
        {["w-24", "w-32", "w-16"].map((w) => (
          <div key={w} className="flex h-[50.5px] items-center justify-between">
            <Skeleton className={`h-3.5 !rounded-md ${w}`} />
            <Skeleton className="h-[23px] w-[50px] !rounded-[7px]" />
          </div>
        ))}
      </div>
    </div>
  );
}

/* Info pages, Policies and Pages (components/InfoPages.tsx): the head with its + button, then the policies' rows with the
   note under them, or the pages' box with its search and filter */
/* on a phone the words under the title take `two` lines or three (the policies), or one, two on the narrowest */
function InfoHead({ th, button, two = false }: { th: number; button: string; two?: boolean }) {
  return (
    <>
      <Chip w="w-[109px]" />
      <div className="mb-[22px] mt-2.5 flex flex-wrap items-end justify-between gap-4">
        <div className="max-md:w-full">
          <Line h={42} ar={52} w={`w-80 max-md:w-[130px] ${two ? "max-md:w-[208px]" : ""}`} bar="h-8" phone={[31, 42]} />
          <Line h={th - 48} ar={29} w="w-[30rem]" bar="h-3.5" className="mt-1.5 max-md:hidden" />
          <div className={`mt-1.5 grid content-around md:hidden ${two ? "h-[57px] ltr:h-[67px]" : "h-[28px] max-[375px]:h-[57px] ltr:h-[23px] ltr:max-[375px]:h-[45px]"}`}>
            <Skeleton className="h-3 w-full !rounded-md" />
            {two && <Skeleton className="h-3 w-full !rounded-md rtl:hidden" />}
            <Skeleton className={`h-3 w-3/4 !rounded-md ${two ? "" : "min-[376px]:hidden"}`} />
          </div>
        </div>
        <Pill w={button} h="h-[38px] max-md:h-[44px]" />
      </div>
    </>
  );
}
function Policies() {
  return (
    <>
      <InfoHead th={89} button="w-[106px]" two />
      <div className="md:hidden">
        <PoliciesShape />
      </div>
      <div className="mt-3.5 rounded-2xl border border-dk-line bg-card py-1 max-md:hidden">
        {Array.from({ length: 3 }, (_, i) => (
          <div key={i} className="flex h-14 items-center gap-3 px-5">
            <Skeleton className="h-8 w-8 shrink-0" />
            <Skeleton className="h-4 w-44 !rounded-md" />
            <Skeleton className="ms-auto h-6 w-16 !rounded-full" />
          </div>
        ))}
      </div>
      <Skeleton className="mx-1 mt-2.5 max-md:hidden h-3 w-[36rem] max-w-full !rounded-md" />
    </>
  );
}
function Pages() {
  return (
    <>
      <InfoHead th={67} button="w-[100px]" />
      <div className="md:hidden">
        <PagesShape />
      </div>
      <div className="max-md:hidden overflow-hidden rounded-[18px] border border-dk-line bg-card">
        <div className="flex gap-2 border-b border-dk-line p-3">
          <Skeleton className="h-[38px] flex-1" />
          <Skeleton className="h-[38px] w-[119px]" />
        </div>
        <div className="grid h-[141px] content-center justify-items-center gap-2.5 px-5">
          <Skeleton className="h-4 w-28 !rounded-md" />
          <Skeleton className="h-3 w-80 max-w-full !rounded-md" />
        </div>
      </div>
    </>
  );
}

/* From Bastah (components/FromBastah.tsx): the head in the 860px column, then the list of guides and news (cards of the
   page's own loading height: their date chips, title and summary) */
function FromBastah() {
  return (
    <>
      <div>
        <Chip w="w-[129px]" />
        <div className="mb-[22px] mt-2.5">
          <Line h={42} ar={51} w="w-72 max-md:rtl:w-[213px]" bar="h-8" />
          {/* on a narrow phone the English title runs to two lines */}
          <Line h={42} w="w-36" bar="h-8" className="hidden ltr:max-[409px]:flex" />
          <Line h={22} ar={22} w="w-96 max-md:rtl:w-[181px]" bar="h-3.5" className="mt-1.5" />
        </div>
      </div>
      <FromBastahShape />
    </>
  );
}
/** The list's cards: also what the page itself shows on a phone until they are read (FromBastah.tsx) */
export function FromBastahShape() {
  return (
    <div className="space-y-3">
      {Array.from({ length: 3 }, (_, i) => (
        <div key={i} className="h-24 rounded-2xl bg-card p-5 shadow-sm ring-1 ring-fg/10 max-md:h-[115px] max-md:ltr:h-[109px] max-[409px]:ltr:h-[131px]">
          <Skeleton className="h-3 w-24 !rounded-md max-md:h-4 max-md:w-32" />
          <Skeleton className="mt-3 h-4 w-2/3 !rounded-md" />
          <Skeleton className="mt-3 hidden h-4 w-1/3 !rounded-md max-[409px]:ltr:block" />
          <Skeleton className="mt-2.5 h-3 w-5/6 !rounded-md" />
        </div>
      ))}
    </div>
  );
}
/* one of Bastah's pages opened (FromBastah.tsx): the way back, then the article */
function FromBastahPage() {
  return (
    <>
      <Skeleton className="h-4 w-16 !rounded-md max-md:mb-1" />
      <ArticleShape />
    </>
  );
}
/** The article: also what the page itself shows on a phone until it is read */
export function ArticleShape() {
  return (
    <div className="rounded-2xl bg-card p-6 shadow-sm ring-1 ring-fg/10 md:p-8">
      <Skeleton className="h-3 w-24 !rounded-md" />
      <Skeleton className="mt-3 h-7 w-2/3" />
      <Skeleton className="mt-3 h-4 w-5/6 !rounded-md" />
      <div className="mt-6 space-y-3">
        {Array.from({ length: 5 }, (_, i) => (
          <Skeleton key={i} className={`h-3.5 !rounded-md ${i === 4 ? "w-1/2" : "w-full"}`} />
        ))}
      </div>
    </div>
  );
}

/* the 2-step cover's plain page (TwoStepPrompt.tsx): a card of fields */
function Form() {
  return (
    <div className="max-w-2xl space-y-5 rounded-2xl bg-card p-7 shadow-sm ring-1 ring-fg/10">
      <Skeleton className="h-6 w-40 !rounded-md" />
      {Array.from({ length: 4 }, (_, i) => (
        <div key={i}>
          <Skeleton className="mb-2 h-4 w-28 !rounded-md" />
          <Skeleton className="h-12 w-full" />
        </div>
      ))}
      <Skeleton className="h-11 w-32" />
    </div>
  );
}

/* each page: its body, its <main> (the page's own classes), the menu its sidebar has open and its name's width in the
   top bar's trail */
const PAGES: Record<DashVariant, { body: () => React.JSX.Element; main: string; group?: Group; crumb?: string }> = {
  home: { body: Home, main: `${WIDE} space-y-6`, crumb: "w-10" },
  onboarding: { body: Onboarding, main: "mx-auto max-w-[1720px] px-5 py-10 md:px-10" },
  orders: { body: Orders, main: WIDE, group: "orders", crumb: "w-24" },
  archive: { body: () => <Archive />, main: WIDE, group: "orders", crumb: "w-14" },
  returns: { body: () => <Archive returns />, main: WIDE, group: "orders", crumb: "w-14 max-md:w-20" },
  invoice: { body: Invoice, main: WIDE, group: "orders", crumb: "w-32" },
  products: { body: Products, main: WIDE, group: "products", crumb: "w-16" },
  reports: { body: Reports, main: WIDE, crumb: "w-14" },
  wallet: { body: Wallet, main: `${WIDE} space-y-7`, crumb: "w-12" },
  reminders: { body: () => <Reminders auto />, main: WIDE, group: "marketing", crumb: "w-28" },
  repurchase: { body: () => <Reminders lines={2} />, main: WIDE, group: "marketing", crumb: "w-36" },
  delivery: { body: Delivery, main: `${WIDE} space-y-5`, group: "store", crumb: "w-28" },
  themes: { body: Themes, main: THEMES, group: "store", crumb: "w-24" },
  myThemes: { body: MyThemes, main: THEMES, group: "store", crumb: "w-20" },
  discounts: { body: Discounts, main: WIDE, group: "marketing", crumb: "w-16" },
  support: { body: Support, main: WIDE, crumb: "w-16" },
  campaigns: { body: () => <Campaigns />, main: `${WIDE} space-y-5`, group: "marketing", crumb: "w-20" },
  results: { body: () => <Campaigns results />, main: `${WIDE} space-y-5`, group: "marketing", crumb: "w-20" },
  notices: { body: Notices, main: `${WIDE} space-y-5`, group: "marketing", crumb: "w-36" },
  abandoned: { body: Abandoned, main: WIDE, group: "marketing", crumb: "w-28" },
  settings: { body: Settings, main: NARROW, crumb: "w-28" },
  notifications: { body: Notifications, main: NARROW, crumb: "w-40" },
  credits: { body: PhotoCredits, main: NARROW, crumb: "w-28" },
  plan: { body: PayPlan, main: NARROW, crumb: "w-28" },
  payments: { body: Payments, main: NARROW, crumb: "w-28" },
  design: { body: Design, main: MID, group: "store", crumb: "w-24" },
  link: { body: StoreLinkBody, main: MID, group: "store", crumb: "w-20" },
  apps: { body: AppsBody, main: MID, crumb: "w-20" },
  app: { body: () => <AppBody />, main: MID, crumb: "w-20" },
  appClaude: { body: () => <AppBody app="claude" />, main: MID, crumb: "w-20" },
  appChatgpt: { body: () => <AppBody app="chatgpt" />, main: MID, crumb: "w-20" },
  appPerplexity: { body: () => <AppBody app="perplexity" />, main: MID, crumb: "w-20" },
  appPixel: { body: () => <AppBody app="meta-pixel" />, main: MID, crumb: "w-20" },
  policies: { body: Policies, main: MID, group: "pages", crumb: "w-16" },
  pages: { body: Pages, main: MID, group: "pages", crumb: "w-12" },
  fromBastah: { body: FromBastah, main: `${NARROW} space-y-6`, crumb: "w-24" },
  fromBastahPage: { body: FromBastahPage, main: `${NARROW} space-y-6`, crumb: "w-24" },
  form: { body: Form, main: `${WIDE} space-y-5` },
};

/** The loading screen of a dashboard page: the shared frame with the page's own body. */
export function DashSkeleton({ variant }: { variant: DashVariant }) {
  const p = PAGES[variant];
  const Body = p.body;
  return (
    <Frame main={p.main} group={p.group} crumb={p.crumb}>
      <Body />
    </Frame>
  );
}
