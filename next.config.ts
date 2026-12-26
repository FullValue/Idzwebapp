import type { NextConfig } from "next";

const config: NextConfig = {
  serverExternalPackages: ["@prisma/client", "sharp", "passkit-generator"],
  turbopack: { root: import.meta.dirname },
  poweredByHeader: false,
  devIndicators: false,
  // Essais sur un téléphone du même réseau Wi-Fi, en local seulement.
  allowedDevOrigins: ["192.168.*.*", "10.*.*.*"],
  async headers() {
    const communs = [{ key: "X-Content-Type-Options", value: "nosniff" }, { key: "Referrer-Policy", value: "no-referrer" }, { key: "X-Frame-Options", value: "DENY" }, { key: "Content-Security-Policy", value: "frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'" }, { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=()" }];
    return [{ source: "/((?!api/).*)", headers: communs }];
  },
};
export default config;
