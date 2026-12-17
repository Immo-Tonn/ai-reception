import type { MetadataRoute } from "next";
import { isStagingEnv } from "@/lib/config/appEnv";
import { getPublicBaseUrl } from "@/lib/config/publicBaseUrl";

export default function robots(): MetadataRoute.Robots {
  if (isStagingEnv()) return { rules: { userAgent: "*", disallow: "/" } };
  const { baseUrl } = getPublicBaseUrl();
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      // Signed-in areas and one-time links: nothing to find there.
      disallow: [
        "/api/",
        "/auth/",
        "/onboarding",
        "/connect-calendar",
        "/reset-password",
        "/client/bookings",
        "/client/profile",
        "/embed-demo",
        "/*/today",
        "/*/calendar",
        "/*/clients",
        "/*/settings",
      ],
    },
    ...(baseUrl ? { sitemap: `${baseUrl}/sitemap.xml`, host: baseUrl } : {}),
  };
}
