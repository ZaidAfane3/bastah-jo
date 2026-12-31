/* A rush of sign-ins never takes the whole thread pool (server/passwordLine.ts): a few passwords are checked at once, the
   others wait in order, and none is lost, turned away or answered differently. No database. */
import { scryptSync } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";

const seen = vi.hoisted(() => ({ now: 0, most: 0, order: [] as string[], fail: "" }));
vi.mock("node:crypto", async (real) => {
  const c = await real<typeof import("node:crypto")>();
  const scrypt = (password: string, salt: Buffer, len: number, o: object, done: (e: Error | null, key?: Buffer) => void) => {
    seen.order.push(password);
    seen.most = Math.max(seen.most, ++seen.now);
    if (password === seen.fail) return setTimeout(() => (seen.now--, done(new Error("no memory"))), 1);
    c.scrypt(password, salt, len, o, (e, key) => (seen.now--, done(e, key)));
  };
  return { ...c, default: { ...c, scrypt }, scrypt };
});
vi.mock("./db", () => ({ db: async () => { throw new Error("no database in tests"); } }));
vi.mock("node:os", async (real) => {
  const os = await real<typeof import("node:os")>();
  return { ...os, default: { ...os, availableParallelism: () => 4 }, availableParallelism: () => 4 };
});

const { checkPassword, hashPassword } = await import("./auth");
const { lineOf, passwordsAtOnce } = await import("./passwordLine");
const soon = () => new Promise<void>((r) => setTimeout(r, 1));

afterEach(() => void Object.assign(seen, { now: 0, most: 0, order: [], fail: "" }));

describe("how many at once", () => {
  it("half the cores, never more than half the pool's threads, at least one", () => {
    expect([1, 2, 3, 4, 8, 32].map((cores) => passwordsAtOnce(cores, 16))).toEqual([1, 1, 1, 2, 4, 8]);
    expect([1, 4, 32].map((cores) => passwordsAtOnce(cores, 4))).toEqual([1, 2, 2]);
    expect(passwordsAtOnce(8, 1)).toBe(1);
  });
});

describe("the line", () => {
  it("two hundred at once: never more than its share, all served, in the order they came", async () => {
    const line = lineOf(2);
    let now = 0, most = 0;
    const began: number[] = [];
    const got = await Promise.all(
      Array.from({ length: 200 }, (_, i) =>
        line(async () => {
          began.push(i);
          most = Math.max(most, ++now);
          await soon();
          now--;
          return i;
        }),
      ),
    );
    const all = Array.from({ length: 200 }, (_, i) => i);
    expect(got).toEqual(all);
    expect(began).toEqual(all);
    expect(most).toBe(2);
  });

  it("alone, the work starts at once, without waiting for anything", () => {
    let began = false;
    void lineOf(1)(async () => void (began = true));
    expect(began).toBe(true);
  });

  it("an error, thrown or rejected, reaches its own caller only and gives the place to the next", async () => {
    const line = lineOf(1);
    const work: (() => Promise<string>)[] = [
      () => Promise.reject(new Error("rejected")),
      () => { throw new Error("thrown"); },
      async () => "fine",
    ];
    /* more than once: a place lost each time would stop the line for good */
    for (let round = 0; round < 3; round++) {
      const r = await Promise.allSettled(work.map((w) => line(w)));
      expect(r.map((x) => (x.status === "fulfilled" ? x.value : (x.reason as Error).message))).toEqual(["rejected", "thrown", "fine"]);
    }
  });

  it("someone who comes just as a place is freed doesn't get in before those who wait", async () => {
    const line = lineOf(1);
    const began: string[] = [];
    let free = () => {};
    const first = line(() => new Promise<void>((r) => (free = r)));
    const second = line(async () => void began.push("waited"));
    free();
    const late = first.then(() => line(async () => void began.push("late")));
    await Promise.all([second, late]);
    expect(began).toEqual(["waited", "late"]);
  });
});

describe("passwords in the line", () => {
  it("new hashes and checks share one line; right and wrong ones are answered as before", async () => {
    const saved = await hashPassword("the right one");
    const [, n, r, p, salt, hash] = saved.split("$");
    expect(scryptSync("the right one", Buffer.from(salt, "base64"), 64, { N: +n, r: +r, p: +p, maxmem: 2 ** 27 }).toString("base64")).toBe(hash);
    const asked = Array.from({ length: 12 }, (_, i) => (i % 3 ? "the right one" : `wrong ${i}`));
    const [answers, fresh] = await Promise.all([Promise.all(asked.map((x) => checkPassword(x, saved))), hashPassword("new")]);
    expect(answers).toEqual(asked.map((x) => x === "the right one"));
    expect(await checkPassword("new", fresh)).toBe(true);
    expect(seen.most).toBe(2);
    expect(seen.order.slice(1, 14)).toEqual([...asked, "new"]);
  });

  it("checks that fail give their places back", async () => {
    const saved = await hashPassword("the right one");
    seen.fail = "breaks";
    const r = await Promise.allSettled(Array.from({ length: 5 }, () => checkPassword("breaks", saved)));
    expect(r.every((x) => x.status === "rejected")).toBe(true);
    /* numbers scrypt refuses at once (a damaged saved password) */
    await expect(checkPassword("x", saved.replace("$32768$", "$3$"))).rejects.toThrow();
    expect(await checkPassword("the right one", saved)).toBe(true);
  });

  it("routes bundled apart share one line", async () => {
    vi.resetModules();
    const again = await import("./passwordLine");
    vi.resetModules();
    expect(again.inPasswordLine).toBe((await import("./passwordLine")).inPasswordLine);
  });
});
