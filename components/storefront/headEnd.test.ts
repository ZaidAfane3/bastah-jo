import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { headEnd } from "./headEnd";

const part = () => {
  const own = new Map<string, string>();
  let writes = 0;
  const el = { style: { setProperty: (k: string, v: string) => { writes++; own.set(k, v); }, removeProperty: (k: string) => own.delete(k) } } as unknown as HTMLElement;
  return { el, at: () => own.get("--sf-headend"), writes: () => writes };
};

describe("where the header ends", () => {
  it("is given to a part the moment it appears, and kept up to date while it is there", () => {
    const end = headEnd(), box = part();
    end.put(96.4);
    const gone = end.part(box.el);
    expect(box.at()).toBe("96px");
    end.put(70.6);
    expect(box.at()).toBe("71px");
    end.put(-40);
    expect(box.at()).toBe("0px");
    gone?.();
    end.put(50);
    expect(box.at()).toBeUndefined();
  });
  it("reaches a part that was there before it was known, and every part there is", () => {
    const end = headEnd(), cart = part(), menu = part();
    end.part(cart.el);
    expect(cart.at()).toBeUndefined();
    end.put(65);
    end.part(menu.el);
    end.put(20);
    expect([cart.at(), menu.at()]).toEqual(["20px", "20px"]);
  });
  it("is taken back when it is not known any more, so the part goes by the header's height", () => {
    const end = headEnd(), box = part();
    end.part(box.el);
    end.put(65);
    end.put(null);
    expect(box.at()).toBeUndefined();
    end.put(65);
    expect(box.at()).toBe("65px");
  });
  it("is not written again while it stays the same", () => {
    const end = headEnd(), box = part();
    end.part(box.el);
    for (let i = 0; i < 9; i++) end.put(65 + i / 100);
    expect(box.writes()).toBe(1);
  });
  /* a new part that reads it has to be handed to headEnd too: on its own it would only ever get --sf-head */
  it("is read only by the parts it is handed to", () => {
    const root = join(__dirname, "../..");
    const files = ["components", "app"].flatMap((d) => readdirSync(join(root, d), { recursive: true, encoding: "utf8" }).map((f) => join(d, f)))
      .filter((f) => /\.(tsx?|css)$/.test(f) && !/headEnd(\.test)?\.ts$/.test(f));
    const uses = files.flatMap((f) => { const n = readFileSync(join(root, f), "utf8").split("var(--sf-headend").length - 1; return n ? [`${f}: ${n}`] : []; });
    expect(uses.sort()).toEqual(["app/globals.css: 1", "components/storefront/MegaMenu.tsx: 2", "components/storefront/StorefrontTheme.tsx: 1"]);
  });
});
