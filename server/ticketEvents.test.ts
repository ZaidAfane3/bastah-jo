import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

/* No database: the listening connection never opens, and the streams don't need it to open or end */
vi.mock("pg", () => ({
  Client: class {
    on() {}
    removeAllListeners() {}
    connect = () => new Promise(() => {});
    end = async () => {};
  },
}));
vi.mock("./db", () => ({ db: async () => ({}) }));
vi.mock("./auth", () => ({ answer: (body: unknown, status = 200) => Response.json(body, { status }) }));

type G = { dukkanTicketHub?: { total: number; subs: Set<unknown>; open: Map<string, number> } };
const g = globalThis as unknown as G;

/* a fresh copy of the file, as each of Next's bundles and each dev reload has */
const copy = async () => (vi.resetModules(), await import("./ticketEvents"));
const open = (m: Awaited<ReturnType<typeof copy>>, who = "a:1") =>
  m.eventStream(new NextRequest("http://localhost/api/tickets/events"), who, () => true, async () => true);

beforeEach(() => {
  delete g.dukkanTicketHub;
});

describe("the live streams when the server is asked to stop", () => {
  it("all end, and their places are given back", async () => {
    const m = await copy();
    const texts = ["a:1", "a:1", "staff:2"].map((who) => open(m, who).text());
    expect(g.dukkanTicketHub?.total).toBe(3);
    m.endStreams();
    /* text() only comes back once the stream has ended */
    for (const t of await Promise.all(texts)) expect(t).toContain(": open");
    expect(g.dukkanTicketHub?.total).toBe(0);
    expect(g.dukkanTicketHub?.subs.size).toBe(0);
    expect(g.dukkanTicketHub?.open.size).toBe(0);
  });

  it("end whichever copy of the file opened them", async () => {
    const stopping = await copy();
    const text = open(await copy()).text();
    stopping.endStreams();
    expect(await text).toContain(": open");
  });

  it("none opens any more: the page is told to try again", async () => {
    const m = await copy();
    m.endStreams();
    expect(open(m).status).toBe(503);
    expect(g.dukkanTicketHub?.total).toBe(0);
  });
});
