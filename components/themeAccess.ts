import { onAccountChange } from "./accountChange";
import { signedInAs } from "./demoSandbox";
import { merchantCall, onServer } from "./merchantApi";

/* Which themes need a purchase and which ones this store bought, as the server says (themes.ts notBought has the rule).
   Apart from themes.ts, which brings every theme with it: the home page asks this on every visit (ThemeAccessNotice.tsx). */
let access: { paid: Set<string>; bought: Set<string> } | null = null;
/** The server's answer, or null before it is here */
export const themeAccess = () => access;
/* another account bought other themes */
onAccountChange(() => (access = null));

/** Asks the server which themes need a purchase and which ones this store bought. False when it could not be asked
    (signed out, the platform tour, no connection): the pages then go on what this browser knows. */
export async function refreshThemeAccess(): Promise<boolean> {
  if (!onServer()) return false;
  const who = signedInAs();
  const r = await merchantCall("/api/themes/access", "GET");
  if (signedInAs() !== who) return false;
  if (!r || r.status !== 200 || !Array.isArray(r.data.paid) || !Array.isArray(r.data.bought)) return false;
  access = { paid: new Set(r.data.paid.filter((x: unknown) => typeof x === "string")), bought: new Set(r.data.bought.filter((x: unknown) => typeof x === "string")) };
  return true;
}
