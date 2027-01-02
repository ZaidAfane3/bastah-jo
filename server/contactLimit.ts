import { tooManyFor } from "./auth";

/** How many merchants' contacts one staff member may see in an hour, by Diwan's button
    (app/api/diwan/shops/[id]/contacts) and through their Claude (server/staffConnect/tools.ts) together. */
export const CONTACTS_PER_HOUR = 30;
/** Counts one more, and says whether it is past the limit */
export const contactsPastLimit = (staffId: string): boolean => tooManyFor(`diwan-contacts:${staffId}`, CONTACTS_PER_HOUR, 60);
