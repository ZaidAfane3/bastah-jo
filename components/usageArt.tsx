/* The small drawings of the usage policy (components/UsagePolicy.tsx), made for it: the goods on the stall, the ones set
   aside from it, the three signs and the steps after a report. Bastah's two-tone way (--icon-line for the lines, one
   --icon-tint shape; usagePolicy.css colours them by class: "t" the tint, "w" the page's white, "d" the line's colour
   filled). All of them are decoration: the words beside each say the same. */

const Art = ({ children, className = "" }: { children: React.ReactNode; className?: string }) => (
  <svg className={`up-art ${className}`} viewBox="0 0 96 96" aria-hidden="true">{children}</svg>
);

/** The goods on the stall, each standing on the table (the drawing's bottom edge) */
export const STALL_ART: Record<string, React.ReactNode> = {
  coffee: (
    <Art>
      <path className="w" d="M36 50c-7-2-9-11-21-14 3 12 8 22 17 28z" />
      <path d="M61 52c13-5 22 2 20 14-1 7-6 12-12 14" />
      <path className="t" d="M37 48h24c0 13 9 18 13 31 2 8-2 16-9 16H33c-7 0-11-8-9-16 4-13 13-18 13-31Z" />
      <path className="w" d="M35 48c1-12 7-17 14-17s13 5 14 17Z" />
      <path d="M49 31v-7M26 74h46" />
      <circle className="d" cx="49" cy="20" r="3.4" />
    </Art>
  ),
  clothes: (
    <Art>
      <rect className="w" x="12" y="77" width="72" height="18" rx="8" />
      <rect className="t" x="16" y="59" width="64" height="18" rx="8" />
      <path className="w" d="M27 41h42c5 0 8 4 8 9s-3 9-8 9H27c-5 0-8-4-8-9s3-9 8-9Z" />
      <path d="m38 41 10 9 10-9M66 77v9M30 59v9" />
    </Art>
  ),
  perfume: (
    <Art>
      <path className="w" d="M32 43h32c8 0 13 5 13 13v26c0 8-5 13-13 13H32c-8 0-13-5-13-13V56c0-8 5-13 13-13Z" />
      <path className="t" d="M19 66c10-6 19 6 29 1s19-6 29-1v16c0 8-5 13-13 13H32c-8 0-13-5-13-13Z" />
      <path className="w" d="M40 32h16v11H40z" />
      <rect className="d" x="36" y="17" width="24" height="15" rx="4" />
      <path d="M28 56v5" />
    </Art>
  ),
  jar: (
    <Art>
      <path className="w" d="M26 41h44c6 4 8 8 8 14v30c0 6-4 10-10 10H28c-6 0-10-4-10-10V55c0-6 2-10 8-14Z" />
      <path className="t" d="M18 62h60v23c0 6-4 10-10 10H28c-6 0-10-4-10-10Z" />
      <rect className="w" x="23" y="28" width="50" height="13" rx="4" />
      <circle cx="33" cy="74" r="6" /><circle cx="49" cy="80" r="6" /><circle cx="64" cy="73" r="6" />
    </Art>
  ),
  phone: (
    <Art>
      <rect className="w" x="27" y="13" width="44" height="82" rx="9" />
      <rect className="t" x="34" y="24" width="30" height="54" rx="3" />
      <path d="M45 18.5h8M45 87h8" />
    </Art>
  ),
  basket: (
    <Art>
      <circle className="w" cx="33" cy="52" r="12" /><circle className="w" cx="64" cy="52" r="12" /><circle className="t" cx="48" cy="45" r="13" />
      <path d="M48 32c0-5 3-8 8-9" />
      <path className="w" d="M10 57h76l-7 31c-1 4-4 7-8 7H25c-4 0-7-3-8-7Z" />
      <path d="M13 70h70M17 83h63M34 57l4 38M62 57l-4 38" />
    </Art>
  ),
};

