import type { Bi } from "./siteContent";
/* The words of Bastah's usage policy (/usage-policy, drawn by components/UsagePolicy.tsx): what can't be sold, what can't be
   done with a store or an account, how to report a store, and what Bastah does then. It is part of the terms
   (components/legalContent.ts), which only link here: a rule written here is not written there again
   (components/usagePolicy.test.ts). Changed in the code and shipped, like the other two; change `updated` with it.

   Every line must match what Bastah really does. The facts behind them, so a later edit can check them again:
   - reporting: the link in a store's footer, no account needed, a reason and what happened, a contact only if the sender
     wants one; the store isn't told who sent it (components/storefront/ReportStore.tsx, app/api/store-reports)
   - after a report: staff look into it in Diwan > Store reports and close it; suspending is a step of its own on the
     store's page, with a written reason (app/api/diwan/shops/[id]/status). Nothing is suspended by itself. No time is
     promised, and no answer to the sender, as Bastah has neither today
   - if the rules are broken: what Bastah has the right to do (owner, 1 Jan 2027), not what it does each time
   - a suspended store: customers can't open it, its owner can't sign in, and the page shown then gives the reason and
     Bastah's contact (components/SuspendedNotice.tsx)
   - the two lists of goods are examples (1 Jan 2027), to be checked by a lawyer: docs/ON-LAUNCH.md. They name no law.
     Tobacco, alcohol, weapons and ammunition are not sold on Bastah at all, with a licence or without (owner, 1 Jan 2027)

   Text may hold {email}, {whatsapp}, {privacy}, {terms} (components/LegalText.tsx). */

const bi = (en: string, ar: string): Bi => ({ en, ar });

