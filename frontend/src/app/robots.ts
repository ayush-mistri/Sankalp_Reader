import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  const baseUrl =
    process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/+$/, "") ||
    "https://sankalp-reader.onrender.com";

  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/", "/terms", "/privacy"],
        disallow: ["/api/", "/dashboard", "/library", "/billing", "/read/"],
      },
    ],
    sitemap: `${baseUrl}/sitemap.xml`,
  };
}
