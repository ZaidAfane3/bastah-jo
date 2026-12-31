import { subscribe, unsubscribe } from "node:diagnostics_channel";
import type { Server } from "node:http";
import { endStreams } from "./ticketEvents";

/* A deploy asks the running server to stop (SIGTERM) before the new one starts, so every second it takes is a second
   no store has a page. Next then takes no new connection and waits until the open ones have closed, and two kinds never
   did in time, so Docker waited its 10 s and killed the server with whatever it was doing:
   - the live stream of an open dashboard or Diwan page (server/ticketEvents.ts) is one answer up to 30 minutes long;
   - a connection busy at that moment is kept for a next request once its answer is out: idle for 5 s, or longer as
     Cloudflare's tunnel sends the next visitor through it.
   So when asked to stop, the streams end, and each connection is closed as soon as nothing is being answered on it.
   Next's own stop is left as it is: it still finishes every request in progress, then the emails those started
   (server/untilDone.ts), and ends the server itself. */

/* how often the connections that became idle are looked for, once stopping */
const LOOK_MS = 25;

/* on globalThis: Next can load this file more than once, and a dev reload loads it again */
const g = globalThis as unknown as { bastahQuickStop?: () => void };

/** Called once at the start (instrumentation.ts), not when a file loads: a build and the tests load files too, and must
    keep stopping on Ctrl+C. A second call adds nothing. */
export function quickStop(): void {
  if (g.bastahQuickStop) return;
  /* Next keeps its server to itself; Node names it with each request, and the first one is enough */
  let server: Server | undefined;
  const first = (m: unknown) => {
    server = (m as { server?: Server }).server;
    unsubscribe("http.server.request.start", first);
  };
  subscribe("http.server.request.start", first);
  const stop = (g.bastahQuickStop = () => {
    endStreams();
    /* only connections with no request on them; Node's own server.close() does the same, but only once */
    if (server) setInterval(() => server?.closeIdleConnections(), LOOK_MS);
  });
  process.once("SIGTERM", stop);
  process.once("SIGINT", stop);
}
