import { RouteSkeleton } from "@/components/Skeleton";

/* Shown between two pages of this folder, and for a moment before a page's own loading screen: only the page's colour
   (components/Skeleton.tsx RouteSkeleton). There is none for the whole site (app/loading.tsx) on purpose: a loading screen
   covers every page under its folder, and the public pages must be sent with their words in sight (app/publicHtml.test.tsx). */
export default function Loading() {
  return <RouteSkeleton />;
}
