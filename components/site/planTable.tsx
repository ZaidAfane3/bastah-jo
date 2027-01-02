"use client";

import { useId, useState } from "react";
import { PLAN_IDS, PLAN_NAMES, type PlansSetting } from "@/components/plans";
import { moneyText } from "@/components/moneyText";
import { useSiteLang } from "@/components/useSiteContent";
import { COMPARE_WORDS, compareGroups, type CompareGroup, type CompareRow } from "./planCompare";
import { PLANS, PRICING_WORDS } from "./pricingContent";

/* The table that compares the plans, under the cards of the pricing page: what it says is in planCompare.ts, its styles in
   pricing.css. The plans' names and prices stay under the site's header while it scrolls. Each group opens and closes from
   its title; all start open, so everything is in the server's HTML and shows without JavaScript. */

const main = PLANS.find((p) => p.main)?.id;
const mainCell = (id: string) => (id === main ? "pt-main" : undefined);

export function PlanTable({ plans }: { plans: PlansSetting }) {
  const lang = useSiteLang();
  const w = COMPARE_WORDS;
  return (
    <section id="compare" className="pt" aria-labelledby="compare-title">
      <div className="wrap">
        <h2 className="h2" id="compare-title">{w.title[lang]}</h2>
        <p className="pt-lead">{w.lead[lang]}</p>
        <table aria-labelledby="compare-title">
          <thead>
            <tr>
              <th scope="col" className="pt-what">{w.feature[lang]}</th>
              {PLAN_IDS.map((p) => (
                <th key={p} scope="col" className={mainCell(p)}>
                  <span className="pt-name">{PLAN_NAMES[p][lang]}</span>{" "}
                  <span className="pt-price">
                    <bdi dir="ltr">{moneyText(plans.plans[p].price)}</bdi> {PRICING_WORDS.currency[lang]} <span>{PRICING_WORDS.per[lang]}</span>
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          {compareGroups(plans).map((g) => (
            <Group key={g.id} g={g} />
          ))}
        </table>
      </div>
    </section>
  );
}

function Group({ g }: { g: CompareGroup }) {
  const lang = useSiteLang();
  const id = useId();
  const [open, setOpen] = useState(true);
  return (
    <>
      <tbody>
        <tr className="pt-group">
          <th scope="colgroup" colSpan={PLAN_IDS.length + 1}>
            <button type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
              {g.title[lang]}
              <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="m6 9 6 6 6-6" />
              </svg>
            </button>
          </th>
        </tr>
      </tbody>
      <tbody id={id} hidden={!open}>
        {g.rows.map((r) => (
          <tr key={r.name.en}>
            <th scope="row">{r.name[lang]}</th>
            {PLAN_IDS.map((p) => (
              <td key={p} className={mainCell(p)}>
                <Value of={r} plan={p} />
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </>
  );
}

/** A cell: words as they are, or a mark with its words for a screen reader */
function Value({ of, plan }: { of: CompareRow; plan: (typeof PLAN_IDS)[number] }) {
  const lang = useSiteLang();
  const w = COMPARE_WORDS;
  const v = of.cells[plan];
  if (typeof v === "object") return v[lang];
  if (v && of.soon) return <span className="pt-soon">{w.soon[lang]}</span>;
  return (
    <span className={v ? "pt-mark pt-yes" : "pt-mark"}>
      <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d={v ? "m5 12.500 4.500 4.500L19 7.500" : "M7 7l10 10M17 7 7 17"} />
      </svg>
      <span className="sr-only">{w[v ? "yes" : "no"][lang]}</span>
    </span>
  );
}
