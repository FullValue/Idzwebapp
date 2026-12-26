import type { Metadata } from "next";
import { Scanner } from "@/components/scanner";
import { exigerConnexion } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Scanner" };
export default async function PageScan({ searchParams }: { searchParams: Promise<{ carte?: string | string[] }> }) {
  const u = await exigerConnexion(), { carte } = await searchParams, numero = typeof carte === "string" ? carte.slice(0, 40) : undefined;
  return <main className="page etroite"><h1>Scanner une carte</h1><Scanner key={numero ?? ""} direction={u.role === "DIRECTION"} numeroInitial={numero} /></main>;
}
