/* A store's contact form on Back: the browser never fills it with what was written before. It did so as the page opened,
   before the page knew who is signed in, so after a sign-out the next person saw the last message for a moment. What he
   wrote himself comes back by keptWords.ts. */
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { newContact, type SectionConfig } from "./config";
import { Contact } from "./Contact";
import type { Ctx } from "./sectionBase";

it("the browser puts nothing back in the form, and may still fill in his own name, email and phone", () => {
  const s = newContact("k") as Extract<SectionConfig, { type: "contact" }>;
  const html = renderToStaticMarkup(<Contact id="k" s={s.settings} ctx={{ lang: "en", interactive: true, config: { theme: {} } } as unknown as Ctx} />);
  expect(html).toMatch(/<form [^>]*autoComplete="off"/i);
  /* no box takes it back for itself: a text box has no such word, and the others name what they are for */
  expect(html.match(/<textarea [^>]*>/)?.[0]).not.toMatch(/autocomplete/i);
  for (const what of ["name", "email", "tel"]) expect(html).toMatch(new RegExp(`autoComplete="${what}"`, "i"));
});
