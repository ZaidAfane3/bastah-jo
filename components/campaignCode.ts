/* A campaign's code as a link holds it in utm_campaign (components/campaignLinks.ts): "c" and 8 letters or digits (a
   campaign of links), "e" and a number (a campaign email). Alone here so a store's page loads nothing else of it. */
const CODE = /^(?:c[a-z0-9]{8}|e[1-9]\d{0,17})$/;
export const campaignCode = (v: unknown): string | null => {
  const s = typeof v === "string" ? v.trim().toLowerCase() : "";
  return CODE.test(s) ? s : null;
};
/** The code of a campaign email, by its id */
export const emailCode = (id: string | number) => `e${id}`;
