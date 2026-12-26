import { MARQUE } from "@/lib/marque";
import "./carte.css";
export default function CarteIntrouvable() {
  return <main className="cc"><h1 style={{ marginTop: "18svh" }}>Cette carte n&apos;existe pas.</h1><p style={{ margin: "14px 0 24px" }}>Le lien est incomplet ou la carte a été supprimée. Écrivez-nous, nous la retrouverons.</p><a className="principal" href={`https://wa.me/${MARQUE.whatsapp}`}>Écrire sur WhatsApp</a></main>;
}
