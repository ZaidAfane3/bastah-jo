import { brandName } from "../brandName";
import type { Lang } from "../content";
import { bi, type Bi } from "./words";

/* The titles of Bastah's public website, as the browser's tab, search engines and a shared link show them: what the page
   is about first, our name last ("… | بسطة", "… | Bastah"; owner, 1 Jan 2027). Only the title: a page's short name in the
   menus, the breadcrumbs and the structured data stays in sitePages.ts and in each page's own content file. The landing
   page's is `seo.title` in components/siteContent.ts.
   A page not listed here (about, contact, the blog's articles) is titled by its own name. Each title is unique, and under
   60 letters with our name where possible (pageTitles.test.tsx). */
const PAGE_TITLES: Record<string, Bi> = {
  "/pricing": bi("Online store prices in Jordan", "أسعار إنشاء متجر إلكتروني في الأردن"),
  "/solutions": bi("Online store solutions in Jordan", "حلول لمتجرك الإلكتروني في الأردن"),
  "/solutions/payments": bi("CliQ and cash on delivery for your store", "كليك والدفع عند الاستلام لمتجرك الإلكتروني"),
  "/solutions/shipping": bi("Delivery for online stores in Jordan", "توصيل طلبات المتاجر الإلكترونية في الأردن"),
  "/solutions/store-design": bi("Design your online store without code", "صمّم متجرك الإلكتروني بدون برمجة"),
  "/solutions/marketing": bi("Coupons and campaigns for your store", "كوبونات وحملات لمتجرك الإلكتروني"),
  "/solutions/themes": bi("Ready online store themes", "قوالب متاجر إلكترونية جاهزة"),
  "/solutions/claude": bi("Ask Claude about your online store", "اسأل Claude عن متجرك الإلكتروني"),
  "/industries": bi("Online stores for every industry", "أنشئ متجرًا إلكترونيًا يناسب مجالك"),
  "/industries/perfumes": bi("Open an online perfume store in Jordan", "أنشئ متجر عطور إلكتروني في الأردن"),
  "/industries/fashion": bi("Open an online clothing store in Jordan", "أنشئ متجر ملابس إلكتروني في الأردن"),
  "/industries/jewelry": bi("Open an online jewelry store in Jordan", "أنشئ متجر مجوهرات إلكتروني في الأردن"),
  "/industries/beauty": bi("Open an online beauty store in Jordan", "أنشئ متجر تجميل إلكتروني في الأردن"),
  "/industries/electronics": bi("Open an online electronics store in Jordan", "أنشئ متجر إلكترونيات أونلاين في الأردن"),
  "/industries/home": bi("Open an online home goods store", "أنشئ متجر أدوات منزلية إلكتروني"),
  "/industries/digital-products": bi("Sell digital products from your own store", "بِع منتجاتك الرقمية من متجرك الإلكتروني"),
  "/faq": bi("Online store questions and answers", "أسئلة شائعة عن إنشاء متجر إلكتروني"),
  "/blog": bi("Online selling tips for Jordan", "مدونة التجارة الإلكترونية في الأردن"),
  "/blog/busy-season-checklist": bi("Prepare your online store for Jordan's seasons", "جهّز متجرك الإلكتروني للمواسم في الأردن"),
};

/* The search engines' descriptions (the grey text in Google, and under a shared link) of the pages whose own first line
   says something else (owner, 1 Jan 2027). The other pages' are in their content files. Each is its own and under 160
   letters; the free orders they name are PLANS_DEFAULT.freeOrders (pageTitles.test.tsx). */
const PAGE_DESCRIPTIONS: Record<string, Bi> = {
  "/industries": bi(
    "An online store for what you sell in Jordan: fashion, perfumes, jewelry, beauty, electronics, home goods or digital products. Your first 5 orders are free.",
    "متجر إلكتروني يناسب مجالك في الأردن: أزياء وعطور ومجوهرات وتجميل وإلكترونيات وأدوات منزلية ومنتجات رقمية. اختر ثيمًا جاهزًا وابدأ مجانًا مع أول 5 طلبات.",
  ),
  "/industries/jewelry": bi(
    "Open an online jewelry store in Jordan, with large photos, sizes and colors for each piece. No coding and no commission. Your first 5 orders are free.",
    "أنشئ متجر مجوهرات وإكسسوارات في الأردن بصور كبيرة ومقاسات وألوان لكل قطعة، ومن دون برمجة. ابدأ مجانًا مع أول 5 طلبات، ولا نأخذ عمولة على مبيعاتك.",
  ),
  "/industries/beauty": bi(
    "Open an online beauty store in Jordan, with shades and sizes for each product and customer reviews. No coding, no commission, and your first 5 orders are free.",
    "أنشئ متجر عناية وتجميل في الأردن، بدرجات وأحجام لكل منتج وآراء عملائك في صفحته. من دون برمجة ولا عمولة على المبيعات، وأول 5 طلبات مجانية.",
  ),
  "/industries/electronics": bi(
    "Open an online electronics store in Jordan, with stock and a code for each model and color, and every order in one place. Your first 5 orders are free.",
    "أنشئ متجر إلكترونيات وإكسسوارات في الأردن، مع مخزون ورمز لكل موديل ولون، وطلبات منظمة من لوحة واحدة. ابدأ مجانًا مع أول 5 طلبات، ومن دون عمولة.",
  ),
  "/industries/home": bi(
    "Open an online home goods store in Jordan, with a category for each room and wide photos. Deliver with Bastah Ship or your own courier. First 5 orders free.",
    "أنشئ متجر أدوات منزلية في الأردن، بتصنيف لكل غرفة وصور واسعة لمنتجاتك. استخدم شحن بسطة أو شركة التوصيل التي تعمل معها، وأول 5 طلبات مجانية.",
  ),
  "/industries/digital-products": bi(
    "Sell files, courses and digital cards from your own online store in Jordan, with clear descriptions and discount coupons. Your first 5 orders are free.",
    "بِع الملفات والدورات والبطاقات الرقمية من متجرك الإلكتروني في الأردن، بوصف واضح وكوبونات خصم، ومن دون برمجة أو عمولة. أول 5 طلبات مجانية.",
  ),
};

/** A public page's title: what it is about, then our name */
export const brandLast = (title: string, lang: Lang) => `${title} | ${brandName(lang)}`;

/** The whole title of a website page by its Arabic address; `name` is the page's own, for one not listed above */
export const sitePageTitle = (path: string, name: Bi, lang: Lang) => brandLast((PAGE_TITLES[path] ?? name)[lang], lang);

/** A website page's description by its Arabic address; `own` is the one in its content file, for one not listed above */
export const sitePageDescription = (path: string, own: Bi): Bi => PAGE_DESCRIPTIONS[path] ?? own;
