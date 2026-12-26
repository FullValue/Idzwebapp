import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = { title: { default: "Fidélité IDZ", template: "%s · Fidélité IDZ" }, robots: { index: false, follow: false }, appleWebApp: { capable: true, title: "Fidélité IDZ" } };
export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: "#000000" };

export default function Racine({ children }: { children: React.ReactNode }) {
  return <html lang="fr"><body>{children}</body></html>;
}
