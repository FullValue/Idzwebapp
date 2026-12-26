const TRACES = {
  clients: <><circle cx="9" cy="8" r="3.5" /><path d="M2.500 20c.4-3.700 3-5.500 6.500-5.500s6.100 1.800 6.500 5.500M16 5a3.300 3.300 0 0 1 0 6.200M18 14.800c2 .7 3.200 2.400 3.500 5.200" /></>,
  scan: <><path d="M4 8V5.500A1.500 1.500 0 0 1 5.500 4H8M16 4h2.500A1.500 1.500 0 0 1 20 5.500V8M20 16v2.500a1.500 1.500 0 0 1-1.500 1.500H16M8 20H5.500A1.500 1.500 0 0 1 4 18.500V16M4 12h16" /></>,
  cloche: <><path d="M6 10a6 6 0 0 1 12 0c0 5 2 6.500 2 6.500H4S6 15 6 10ZM10 20a2.200 2.200 0 0 0 4 0" /></>,
  cadeau: <><path d="M4 9h16v4H4zM5.500 13v7.500h13V13M12 9v11.500M12 9S10.800 4 8.300 4a2.300 2.300 0 0 0 0 5M12 9s1.200-5 3.700-5a2.300 2.300 0 0 1 0 5" /></>,
  plus: <path d="M12 5v14M5 12h14" />, moins: <path d="M5 12h14" />, fermer: <path d="m6 6 12 12M18 6 6 18" />, ok: <path d="m5.500 12.500 4.200 4.200 8.800-9.400" />,
  sortir: <path d="M14 4h4.500A1.500 1.500 0 0 1 20 5.500v13a1.500 1.500 0 0 1-1.500 1.500H14M10 8l-4 4 4 4M6 12h9" />,
  crayon: <path d="m4 20 1-4L16.500 4.500l3 3L8 19ZM14 7l3 3" />, envoyer: <path d="M20.500 3.500 3.500 10.200l6.600 3.700 3.700 6.600ZM10 14 20.500 3.500" />,
  retour: <path d="m14.500 5-7 7 7 7" />, actualiser: <path d="M20 11a8 8 0 0 0-14.500-3.500L4 9M4 4v5h5M4 13a8 8 0 0 0 14.500 3.500L20 15M20 20v-5h-5" />,
  corbeille: <path d="M4 7h16M9.500 7V4.500h5V7M6.500 7l1 13h9l1-13M10 11v5.500M14 11v5.500" />, copier: <path d="M9 9h11v11H9zM5 15H4V4h11v1" />,
} as const;
export type NomIcone = keyof typeof TRACES;
export const Icone = ({ nom }: { nom: NomIcone }) => <svg className="ic" viewBox="0 0 24 24" aria-hidden="true">{TRACES[nom]}</svg>;
