import { createHash, randomBytes, scrypt as scryptCb, timingSafeEqual } from "node:crypto";

function scrypt(code: string, sel: Buffer, longueur: number): Promise<Buffer> {
  return new Promise((ok, ko) => scryptCb(code, sel, longueur, (err, cle) => (err ? ko(err) : ok(cle))));
}

/** Hachage scrypt d'un code court : « scrypt$sel$hash » (base64). */
export async function hacherCode(code: string): Promise<string> {
  const sel = randomBytes(16);
  const hash = await scrypt(code, sel, 64);
  return `scrypt$${sel.toString("base64")}$${hash.toString("base64")}`;
}

export async function verifierCode(code: string, stocke: string): Promise<boolean> {
  const [algo, selB64, hashB64] = stocke.split("$");
  if (algo !== "scrypt" || !selB64 || !hashB64) return false;
  const attendu = Buffer.from(hashB64, "base64");
  const calcule = await scrypt(code, Buffer.from(selB64, "base64"), attendu.length);
  return calcule.length === attendu.length && timingSafeEqual(calcule, attendu);
}

/** Jeton de 256 bits et son empreinte : seule l'empreinte va en base. */
export const nouveauJeton = () => randomBytes(32).toString("base64url");
export const empreinte = (jeton: string) => createHash("sha256").update(jeton).digest("hex");
