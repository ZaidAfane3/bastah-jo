import { planHas, planOf } from "@/server/plans";
import type { KindServer } from "../change";

/** For SERVER (server/store/change.ts): he makes, changes or brings back a report only with a plan that has them. He may always
    delete one. */
export const reportsServer: KindServer = {
  async check({ client, a }, { op }) {
    if (op === "remove" || planHas(await planOf(a.id, client), "reportFiles")) return null;
    return { status: 409, body: { result: "off" } };
  },
};
