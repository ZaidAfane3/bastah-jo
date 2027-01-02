import { BastahLogo } from "./BastahLogo";
import "./opening.css";

/* How the home page opens (owner, 2 Jan 2027): Bastah's logo comes in on a white screen, then the screen goes up with it like a
   curtain and the page is there, its first words from blurred to sharp (home.css, --open).
   - Once in a visit (this tab), and only when the page itself is loaded: the script below runs then, never when a visitor comes
     back to the home page from another page of the site. Not for an address that leads to a part of the page (/#faq), nor
     with "reduce motion".
   - The page is whole under it from the start, for search engines too, and it is drawn and taken away by CSS alone, so
     nothing that fails to load can leave it standing. Without scripts it never shows.
   The mark on <html> goes once all has ended: the words' movement then has its usual start again for a visitor who comes back. */
export const openingScript = `try{var d=document.documentElement;if(!location.hash&&!matchMedia("(prefers-reduced-motion:reduce)").matches&&!sessionStorage.getItem("bst-opened")){sessionStorage.setItem("bst-opened","1");d.dataset.open="1";setTimeout(function(){delete d.dataset.open},4500)}}catch(e){}`;

export function Opening() {
  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: openingScript }} />
      <div className="bst-open" aria-hidden="true">
        {/* the logo's own rule is that it never moves: here the screen it stands on does */}
        <div className="bst-open__logo">
          <BastahLogo height={62} hidden />
        </div>
      </div>
    </>
  );
}
