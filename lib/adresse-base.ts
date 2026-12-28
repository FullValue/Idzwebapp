/**
 * Adresse de la base, complétée pour Prisma. Supabase en ligne passe par son
 * partage de connexions (port 6543) : sans requêtes préparées, chiffré, et peu
 * de connexions par instance, car plusieurs instances tournent à la fois.
 */
export function adresseBase(brut: string): string {
  const url = new URL(brut), p = url.searchParams, partage = url.port === "6543";
  const defaut = (cle: string, valeur: string) => { if (!p.has(cle)) p.set(cle, valeur); };
  if (partage) defaut("pgbouncer", "true");
  if (/\.supabase\.(com|co)$/.test(url.hostname)) defaut("sslmode", "require");
  defaut("connection_limit", partage ? "5" : "10");
  defaut("pool_timeout", "30");
  defaut("connect_timeout", "20");
  return url.toString();
}
