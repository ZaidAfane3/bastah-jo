import { bi } from "./words";

/* The questions and answers more than one page of the website asks. The ones the landing page asks too are in
   components/siteContent.ts. */
export const COST_Q = {
  q: bi("How much does it cost to create a store on Bastah?", "كم تكلفة إنشاء متجر على بسطة؟"),
  a: bi(
    "You can start free, and your first 5 orders are free. After that, plans start at 9.99 JOD a month. Some ready made themes in the theme store are paid; for example the Misk theme is 19.99 JOD.",
    "يمكنك أن تبدأ مجانًا، وأول 5 طلبات مجانية. بعدها تبدأ الباقات من 9.99 د.أ شهريًا. بعض الثيمات الجاهزة في متجر الثيمات مدفوعة، فمثلًا ثيم «مِسك» سعره 19.99 د.أ.",
  ),
};
/** On the pricing page and the FAQ page (/settings/plan, components/PayPlan.tsx) */
export const PLAN_PAY_Q = {
  q: bi("How do I pay for my plan?", "كيف أدفع ثمن باقتي؟"),
  a: bi(
    "By CliQ, one month at a time. In your dashboard, pick the plan, send its price to Bastah's CliQ name, then upload the transfer receipt and type the transfer number. Your plan starts once Bastah's team confirms the transfer, within 5 to 60 minutes after you send the request. If you pay for another plan while one runs, it starts the day after your last paid day.",
    "عبر كليك، شهرًا بشهر. اختر الباقة من لوحة التحكم، وحوّل سعرها إلى اسم بسطة على كليك، ثم ارفع إيصال التحويل واكتب رقمه. تبدأ باقتك حين يؤكد فريق بسطة وصول التحويل، خلال 5 إلى 60 دقيقة من إرسال الطلب. وإن دفعت باقة أخرى قبل انتهاء باقتك، تبدأ في اليوم التالي لآخر يوم مدفوع.",
  ),
};
/** Asked after it, on the FAQ page (/settings/payments, components/BastahPayments.tsx) */
export const PAID_Q = {
  q: bi("Where do I see what I paid Bastah?", "أين أجد ما دفعته لبسطة؟"),
  a: bi(
    "In your dashboard, under Settings, \"Payments to Bastah\": each plan and theme you paid for, with its payment number, amount, date and transfer number, the transfer receipt you uploaded and a payment receipt you can print.",
    "في لوحة التحكم، ضمن الإعدادات، في «دفعاتك لبسطة»: كل باقة وثيم دفعت ثمنه، مع رقم الدفعة والمبلغ والتاريخ ورقم التحويل، وإيصال التحويل الذي رفعته، وإيصال دفع يمكنك طباعته.",
  ),
};
/** Asked after it, on the same two pages: a paid plan that ends closes the store (server/planEnd.ts) */
export const PLAN_END_Q = {
  q: bi("What happens if I don't renew my plan?", "ماذا يحدث إذا لم أجدّد باقتي؟"),
  a: bi(
    "Your store closes to customers when your last paid day ends. Nothing is deleted, and your dashboard stays open to you. The store opens again once your payment is confirmed. If you send your transfer by the last paid day, the store stays open while we check it, and your new month goes on from that day.",
    "يُغلق متجرك أمام العملاء عند نهاية آخر يوم مدفوع. لا يُحذف شيء، وتبقى لوحة التحكم مفتوحة لك، ويُفتح المتجر من جديد حين نؤكد وصول دفعتك. وإذا أرسلت تحويلك قبل نهاية آخر يوم مدفوع، يبقى المتجر مفتوحًا إلى أن نتحقق منه، ويبدأ شهرك الجديد من ذلك اليوم.",
  ),
};
export const TECHNICAL_Q = {
  q: bi("Do I need technical experience?", "هل أحتاج إلى خبرة تقنية؟"),
  a: bi(
    "No. Setup is guided step by step: store identity, customer service number, store link, first product, shipping method and store design. In the store designer you click any element and edit it live.",
    "لا. الإعداد موجَّه خطوة بخطوة: هوية المتجر، ورقم خدمة العملاء، ورابط المتجر، وأول منتج، وطريقة الشحن، وتصميم المتجر. وفي مصمّم المتجر تضغط على أي عنصر وتعدّله مباشرة.",
  ),
};
export const NO_ACCOUNT_Q = {
  q: bi("Can my customers buy without creating an account?", "هل يستطيع عملائي الشراء بدون إنشاء حساب؟"),
  a: bi(
    "Yes. Customers buy directly, with no account needed, and can sign in with their email.",
    "نعم. الشراء مباشر دون تعقيد أو إنشاء حساب، ويمكن للعميل تسجيل الدخول ببريده الإلكتروني.",
  ),
};
export const TRY_Q = {
  q: bi("Can I try Bastah before signing up?", "هل أستطيع تجربة بسطة قبل التسجيل؟"),
  a: bi(
    "Yes. Open the demo and choose “Continue without an account” to explore a sample dashboard and store with demo data.",
    "نعم. افتح تجربة المنصة واختر «المتابعة بدون حساب» لتتجول في لوحة تحكم ومتجر تجريبيين ببيانات وهمية.",
  ),
};
