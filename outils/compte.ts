/** Crée le premier accès, ou change un mot de passe oublié. À lancer soi-même : npm run compte */
import { createInterface } from "node:readline";
import { hacherMotDePasse, motDePasseInvalide } from "@/lib/auth/motdepasse";
import { prisma } from "@/lib/db";

const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: true });
let muet = false, question = "";
const ecrire = (rl as unknown as { _writeToOutput: (s: string) => void })._writeToOutput.bind(rl);
(rl as unknown as { _writeToOutput: (s: string) => void })._writeToOutput = (s) => { if (!muet) ecrire(s); else if (question && s.includes(question)) process.stdout.write(question); };
const demander = (q: string, secret = false) => new Promise<string>((ok) => { question = q; rl.question(q, (r) => { muet = false; if (secret) console.log(); ok(r); }); muet = secret; });

async function principal() {
  const email = (await demander("E-mail : ")).trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) throw new Error("Adresse e-mail invalide.");
  const connu = await prisma.utilisateur.findUnique({ where: { email } });
  const nom = connu?.nom ?? (await demander("Nom affiché : ")).trim();
  const mdp = await demander("Mot de passe (10 caractères au moins, il ne s'affiche pas) : ", true);
  const faux = motDePasseInvalide(mdp);
  if (faux) throw new Error(faux);
  if ((await demander("Encore une fois : ", true)) !== mdp) throw new Error("Les deux ne sont pas identiques.");
  const motDePasseHash = await hacherMotDePasse(mdp);
  const u = await prisma.utilisateur.upsert({ where: { email }, create: { email, nom: nom || email, role: "DIRECTION", motDePasseHash }, update: { motDePasseHash, actif: true } });
  await prisma.session.deleteMany({ where: { utilisateurId: u.id } });
  console.log(connu ? "Mot de passe changé." : "Accès direction créé.");
}
principal().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exitCode = 1; }).finally(() => { rl.close(); void prisma.$disconnect(); });
