import { MONEY_Q, DELIVERY_Q } from "@/components/siteContent";
import { TECHNICAL_Q } from "./questions";
import { FOLLOW_ORDERS, sentence, WAYS_TO_DELIVER } from "./facts";
import { bi, type Bi } from "./words";

/* The words of the Shipping page (/solutions/shipping and /en/solutions/shipping, components/site/shipping.tsx), in both
   languages. Plain data, so the page's server files read the title and description for its metadata.
   The approved mock-up's words, as written (Dukkan-Dashboard-Redesign shipping.html / shipping-en.html, owner's decision
   7 Dec 2026), but the delivery and tracking words (facts.ts). Bastah Ship's cities are live from Diwan (platform setting
   "dukkan_ship", components/platformPublic.ts); its price is not on the website (owner, 1 Jan 2027). */

export const SHIPPING_META = {
  title: bi("Shipping", "الشحن"),
  description: bi(
    "Deliver your store's orders in Jordan with Bastah Ship, your own courier or store pickup, and follow each order's status from one dashboard.",
    `${WAYS_TO_DELIVER.ar}. ${FOLLOW_ORDERS.ar}.`,
  ),
};

type Row = { eyebrow: Bi; title: Bi; points: Bi[] };

export const SHIPPING = {
  crumb: bi("Shipping", "الشحن"),
  eyebrow: bi("Shipping", "الشحن"),
  title: { before: bi("From your store to the", "من المتجر حتى"), highlight: bi("doorstep", "باب البيت"), after: bi(".", ".") },
  lead: bi(
    `${WAYS_TO_DELIVER.en}. Already have a courier? Add them and keep working together.`,
    `${WAYS_TO_DELIVER.ar}. لديك شركة توصيل؟ أضفها وواصل العمل معها.`,
  ),
  shotAlt: bi("Order statuses in Bastah: new, processing, out for delivery, delivered", "حالات الطلبات في بسطة: جديد، قيد التنفيذ، جاري التوصيل، تم التوصيل"),
  options: {
    eyebrow: bi("Your options", "خياراتك"),
    title: bi("Choose the delivery that suits you.", "اختر طريقة الشحن التي تناسبك."),
    points: [
      sentence(WAYS_TO_DELIVER),
      bi("Add the courier you already work with.", "أضف شركة التوصيل التي تعمل معها."),
      bi("Automatic free delivery when an order reaches an amount you set.", "توصيل مجاني تلقائي عندما يبلغ الطلب مبلغًا تحدّده."),
    ],
  } satisfies Row,
  methods: {
    title: bi("Shipping methods", "طرق الشحن"),
    ship: bi("Bastah Ship", "شحن بسطة"),
    own: bi("Your own courier", "شركة التوصيل الخاصة بك"),
    pickup: bi("Pick up from the store", "الاستلام من المتجر"),
  },
  tracking: {
    eyebrow: bi("Tracking", "التتبّع"),
    title: bi("Follow each order's status, step by step.", "تابع حالة كل طلب خطوة بخطوة."),
    points: [
      bi("Confirmed, preparing, shipped, delivered.", "تم التأكيد، قيد التجهيز، تم الشحن، تم التسليم."),
      sentence(FOLLOW_ORDERS),
      bi("Your customer can get an email when the order's status changes.", "يمكن أن تصل رسالة بالبريد إلى عميلك عندما تتغيّر حالة طلبه."),
    ],
  } satisfies Row,
  /* «طلبك في الطريق» (components/LiveCards.tsx OrderTracking), with the mock-up's words */
  order: {
    title: bi("Your order is on its way", "طلبك في الطريق"),
    number: bi("Order #1042", "طلب #1042"),
    arrives: bi("Arrives today", "يصل اليوم"),
    courier: bi("Bastah Ship", "شحن بسطة"),
    steps: [bi("Confirmed", "تم التأكيد"), bi("Preparing", "قيد التجهيز"), bi("Shipped", "تم الشحن"), bi("Delivered", "تم التسليم")],
  },
  /* the cities set in Diwan, put after the delivery answer once they're known */
  liveCities: bi("The cities Bastah Ship covers: {cities}.", "المدن التي يغطيها شحن بسطة: {cities}."),
  faq: [
    DELIVERY_Q,
    MONEY_Q,
    TECHNICAL_Q,
  ],
};
