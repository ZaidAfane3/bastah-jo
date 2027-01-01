/* The emails Diwan > Emails tells apart, and why one never went, in words */

export const EMAIL_KINDS = {
  notice: { en: "Order update to a customer", ar: "تحديث طلب إلى عميل" },
  invoice: { en: "Invoice to a customer", ar: "فاتورة إلى عميل" },
  return: { en: "Return update to a customer", ar: "تحديث إرجاع إلى عميل" },
  "next-code": { en: "Next-order code to a customer", ar: "كود الطلب القادم إلى عميل" },
  cart: { en: "Cart reminder to a customer", ar: "تذكير سلة إلى عميل" },
  "back-in-stock": { en: "“Back in stock” to a customer", ar: "«عاد إلى المخزون» إلى عميل" },
  customer: { en: "The merchant's message to a customer", ar: "رسالة التاجر إلى عميل" },
  campaign: { en: "Campaign to customers", ar: "حملة إلى العملاء" },
  owner: { en: "Notice to the merchant", ar: "إشعار إلى التاجر" },
} as const;
export type EmailKind = keyof typeof EMAIL_KINDS;

/** Kept as the status of an email that waited hours without going and was left (never one of Resend's own) */
export const WAITED_TOO_LONG = 1;

/** Why it never went. null: a campaign, whose failures keep no reason. */
export function whyFailed(status: number | null): { en: string; ar: string } {
  if (status === null) return { en: "Refused or not answered", ar: "رُفضت أو لم يصل رد عليها" };
  if (status === WAITED_TOO_LONG) return { en: "Waited too long, so it was left", ar: "انتظرت طويلًا فتُركت" };
  if (status === 0) return { en: "The email service did not answer", ar: "لم ترد خدمة البريد" };
  if (status === 401 || status === 403) return { en: "The email service refused Bastah's own account", ar: "رفضت خدمة البريد حساب بسطة نفسه" };
  if (status === 429) return { en: "Too many emails at that moment", ar: "رسائل كثيرة في تلك اللحظة" };
  if (status >= 500) return { en: "The email service had a problem", ar: "حدثت مشكلة في خدمة البريد" };
  return { en: "Refused, usually a wrong address", ar: "رُفضت، والسبب غالبًا عنوان بريد خاطئ" };
}
