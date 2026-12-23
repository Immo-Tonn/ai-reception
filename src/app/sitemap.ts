import type { MetadataRoute } from "next";
import { getPublicBaseUrl } from "@/lib/config/publicBaseUrl";

/** Public pages that exist for everyone. Without a configured address the map is empty. */
const PAGES: { path: string; priority: number }[] = [
  { path: "/", priority: 1 },
  { path: "/business", priority: 0.9 },
  { path: "/client", priority: 0.8 },
  { path: "/signup", priority: 0.6 },
  { path: "/help", priority: 0.5 },
  { path: "/help/business", priority: 0.5 },
  { path: "/help/client", priority: 0.5 },
  { path: "/impressum", priority: 0.3 },
  { path: "/datenschutz", priority: 0.3 },
];

export default function sitemap(): MetadataRoute.Sitemap {
  const { baseUrl } = getPublicBaseUrl();
  if (!baseUrl) return [];
  return PAGES.map(({ path, priority }) => ({ url: `${baseUrl}${path === "/" ? "" : path}`, priority }));
}
