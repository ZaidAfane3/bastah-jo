import type { Bi } from "./siteContent";
/* The words of Bastah's own privacy policy (/privacy) and terms of use (/terms): Bastah the platform, for merchants and
   for the customers of their stores. A store's own return, terms and privacy pages are something else: each merchant
   edits his own (the text they start with: LEGAL_TEMPLATES in components/diwan/platformSettings.ts).

   Like the rest of the website's copy (components/siteContent.ts), this is changed here in the code and shipped. When a
   page changes, change its `updated` date too (YYYY-MM-DD): the page shows it as "Last updated".

   Every line must match what Bastah really does. The facts behind them, so a later edit can check them again:
   - passwords: scrypt with a salt per password (server/auth.ts hashPassword); sessions: cookie "bastah-session",
     60 days, one device at a time (server/auth.ts)
   - sealed data: AES-256-GCM, "e1:" values, the key in the server's environment only (server/crypto.ts, the tables in
     server/encryptData.ts SEALED)
   - a connected Instagram account: username, id and a sealed access key, deleted on disconnect (server/schema.ts
     instagram_links, app/api/instagram DELETE); the chosen posts become products (server/instagram.ts)
   - photos merchants improve: OpenRouter (server/photoModel.ts); kept as long as server/photoAi.ts says
   - the website's contact form: one email to the team, nothing kept in the database (server/siteContact.ts)
   - emails: Resend (server/email.ts); traffic: Cloudflare in front of the site (server/auth.ts visitorIp, server/media.ts)
   - abandoned carts: 3 reminders at most, kept 30 days (server/storeCarts.ts); newsletter and back-in-stock addresses
     are never shown to the merchant (server/storeSignups.ts)
   - Google Analytics in a store whose merchant connected it: in Europe and the UK nothing before the visitor allows it there, elsewhere until he turns it off;
     only products, amounts, an order's number and the store's public addresses, from a sealed frame
     (components/storefront/analytics.ts, consent.ts, sealedFrame.ts)
   - visits: no cookie, no IP kept, a daily keyed code per store, raw rows for 2 days (server/storeVisits.ts);
     a campaign's code on the visit, in the visitor's browser for 7 days (components/storefront/campaignNote.ts) and on an
     order meanwhile, never the visitor's key (server/campaignResults.ts)
   - sign-in places: a keyed code of the address, 90 days (server/auth.ts noteSigninPlace)
   - Diwan (never named on the page, and no word about roles: owner, 1 Jan 2027): own sign-in with an emailed code every time, an activity log (server/staff.ts); customers' details
     only on Bastah Ship orders (server/shipOrders.ts)
   - ways to pay at a store: CliQ, cash on delivery, and "card" which asks for no card details (components/safeOrder.ts
     PAYMENTS, components/storefront/Cart.tsx)

   - an AI app a merchant connects (Claude or ChatGPT): read-only, and never a customer's name, mobile, email, address or note
     (components/claudeConnect.ts, server/connect)
   - Claude for Bastah's own team, off until turned on in Diwan: read-only, counts, store names, ticket subjects, and the
     merchant's name, email and mobile when they are what is asked for (server/staffConnect/tools.ts)
   - Meta Pixel in a store whose merchant added it: in Europe and the UK nothing before the visitor allows it there, elsewhere until he turns it off; only
     product numbers, amounts and the store's public addresses (components/storefront/pixel.ts, usePixel.ts)
   - what merchants pay Bastah: the free start (server/freeStart.ts), plans and themes by CliQ (server/planPay.ts,
     server/planTransfers.ts), a plan that ends closes the store (server/planEnd.ts)
   - opens and clicks: a store's campaign keeps on each reader's row when he first opened and pressed, and the merchant sees
     only totals (server/campaigns.ts); Bastah's own emails to merchants keep a yes or no (server/merchantCampaigns.ts)
   - payment methods and the Bastah Card: cash on delivery from the start, CliQ at 5 delivered orders (owner, 16 Dec 2026; a Diwan setting); card and Apple Pay
     are "coming soon", not tied to the levels (owner, 12 Dec 2026; the Wallet mock-up, not in the app yet)

   Text may hold {email} (Bastah support's email as staff set it in Diwan, shown as a link), {number} (the commercial
   registration number in siteContent.ts legal), {privacy}, {terms} and {usage} (links to the other pages; the usage policy
   has its own words and look: components/usagePolicyContent.ts, UsagePolicy.tsx). */

/** A paragraph, or a list of points */
type LegalBlock = Bi | { list: Bi[] };
type LegalSection = { title: Bi; body: LegalBlock[] };
export type LegalDoc = {
  /* the date of the version on the page, YYYY-MM-DD */
  updated: string;
  title: Bi;
  /* the search engines' description, and the line under the title */
  description: Bi;
  intro: Bi;
  sections: LegalSection[];
};
export type LegalKind = "privacy" | "terms";

const bi = (en: string, ar: string): Bi => ({ en, ar });
const list = (...items: Bi[]) => ({ list: items });

/** The words around both pages */
export const LEGAL_WORDS = {
  updated: bi("Last updated", "آخر تحديث"),
  /* the short note that these are the first version */
  draft: bi(
    "This is a starting version. We will add to it as Bastah grows, and the date above changes each time we do.",
    "هذه نسخة أولى. سنضيف إليها مع نموّ بسطة، ويتغيّر التاريخ أعلاه في كل مرة نحدّثها.",
  ),
  privacy: bi("Privacy policy", "سياسة الخصوصية"),
  terms: bi("Terms and conditions", "الشروط والأحكام"),
  usage: bi("Usage policy", "سياسة الاستخدام"),
  /* the links at the end of each page to the other two */
  seeAlso: bi("See also:", "اطّلع أيضًا على:"),
  details: bi("The details", "التفاصيل"),
  contents: bi("Contents", "المحتويات"),
  /* the line under the "Create account" button on /signup: {terms} and {privacy} become links */
  signupAgree: bi("By creating an account you agree to the {terms} and the {privacy}.", "بإنشائك حسابًا فإنك توافق على {terms} و{privacy}."),
};

