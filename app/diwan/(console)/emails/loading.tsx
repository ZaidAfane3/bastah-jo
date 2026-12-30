import { EmailsBarSkeleton, EmailsSkeleton, SkelPage } from "@/components/diwan/skeletons";

/* Shown while this route loads: the page in its own shape (components/diwan/skeletons.tsx) */
export default function Loading() {
  return (
    <SkelPage bar={<EmailsBarSkeleton />}>
      <EmailsSkeleton />
    </SkelPage>
  );
}
