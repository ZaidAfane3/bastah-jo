import { ButtonRing } from "@/components/ButtonRing";
import { MerchantPages } from "@/components/DemoBoot";

/* The merchant's own pages: his dashboard, the designer, the tour (and signing in, through
   app/(signin)/layout.tsx). They bring the merchant's part of every
   page with them (components/Boot.tsx), which the website and the public stores go without. The folder is not in their
   addresses. A page anyone opens belongs outside it; a new page of the dashboard goes here. */
export default function MerchantLayout({ children }: { children: React.ReactNode }) {
  return (
    <MerchantPages>
      {children}
      <ButtonRing />
    </MerchantPages>
  );
}
