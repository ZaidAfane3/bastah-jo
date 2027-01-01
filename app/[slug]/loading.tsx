/* Shown only for the moment before the store is read (app/[slug]/page.tsx): nothing is known of the store yet,
   so nothing is drawn (no made-up store shape that the real one would then replace). The store takes
   its place, or its own loading screen when the database is slow, drawn from its design (StorefrontTheme `skeleton`). */
export default function Loading() {
  return <div role="status" aria-label="Loading" className="min-h-screen" />;
}
