import type { ReactNode } from "react";
import { NutBanner } from "./NutritionLookParts";

/** Pages that have a white-studio banner picture in /page-banners/. */
export type BannerKey = "book" | "classes" | "resources" | "assessment" | "formcheck" | "agreements" | "connected" | "habits" | "goals" | "checkin" | "aboutyou" | "programmes" | "account" | "settings" | "community";

/** The light photo banner every client page opens with, the same one the food pages use. */
export function PageBanner({ pic, title, caption, children }: { pic: BannerKey; title: string; caption?: string; children?: ReactNode }) {
  return <NutBanner src={`/page-banners/${pic}.webp`} title={title} caption={caption}>{children}</NutBanner>;
}
