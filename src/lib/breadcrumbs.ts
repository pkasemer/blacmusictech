export interface Crumb {
  label: string;
  href: string;
}

const LABELS: Record<string, string> = {
  verifications: "Verifications",
  artists: "Artists",
  releases: "Releases",
  users: "Users",
  playlists: "Playlists",
  sections: "Sections",
  "search-insights": "Search insights",
  "audit-log": "Audit log",
  imports: "Imports",
  "api-keys": "API keys",
  server: "Server",
  processing: "Song processing",
  featured: "Featured releases",
  metadata: "Metadata review",
  taxonomy: "Metadata lists",
  recommendations: "Recommendations",
  reviews: "Reviews",
  sweepers: "Sweepers",
  enquiries: "Enquiries",
  notifications: "Notifications",
  "credit-links": "Credit links",
  reports: "Reports",
  "home-control": "Home control",
  banners: "Banners",
};

/** The breadcrumb trail for a path. `title` names the open item (an artist, a playlist...) once it has loaded. */
export function breadcrumbs(pathname: string, title?: string): Crumb[] {
  const parts = pathname.split("/").filter(Boolean);
  const out: Crumb[] = [{ label: "Dashboard", href: "/" }];
  if (parts.length === 0) return out;
  const first = parts[0]!;
  out.push({ label: LABELS[first] ?? first, href: `/${first}` });
  if (parts[1]) out.push({ label: title || "…", href: `/${first}/${parts[1]}` });
  return out;
}

/** Page titles for the sidebar and the command palette. */
export const PAGES: { href: string; label: string; keywords: string }[] = [
  { href: "/", label: "Dashboard", keywords: "home overview stats" },
  { href: "/reviews", label: "Reviews", keywords: "release profile approve reject pending waiting artists new releases changes" },
  { href: "/enquiries", label: "Enquiries", keywords: "inquiries messages contact website job applications careers" },
  { href: "/notifications", label: "Notifications", keywords: "push send message announce schedule phones app" },
  { href: "/verifications", label: "Verifications", keywords: "verify approve artists requests" },
  { href: "/playlists", label: "Playlists", keywords: "editorial cover tracks" },
  { href: "/sections", label: "Sections", keywords: "shelves home groups" },
  { href: "/metadata", label: "Metadata review", keywords: "enrich verify languages genres queue" },
  { href: "/taxonomy", label: "Metadata lists", keywords: "taxonomy languages cultures regions genres subgenres" },
  { href: "/featured", label: "Featured releases", keywords: "feature albums ep home order" },
  { href: "/releases", label: "Releases", keywords: "albums singles tracks takedown" },
  { href: "/sweepers", label: "Sweepers", keywords: "jingle audio between songs ads station ident" },
  { href: "/artists", label: "Artists", keywords: "profiles verified" },
  { href: "/credit-links", label: "Credit links", keywords: "featured artists approve decline guest credits profile link" },
  { href: "/reports", label: "Reports", keywords: "flagged report copyright impersonation inappropriate spam moderation takedown warn suspend" },
  { href: "/home-control", label: "Home control", keywords: "hero pins pinned slot schedule go live section banner app home" },
  { href: "/banners", label: "Banners", keywords: "home message announcement slot" },
  { href: "/users", label: "Users", keywords: "accounts ban" },
  { href: "/recommendations", label: "Recommendations", keywords: "engine suggestions mix autoplay your sound outcomes coverage readiness" },
  { href: "/search-insights", label: "Search insights", keywords: "searches queries gaps" },
  { href: "/imports", label: "Imports", keywords: "bulk import runs catalogue progress" },
  { href: "/api-keys", label: "API keys", keywords: "tokens import script revoke" },
  { href: "/audit-log", label: "Audit log", keywords: "history actions" },
  { href: "/processing", label: "Song processing", keywords: "stuck retry uploads queue failed songs" },
  { href: "/server", label: "Server", keywords: "storage disk memory load vps capacity health alerts" },
];
