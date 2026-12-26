import { json, preflight, programmePublic } from "@/lib/fidelite/public";

export const dynamic = "force-dynamic";
/** Programme affiché par le site. Aucune donnée personnelle. */
export const GET = async () => json(await programmePublic());
export const OPTIONS = preflight;