export const USAGE_POLICY = {
  /* the date of the version on the page, YYYY-MM-DD */
  updated: "2027-01-01",
  title: bi("Usage policy", "سياسة الاستخدام"),
  /* for search engines */
  description: bi(
    "What can't be sold on Bastah, what can't be done with a store or an account, how to report a store, and what Bastah's team does after a report.",
    "ما لا يُباع على بسطة، وما لا يُفعل بمتجر أو حساب، وكيف تبلغ عن متجر، وما يفعله فريق بسطة بعد البلاغ.",
  ),
  line: bi("every market has its rules", "لكل سوق قواعده"),
  intro: bi(
    "What can't be sold on Bastah, what can't be done with a store or an account, and how to report a store. This policy is part of the {terms}.",
    "ما لا يُباع على بسطة، وما لا يُفعل بمتجر أو حساب، وكيف تبلغ عن متجر. هذه السياسة جزء من {terms}.",
  ),
  sell: {
    title: bi("What goes on the stall", "ما يُعرض على البسطة"),
    rule: bi(
      "Sell only goods and services that are lawful in Jordan. No fake, stolen or banned goods, and no misleading descriptions or pictures.",
      "بِع فقط السلع والخدمات المسموح بها قانونًا في الأردن. لا سلع مقلّدة أو مسروقة أو محظورة، ولا أوصاف أو صور مضلّلة.",
    ),
  },
  off: {
    title: bi("What stays off the stall", "ما لا مكان له على البسطة"),
    lead: bi(
      "These are examples, not the whole list. What the law in Jordan doesn't allow can't be sold on Bastah, even if it isn't named here.",
      "هذه أمثلة وليست القائمة كلها. ما لا يسمح به القانون في الأردن لا يُباع على بسطة، حتى لو لم يُذكر هنا.",
    ),
    banned: {
      title: bi("Not for sale", "ممنوع بيعه"),
      items: [
        { art: "stolen", name: bi("Stolen goods", "السلع المسروقة"), body: bi("Anything taken from its owner, new or used.", "أي شيء أُخذ من صاحبه، جديدًا كان أو مستعملًا.") },
        { art: "drugs", name: bi("Drugs", "المخدرات"), body: bi("Narcotics, and what is made for using them.", "المواد المخدّرة، وما صُنع لتعاطيها.") },
        { art: "medicine", name: bi("Medicines", "الأدوية"), body: bi("With or without a prescription. Their place is a licensed pharmacy.", "بوصفة أو بلا وصفة. مكانها الصيدلية المرخّصة.") },
        { art: "tobacco", name: bi("Tobacco and e-cigarettes", "التبغ والسجائر الإلكترونية"), body: bi("Cigarettes, shisha tobacco, devices and liquids.", "السجائر والمعسّل والأجهزة والسوائل.") },
        { art: "alcohol", name: bi("Alcohol", "المشروبات الكحولية"), body: bi("Of every kind.", "بكل أنواعها.") },
        { art: "weapons", name: bi("Weapons and ammunition", "الأسلحة والذخيرة"), body: bi("And their parts.", "وقطعها أيضًا.") },
        { art: "fireworks", name: bi("Fireworks and explosives", "الألعاب النارية والمتفجرات"), body: bi("Firecrackers too, whatever their size.", "ومنها المفرقعات مهما كان حجمها.") },
        { art: "antiquities", name: bi("Antiquities", "الآثار"), body: bi("Old coins, pottery and pieces from historic sites.", "العملات والفخار والقطع القديمة من المواقع الأثرية.") },
        { art: "forged", name: bi("Forged papers and money", "الوثائق والنقود المزوّرة"), body: bi("IDs, certificates, stamps and banknotes.", "الهويات والشهادات والأختام والأوراق النقدية.") },
        { art: "data", name: bi("People's data and accounts", "بيانات الناس وحساباتهم"), body: bi("Lists of numbers, hacked accounts and card details.", "قوائم الأرقام، والحسابات المخترقة، وبيانات البطاقات.") },
      ],
    },
    licence: {
      title: bi("Not without a licence", "لا يُباع بلا ترخيص"),
      lead: bi(
        "List these only if you hold the licence or approval the law asks for, and only if the law allows selling them online.",
        "لا تعرضها إلا إذا كان لديك الترخيص أو الموافقة التي يطلبها القانون، وكان القانون يسمح ببيعها عبر الإنترنت.",
      ),
      items: [
        { art: "health", name: bi("Supplements and medical devices", "المكمّلات والأجهزة الطبية"), body: bi("Vitamins, slimming products and testing devices.", "الفيتامينات ومنتجات التنحيف وأجهزة الفحص.") },
      ],
    },
  },
  use: {
    title: bi("What can't be done with a store or an account", "ما لا يُفعل بمتجر أو حساب"),
    items: [
      { art: "mask", name: bi("Pretending and deceit", "الانتحال والخداع"), body: bi("Pretending to be Bastah, or using a store to collect passwords or payment details by deceit.", "انتحال صفة بسطة، أو استخدام متجر لجمع كلمات المرور أو بيانات الدفع بالخداع.") },
      { art: "spam", name: bi("Unwanted messages", "الرسائل المزعجة"), body: bi("Sending spam, or messages to people who did not agree to get them.", "إرسال رسائل مزعجة، أو رسائل لأشخاص لم يوافقوا على تلقّيها.") },
      { art: "break", name: bi("Attacks and break-ins", "الهجوم والاختراق"), body: bi("Attacking, overloading or copying Bastah in bulk, or getting into what isn't yours.", "مهاجمة بسطة أو إثقالها أو نسخها على نطاق واسع، أو الدخول إلى ما لا يخصّك.") },
    ],
  },
  report: {
    title: bi("How to report a store", "كيف تبلغ عن متجر"),
    lead: bi("Anyone can, with no account.", "يستطيع أي شخص ذلك، بلا حساب."),
    steps: [
      { art: "link", name: bi("Press “Report this store”", "اضغط «الإبلاغ عن المتجر»"), body: bi("You find it at the bottom of the store's page.", "تجده في أسفل صفحة المتجر.") },
      { art: "write", name: bi("Say what happened", "اكتب ما حدث"), body: bi("Choose a reason and explain. Add your email or mobile only if you want us to be able to reach you. We don't tell the store who sent the report.", "اختر السبب واشرح المشكلة. أضف بريدك أو رقمك فقط إن أردت أن نتمكن من الوصول إليك. ولا نخبر المتجر بمن أرسل البلاغ.") },
      { art: "check", name: bi("Bastah's team checks", "يتحقق فريق بسطة"), body: bi("A person looks into the report. No store is suspended by a report alone.", "يراجع شخص من الفريق البلاغ. ولا يُوقف متجر بمجرد وصول بلاغ عنه.") },
      { art: "closed", name: bi("A store that broke the rules can be suspended", "قد يُوقف المتجر المخالف"), body: bi("Customers can't open a suspended store.", "لا يستطيع العملاء فتح المتجر الموقوف.") },
    ],
    other: bi("You can also write to us at {email} or on WhatsApp at {whatsapp}.", "ويمكنك أيضًا أن تكتب إلينا على {email} أو على واتساب {whatsapp}."),
  },
  broken: {
    title: bi("If the rules are broken", "إذا خُولفت القواعد"),
    body: bi(
      "If a store or an account breaks any rule of this policy, Bastah has the right to suspend it or close it for good, and to take legal action against its owner, including reporting it to the authorities.",
      "إذا خالف متجر أو حساب أي قاعدة من هذه السياسة، يحق لبسطة إيقافه أو إغلاقه نهائيًا، واتخاذ الإجراءات القانونية بحق صاحبه، ومنها إبلاغ الجهات المختصة.",
    ),
  },
  suspended: {
    title: bi("If your store was suspended", "إذا أُوقف متجرك"),
    body: bi(
      "You can't sign in or change anything while it is suspended. When you try to sign in, you see the reason our team wrote and how to reach us. If you think it is a mistake, write to us at {email} or on WhatsApp at {whatsapp}.",
      "لا يمكنك تسجيل الدخول أو تغيير أي شيء طوال فترة الإيقاف. وحين تحاول تسجيل الدخول، يظهر لك السبب الذي كتبه فريقنا وكيف تتواصل معنا. وإن رأيت أن في الأمر خطأ، فاكتب إلينا على {email}.",
    ),
  },
} as const;
