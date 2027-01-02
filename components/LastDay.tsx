import { dateText } from "./jordanTime";

/* The wall calendar of the first pop-up after his plan ended (PlanEndPopup.tsx, styles in paymentAccepted.css): the page of its
   last day comes loose. Hidden from screen readers: the date is said under the title. */
const last = { en: "Your plan's last day", ar: "آخر يوم في باقتك" };

export const LastDay = ({ lang, day }: { lang: "en" | "ar"; day: string }) => (
  <div className="paid__cal" aria-hidden="true">
    <i className="paid__rings" />
    <i className="paid__next" />
    <div className="paid__page">
      <span>{dateText(day, lang, "month")}</span>
      <b>{Number(day.slice(8, 10))}</b>
      <span>{last[lang]}</span>
    </div>
  </div>
);