/** The goods set aside, by the names components/usagePolicyContent.ts gives them */
export const OFF_ART: Record<string, React.ReactNode> = {
  /* one bag, and the same bag again in dashes: a copy */
  copy: (
    <Art>
      <path className="dash" d="M48 24h32l5 46H64M56 24v-3c0-11 17-11 17 0v3" />
      <path className="t" d="M17 39h42l6 49H11Z" />
      <path d="M28 48V34c0-14 20-14 20 0v14" />
    </Art>
  ),
  /* a lock that was forced open */
  stolen: (
    <Art>
      <rect className="t" x="17" y="45" width="56" height="43" rx="9" />
      <path d="M29 45V31c0-20 30-22 33-4M45 62v10" />
      <circle className="d" cx="45" cy="61" r="4" />
      <path d="m72 24 8-6M75 33h10M63 17l3-9" />
    </Art>
  ),
  /* a sealed little bag */
  drugs: (
    <Art>
      <rect className="w" x="21" y="12" width="54" height="76" rx="7" />
      <path className="t" d="M21 64c9-9 17 3 27-3s19-4 27 2v18c0 4-3 7-7 7H28c-4 0-7-3-7-7Z" />
      <path d="M21 26h54M21 33h54" />
    </Art>
  ),
  medicine: (
    <Art>
      <rect className="w" x="10" y="28" width="52" height="60" rx="8" />
      <circle cx="25" cy="44" r="6" /><circle cx="46" cy="44" r="6" /><circle cx="25" cy="62" r="6" /><circle cx="46" cy="62" r="6" />
      <path d="M19 77h34" />
      <path className="w" d="m58 47 15-26a9.5 9.5 0 0 1 16.5 9.5l-7.5 13Z" transform="rotate(4 73 40)" />
      <path className="t" d="m58 47 7.5-13 16.5 9.5-7.5 13A9.5 9.5 0 0 1 58 47Z" transform="rotate(4 73 40)" />
    </Art>
  ),
  fireworks: (
    <Art>
      <path d="M37 62v28" />
      <path className="w" d="M28 30h18v32H28z" />
      <path className="t" d="M37 8c7 7 11 14 12 22H25c1-8 5-15 12-22Z" />
      <path d="M28 41h18M28 51h18" />
      <path d="M70 26v10M70 50v10M53 43h10M77 43h10M58 31l6 6M76 49l6 6M82 31l-6 6M64 49l-6 6" />
    </Art>
  ),
  antiquities: (
    <Art>
      <path d="M36 30c-14-3-20 6-16 15 2 5 6 7 11 8M60 30c14-3 20 6 16 15-2 5-6 7-11 8" />
      <path className="t" d="M39 20h18v10c12 7 18 17 16 29-2 12-10 20-15 29H38c-5-9-13-17-15-29-2-12 4-22 16-29Z" />
      <path className="w" d="M34 11h28v9H34z" />
      <path d="M24 53h48M26 66h22l6-6 5 9 11-3M37 88h22" />
    </Art>
  ),
  /* an identity card lifting off another one */
  forged: (
    <Art>
      <rect className="dash" x="22" y="18" width="66" height="44" rx="7" />
      <rect className="w" x="8" y="34" width="68" height="48" rx="7" />
      <circle className="t" cx="27" cy="52" r="8" />
      <path d="M15 72c2-8 22-8 24 0M48 49h19M48 59h19M48 69h11" />
    </Art>
  ),
  data: (
    <Art>
      <rect className="w" x="14" y="10" width="56" height="78" rx="7" />
      <circle className="t" cx="31" cy="29" r="7" /><circle className="t" cx="31" cy="52" r="7" />
      <path d="M45 26h16M45 33h10M45 49h16M45 56h10" />
      <circle className="d" cx="28" cy="74" r="2.6" /><circle className="d" cx="38" cy="74" r="2.6" /><circle className="d" cx="48" cy="74" r="2.6" /><circle className="d" cx="58" cy="74" r="2.6" />
      <path className="dash" d="M79 22v58c0 6-3 8-8 8" />
    </Art>
  ),
  tobacco: (
    <Art>
      <path d="M31 34V20M43 34V12M55 34V20" strokeWidth="7" />
      <path className="w" d="M20 34h46v54H20z" />
      <path className="t" d="M20 34h46v20c-15 9-31 9-46 0Z" />
      <rect className="w" x="76" y="36" width="11" height="52" rx="4" />
      <path d="M79 36v-9h5v9M81.5 62v7" />
    </Art>
  ),
  weapons: (
    <Art>
      <path className="t" d="M16 42c0-16 5-26 10-32 5 6 10 16 10 32Z" /><path className="w" d="M16 42h20v46H16z" />
      <path className="t" d="M40 42c0-16 5-26 10-32 5 6 10 16 10 32Z" /><path className="w" d="M40 42h20v46H40z" />
      <path className="t" d="M64 42c0-16 5-26 10-32 5 6 10 16 10 32Z" /><path className="w" d="M64 42h20v46H64z" />
      <path d="M16 79h20M40 79h20M64 79h20" />
    </Art>
  ),
  alcohol: (
    <Art>
      <path className="w" d="M24 9h14v22c0 7 10 10 10 21v29c0 4-3 7-7 7H21c-4 0-7-3-7-7V52c0-11 10-14 10-21Z" />
      <path className="t" d="M14 56h34v18H14z" />
      <path d="M24 19h14" />
      <path className="w" d="M60 40h26c1 15-2 24-13 24S59 55 60 40Z" />
      <path d="M73 64v23M63 88h20M61 50h25" />
    </Art>
  ),
  health: (
    <Art>
      <path className="w" d="M14 34h42v47c0 4-3 7-7 7H21c-4 0-7-3-7-7Z" />
      <rect className="w" x="10" y="20" width="50" height="14" rx="4" />
      <path className="t" d="M14 46h42v29H14z" />
      <path d="M35 53v15M27.5 60.5h15" />
      <path className="w" d="M73 69V17a6 6 0 0 1 12 0v52a11 11 0 1 1-12 0Z" />
      <path d="M79 36v38" /><circle className="d" cx="79" cy="78" r="4.5" />
    </Art>
  ),
};

