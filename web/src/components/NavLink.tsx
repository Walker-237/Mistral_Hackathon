import type { AnchorHTMLAttributes } from "react";

/**
 * A plain anchor. This site is a static export: each page is a complete HTML file, so a normal page load is
 * instant and never depends on the client-side prefetch payloads that next/link fetches.
 */
export default function NavLink(props: AnchorHTMLAttributes<HTMLAnchorElement>) {
  return <a {...props} />;
}
