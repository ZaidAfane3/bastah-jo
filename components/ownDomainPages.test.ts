/* A merchant's own domain in what a store says about itself (components/jsonLd.tsx), and which Host headers are one
   (components/customDomain.ts). */
import { expect, it } from "vitest";
import { isBastahHost, storeHostOf } from "./customDomain";
import { categoryJsonLd } from "./jsonLd";
import { SITE_HOST } from "./siteAddress";

const SITE_URL = `https://${SITE_HOST}`;

it("search engines are told one address: the merchant's domain when it works, Bastah's otherwise", () => {
  const at = (host?: string | null) => JSON.stringify(categoryJsonLd({ slug: "yasmin", name: "Yasmin", host }, "عطور"));
  expect(at("www.my-shop.com")).toContain("https://www.my-shop.com/");
  expect(at("www.my-shop.com")).not.toContain(`${SITE_URL}/yasmin`);
  for (const none of [null, undefined]) expect(at(none)).toContain(`${SITE_URL}/yasmin`);
});

it("only a real host name is taken for a merchant's domain", () => {
  for (const h of ["bastah.co", "www.bastah.co", "BASTAH.CO:443", "localhost:3000", "127.0.0.1", "[::1]:3000", "dukkan-jo", "", null]) expect(isBastahHost(h, "connect.bastah.co"), String(h)).toBe(true);
  for (const h of ["www.my-shop.com", "bastah.co.my-shop.com", "notbastah.co", "x.connect.bastah.co"]) expect(isBastahHost(h, "connect.bastah.co"), h).toBe(false);
  const said = (v: string) => storeHostOf({ get: () => v });
  expect([said("www.my-shop.com"), said(""), said("a b"), said('x.com"><script>')]).toEqual(["www.my-shop.com", null, null, null]);
});
