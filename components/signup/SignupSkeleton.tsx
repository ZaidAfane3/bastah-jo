"use client";

import { useSearchParams } from "next/navigation";
import { Skeleton } from "@/components/Skeleton";

/* The loading screen of /signup (app/(merchant)/signup/loading.tsx), drawn in the real page's own frame (components/SignupForm.tsx:
   the same grid, column paddings and field sizes; signup/SignupPanel.tsx: the same dark panel), so the form and the
   panel arrive where their shapes were. The tab the page opens on is read from the address the same way the page does
   (app/(merchant)/signup/page.tsx): sign in has two fields, create account four, so the form's height (and with it, centred, its
   place) follows. No words: blocks only, Silver on the page, a light veil on the dark panel. */

/** a label and its 48 px field (SignupForm.tsx Field); `hint`: the small line under the password when creating */
function Field({ label, hint = false }: { label: string; hint?: boolean }) {
  return (
    <div>
      <div className="mb-2 flex h-5 items-center">
        <Skeleton className={`h-3 !rounded-md ${label}`} />
      </div>
      <Skeleton className="h-12 w-full" />
      {hint && (
        <div className="mt-1.5 flex h-[23px] items-center max-sm:h-[21px] ltr:max-sm:h-[15px]">
          <Skeleton className="h-2.5 w-20 !rounded-md max-sm:w-[87px] ltr:max-sm:w-[107px]" />
        </div>
      )}
    </div>
  );
}

/** a block on the dark panel */
const Veil = ({ className = "" }: { className?: string }) => <div aria-hidden className={`rounded-xl bg-white/10 ${className}`} />;

/* on a phone each label's bar is as long as its own words, in Arabic and in English */
const LABELS = {
  loginId: "w-36 max-sm:w-[182px] ltr:max-sm:w-[156px]",
  name: "w-40 max-sm:w-[179px] ltr:max-sm:w-[164px]",
  email: "w-24 max-sm:w-[102px] ltr:max-sm:w-[45px]",
  phone: "w-20 max-sm:w-[74px] ltr:max-sm:w-[105px]",
  password: "w-20 max-sm:w-[77px] ltr:max-sm:w-[71px]",
};

export function SignupSkeleton() {
  const q = useSearchParams();
  const login = q?.get("tab") === "login" || (q?.get("next") === "demo" && !q?.get("tab"));
  return (
    <main role="status" data-signup aria-label="Loading" className="grid min-h-screen bg-page lg:grid-cols-[minmax(0,1fr)_clamp(420px,40vw,560px)]">
      <div className="flex flex-col px-6 py-6 sm:px-10">
        <header className="flex items-center justify-between">
          {/* the logo (56 px tall) and the language switch */}
          <Skeleton className="h-14 w-[101px] !rounded-lg max-sm:h-[56px]" />
          <Skeleton className="h-9 w-[61px] !rounded-lg max-sm:w-[58px]" />
        </header>
        <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center py-10 max-sm:justify-start max-sm:py-6">
          {/* the two tabs */}
          <Skeleton className="h-[50px] w-full max-sm:h-[calc(3rem+2px)]" />
          <div className="mt-8 space-y-5 max-sm:mt-6 max-sm:flex max-sm:flex-col">
            {login ? (
              <>
                <Field label={LABELS.loginId} />
                <Field label={LABELS.password} />
                <div className="flex h-5 items-center max-sm:h-[23px]">
                  <Skeleton className="h-3 w-28 !rounded-md max-sm:w-[111px] ltr:max-sm:w-[148px]" />
                </div>
                {/* the line to sign up: after the main button on a phone, like the page's */}
                <div className="flex h-4 items-center justify-center max-sm:order-1 max-sm:h-[21px] ltr:max-sm:h-[15px]">
                  <Skeleton className="h-2.5 w-44 !rounded-md max-sm:w-[156px] ltr:max-sm:w-[188px]" />
                </div>
              </>
            ) : (
              <>
                <Field label={LABELS.name} />
                <Field label={LABELS.email} />
                <Field label={LABELS.phone} />
                <Field label={LABELS.password} hint />
              </>
            )}
            {/* the main button, and under "create" the line about the terms (one line in Arabic, two in English
                and in Arabic on a narrow phone) */}
            <Skeleton className="h-12 w-full" />
            {!login && (
              <div className="flex flex-col items-center justify-center gap-[13px] py-1.5 max-sm:h-[21px] max-sm:gap-3 max-sm:py-0 max-[391px]:h-[43px] ltr:max-sm:h-[37px] ltr:max-sm:gap-[9px]">
                <Skeleton className="h-2.5 w-11/12 !rounded-md max-sm:w-full max-sm:max-w-[347px] max-[391px]:max-w-[285px] ltr:max-sm:max-w-[338px] ltr:max-[382px]:max-w-[277px]" />
                <Skeleton className="hidden h-2.5 w-1/4 !rounded-md max-[391px]:block max-[391px]:w-[59px] ltr:block ltr:max-sm:w-[125px] ltr:max-[382px]:w-[187px]" />
              </div>
            )}
          </div>
          {/* "or", then Google and "Continue without an account" */}
          <div className="mt-6 flex h-4 items-center gap-3">
            <span className="h-px flex-1 bg-fg/15" />
            <Skeleton className="h-2.5 w-4 !rounded" />
            <span className="h-px flex-1 bg-fg/15" />
          </div>
          <Skeleton className="mt-6 h-12 w-full" />
          <Skeleton className="mt-3 h-12 w-full" />
        </div>
      </div>
      {/* the dark panel (SignupPanel.tsx: its frame, colour and glow): the label, the two-line title, the card, the caption
          and the three story bars */}
      <aside aria-hidden className="sp sticky top-3 m-3 ms-0 hidden h-[calc(100vh-24px)] min-h-[620px] flex-col items-center overflow-hidden rounded-[28px] bg-page px-9 pb-[30px] pt-10 [isolation:isolate] lg:flex">
        <div className="flex w-full max-w-[440px] flex-1 flex-col items-center">
          <Veil className="mt-[23px] h-[27px] w-[167px] !rounded-full" />
          <div className="mt-4 flex h-[101px] flex-col items-center justify-center gap-5">
            <Veil className="h-[30px] w-[290px] !rounded-lg" />
            <Veil className="h-[30px] w-[110px] !rounded-lg" />
          </div>
          <Veil className="mt-8 h-[493px] w-full max-w-[400px] !rounded-[24px]" />
          <Veil className="mt-7 h-[22px] w-[151px] !rounded-md" />
        </div>
        <div className="flex gap-1">
          <Veil className="h-1 w-[76px] !rounded-full" />
          <Veil className="h-1 w-[76px] !rounded-full" />
          <Veil className="h-1 w-[76px] !rounded-full" />
        </div>
      </aside>
    </main>
  );
}
