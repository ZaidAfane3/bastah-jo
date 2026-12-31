import http from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { endStreams } = vi.hoisted(() => ({ endStreams: vi.fn() }));
vi.mock("./ticketEvents", () => ({ endStreams }));

const g = globalThis as unknown as { bastahQuickStop?: () => void };
const signals = ["SIGTERM", "SIGINT"] as const;
const counts = () => signals.map((s) => process.listenerCount(s));
/* a fresh copy of the file, as each of Next's bundles and each dev reload has */
const copy = async () => (vi.resetModules(), await import("./quickStop"));
let before: number[];

beforeEach(() => {
  endStreams.mockReset();
  before = counts();
});
afterEach(() => {
  if (g.bastahQuickStop) for (const s of signals) process.off(s, g.bastahQuickStop);
  delete g.bastahQuickStop;
});

describe("quickStop", () => {
  it("listens to the signals once, however many copies ask", async () => {
    for (let i = 0; i < 3; i++) (await copy()).quickStop();
    expect(counts()).toEqual(before.map((n) => n + 1));
  });

  it("loading the file takes no signal over (a build and the tests stop on Ctrl+C)", async () => {
    await copy();
    expect(counts()).toEqual(before);
  });

  it("ends the streams, even when no request came yet", async () => {
    (await copy()).quickStop();
    g.bastahQuickStop?.();
    expect(endStreams).toHaveBeenCalledOnce();
  });

  it("a request in progress is answered whole, and its kept connection no longer holds the server up", async () => {
    vi.useFakeTimers({ toFake: ["setInterval"] });
    (await copy()).quickStop();
    let finish = () => {};
    let asked = () => {};
    const arrived = new Promise<void>((r) => (asked = r));
    const server = http.createServer((req, res) => {
      if (req.url === "/first") return void res.end("first");
      res.write("half ");
      finish = () => res.end("whole");
      asked();
    });
    await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
    const port = (server.address() as AddressInfo).port;
    const agent = new http.Agent({ keepAlive: true });
    const get = (path: string) =>
      new Promise<string>((ok, no) => http.get({ agent, port, host: "127.0.0.1", path }, (r) => {
        let text = "";
        r.on("data", (d) => (text += d)).on("end", () => ok(text)).on("error", no);
      }).on("error", no));
    expect(await get("/first")).toBe("first");
    const slow = get("/slow");
    await arrived;

    /* the signal, then what Next does on it */
    g.bastahQuickStop?.();
    let closed = false;
    const stopped = new Promise<void>((r) => server.close(() => ((closed = true), r())));
    vi.advanceTimersByTime(1000);
    await new Promise((r) => setTimeout(r, 30));
    expect(closed).toBe(false);
    finish();
    expect(await slow).toBe("half whole");
    /* well under the 5 s Node keeps an idle connection */
    const at = Date.now();
    while (!closed && Date.now() - at < 2000) {
      vi.advanceTimersByTime(25);
      await new Promise((r) => setTimeout(r, 5));
    }
    expect(closed).toBe(true);
    await stopped;
    vi.useRealTimers();
    agent.destroy();
  });
});
