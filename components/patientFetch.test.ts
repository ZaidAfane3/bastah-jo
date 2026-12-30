/* An answer that may be long (timeoutSignal.ts patientFetch): it may take its time while it is coming (a big store's
   orders on a slow line), and is given up once nothing comes. */
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { patientFetch } from "./timeoutSignal";

describe("patientFetch", () => {
  let server: Server;
  let at = "";
  beforeAll(async () => {
    /* /n/every/stop: n pieces, one every so many ms, then the end, or silence */
    server = createServer((req, res) => {
      const [, n, every, stop] = String(req.url).split("/");
      if (n === "none") return void res.writeHead(204).end();
      res.writeHead(n === "no" ? 503 : 200, { "content-type": "application/json", "x-said": "yes" });
      res.write("[0");
      let k = 0;
      const go = setInterval(() => {
        if (k++ < (Number(n) || 0)) return void res.write(`,${k}`);
        clearInterval(go);
        if (stop !== "stop") res.end("]");
      }, Number(every));
    });
    await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
    at = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });
  afterAll(() => void server.closeAllConnections());

  it("takes longer in all than the limit, as long as it is coming", async () => {
    const from = Date.now();
    const r = await patientFetch(`${at}/8/100`, {}, 400);
    expect(Date.now() - from).toBeGreaterThan(600);
    expect([r.status, r.headers.get("x-said"), await r.json()]).toEqual([200, "yes", [0, 1, 2, 3, 4, 5, 6, 7, 8]]);
  });
  it("gives up when nothing more comes, or when it is stopped", async () => {
    await expect(patientFetch(`${at}/1/10/stop`, {}, 200)).rejects.toThrow("too long");
    const stop = new AbortController();
    setTimeout(() => stop.abort(new Error("gone")), 50);
    await expect(patientFetch(`${at}/100/20`, {}, 5000, stop.signal)).rejects.toThrow("gone");
    await expect(patientFetch(`${at}/1/10`, {}, 5000, stop.signal)).rejects.toThrow("gone");
  });
  it("gives a refusal and an empty answer as they are", async () => {
    expect((await patientFetch(`${at}/no/5`, {}, 1000)).status).toBe(503);
    expect((await patientFetch(`${at}/none/5`, {}, 1000)).status).toBe(204);
  });
});
