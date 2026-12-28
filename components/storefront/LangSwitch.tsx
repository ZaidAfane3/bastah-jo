/** The small language button of a customer's page that stands alone, without the store's header and footer (which hold the
    store's own ones): his account, the sign-in and the return page of a store in both languages, open or paused. */
export function LangSwitch({ lang, onSwitch }: { lang: "ar" | "en"; onSwitch: (e: React.MouseEvent) => void }) {
  return (
    <button type="button" lang={lang === "ar" ? "en" : "ar"} onClick={onSwitch} className="inline-flex min-h-11 shrink-0 items-center px-2 text-sm font-bold hover:underline">
      {lang === "ar" ? "English" : "العربية"}
    </button>
  );
}
