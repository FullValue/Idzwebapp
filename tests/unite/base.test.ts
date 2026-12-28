import { describe, expect, it } from "vitest";
import { adresseBase } from "@/lib/adresse-base";

describe("adresse de la base", () => {
  it("Supabase : partage de connexions sans requêtes préparées, chiffré", () => {
    const p = new URL(adresseBase("postgresql://postgres.abc:x@aws-0-eu-west-3.pooler.supabase.com:6543/postgres")).searchParams;
    expect(Object.fromEntries(p)).toEqual({ pgbouncer: "true", sslmode: "require", connection_limit: "5", pool_timeout: "30", connect_timeout: "20" });
  });
  it("base locale : inchangée, et un réglage choisi à la main reste", () => {
    const p = new URL(adresseBase("postgresql://postgres:local@127.0.0.1:54329/idz?connection_limit=3")).searchParams;
    expect(Object.fromEntries(p)).toEqual({ connection_limit: "3", pool_timeout: "30", connect_timeout: "20" });
  });
});
