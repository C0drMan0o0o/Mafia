import type { MetadataRoute } from "next";

/**
 * Rooms aren't blocked here: some chat apps obey this file, and couldn't
 * preview a shared room link. Room pages carry `noindex` instead.
 */
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: "*", allow: "/" } };
}
