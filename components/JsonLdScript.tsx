/** The <script> that carries a page's structured data (components/jsonLd.tsx). "<" is written as \u003c so no text in it
    (a product name, say) can end the script early. On its own here so a page's drawn parts can use it too
    (components/site/parts.tsx), without the rest of jsonLd.tsx going to the browser. */
export function JsonLd({ data }: { data: Record<string, unknown> }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }} />;
}
