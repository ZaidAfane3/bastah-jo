import type { Lang } from "./content";
import { DkIcon } from "./dash/Icon";

/* What an AI app connected to a store can read and what it never gets (components/claudeConnect.ts): the same two lists on
   each AI app's page of Connect Apps (Apps.tsx) and, drawn in its own way, on the page where he allows it (ConnectApp.tsx) */

export const ACCESS_WORDS = {
  en: {
    can: "What the AI app can see",
    sees: [
      "Orders: number, date, status, products, amounts, payment method and city",
      "Products: name, price, stock, category, product code, and whether each one is shown or hidden",
      "Reports: sales, refunds, number of orders and customers, visits and best sellers",
    ],
    never: "What it never sees",
    hidden: ["Your customers' names, mobiles, emails, addresses and notes", "Your costs and profit", "Passwords", "Your store's documents", "Your payment account details"],
    reads: "It only reads. It can't change anything in your store.",
  },
  ar: {
    can: "ما يراه تطبيق الذكاء الاصطناعي",
    sees: [
      "الطلبات: الرقم والتاريخ والحالة والمنتجات والمبالغ وطريقة الدفع والمدينة",
      "المنتجات: الاسم والسعر والمخزون والتصنيف ورمز المنتج، وهل هو ظاهر أم مخفي",
      "التقارير: المبيعات والمبالغ المستردة وعدد الطلبات والعملاء والزيارات والأكثر مبيعًا",
    ],
    never: "ما لا يراه أبدًا",
    hidden: ["أسماء عملائك وأرقام هواتفهم وبريدهم وعناوينهم وملاحظاتهم", "تكاليفك وأرباحك", "كلمات المرور", "مستندات متجرك", "بيانات حسابات الدفع"],
    reads: "يقرأ فقط، ولا يستطيع تغيير أي شيء في متجرك.",
  },
};

export function AppAccess({ lang, className = "" }: { lang: Lang; className?: string }) {
  const w = ACCESS_WORDS[lang];
  const list = (title: string, lines: string[], icon: "check" | "close") => (
    <div className="min-w-0">
      <h3 className="text-[13.5px] font-semibold">{title}</h3>
      <ul className="mt-2.5 grid gap-2">
        {lines.map((line) => (
          <li key={line} className="flex items-start gap-2 text-[13px] leading-relaxed text-fg/80">
            <span className="mt-0.5 flex-none">
              <DkIcon name={icon} size={16} />
            </span>
            {line}
          </li>
        ))}
      </ul>
    </div>
  );
  return (
    <div className={className}>
      <div className="grid gap-5 sm:grid-cols-2">
        {list(w.can, w.sees, "check")}
        {list(w.never, w.hidden, "close")}
      </div>
      <p className="mt-4 rounded-[14px] bg-soft px-3.5 py-3 text-[13px] font-semibold leading-relaxed">{w.reads}</p>
    </div>
  );
}