export const LEGAL_DOCS: Record<LegalKind, LegalDoc> = {
  privacy: {
    updated: "2027-01-02",
    title: bi("Privacy policy", "سياسة الخصوصية"),
    description: bi(
      "What personal data Bastah collects from merchants and their customers, why, how it is protected, and what you can ask of us.",
      "ما البيانات الشخصية التي تجمعها بسطة من التجّار وعملائهم، ولماذا، وكيف نحميها، وما الذي يحق لك أن تطلبه منّا.",
    ),
    intro: bi(
      "Bastah is a platform for building and running online stores, run by Bastah, a company registered in Jordan (commercial registration {number}) and based in Amman. This policy explains what personal data we collect, why we collect it, who sees it, and what you can ask of us. We follow Jordan's Personal Data Protection Law No. 24 of 2023.",
      "بسطة منصة لإنشاء المتاجر الإلكترونية وإدارتها، تديرها شركة بسطة المسجّلة في الأردن (رقم السجل التجاري {number}) ومقرّها عمّان. توضّح هذه السياسة ما نجمعه من بيانات شخصية، ولماذا نجمعها، ومن يطّلع عليها، وما الذي يحق لك أن تطلبه منّا. نلتزم بقانون حماية البيانات الشخصية الأردني رقم 24 لسنة 2023.",
    ),
    sections: [
      {
        title: bi("Who this policy is for", "لمن هذه السياسة"),
        body: [
          list(
            bi(
              "Merchants: people who create an account on Bastah to run a store. For your account and your store, Bastah decides how the data is used.",
              "التجّار: من ينشئ حسابًا في بسطة ليدير متجرًا. بالنسبة لحسابك ومتجرك، تحدّد بسطة كيفية استخدام البيانات.",
            ),
            bi(
              "Customers: people who visit a store on Bastah or order from it. Each store's merchant decides how their customers' data is used, and Bastah keeps and processes it on the merchant's behalf. A store can also publish its own privacy page, and questions about an order go to that store first.",
              "العملاء: من يزور متجرًا على بسطة أو يطلب منه. يحدّد تاجر كل متجر كيفية استخدام بيانات عملائه، وتحفظها بسطة وتعالجها نيابةً عنه. ويمكن لكل متجر أن ينشر صفحة خصوصية خاصة به، والأسئلة المتعلقة بطلبٍ ما توجَّه إلى المتجر أولًا.",
            ),
          ),
        ],
      },
      {
        title: bi("What we collect from merchants", "ما نجمعه من التجّار"),
        body: [
          list(
            bi(
              "When you sign up: your name, email, Jordan mobile number and a password. We confirm your email with a code. Your password is never kept as you typed it: we keep only a one-way hash of it (scrypt), which can't be turned back into the password.",
              "عند إنشاء الحساب: اسمك وبريدك الإلكتروني ورقم هاتفك الأردني وكلمة مرور. نؤكّد بريدك برمز نرسله إليه. لا نحفظ كلمة المرور كما كتبتها أبدًا، بل نحفظ بصمة مشفّرة باتجاه واحد (scrypt) لا يمكن إرجاعها إلى كلمة المرور.",
            ),
            bi(
              "Your city, if you choose to add it in Settings. We don't ask for your date of birth or gender, and we deleted the ones added before 28 December 2026.",
              "مدينتك، إن اخترت إضافتها في الإعدادات. لا نطلب تاريخ ميلادك أو جنسك، وحذفنا ما أُضيف منهما قبل 28 ديسمبر 2026.",
            ),
            bi(
              "Your store: its name and link, design, products and prices, the pictures and files you upload, its pages, its delivery and payment choices, and the other settings you save.",
              "متجرك: اسمه ورابطه وتصميمه ومنتجاته وأسعاره، والصور والملفات التي ترفعها، وصفحاته، وخيارات التوصيل والدفع، وسائر الإعدادات التي تحفظها.",
            ),
            bi(
              "Papers you send us to check, such as proof for your own delivery courier.",
              "المستندات التي ترسلها إلينا للتحقق منها، مثل إثبات مندوب التوصيل الخاص بك.",
            ),
            bi(
              "If you connect your Instagram account: we keep your Instagram username, your account's ID and an access key from Meta, stored encrypted. We use them to read your posts, so you can add them to your store as products. We copy the pictures and captions of the posts you choose. When you disconnect, we delete the key. Products you already added stay in your store.",
              "إذا ربطت حسابك على إنستغرام: نحفظ اسم المستخدم ومعرّف حسابك ومفتاح وصول من ميتا، ونخزّنه مشفّرًا. نستخدمها لقراءة منشوراتك كي تضيفها إلى متجرك كمنتجات، وننسخ صور المنشورات التي تختارها ونصوصها. عند إلغاء الربط نحذف المفتاح، وتبقى المنتجات التي أضفتها في متجرك.",
            ),
            bi(
              "Your payments to Bastah: the plan, theme or photo credits (where they are available), the amount, the date, the transfer number you type, the transfer receipt you upload and any note our team adds. We use them to find your transfer and confirm it. The receipt is kept encrypted, and only you and Bastah's team can open it. One you upload without sending your request is deleted after about a day.",
              "مدفوعاتك لبسطة: الباقة أو الثيم أو رصيد الصور (حيث يكون متاحًا)، والمبلغ، والتاريخ، ورقم التحويل الذي تكتبه، وإيصال التحويل الذي ترفعه، وأي ملاحظة يضيفها فريقنا. نستخدمها لإيجاد تحويلك وتأكيده. يُحفظ الإيصال مشفّرًا، ولا يفتحه إلا أنت وفريق بسطة. والإيصال الذي ترفعه دون أن ترسل طلبك يُحذف بعد نحو يوم.",
            ),
            bi(
              "Whether you opened an email with news from Bastah: a yes or no for each email, reported by a tiny picture in it, so we can count how many merchants opened it.",
              "هل فتحت رسالة تحمل أخبار بسطة: نعم أو لا لكل رسالة، تخبرنا بها صورة صغيرة جدًا فيها، لنعدّ كم تاجرًا فتحها.",
            ),
            bi(
              "Support tickets, bug reports and ideas you send us, with any pictures you attach.",
              "تذاكر الدعم وبلاغات الأخطاء والأفكار التي ترسلها إلينا، مع أي صور ترفقها.",
            ),
            bi(
              "A record of the main actions on your account (signing in and out, changing your password, email or store link), to help you and to keep the account safe. It never holds your products, orders or customers.",
              "سجلّ بأهم ما يجري على حسابك (تسجيل الدخول والخروج، وتغيير كلمة المرور أو البريد أو رابط المتجر)، لنساعدك ونحافظ على أمان حسابك. لا يتضمن هذا السجل منتجاتك أو طلباتك أو عملاءك أبدًا.",
            ),
          ),
        ],
      },
      {
        title: bi("What stores collect from their customers", "ما تجمعه المتاجر من عملائها"),
        body: [
          bi(
            "Bastah keeps these for the store's merchant, on the merchant's behalf:",
            "تحفظ بسطة هذه البيانات لتاجر المتجر ونيابةً عنه:",
          ),
          list(
            bi(
              "When you order: your name, email, mobile number, city and delivery address, any note you add, and what you bought.",
              "عند الطلب: اسمك وبريدك الإلكتروني ورقم هاتفك، ومدينتك وعنوان التوصيل، وأي ملاحظة تضيفها، وما اشتريته.",
            ),
            bi(
              "Your basket, once you type an email or mobile at checkout, so the store can see baskets left without an order and email you a reminder (3 at most, each with a link to stop the store's emails). Baskets untouched for 30 days are deleted.",
              "سلّتك، بعد أن تكتب بريدًا أو رقم هاتف عند إتمام الطلب، ليرى المتجر السلال التي تُركت دون طلب ويرسل إليك تذكيرًا بالبريد (3 مرات على الأكثر، وفي كل تذكير رابط لإيقاف رسائل المتجر). تُحذف السلال التي لم تتغيّر منذ 30 يومًا.",
            ),
            bi(
              "Your email, if you join a store's newsletter or ask to be told when a product is back in stock. The merchant sees only how many people signed up, never the addresses: Bastah uses them only to send the store's emails, and each email has a link to stop them.",
              "بريدك الإلكتروني، إن اشتركت في النشرة البريدية لمتجر أو طلبت إشعارك عند توفّر منتج. لا يرى التاجر إلا عدد المشتركين دون عناوينهم، وتستخدمها بسطة فقط لإرسال رسائل المتجر، وفي كل رسالة رابط لإيقافها.",
            ),
            bi(
              "When a store emails you a campaign: whether you opened it or pressed its button, and when you first did. A tiny picture in the email and the button's link report it. The merchant sees only how many people did, never who.",
              "عندما يرسل لك متجر حملة بالبريد: هل فتحتها أو ضغطت زرّها، ومتى فعلت ذلك أول مرة. تخبرنا بذلك صورة صغيرة جدًا في الرسالة ورابط الزر. يرى التاجر العدد فقط، ولا يرى أبدًا من هم.",
            ),
            bi(
              "When you ask to return products: which products, the reason you choose, your note, and any photos you add. The store's merchant sees them to answer you. Bastah's team sees only the order's number and where the request stands.",
              "عند طلب إرجاع: المنتجات التي تريد إرجاعها، والسبب الذي تختاره، وملاحظتك، وأي صور تضيفها. يراها تاجر المتجر ليرد عليك، ولا يرى فريق بسطة إلا رقم الطلب وحالة طلب الإرجاع.",
            ),
            bi(
              "A report you send us about a store, with your contact details if you give them.",
              "البلاغ الذي ترسله إلينا عن متجر، مع بيانات التواصل إن أدخلتها.",
            ),
            bi(
              "Visit counts: when you open a store's pages, Bastah counts the visit for its merchant without a cookie and without keeping your IP address. We keep only a code made from it that can't be traced back, and that changes every day and in every store. Detailed visit records are kept for 2 days, then only daily totals. If you opened the store from a link its merchant made for a campaign, such as an ad, we count the visit for that campaign, and the store keeps the campaign's code in your browser for 7 days. An order you place there from that browser meanwhile keeps the campaign it came from. The code says nothing about you, and clearing your browser's data for the site removes it.",
              "عدد الزيارات: عندما تفتح صفحات متجر، تحسب بسطة الزيارة لتاجره دون ملفات تعريف ارتباط ودون حفظ عنوان IP الخاص بك. نحفظ فقط رمزًا مشتقًّا منه لا يمكن تتبّعه إليك، ويتغيّر كل يوم وفي كل متجر. تُحفظ سجلات الزيارة التفصيلية يومين، ثم المجاميع اليومية فقط. وإذا فتحت المتجر من رابط أنشأه تاجره لحملة، مثل إعلان، نحسب الزيارة لتلك الحملة، ويحفظ المتجر رمز الحملة في متصفحك 7 أيام، ويحتفظ الطلب الذي تقدّمه فيه من ذلك المتصفح خلالها بالحملة التي جاء منها. لا يدل الرمز على شيء عنك، ويُزال عند مسح بيانات الموقع من متصفحك.",
            ),
          ),
        ],
      },
      {
        title: bi("How we use it", "كيف نستخدمها"),
        body: [
          list(
            bi("To run your account and your store, and to take, show and deliver orders.", "لتشغيل حسابك ومتجرك، ولاستقبال الطلبات وعرضها وتوصيلها."),
            bi(
              "To know who owns each store and to reach you about your account and store, by email or by phone (including WhatsApp) when needed, for example about your documents, payments, reports from customers or your support tickets.",
              "لنعرف صاحب كل متجر ونتواصل معك بشأن حسابك ومتجرك، عبر البريد الإلكتروني أو الهاتف (ومنه واتساب) عند الحاجة، مثل مستنداتك أو المدفوعات أو بلاغات العملاء أو تذاكر الدعم.",
            ),
            bi(
              "To send the emails the service needs: sign-in and confirmation codes, password resets, notices about orders and support tickets, and each store's emails to its customers (order updates, basket reminders, newsletters, back-in-stock notices).",
              "لإرسال الرسائل التي تحتاجها الخدمة: رموز الدخول والتأكيد، واستعادة كلمة المرور، وإشعارات الطلبات وتذاكر الدعم، ورسائل كل متجر إلى عملائه (تحديثات الطلب، وتذكير السلّة، والنشرات، وإشعارات توفّر المنتجات).",
            ),
            bi(
              "To keep Bastah safe: limiting repeated sign-in attempts, spotting misuse, and checking stores that customers report.",
              "للحفاظ على أمان بسطة: الحدّ من محاولات الدخول المتكررة، وكشف إساءة الاستخدام، والتحقق من المتاجر التي يبلّغ عنها العملاء.",
            ),
            bi("To answer your support tickets.", "للردّ على تذاكر الدعم."),
            bi(
              "To send merchants news from Bastah's team. You can pause or stop these from the link in any of them; emails about your account, such as codes and new orders, still come.",
              "لإرسال أخبار فريق بسطة إلى التجّار. يمكنك إيقافها مؤقتًا أو نهائيًا من الرابط الموجود في أيٍّ منها، وتبقى رسائل حسابك، مثل الرموز والطلبات الجديدة، تصلك.",
            ),
          ),
          bi(
            "We do not sell personal data, and Bastah itself uses no advertising or tracking cookies. A store may use Google Analytics, or Meta Pixel, which is for advertising, with their cookies, and you can turn each one off there (see “Cookies and your browser”).",
            "لا نبيع البيانات الشخصية، ولا تستخدم بسطة نفسها ملفات تعريف ارتباط إعلانية أو للتتبّع. وقد يستخدم متجر Google Analytics أو بكسل ميتا، وهو أداة إعلانية، مع ملفات تعريف الارتباط الخاصة بهما، ويمكنك إيقاف كلٍّ منهما هناك (انظر «ملفات تعريف الارتباط ومتصفحك»).",
          ),
        ],
      },
      {
        title: bi("Who else sees it", "من يطّلع عليها أيضًا"),
        body: [
          list(
            bi(
              "The merchant: sees the orders and customers of their own store only.",
              "التاجر: يرى طلبات متجره وعملاءه فقط.",
            ),
            bi(
              "Bastah's staff: a small team works in Bastah's own staff console, each with their own sign-in and an emailed code at every sign-in. Their actions are logged. Staff see merchants' accounts and stores, and mostly counts about orders; they see a customer's name, email, phone and address only for orders delivered by Bastah Ship, so the order can be delivered.",
              "فريق بسطة: فريق صغير يعمل في لوحة موظفي بسطة، لكلٍّ منهم دخوله الخاص، مع رمز يصله بالبريد عند كل دخول. تُسجَّل أعمالهم. يرى الفريق حسابات التجّار ومتاجرهم، وأعدادًا عن الطلبات في الغالب، ولا يرى اسم العميل وبريده الإلكتروني وهاتفه وعنوانه إلا في الطلبات التي يوصلها شحن بسطة، كي يتمكن من توصيلها.",
            ),
            bi(
              "Couriers: for Bastah Ship orders, the courier gets what is needed to pick the order up and deliver it. A merchant who uses their own courier shares the order with them.",
              "مندوبو التوصيل: في طلبات شحن بسطة، يحصل المندوب على ما يلزم لاستلام الطلب وتوصيله. والتاجر الذي يستخدم مندوبه الخاص هو من يشارك الطلب معه.",
            ),
            bi(
              "Replies to our emails: if you reply to an email from Bastah, or to one sent for a store, your reply reaches Bastah's team, not the store. They see your name, your email address, what you wrote and the email you replied to.",
              "الردود على رسائلنا: إذا رددت على رسالة بريدية من بسطة أو على رسالة أُرسلت باسم متجر، يصل ردّك إلى فريق بسطة لا إلى المتجر. ويرى الفريق اسمك وبريدك وما كتبته والرسالة التي رددت عليها.",
            ),
            bi(
              "The form on our Contact page: your name, your email address and your message reach Bastah's team by email, and we use them to answer you.",
              "النموذج في صفحة «تواصل معنا»: يصل اسمك وبريدك الإلكتروني ورسالتك إلى فريق بسطة بالبريد الإلكتروني، ونستخدمها للرد عليك.",
            ),
            bi(
              "WhatsApp: if you write to us there, we see your number, the name on your WhatsApp account and what you send, and we use them to answer you. WhatsApp is run by Meta, under its own privacy policy.",
              "واتساب: إذا راسلتنا عليه، نرى رقمك والاسم الظاهر في حسابك وما ترسله، ونستخدمها للرد عليك. وواتساب تديره شركة Meta وفق سياسة الخصوصية الخاصة بها.",
            ),
            bi(
              "Companies that help us run Bastah: Cloudflare, which carries traffic to Bastah and protects it from attacks, and Resend, which delivers Bastah's emails. They get only what they need for this.",
              "شركات تساعدنا في تشغيل بسطة: Cloudflare التي تنقل حركة الزيارات إلى بسطة وتحميها من الهجمات، وResend التي توصل رسائل بسطة البريدية. ولا تحصل إلا على ما تحتاجه لذلك.",
            ),
            bi(
              "OpenRouter, an outside AI service, and the AI company it passes the photo to, only when you press “Improve photo” on a product photo (where it is available). They get that photo, without its location or other hidden details, and our instructions, never your name, your store or your customers' details. We ask that the photo isn't kept to train AI, and their own terms apply to it.",
              "OpenRouter، وهي خدمة ذكاء اصطناعي خارجية، وشركة الذكاء الاصطناعي التي تمرّر إليها الصورة، فقط عندما تضغط «حسّن الصورة» على صورة منتج (حيث تكون متاحة). تصل إليهما تلك الصورة، دون موقعها أو بياناتها المخفية الأخرى، مع تعليماتنا، ولا يصل إليهما اسمك أو متجرك أو بيانات عملائك. ونطلب ألا تُحفظ الصورة لتدريب الذكاء الاصطناعي، وتنطبق عليها شروطهما.",
            ),
            bi(
              "An AI app the merchant connects (Claude or ChatGPT), where Bastah offers this: only when the merchant connects it to their store and allows it. It can read that store's orders (number, date, status, products, amounts, payment method and city), its products and its reports. It never gets customers' names, mobile numbers, emails, addresses or notes, and it can't change anything. The merchant can disconnect it at any time in Connect Apps. What the app has already read is then covered by that app's own terms and privacy policy.",
              "تطبيق ذكاء اصطناعي يربطه التاجر (Claude أو ChatGPT)، حيث توفّر بسطة ذلك: فقط عندما يربطه التاجر بمتجره ويسمح له بذلك. يمكنه قراءة طلبات ذلك المتجر (الرقم والتاريخ والحالة والمنتجات والمبالغ وطريقة الدفع والمدينة) ومنتجاته وتقاريره. لا يحصل أبدًا على أسماء العملاء أو أرقام هواتفهم أو بريدهم أو عناوينهم أو ملاحظاتهم، ولا يستطيع تغيير أي شيء. ويستطيع التاجر فصله في أي وقت من «ربط التطبيقات». أما ما قرأه التطبيق قبل ذلك فتسري عليه شروط ذلك التطبيق وسياسة خصوصيته.",
            ),
            bi(
              "Claude, an AI app from Anthropic, when Bastah's team uses it to ask about Bastah (where this is turned on). It can read things like stores' names, links, plans and status, how many products and orders they have, sales totals, what merchants paid Bastah, and the subjects of support tickets. When the team asks who a store's merchant is or how to reach them, it also gets that merchant's name, email and mobile number. It can't change anything, and every question is logged. We don't give it customers' names, mobile numbers, emails or addresses, merchants' addresses, or what is written inside tickets; it only sees such a detail if someone typed it in a store's name or a ticket's subject. Anthropic is outside Jordan, and its own terms and privacy policy apply to what Claude reads.",
              "Claude، وهو تطبيق ذكاء اصطناعي من شركة Anthropic، عندما يستخدمه فريق بسطة للسؤال عن بسطة (حيث يكون مفعّلًا). يمكنه قراءة معلومات مثل أسماء المتاجر وروابطها وباقاتها وحالتها، وعدد منتجاتها وطلباتها، ومجموع المبيعات، وما دفعه التجّار لبسطة، ومواضيع تذاكر الدعم. وعندما يسأل الفريق عن تاجر متجر بعينه أو كيف يتواصل معه، يصله أيضًا اسم التاجر وبريده ورقم هاتفه. لا يستطيع تغيير أي شيء، ويُسجَّل كل سؤال. ولا نعطيه أسماء العملاء أو أرقام هواتفهم أو بريدهم أو عناوينهم، ولا عناوين التجّار، ولا ما كُتب داخل التذاكر، ولا يرى شيئًا من ذلك إلا إذا كتبه أحد في اسم متجر أو في موضوع تذكرة. وتقع Anthropic خارج الأردن، وتسري على ما يقرؤه Claude شروطها وسياسة خصوصيتها.",
            ),
            bi(
              "Google: only in a store whose merchant uses Google Analytics. In Europe and the UK, only after you allow it in that store; elsewhere, unless you turned it off there. Google gets the store's public pages and the products you open there, what you add to your cart, a checkout you start, and an order you place (its number, products, amounts and delivery price), with the site or campaign that brought you and how long you stay. As with any site your browser contacts, Google also gets your IP address and browser details. The merchant sees all this as reports in their own Google account. We never send Google your name, mobile number, email, address or notes. Google is outside Jordan, and what it does with this follows its own privacy policy.",
              "Google: فقط في متجر يستخدم تاجره Google Analytics. في أوروبا والمملكة المتحدة: فقط بعد أن تسمح بذلك في ذلك المتجر، وفي غيرهما: ما لم توقفه هناك. تصل إلى Google صفحات المتجر العامة والمنتجات التي تفتحها فيه، وما تضيفه إلى سلتك، وبدء إتمام الطلب، والطلب الذي ترسله (رقمه ومنتجاته ومبالغه وسعر توصيله)، والموقع أو الحملة التي جئت منها ومدة بقائك. وكما في أي موقع يتصل به متصفحك، يصل إلى Google أيضًا عنوان IP وبيانات متصفحك. ويرى التاجر ذلك تقاريرَ في حسابه لدى Google. ولا نرسل إلى Google أبدًا اسمك أو رقم هاتفك أو بريدك أو عنوانك أو ملاحظاتك. وتقع Google خارج الأردن، وتسري على ما تفعله بهذه البيانات سياسة خصوصيتها.",
            ),
            bi(
              "Meta (Facebook and Instagram), for advertising: only in a store whose merchant uses Meta Pixel. In Europe and the UK, only after you allow it in that store; elsewhere, unless you turned it off there. Meta gets the pages and products you open there, what you add to your cart, a checkout you start and an order you place (the products and amounts, not the order's number), and which ad brought you. As with any site your browser contacts, Meta also gets your IP address and browser details, and it may link all of this to your Facebook or Instagram account. The merchant uses it to measure their ads and to choose who sees them, and Meta may use it to show you ads. We never send it your name, mobile number, email, address or notes. What Meta does with it follows Meta's own privacy policy.",
              "ميتا (فيسبوك وإنستغرام)، لأغراض إعلانية: فقط في متجر يستخدم تاجره بكسل ميتا. في أوروبا والمملكة المتحدة: فقط بعد أن تسمح بذلك في ذلك المتجر، وفي غيرهما: ما لم توقفه هناك. تصل إلى ميتا الصفحات والمنتجات التي تفتحها فيه، وما تضيفه إلى سلتك، وبدء إتمام الطلب، والطلب الذي ترسله (المنتجات والمبالغ دون رقم الطلب)، والإعلان الذي جئت منه. وكما في أي موقع يتصل به متصفحك، يصل إلى ميتا أيضًا عنوان IP وبيانات متصفحك، وقد تربط ذلك كله بحسابك على فيسبوك أو إنستغرام. يستخدمه التاجر لقياس إعلاناته واختيار من يراها، وقد تستخدمه ميتا لتعرض لك إعلانات. ولا نرسل إليها أبدًا اسمك أو رقم هاتفك أو بريدك أو عنوانك أو ملاحظاتك. وتسري على ما تفعله ميتا بها سياسة خصوصية ميتا.",
            ),
            bi("Authorities, when Jordanian law requires it.", "الجهات الرسمية، عندما يفرض القانون الأردني ذلك."),
          ),
        ],
      },
      {
        title: bi("How we protect it", "كيف نحميها"),
        body: [
          list(
            bi("Every connection to Bastah is encrypted (HTTPS).", "كل اتصال ببسطة مشفّر (HTTPS)."),
            bi(
              "Private data in our database (names, emails, phones, store data, orders, tickets and papers) is encrypted, with a key kept outside the database.",
              "البيانات الخاصة في قاعدة بياناتنا (الأسماء والبريد والهواتف وبيانات المتاجر والطلبات والتذاكر والمستندات) مشفّرة، بمفتاح يُحفظ خارج قاعدة البيانات.",
            ),
            bi("Passwords are kept only as a one-way hash.", "تُحفظ كلمات المرور كبصمة مشفّرة باتجاه واحد فقط."),
            bi(
              "You can turn on 2-step sign-in: a code sent to your email at every sign-in.",
              "يمكنك تفعيل الدخول بخطوتين: رمز يُرسل إلى بريدك عند كل تسجيل دخول.",
            ),
            bi(
              "An account is signed in on one device at a time: signing in on another one signs the first out.",
              "يبقى الحساب مسجّلًا على جهاز واحد في كل مرة: تسجيل الدخول من جهاز آخر يُخرج الجهاز الأول.",
            ),
          ),
          bi(
            "No system is perfectly safe. If a breach affects your data, we will tell you and the authorities as the law requires.",
            "لا يوجد نظام آمن تمامًا. إذا تعرّضت بياناتك لاختراق، فسنُبلغك ونُبلغ الجهات المختصة وفق ما يفرضه القانون.",
          ),
        ],
      },
      {
        title: bi("Cookies and your browser", "ملفات تعريف الارتباط ومتصفحك"),
        body: [
          list(
            bi("A sign-in cookie that keeps you signed in, for up to 60 days.", "ملف تعريف ارتباط لتسجيل الدخول يُبقيك مسجّلًا لمدة تصل إلى 60 يومًا."),
            bi("Short-lived cookies while you sign up or enter a code.", "ملفات قصيرة الأجل أثناء إنشاء الحساب أو إدخال رمز."),
            bi(
              "A cookie that recognises the browser you signed in on, for up to 90 days, so other people's wrong passwords don't keep you out. It can't sign anyone in.",
              "ملف يتعرّف إلى المتصفح الذي سجّلت الدخول منه، لمدة تصل إلى 90 يومًا، حتى لا تمنعك كلمات المرور الخاطئة التي يكتبها غيرك من الدخول. لا يستطيع أحد الدخول به.",
            ),
            bi("A cookie that remembers the language you chose, for a year.", "ملف يتذكّر اللغة التي اخترتها، لمدة سنة."),
            bi(
              "Your light or dark choice, a store's basket, and, while you are signed in, a working copy of your store are kept in your browser. Logging out removes your store's copy.",
              "يُحفظ في متصفحك اختيارك للوضع الفاتح أو الداكن، وسلّة التسوّق في المتجر، ونسخة عمل من متجرك أثناء تسجيل دخولك. تسجيل الخروج يحذف نسخة متجرك.",
            ),
          ),
          bi("Bastah itself has no advertising or analytics cookies.", "لا تضع بسطة نفسها أي ملفات تعريف ارتباط إعلانية أو تحليلية."),
          bi(
            "If you are in Europe or the UK, a store that uses Google Analytics asks you first, and Google Analytics isn't loaded unless you allow it. Elsewhere it runs when you open the store, until you turn it off. The numbers Google uses to recognise your browser (_ga) are kept in your browser for that store only, for up to 13 months after your last visit, so Google can't use them to follow you from one store to another. Your choice is remembered for that store only. If you leave it off in Europe or the UK, the store may ask you again when you come back a day or more later. You can change it at any time from “Cookie choices” at the bottom of the store: if you turn it off, Google Analytics stops there and these numbers are removed.",
            "إذا كنت في أوروبا أو المملكة المتحدة، فإن المتجر الذي يستخدم Google Analytics يسألك أولًا، ولا يُحمَّل Google Analytics إلا إذا سمحت به. وفي غيرهما يعمل عندما تفتح المتجر، إلى أن توقفه. والأرقام التي تتعرّف بها Google إلى متصفحك (_ga) تُحفظ في متصفحك لذلك المتجر وحده، لمدة تصل إلى 13 شهرًا بعد آخر زيارة، فلا تستطيع Google أن تتتبّعك بها من متجر إلى آخر. ويُحفظ خيارك لذلك المتجر وحده. وإذا تركته متوقفًا في أوروبا أو المملكة المتحدة، فقد يسألك المتجر مرة أخرى عندما تعود بعد يوم أو أكثر. ويمكنك تغييره في أي وقت من «خيارات الكوكيز» أسفل المتجر: إذا أوقفته، يتوقف Google Analytics فيه وتُحذف هذه الأرقام.",
          ),
          bi(
            "A store can show a video from YouTube or Vimeo. Your browser then loads it from that company, which gets your IP address and browser details, even if you refused Google Analytics.",
            "قد يعرض المتجر فيديو من YouTube أو Vimeo. عندها يحمّله متصفحك من تلك الشركة، فيصل إليها عنوان IP وبيانات متصفحك، حتى لو رفضت Google Analytics.",
          ),
          bi(
            "If you are in Europe or the UK, a store that uses Meta Pixel, an advertising tool, asks you first, and nothing of Meta's is loaded unless you allow it. Elsewhere it runs when you open the store, until you turn it off. Meta's script keeps two codes in your browser (_fbp and _fbc, for about 90 days) to recognise it. They are kept for that store only, so other stores on Bastah never get them. Your choice is remembered in your browser, for that store only. If you leave it off in Europe or the UK, the store may ask you again when you come back a day or more later. You can change it at any time from “Cookie choices” at the bottom of the store: if you turn it off, Meta's script stops there and these codes are removed. If the store stops using Meta Pixel, they are removed on your next visit to it.",
            "إذا كنت في أوروبا أو المملكة المتحدة، فإن المتجر الذي يستخدم بكسل ميتا، وهو أداة إعلانية، يسألك أولًا، ولا يُحمَّل أي شيء من ميتا إلا إذا سمحت به. وفي غيرهما يعمل عندما تفتح المتجر، إلى أن توقفه. ويحفظ برنامج ميتا رمزين في متصفحك (_fbp و_fbc، لنحو 90 يومًا) ليتعرّف إليه. ويُحفظان لذلك المتجر وحده، فلا تصل إليهما المتاجر الأخرى على بسطة. يُحفظ خيارك في متصفحك، لذلك المتجر وحده. وإذا تركته متوقفًا في أوروبا أو المملكة المتحدة، فقد يسألك المتجر مرة أخرى عندما تعود بعد يوم أو أكثر. ويمكنك تغييره في أي وقت من «خيارات الكوكيز» أسفل المتجر: إذا أوقفته، يتوقف برنامج ميتا فيه ويُحذف هذان الرمزان. وإذا توقف المتجر عن استخدام بكسل ميتا، يُحذفان عند زيارتك التالية له.",
          ),
        ],
      },
      {
        title: bi("How long we keep it", "مدة الاحتفاظ بها"),
        body: [
          list(
            bi("Your account and store: while your account is open.", "حسابك ومتجرك: ما دام حسابك مفتوحًا."),
            bi(
              "Orders: while your account is open. Archiving an order only hides it from your order board; no order is ever deleted automatically.",
              "الطلبات: ما دام حسابك مفتوحًا. أرشفة الطلب تُخفيه من لوحة الطلبات فقط، ولا يُحذف أيّ طلب تلقائيًا.",
            ),
            bi(
              "Customers' names, emails, phone numbers and addresses on orders: 3 years from the order, then they are erased. The order's items, amounts and date stay, so the store's records and reports still add up.",
              "أسماء العملاء وبريدهم الإلكتروني وأرقام هواتفهم وعناوينهم في الطلبات: 3 سنوات من تاريخ الطلب، ثم تُمحى. وتبقى أصناف الطلب ومبالغه وتاريخه كي تبقى سجلات المتجر وتقاريره صحيحة.",
            ),
            bi(
              "Photos made with “Improve photo”: Bastah's team can see the original and the new one, to check the service and its cost. A new photo you don't use is deleted after the number of days shown before you start (30, unless we tell you otherwise there), and only its record stays: the style, the time, the cost and the product's name. One you use stays with your store's photos. If your store has photo credits, we also keep a record of each one added, used, returned or changed by our team.",
              "الصور التي تُنشأ عبر «حسّن الصورة»: يستطيع فريق بسطة رؤية الصورة الأصلية والجديدة، للتحقق من الخدمة وتكلفتها. تُحذف الصورة الجديدة التي لا تستخدمها بعد عدد الأيام الظاهر قبل أن تبدأ (30 يومًا ما لم نذكر غير ذلك هناك)، ويبقى سجلها فقط: النمط والوقت والتكلفة واسم المنتج. أما التي تستخدمها فتبقى مع صور متجرك. وإن كان لمتجرك رصيد صور، نحفظ أيضًا سجلًا بكل ما أُضيف إليه أو استُخدم منه أو أُعيد إليه أو عدّله فريقنا.",
            ),
            bi("Baskets left without an order: 30 days.", "السلال المتروكة دون طلب: 30 يومًا."),
            bi("Detailed visit records: 2 days; after that only daily totals.", "سجلات الزيارة التفصيلية: يومان، ثم المجاميع اليومية فقط."),
            bi(
              "Where you signed in from, kept as a code and never as your address: 90 days, to spot sign-ins from unusual places.",
              "الأماكن التي سجّلت الدخول منها، محفوظة كرمز وليس كعنوان: 90 يومًا، لكشف محاولات الدخول من أماكن غير معتادة.",
            ),
          ),
          bi(
            "When you ask us to close your account, you can first download all your orders in one file. We keep your data for 90 days in case you come back, then delete it, except what the law requires us to keep.",
            "عندما تطلب منّا إغلاق حسابك، يمكنك أولًا تنزيل كل طلباتك في ملف واحد. ونحتفظ ببياناتك 90 يومًا في حال عدت، ثم نحذفها، باستثناء ما يُلزمنا القانون بالاحتفاظ به.",
          ),
        ],
      },
      {
        title: bi("Your rights", "حقوقك"),
        body: [
          bi(
            "Under Jordan's Personal Data Protection Law you can ask to know what data we hold about you, get a copy, correct it, have it deleted, withdraw your consent (for example to marketing emails), or object to how it is used.",
            "بموجب قانون حماية البيانات الشخصية الأردني، يحق لك أن تطلب معرفة البيانات التي نحتفظ بها عنك، والحصول على نسخة منها، وتصحيحها، وحذفها، وسحب موافقتك (على الرسائل التسويقية مثلًا)، والاعتراض على طريقة استخدامها.",
          ),
          bi(
            "Merchants can change most of their details themselves in Settings. Customers should ask the store first, since the merchant decides about their data; you can also write to us at {email}. You may also complain to the authority responsible for personal data protection in Jordan.",
            "يستطيع التاجر تعديل معظم بياناته بنفسه من الإعدادات. أما العميل فيتوجّه إلى المتجر أولًا لأن التاجر هو من يقرّر بشأن بياناته، ويمكنه أيضًا مراسلتنا على {email}. كما يحق لك تقديم شكوى إلى الجهة المسؤولة عن حماية البيانات الشخصية في الأردن.",
          ),
        ],
      },
      {
        title: bi("Changes to this policy", "التغييرات على هذه السياسة"),
        body: [
          bi(
            "When we change this policy, we update this page and the date at the top. We tell merchants about important changes by email or in their dashboard.",
            "عندما نغيّر هذه السياسة، نحدّث هذه الصفحة والتاريخ في أعلاها. ونُبلغ التجّار بالتغييرات المهمة عبر البريد أو في لوحة التحكم.",
          ),
        ],
      },
      {
        title: bi("Contact us", "تواصل معنا"),
        body: [
          bi(
            "Bastah, Amman, Jordan. Commercial registration {number}. Email: {email}. WhatsApp: {whatsapp}.",
            "بسطة، عمّان، الأردن. رقم السجل التجاري {number}. البريد الإلكتروني: {email}. واتساب: {whatsapp}.",
          ),
        ],
      },
    ],
  },

  terms: {
    updated: "2027-01-02",
    title: bi("Terms and conditions", "الشروط والأحكام"),
    description: bi(
      "The terms for using Bastah to create an account and run an online store: accounts, what merchants sell, payments, delivery, suspension and which law applies.",
      "شروط استخدام بسطة لإنشاء حساب وإدارة متجر إلكتروني: الحسابات، وما يبيعه التجّار، والدفع، والتوصيل، والإيقاف، والقانون المعمول به.",
    ),
    intro: bi(
      "These terms apply when you use Bastah to create an account and run an online store. Bastah is run by Bastah, a company registered in Jordan (commercial registration {number}) and based in Amman. By creating an account you agree to these terms and to our {privacy}.",
      "تسري هذه الشروط عند استخدامك بسطة لإنشاء حساب وإدارة متجر إلكتروني. تدير بسطة شركة بسطة المسجّلة في الأردن (رقم السجل التجاري {number}) ومقرّها عمّان. بإنشائك حسابًا فإنك توافق على هذه الشروط وعلى {privacy}.",
    ),
    sections: [
      {
        title: bi("What Bastah is", "ما هي بسطة"),
        body: [
          bi(
            "Bastah lets you build an online store at Bastah's address followed by your store's link, take orders, and manage your products, delivery and marketing. Bastah is the platform, not the seller: each sale is between the store's merchant and the customer. We keep improving Bastah, so features may change.",
            "تتيح لك بسطة إنشاء متجر إلكتروني على عنوان بسطة متبوعًا برابط متجرك، واستقبال الطلبات، وإدارة منتجاتك والتوصيل والتسويق. بسطة هي المنصة وليست البائع: كل عملية بيع تتم بين تاجر المتجر والعميل. نطوّر بسطة باستمرار، لذا قد تتغيّر بعض الميزات.",
          ),
        ],
      },
      {
        title: bi("Your account", "حسابك"),
        body: [
          list(
            bi("Give true details: your name, email and Jordan mobile number.", "أدخل بيانات صحيحة: اسمك وبريدك الإلكتروني ورقم هاتفك الأردني."),
            bi(
              "Keep your password to yourself. You are responsible for what is done with your account; we recommend turning on 2-step sign-in.",
              "احتفظ بكلمة المرور لنفسك. أنت مسؤول عمّا يتم عبر حسابك، وننصحك بتفعيل الدخول بخطوتين.",
            ),
            bi("Tell us at once at {email} if you think someone else used your account.", "أبلغنا فورًا على {email} إذا اعتقدت أن شخصًا آخر استخدم حسابك."),
            bi(
              "We may ask for your ID and your commercial registration before your store can sell, and keep them as the record of who runs the store.",
              "قد نطلب هويتك وسجلك التجاري قبل أن يبدأ متجرك بالبيع، ونحتفظ بهما سجلًّا لمن يدير المتجر.",
            ),
          ),
        ],
      },
      {
        title: bi("Your store and what you sell", "متجرك وما تبيعه"),
        body: [
          list(
            bi("Keep your prices and product details accurate. Prices are in Jordanian dinars.", "حافظ على دقة أسعارك وتفاصيل منتجاتك. الأسعار بالدينار الأردني."),
            bi(
              "Deliver what you sell as promised, with Bastah Ship, your own courier, or pickup from your store.",
              "سلّم ما تبيعه كما وعدت، عبر شحن بسطة أو مندوبك الخاص أو الاستلام من متجرك.",
            ),
            bi(
              "Follow Jordan's consumer protection law with your customers, including refunds and honest advertising.",
              "التزم بقانون حماية المستهلك الأردني مع عملائك، بما في ذلك الاسترداد والإعلان الصادق.",
            ),
            bi(
              "Publish a return policy and keep to it. Bastah gives you return, terms and privacy pages that you can use or write yourself; what your store publishes is your responsibility.",
              "انشر سياسة إرجاع والتزم بها. تعطيك بسطة صفحات للإرجاع والشروط والخصوصية يمكنك استخدامها أو كتابتها بنفسك، وأنت مسؤول عمّا ينشره متجرك.",
            ),
            bi(
              "Use your customers' details only to serve their orders and for messages they can stop, in line with the law and your store's privacy page. If you use Meta Pixel, what your store tells Meta about its visitors is used for advertising, and your store's privacy page must say so.",
              "استخدم بيانات عملائك فقط لخدمة طلباتهم ولرسائل يمكنهم إيقافها، وفق القانون وصفحة الخصوصية في متجرك. وإذا استخدمت بكسل ميتا، فإن ما يخبر به متجرك ميتا عن زواره يُستخدم لأغراض إعلانية، ويجب أن تذكر صفحة الخصوصية في متجرك ذلك.",
            ),
            bi(
              "Your store's link can't be offensive or look like one of Bastah's own pages.",
              "لا يجوز أن يكون رابط متجرك مسيئًا أو أن يشبه إحدى صفحات بسطة نفسها.",
            ),
          ),
        ],
      },
      {
        title: bi("Payments", "الدفع"),
        body: [
          bi(
            "Customers pay the merchant directly, in the ways the store offers: cash on delivery, a CliQ transfer to the merchant's own account, and later card or Apple Pay through the merchant's own payment account. Bastah never receives or holds customers' money. The merchant confirms when a payment has arrived, and refunds are between the merchant and the customer. Bastah does not ask for or keep customers' card details.",
            "يدفع العملاء للتاجر مباشرة بالطرق التي يوفّرها المتجر: الدفع عند الاستلام، أو التحويل عبر كليك (CliQ) إلى حساب التاجر نفسه، ولاحقًا البطاقة أو Apple Pay عبر حساب الدفع الخاص بالتاجر. لا تستلم بسطة أموال العملاء ولا تحتفظ بها. يؤكّد التاجر وصول الدفعة، والاسترداد يتم بين التاجر والعميل. لا تطلب بسطة بيانات بطاقات العملاء ولا تحتفظ بها.",
          ),
          bi(
            "Cash on delivery and CliQ are open to every store from its first day, and you choose which of them your store offers. Card (Visa and Mastercard) and Apple Pay are coming later, and will also need approval from your own payment provider. The Bastah Card is your store's level on Bastah, which rises with your delivered orders. It is not a payment card, and it does not decide the ways to pay.",
            "الدفع عند الاستلام وكليك متاحان لكل متجر من يومه الأول، وأنت تختار ما يقدّمه متجرك منهما. أما البطاقة (Visa وMastercard) وApple Pay فستتوفّر لاحقًا، وستحتاج أيضًا إلى موافقة مزوّد الدفع الخاص بك. و«بطاقة بسطة» هي مستوى متجرك على بسطة، ويرتفع مع طلباتك المُسلَّمة. وهي ليست بطاقة دفع، ولا تحدّد طرق الدفع.",
          ),
        ],
      },
      {
        title: bi("What you pay Bastah", "ما تدفعه لبسطة"),
        body: [
          list(
            bi(
              "Starting is free, and so are your first 5 orders. After them, your dashboard shows the day by which to choose a plan. Without one by then, new customer orders pause until you have a plan. Your store and products stay visible.",
              "البدء مجاني، وكذلك أول 5 طلبات. بعدها تعرض لك لوحة التحكم آخر موعد لاختيار باقة. وإن لم تكن لك باقة عندئذ، تتوقف طلبات العملاء الجديدة إلى أن تصبح لك باقة. ويبقى متجرك ومنتجاتك ظاهرة.",
            ),
            bi(
              "Plans are paid by the month, at the prices on Bastah's pricing page. Bastah takes no commission on your sales.",
              "تُدفع الباقات شهريًا بالأسعار المعروضة في صفحة أسعار بسطة. ولا تأخذ بسطة أي عمولة على مبيعاتك.",
            ),
            bi(
              "You pay by CliQ from your dashboard, one month at a time, and upload the transfer receipt. Nothing is taken from you automatically. Your plan starts once Bastah's team confirms your transfer.",
              "تدفع عبر كليك من لوحة التحكم، شهرًا بشهر، وترفع إيصال التحويل. لا يُسحب منك أي مبلغ تلقائيًا. وتبدأ باقتك حين يؤكد فريق بسطة وصول تحويلك.",
            ),
            bi(
              "If your plan isn't renewed, your store closes to customers when its last paid day ends, in Jordan time. Nothing is deleted, and your dashboard stays open to you. The store opens again once a payment is confirmed. A transfer you send by the last paid day keeps the store open while we check it, and once confirmed, a renewal of the same plan goes on from that day.",
              "إذا لم تُجدَّد باقتك، يُغلق متجرك أمام العملاء عند نهاية آخر يوم مدفوع بتوقيت الأردن. لا يُحذف شيء، وتبقى لوحة التحكم مفتوحة لك، ويُفتح المتجر من جديد عند تأكيد دفعة. والتحويل الذي ترسله قبل نهاية آخر يوم مدفوع يُبقي المتجر مفتوحًا إلى أن نتحقق منه، وعند تأكيده يستمر تجديد الباقة نفسها من ذلك اليوم.",
            ),
            bi(
              "You can pay for another plan at any time. The plan you are on runs until its last paid day, and the new one starts the day after. Paid days aren't turned into days of another plan.",
              "يمكنك دفع باقة أخرى في أي وقت. تستمر باقتك الحالية حتى آخر يوم مدفوع فيها، وتبدأ الباقة الجديدة في اليوم التالي. ولا تتحول الأيام المدفوعة إلى أيام من باقة أخرى.",
            ),
            bi(
              "Some themes are paid, once each, by CliQ, at the price shown in the theme store. You can use the theme in your store once Bastah's team confirms your transfer.",
              "بعض الثيمات مدفوعة، تدفع ثمن كل منها مرة واحدة عبر كليك بالسعر المعروض في متجر الثيمات. وتستطيع استخدام الثيم في متجرك حين يؤكد فريق بسطة وصول تحويلك.",
            ),
            bi(
              "Where “Improve photo” is available, you can buy photo credits by CliQ, at the price shown before you pay. They are added once Bastah's team confirms your transfer. Your plan's free photos are used first, then your credits, one for each photo made. A photo that fails gives its credit back. Credits don't expire and stay if you change your plan. Unused credits can't be refunded, unless the mistake is ours.",
              "حيث تكون «حسّن الصورة» متاحة، يمكنك شراء رصيد صور عبر كليك بالسعر المعروض قبل الدفع، ويُضاف حين يؤكد فريق بسطة وصول تحويلك. تُستخدم صور باقتك المجانية أولًا، ثم رصيدك، صورة من الرصيد لكل صورة تُنشأ. وإن فشلت صورة، عادت إلى رصيدك. لا تنتهي صلاحية الرصيد، ويبقى لك إن غيّرت باقتك. ولا يُسترد ثمن الرصيد غير المستخدم، إلا إذا كان الخطأ منا.",
            ),
          ),
        ],
      },
      {
        title: bi("Bastah Ship and couriers", "شحن بسطة ومندوبو التوصيل"),
        body: [
          list(
            bi(
              "Bastah Ship is Bastah's delivery service in the cities it serves, at the price shown in your dashboard. You arrange each delivery with Bastah Ship and mark the order delivered when it arrives. Bastah's team can also mark it delivered or not delivered, and you see it on the order.",
              "شحن بسطة هو خدمة التوصيل التابعة لبسطة في المدن التي يخدمها، بالسعر الظاهر في لوحة تحكمك. تنسّق كل توصيلة مع شحن بسطة، وتغيّر حالة الطلب إلى «تم التوصيل» عند وصوله. ويستطيع فريق بسطة أيضًا تحديد ما إذا سُلّم الطلب أو لم يُسلَّم، وتظهر لك الحالة على الطلب.",
            ),
            bi(
              "To offer home delivery with your own courier, send us proof for that courier first: customers can choose it once Bastah's team approves it. You are responsible for your own courier.",
              "لتوفير التوصيل إلى المنزل عبر مندوبك الخاص، أرسل إلينا إثباتًا لهذا المندوب أولًا: يمكن للعملاء اختياره بعد موافقة فريق بسطة. وأنت المسؤول عن مندوبك.",
            ),
          ),
        ],
      },
      {
        title: bi("Content and ownership", "المحتوى والملكية"),
        body: [
          bi(
            "What you put in your store (text, pictures, logos, products) stays yours. You allow Bastah to store, copy and show it as needed to run your store, for example showing your pictures in your store and in previews of links to it. Only upload what you have the right to use.",
            "ما تضعه في متجرك (النصوص والصور والشعارات والمنتجات) يبقى ملكك. وتسمح لبسطة بحفظه ونسخه وعرضه بالقدر اللازم لتشغيل متجرك، مثل عرض صورك في متجرك وفي معاينات روابطه. لا ترفع إلا ما يحق لك استخدامه.",
          ),
          bi(
            "Bastah's name, logo, themes and software belong to Bastah. Using a theme lets you use it in your store; it does not make it yours.",
            "اسم بسطة وشعارها وثيماتها وبرمجياتها ملك لبسطة. استخدامك لثيم يتيح لك استعماله في متجرك، ولا يجعله ملكًا لك.",
          ),
        ],
      },
      {
        title: bi("What is not allowed", "ما هو غير مسموح"),
        body: [
          /* the rules themselves are there only (components/usagePolicyContent.ts) */
          bi(
            "What can't be sold, and what can't be done with a store or an account, is in the {usage}, which is part of these terms.",
            "ما لا يجوز بيعه، وما لا يجوز فعله بمتجر أو حساب، تجده في {usage}، وهي جزء من هذه الشروط.",
          ),
        ],
      },
      {
        title: bi("Suspension", "الإيقاف"),
        body: [
          bi(
            "Bastah may suspend a store or an account that breaks these terms or the law, including after checking reports from customers. A suspended store can't be visited, and you can contact us at {email} about it. You can pause your own store at any time, and you can ask us to close your account.",
            "يحق لبسطة إيقاف متجر أو حساب يخالف هذه الشروط أو القانون، بما في ذلك بعد التحقق من بلاغات العملاء. لا يمكن زيارة المتجر الموقوف، ويمكنك التواصل معنا بشأنه على {email}. ويمكنك إيقاف متجرك مؤقتًا في أي وقت، وأن تطلب منّا إغلاق حسابك.",
          ),
        ],
      },
      {
        title: bi("Limits of our responsibility", "حدود مسؤوليتنا"),
        body: [
          bi(
            "We work to keep Bastah running and your data safe, but we can't promise it will never be interrupted. Bastah is not a party to sales between merchants and customers, and is not responsible for the goods, their delivery by a merchant's own courier, or what a store says about them. As far as the law allows, Bastah is not liable for indirect losses such as lost profits.",
            "نعمل على إبقاء بسطة متاحة وبياناتك آمنة، لكن لا يمكننا أن نضمن عدم انقطاعها أبدًا. بسطة ليست طرفًا في البيع بين التجّار والعملاء، وليست مسؤولة عن السلع، ولا عن توصيلها عبر مندوب التاجر الخاص، ولا عمّا يقوله المتجر عنها. وفي الحدود التي يسمح بها القانون، لا تتحمّل بسطة المسؤولية عن الخسائر غير المباشرة مثل فوات الأرباح.",
          ),
        ],
      },
      {
        title: bi("Changes to these terms", "التغييرات على هذه الشروط"),
        body: [
          bi(
            "When we change these terms, we update this page and the date at the top, and tell merchants about important changes by email or in their dashboard. Using Bastah after a change means you accept the new terms.",
            "عندما نغيّر هذه الشروط، نحدّث هذه الصفحة والتاريخ في أعلاها، ونُبلغ التجّار بالتغييرات المهمة عبر البريد أو في لوحة التحكم. استمرارك في استخدام بسطة بعد التغيير يعني قبولك للشروط الجديدة.",
          ),
        ],
      },
      {
        title: bi("Law and courts", "القانون والمحاكم"),
        body: [
          bi(
            "These terms are governed by the laws of the Hashemite Kingdom of Jordan, and the courts of Amman decide any dispute about them. You accept them electronically when you create your account; Bastah keeps a record of that acceptance (the version, date and time), and it binds you as a signed contract would. If the Arabic and English texts differ, the Arabic text applies.",
            "تخضع هذه الشروط لقوانين المملكة الأردنية الهاشمية، وتختص محاكم عمّان بالنظر في أي نزاع بشأنها. تقبل هذه الشروط إلكترونيًا عند إنشاء حسابك، وتحتفظ بسطة بسجلّ لهذا القبول (النسخة والتاريخ والوقت)، ويُلزمك كما يُلزمك العقد الموقّع. وإذا اختلف النصّان العربي والإنجليزي، يُعتمد النص العربي.",
          ),
        ],
      },
      {
        title: bi("Contact us", "تواصل معنا"),
        body: [
          bi(
            "Bastah, Amman, Jordan. Commercial registration {number}. Email: {email}. WhatsApp: {whatsapp}.",
            "بسطة، عمّان، الأردن. رقم السجل التجاري {number}. البريد الإلكتروني: {email}. واتساب: {whatsapp}.",
          ),
        ],
      },
    ],
  },
};

