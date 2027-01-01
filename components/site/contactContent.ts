import { bi } from "./words";

/* The words of the Contact page (/contact, components/site/contact.tsx), in both languages. Plain data, so the pages'
   server files read the title and description too. The words are the mock-up's, word for word (Dukkan-Dashboard-Redesign
   contact.html / contact-en.html), by the owner's decision of 7 Dec 2026: the site is not public yet. The form's own
   words are ours: it sends the message to Bastah's team (server/siteContact.ts). */

export const CONTACT_META = {
  title: bi("Contact", "تواصل معنا"),
  description: bi(
    "Contact the Bastah team in Amman. Write to us on this page or at hello@bastah.co at any time, or try the platform now and continue without an account to look around.",
    "تواصل مع فريق بسطة في عمّان. راسلنا من هذه الصفحة أو على hello@bastah.co في أي وقت، أو جرّب المنصة الآن واختر المتابعة بدون حساب لتتعرف عليها.",
  ),
};

export const CONTACT_WORDS = {
  eyebrow: CONTACT_META.title,
  headline: { before: bi("We are", "نحن"), highlight: bi("close", "قريبون"), after: bi("to you.", "منك.") },
  lead: bi("A real team in Amman. Write to us at any time.", "فريق حقيقي في عمّان. راسلنا في أي وقت."),
  email: "hello@bastah.co",
  place: bi("Amman, Jordan", "عمّان، الأردن"),
  phone: bi("Phone number", "رقم الهاتف"),
  phonePending: bi("To confirm", "بانتظار التأكيد"),
  registration: bi("Commercial registration 016703", "رقم السجل التجاري 016703"),
  form: {
    name: bi("Name", "الاسم"),
    email: bi("Email", "البريد الإلكتروني"),
    message: bi("Your message", "رسالتك"),
    send: bi("Send", "أرسل"),
    sending: bi("Sending…", "جارٍ الإرسال…"),
    done: bi("Thank you. Your message was sent to the Bastah team. We will reply by email.", "شكرًا. أُرسلت رسالتك إلى فريق بسطة، وسنرد عليك بالبريد الإلكتروني."),
    needName: bi("Write your name.", "اكتب اسمك."),
    needEmail: bi("Write your email, so we can reply.", "اكتب بريدك الإلكتروني لنرد عليك."),
    badEmail: bi("Enter a valid email, like name@example.com", "اكتب بريدًا إلكترونيًا صحيحًا، مثل name@example.com"),
    needMessage: bi("Write your message.", "اكتب رسالتك."),
    /* {email}: Bastah's contact address, a link */
    failed: bi("Your message was not sent. What you wrote is still here: try again, or email us at {email}", "لم تُرسل رسالتك. ما كتبته ما زال هنا: حاول مرة أخرى، أو راسلنا على {email}"),
    slow: bi("Your message was not sent: too many messages right now. Try again later, or email us at {email}", "لم تُرسل رسالتك: وصلتنا رسائل كثيرة الآن. حاول لاحقًا، أو راسلنا على {email}"),
  },
};
