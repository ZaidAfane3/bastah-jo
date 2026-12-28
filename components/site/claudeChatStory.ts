import { bi, type Bi } from "./words";

/* The story of the animated chat between a merchant and Claude (ClaudeChat.tsx): the owner's chat kit, 27 Dec 2026, its
   words as he wrote them. Plain data: to change a text, a picture or a number, change it here.
   Three of the kit's five questions: Bastah in Claude only reads the store (server/connect/tools.ts), so "write a
   description" and "confirm the orders" are left out until a tool can do them. Another question is one more entry in
   CHAT_STORY; an answer of a new form also needs its drawing in ClaudeChat.tsx (Answer). */

/** Claude's own icon beside its answers. ON since 27 Dec 2026 (owner) while the page is not public yet; Anthropic has been
    asked and has not answered. Before the page opens to visitors (docs/ON-LAUNCH.md): with no approval, set this to false
    and the website's chat icon shows instead. The file is the chat kit's, shown exactly as it is: never redrawn,
    recoloured, cropped or animated. */
export const SHOW_CLAUDE_ICON: boolean = true;
export const CLAUDE_ICON = "/landing/claude-chat/claude-icon.webp";

/* The products: bags the Haqiba theme sells (components/storefront/haqibaTheme.ts haqibaProducts), with that theme's names,
   prices and photos, so the chat and the theme's own preview tell the same thing (claudeChat.test.tsx checks it). */
const bag = (photo: string, name: Bi, price: number) => ({ photo: `/demo/haqiba/${photo}.w480.webp`, name, price });
export type ChatBag = ReturnType<typeof bag>;
export const CHAT_BAGS = {
  burgundy: bag("p-wine", bi("Burgundy bag", "حقيبة كتف عنابية"), 65),
  pink: bag("p-pink", bi("Pink bag", "حقيبة كتف وردية"), 55),
  black: bag("p-pack", bi("Black backpack", "حقيبة ظهر سوداء"), 85),
  goldZip: bag("p-zip", bi("Gold zip backpack", "حقيبة بسحاب ذهبي"), 95),
};

/** A sentence in pieces, so that some of its words can be bold */
export type ChatWords = { text: Bi; bold?: boolean }[];

export type ChatAnswer =
  /* products side by side, the first is the best */
  | { form: "best"; say: ChatWords; items: { bag: ChatBag; sold: number }[] }
  /* a large total that counts up, then the products it came from */
  | { form: "total"; say: ChatWords; total: number; from: { bag: ChatBag; count: number }[] }
  /* the products about to run out, how many are left on each photo */
  | { form: "stock"; say: ChatWords; items: { bag: ChatBag; left: number }[] };

export type ChatTurn = { question: Bi; step: Bi; answer: ChatAnswer };

export const CHAT_STORY: ChatTurn[] = [
  {
    question: bi("Which bag sold the most this week?", "ما أكثر حقيبة بيعًا هذا الأسبوع؟"),
    step: bi("Searching your products", "بحث في منتجات متجرك"),
    answer: {
      form: "best",
      say: [{ text: bi("The burgundy bag.", "الحقيبة العنابية."), bold: true }, { text: bi(" You sold 14.", " بعت منها 14 قطعة.") }],
      items: [
        { bag: CHAT_BAGS.burgundy, sold: 14 },
        { bag: CHAT_BAGS.pink, sold: 9 },
        { bag: CHAT_BAGS.black, sold: 6 },
      ],
    },
  },
  {
    question: bi("And how much did I sell today?", "وكم بعت اليوم؟"),
    step: bi("Searching your sales", "بحث في مبيعات متجرك"),
    answer: {
      form: "total",
      say: [{ text: bi("So far:", "حتى الآن:") }],
      total: 455,
      from: [
        { bag: CHAT_BAGS.burgundy, count: 4 },
        { bag: CHAT_BAGS.pink, count: 2 },
        { bag: CHAT_BAGS.black, count: 1 },
      ],
    },
  },
  {
    question: bi("What is about to run out?", "ما الذي سينفد قريبًا؟"),
    step: bi("Searching your stock", "بحث في مخزون متجرك"),
    answer: {
      form: "stock",
      say: [
        { text: bi("The gold zip backpack.", "الحقيبة ذات السحاب الذهبي."), bold: true },
        { text: bi(" Only 2 left.", " بقي منها قطعتان فقط.") },
      ],
      items: [
        { bag: CHAT_BAGS.goldZip, left: 2 },
        { bag: CHAT_BAGS.pink, left: 4 },
      ],
    },
  },
];

export const CHAT_WORDS = {
  jod: bi("JOD", "دينار"),
  best: bi("Best seller", "الأكثر مبيعًا"),
  hello: bi("Hi, what do you want to know about your store?", "أهلًا، ماذا تريد أن تعرف عن متجرك؟"),
  ask: bi("Ask about your store", "اسأل عن متجرك"),
  connected: bi("Your store is connected", "متجرك متصل"),
  pause: bi("Pause animation", "إيقاف الحركة"),
  play: bi("Play animation", "تشغيل الحركة"),
  /* what a screen reader says in place of the window: only what the questions above ask */
  about: bi(
    "An example chat: the merchant asks about the best-selling bag, today's sales and the stock, and Claude answers from the store's own data.",
    "مثال على محادثة: يسأل التاجر عن أكثر حقيبة بيعًا ومبيعات اليوم والمخزون، ويجيبه Claude من بيانات متجره.",
  ),
};

/** "14 sold" and "2 left", as each language counts */
const pieces = (n: number) => (n === 1 ? "قطعة واحدة" : n === 2 ? "قطعتان" : `${n} ${n <= 10 ? "قطع" : "قطعة"}`);
export const soldWords = (n: number) => bi(`${n} sold`, pieces(n));
export const leftWords = (n: number) => bi(`${n} left`, `بقي ${pieces(n)}`);

/** Every picture of the story, once each */
export const CHAT_PICTURES = Object.values(CHAT_BAGS).map((b) => b.photo);