/** The words of the pages' opening pictures (components/LegalPage.tsx; owner, 29 Dec 2026). Short, and each one must be
    true of the text under it: the three steps are "What we collect", "How we use it" and "Your rights" in a few words. */
export const LEGAL_LOOK = {
  privacy: {
    line: bi("What we collect, why, and what you can ask of us.", "ما نجمعه، ولماذا، وما يحق لك أن تطلبه."),
    small: bi("Privacy", "الخصوصية"),
    card: bi("We never sell your data.", "لا نبيع بياناتك أبدًا."),
    notes: [bi("your data", "بياناتك"), bi("your rights", "حقوقك"), bi("your choices", "خياراتك"), bi("your store", "متجرك")],
    short: bi("The short version", "باختصار"),
    steps: [
      {
        name: bi("What we collect", "ما نجمعه"),
        title: bi("What your store needs", "ما يحتاجه متجرك"),
        body: bi("Your name, email and mobile, what you put in your store, and your customers' orders.", "اسمك وبريدك ورقم هاتفك، وما تضعه في متجرك، وطلبات عملائك."),
      },
      {
        name: bi("How we use it", "كيف نستخدمه"),
        title: bi("To run your store", "لتشغيل متجرك"),
        body: bi("To take and deliver orders, to reach you, and to keep Bastah safe. We do not sell personal data.", "لاستقبال الطلبات وتوصيلها، وللتواصل معك، وللحفاظ على أمان بسطة. لا نبيع البيانات الشخصية."),
      },
      {
        name: bi("Your rights", "حقوقك"),
        title: bi("Ask us any time", "اطلب متى شئت"),
        body: bi("Ask for a copy of your data, a correction, or to have it deleted. One email is enough.", "اطلب نسخة من بياناتك أو تصحيحها أو حذفها. رسالة بريد واحدة تكفي."),
      },
    ],
  },
  terms: {
    line: bi("the rules, in plain words", "القواعد بكلام واضح"),
    small: bi("Legal", "قانوني"),
    stamp: bi("Clear", "واضح"),
    notes: [bi("plain language", "لغة بسيطة"), bi("no commission on sales", "بلا عمولة على المبيعات")],
  },
};

/** How many minutes a page takes to read (200 words a minute, at least one) */
export const readMinutes = (doc: LegalDoc, lang: "en" | "ar"): number => {
  const text = [doc.intro[lang], ...doc.sections.flatMap((s) => [s.title[lang], ...s.body.flatMap((b) => ("list" in b ? b.list.map((x) => x[lang]) : [b[lang]]))])].join(" ");
  return Math.max(1, Math.round(text.split(/\s+/).length / 200));
};