/** The three signs: what can't be done with a store or an account */
export const SIGN_ART: Record<string, React.ReactNode> = {
  /* a face held up on a stick */
  mask: (
    <Art>
      <path d="M69 58 84 91" />
      <path className="t" d="M14 24c20-9 42-9 62 0 1 29-9 50-31 56C23 74 13 53 14 24Z" />
      <path className="w" d="M24 39c5-5 12-5 16 0-4 5-11 5-16 0ZM50 39c4-5 11-5 16 0-5 5-12 5-16 0Z" />
      <path d="M33 59c7 6 17 6 24 0" />
    </Art>
  ),
  spam: (
    <Art>
      <path className="w" d="M16 42h16l32-20v52L32 56H16c-4 0-6-2-6-6v-2c0-4 2-6 6-6Z" />
      <path className="t" d="M16 42h16v14H16c-4 0-6-2-6-6v-2c0-4 2-6 6-6Z" />
      <path d="M21 56l5 22h10l-5-20M74 38c5 6 5 14 0 20M82 29c10 11 10 27 0 38" />
    </Art>
  ),
  /* a shop's door, and the crowbar at its lock */
  break: (
    <Art>
      <path className="w" d="M12 10h50v78H12z" />
      <path className="t" d="M20 18h34v26H20z" />
      <path d="M20 53h34v27H20zM8 88h60" />
      <circle className="d" cx="49" cy="48.5" r="2.6" />
      <path d="m53 49 9-6c4-2 7-1 9 2l18 31" strokeWidth="3.6" />
      <path d="m72 33 6-6M77 41l8-2M66 29l2-8" />
    </Art>
  ),
};

/** The stops on the way a report takes */
export const STEP_ART: Record<string, React.ReactNode> = {
  /* the store's page, with the link at its bottom */
  link: (
    <Art>
      <rect className="w" x="25" y="7" width="46" height="82" rx="9" />
      <path d="M33 21h30M33 31h13v14H33zM51 31h12v14H51zM33 54h30" />
      <rect className="t" x="31" y="66" width="34" height="14" rx="7" />
      <path d="M38 73h20" />
    </Art>
  ),
  write: (
    <Art>
      <path className="w" d="M16 12h48v74H16z" />
      <path d="M26 27h28M26 39h28M26 51h16" />
      <path className="t" d="m48 74 3-13 26-26 10 10-26 26Z" />
      <path d="m70 42 10 10" />
    </Art>
  ),
  check: (
    <Art>
      <path className="w" d="M14 10h46v72H14z" />
      <path d="M24 24h26M24 35h16" />
      <circle className="t" cx="56" cy="54" r="19" />
      <path d="m70 68 16 18M47 54l7 7 12-13" />
    </Art>
  ),
  /* a stall with its front closed */
  closed: (
    <Art>
      <path className="w" d="M17 38h62v50H17z" />
      <path d="M17 52h62M17 64h62M17 76h62" />
      <path className="t" d="M12 14h72l5 20c0 8-13 8-13.7 0 0 8-13.7 8-13.7 0 0 8-13.7 8-13.7 0 0 8-13.7 8-13.7 0 0 8-13.7 8-13.7 0 0 8-13.2 8-13.2 0Z" />
      <rect className="w" x="36" y="56" width="24" height="16" rx="4" />
      <path d="M43 64h10" />
    </Art>
  ),
};

/** The mark on what is set aside: a cross for what can't be sold, a stamped paper for what needs a licence */
export const Mark = ({ kind }: { kind: "banned" | "licence" }) => (
  <svg className={`up-mark is-${kind}`} viewBox="0 0 32 32" aria-hidden="true">
    <circle cx="16" cy="16" r="14" />
    {kind === "banned" ? <path d="m11 11 10 10M21 11 11 21" /> : <path d="M11 8.5h10v15H11zM14 13h4M14 16.5h4M14 20h1.5" />}
  </svg>
);
