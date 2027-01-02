/* «بسطة في Claude», ChatGPT and Perplexity: what an AI app's page of Connect Apps (ClaudeSettings.tsx) and the Allow page (ConnectApp.tsx) show for each answer of
   the server, and the only addresses the Allow page goes on to */
import type { ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { AI_APP_IDS, AI_APP_SETUP, AI_APPS, type AiAppId } from "./aiApps";
import { CLAUDE_ICON, MCP_ADDRESS } from "./claudeConnect";
import { answerState, appAddress, connectionsState, requestState, tourConnections } from "./claudeConnections";
import { AiAppBody } from "./ClaudeSettings";
import { ConnectBody } from "./ConnectApp";
import { PrefsProvider } from "./Prefs";

const said = (status: number, data: Record<string, unknown>) => ({ status, data });
const app = { id: "a1", of: "claude" as const, app: "Claude", madeAt: "2026-12-20T09:00:00.000Z", usedAt: null };
const none = () => {};
const draw = (el: ReactElement) => renderToStaticMarkup(<PrefsProvider>{el}</PrefsProvider>);
/* what is read on the page */
const words = (html: string) => html.replace(/<[^>]*>/g, "").replaceAll("&#x27;", "'");

describe("the app's address to go on to", () => {
  it("is https, or this same computer, and nothing else", () => {
    for (const ok of ["https://claude.ai/api/mcp/auth_callback?code=1&state=2", "http://localhost:3118/callback?code=1", "http://127.0.0.1:9000/cb"]) expect(appAddress(ok), ok).toBe(ok);
    for (const bad of ["http://claude.ai/cb", "http://localhost.evil.com/", "http://localhost@evil.com/", "javascript:alert(1)", "data:text/html,x", "claude://cb", "//evil.com", "/dashboard", "", null, undefined, 5])
      expect(appAddress(bad), String(bad)).toBeNull();
  });
});

describe("the server's answers", () => {
  it("the connections: ready, or not read", () => {
    expect(connectionsState(said(200, { result: "ok", allowed: true, from: null, apps: [app, { id: 1 }, { ...app, of: "gemini" }] }))).toEqual({ is: "ready", answer: { allowed: true, from: null, apps: [app] } });
    for (const r of [null, said(500, {}), said(401, { result: "signed-out" }), said(200, { result: "ok" })]) expect(connectionsState(r).is).toBe("failed");
  });
  it("the request: ready, sign in, expired, or not read", () => {
    expect(requestState(said(200, { result: "ok", app: "Claude", host: "claude.ai", store: "Rose", allowed: false, from: "growth" }))).toEqual({ is: "ready", request: { app: "Claude", host: "claude.ai", store: "Rose", allowed: false, from: "growth" } });
    /* never a request to allow without where it goes */
    expect(requestState(said(200, { result: "ok", app: "Claude", store: "Rose", allowed: true, from: null })).is).toBe("failed");
    expect([said(401, {}), said(404, { result: "expired" }), said(404, {}), null].map((r) => requestState(r).is)).toEqual(["signin", "expired", "failed", "failed"]);
  });
  it("his answer: on to the app, the plan, or a state of the page", () => {
    expect(answerState(said(200, { result: "ok", to: "https://claude.ai/cb?code=1" }))).toEqual({ is: "go", to: "https://claude.ai/cb?code=1" });
    /* an address we don't go to: he starts again from the app */
    expect(answerState(said(200, { result: "ok", to: "http://evil.com" })).is).toBe("expired");
    expect(answerState(said(403, { result: "plan", plan: "growth" }))).toEqual({ is: "plan", from: "growth" });
    expect([said(404, { result: "expired" }), said(401, {}), said(429, {}), null].map((r) => answerState(r).is)).toEqual(["expired", "signin", "failed", "failed"]);
  });
});

describe("Claude's own part of its page", () => {
  const body = (lang: "ar" | "en", state: Parameters<typeof AiAppBody>[0]["state"]) => draw(<AiAppBody ai="claude" lang={lang} state={state} onDisconnect={none} />);
  const ready = (allowed: boolean, apps = [app]) => ({ is: "ready" as const, answer: { allowed, from: allowed ? null : ("growth" as const), apps } });

  const two = [app, { ...app, id: "a2" }];
  it("shows the address and the steps, and each connection when there are several", () => {
    const steps = [MCP_ADDRESS, "https://claude.ai/customize/connectors", "Add custom connector"];
    const html = body("en", ready(true, two));
    for (const w of [...steps, "20 Dec 2026", "Not used yet", "Disconnect Claude, connected 20 Dec 2026"]) expect(html).toContain(w);
    /* one, or none: the button at the top of the page is enough */
    for (const apps of [[], [app]]) {
      for (const w of steps) expect(body("en", ready(true, apps))).toContain(w);
      expect(body("en", ready(true, apps))).not.toContain("Claude connections");
    }
  });
  it("a plan without it: no address or steps, and still several connections made before", () => {
    const html = body("en", ready(false, two));
    expect(html).not.toContain(MCP_ADDRESS);
    expect(html).not.toContain("Add custom connector");
    expect(html).toContain("Disconnect Claude");
    expect([body("en", ready(false)), body("en", ready(false, []))]).toEqual(["", ""]);
  });
  it("not read, the top of the page says so; being read, a loading screen", () => {
    expect(body("en", { is: "failed", said: null })).toBe("");
    expect(body("en", { is: "loading" })).toContain('role="status"');
  });
  it("the tour has one connection of its own", () => {
    expect(connectionsState(said(200, { result: "ok", allowed: true, from: null, apps: tourConnections() }))).toMatchObject({ is: "ready", answer: { apps: [{ app: "Claude" }] } });
  });
});

describe("ChatGPT's and Perplexity's own part of their pages", () => {
  const others = AI_APP_IDS.filter((x): x is Exclude<AiAppId, "claude"> => x !== "claude");
  const body = (ai: AiAppId, lang: "ar" | "en", apps: { id: string; of: AiAppId; app: string; madeAt: string; usedAt: null }[] = [], allowed = true) =>
    draw(<AiAppBody ai={ai} lang={lang} state={{ is: "ready", answer: { allowed, from: allowed ? null : "growth", apps } }} onDisconnect={none} />);

  it.each(others)("%s: the same address, its own steps and plans word for word, and nothing of Claude's", (ai) => {
    for (const lang of ["ar", "en"] as const) {
      const html = body(ai, lang);
      const text = words(html).replace(/ \((تفتح في تبويب جديد|opens in a new tab)\)/, "");
      for (const x of [MCP_ADDRESS, ...AI_APP_SETUP[ai].steps[lang], AI_APP_SETUP[ai].plans[lang]]) expect(text).toContain(x);
      expect(html).toContain(`id="connect-${ai}"`);
      expect(html).not.toMatch(/claude/i);
      expect(html).not.toMatch(/[\u2013\u2014]/);
      /* one link, to the page where it is added */
      expect([...html.matchAll(/<a href="([^"]*)"/g)].map((m) => m[1])).toEqual([AI_APP_SETUP[ai].open]);
      /* in Arabic, no English name runs into the words beside it */
      if (lang === "ar") expect(html.replace(/<bdi[^>]*>[^<]*<\/bdi>/g, "").replace(/<[^>]*>/g, "").replace(MCP_ADDRESS, "")).not.toMatch(/[A-Za-z]/);
    }
  });
  it("several connections are listed under its name; a plan without it has no address", () => {
    const two = ["1", "2"].map((id) => ({ ...app, id, of: "chatgpt" as const, app: "ChatGPT" }));
    expect(words(body("chatgpt", "en", two))).toContain("ChatGPT connections");
    expect(words(body("chatgpt", "ar", two))).toContain("اتصالات ChatGPT");
    expect(body("chatgpt", "en", two)).toContain('id="chatgpt-apps"');
    expect(body("chatgpt", "en", two, false)).not.toContain(MCP_ADDRESS);
    expect(body("chatgpt", "en", [], false)).toBe("");
  });
});

describe("the Allow page", () => {
  const body = (lang: "ar" | "en", o: Partial<Parameters<typeof ConnectBody>[0]> & Pick<Parameters<typeof ConnectBody>[0], "state">) => draw(<ConnectBody lang={lang} onAnswer={none} onRetry={none} {...o} />);
  const ask = (allowed: boolean, host = "claude.ai") => ({ is: "ready" as const, request: { app: "Claude", host, store: "Rose", allowed, from: allowed ? null : ("growth" as const) } });

  it("asks for the app and the store by name, with Allow and Cancel", () => {
    const en = body("en", { state: ask(true) });
    /* Claude by its icon, its name read out; its other apps by their name too */
    expect(en).toMatch(/<h1[^>]*><img [^>]*alt="Claude"[^>]*\/> wants to read your store<\/h1>/);
    expect(en).toContain("Rose</bdi>");
    expect(body("en", { state: { is: "ready", request: { ...ask(true).request, app: "Claude Code" } } })).toContain("<bdi>Claude Code</bdi> wants to read your store");
    const ar = body("ar", { state: ask(true) });
    for (const w of ["السماح", "إلغاء", "ما لا يراه أبدًا"]) expect(ar).toContain(w);
  });
  it("shows the mark of the app its answer goes to, and no company's for an address of none of them", () => {
    const marks = [CLAUDE_ICON, ...AI_APP_IDS.map((id) => AI_APPS[id].mark)];
    const top = (lang: "ar" | "en", app: string, host: string) => /<h1.*?<\/h1>/.exec(body(lang, { state: { is: "ready", request: { ...ask(true, host).request, app } } }))?.[0] ?? "";
    for (const lang of ["ar", "en"] as const) {
      for (const [app, host, mark] of [
        ["Claude", "claude.ai", CLAUDE_ICON],
        ["Claude Code", "localhost:51234", CLAUDE_ICON],
        ["ChatGPT", "chatgpt.com", AI_APPS.chatgpt.mark],
        ["Perplexity", "www.perplexity.ai", AI_APPS.perplexity.mark],
        ["Perplexity", "enterprise.perplexity.ai", AI_APPS.perplexity.mark],
        /* not theirs, whatever it is called */
        ["ChatGPT", "chatgpt.com.evil.test", null],
        ["Perplexity", "perplexity.ai", null],
        ["Claude", "evil.test", null],
      ] as const) {
        const h1 = top(lang, app, host);
        expect(marks.filter((m) => h1.includes(`src="${m}"`)), host).toEqual(mark ? [mark] : []);
        expect(h1, host).toContain(host === "claude.ai" ? `alt="${app}"` : `<bdi>${app}</bdi>`);
      }
      /* the line about Claude Code is for this computer alone */
      expect(body(lang, { state: { is: "ready", request: { ...ask(true, "chatgpt.com").request, app: "ChatGPT" } } })).not.toContain("Claude");
    }
  });
  it("a plan without it names the app that asks", () => {
    for (const [lang, host, name] of [
      ["en", "claude.ai", "Bastah in Claude: in the Launch plan"],
      ["ar", "claude.ai", "بسطة في Claude: ضمن باقة الانطلاقة"],
      ["en", "chatgpt.com", "Bastah in ChatGPT: in the Launch plan"],
      ["ar", "www.perplexity.ai", "بسطة في Perplexity: ضمن باقة الانطلاقة"],
    ] as const) expect(body(lang, { state: ask(false, host) })).toContain(name);
  });
  it("an app's name is only words, never a page's code", () => {
    expect(body("en", { state: { is: "ready", request: { ...ask(true).request, app: "<img src=x>" } } })).not.toContain("<img src=x>");
  });
  it("says where the access goes, and warns when that is a program on this computer", () => {
    const warns = { en: "Allow only if you just started connecting from Claude Code.", ar: "اسمح له فقط إذا بدأت الربط للتو من Claude Code." };
    for (const lang of ["ar", "en"] as const) {
      const claude = body(lang, { state: ask(true) });
      expect(claude).toContain('<bdi dir="ltr" class="break-all font-semibold text-fg">claude.ai</bdi>');
      expect(claude).not.toContain(warns[lang]);
      for (const host of ["localhost:51234", "localhost", "127.0.0.1:9000", "[::1]:9000"]) {
        const html = body(lang, { state: ask(true, host) });
        expect(html, host).toContain(`${host}</bdi>`);
        expect(html, host).toContain(warns[lang]);
        /* said with the Allow button too */
        expect(html, host).toMatch(/<button[^>]*aria-describedby="connect-goes"/);
        expect(body(lang, { state: ask(false, host) })).not.toContain(warns[lang]);
      }
      expect(body(lang, { state: ask(true, "localhost.evil.com") })).not.toContain(warns[lang]);
    }
  });
  it("a plan without it: the lock and Cancel, no Allow", () => {
    const html = body("en", { state: ask(false) });
    expect(html).toContain("Bastah in Claude: in the Launch plan");
    expect(html).toContain(">Cancel</button>");
    expect(html).not.toContain(">Allow</button>");
  });
  it("says what happened when the request can't go on", () => {
    expect(body("en", { state: { is: "expired" } })).toContain("start connecting again");
    expect(body("en", { state: { is: "failed", said: null } })).toContain("Try again");
    expect(body("en", { state: ask(true), unsent: { said: null } })).toContain("Check your connection");
  });
  it("nothing on either page has a long dash", () => {
    for (const lang of ["ar", "en"] as const)
      for (const html of [body(lang, { state: ask(true) }), body(lang, { state: ask(true, "localhost:1") }), body(lang, { state: ask(false) }), draw(<AiAppBody ai="claude" lang={lang} state={{ is: "ready", answer: { allowed: true, from: null, apps: [app, { ...app, id: "a2" }] } }} onDisconnect={none} />)]) expect(html).not.toMatch(/[\u2013\u2014]/);
  });
});
