/* IDZ Fragrances : carte de fidélité, reliée à l'app de fidélité. */
(() => {
  const source = document.querySelector('[data-fid-config]'), barre = document.querySelector('[data-fid-barre]'), fenetre = document.querySelector('[data-fid]');
  if (!source || !barre || !fenetre) return;

  const config = JSON.parse(source.textContent);
  const api = `${String(config.app).replace(/\/+$/, '')}/api/public/fidelite`;
  const $ = (s, dans = fenetre) => dans.querySelector(s);
  const racine = document.documentElement;
  const telephone = matchMedia('(max-width: 749px)'), reduit = matchMedia('(prefers-reduced-motion: reduce)');
  const CLES = { carte: 'idz-carte', numero: 'idz-carte-numero', masque: 'idz-carte-masquee', offre: 'idz-offre-vue', panier: 'idz-carte-panier' };
  const JOUR = 86400000;
  const lire = (k) => { try { return localStorage.getItem(k); } catch (_) { return null; } };
  const ecrire = (k, v) => { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (_) {} };
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const nombre = (n) => Number(n).toLocaleString('fr-FR');
  const pluriel = (n, mot, s = 's') => `${nombre(n)}\u00a0${mot}${Math.abs(n) > 1 ? s : ''}`;
  const minuscule = (s) => String(s).charAt(0).toLowerCase() + String(s).slice(1);
  const lienSur = (u) => (/^https:\/\//.test(u || '') ? esc(u) : '');
  const logo = () => { const t = document.querySelector('[data-fid-logo]'); return t ? t.innerHTML : ''; };
  const ERREUR_RESEAU = 'Pas de connexion. Réessayez dans un instant.';
  const SNAP = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.300c3 0 4.900 2.100 4.900 5v2.200c.5.200 1.300-.4 1.700 0 .5.700-.9 1.300-1.700 1.700.5 2.200 2 3.700 3.700 4.200-.2.800-1.400 1.100-2.500 1.200l-.4 1.200c-1-.2-2-.3-2.900.2-.9.600-1.700 1.200-2.800 1.200s-1.900-.6-2.800-1.200c-.9-.5-1.900-.4-2.900-.2l-.4-1.200c-1.100-.1-2.300-.4-2.500-1.200 1.700-.5 3.200-2 3.700-4.200-.8-.4-2.200-1-1.700-1.700.4-.4 1.200.2 1.700 0V8.300c0-2.900 1.900-5 4.900-5Z"/></svg>';
  const COCHE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 12.500 4 4 8-9"/></svg>', CROIX = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m7 7 10 10M17 7 7 17"/></svg>';
  /* Un dessin répété dans la page garde ses propres dégradés. */
  let suffixe = 0;
  const isoler = (svg) => { const s = `-f${++suffixe}`; return svg.replace(/\bid="([^"]+)"/g, `id="$1${s}"`).replace(/url\(#([^)]+)\)/g, `url(#$1${s})`); };

  let programme = null, carte = null, invite = null, jeton = lire(CLES.carte);
  /* #carte=<jeton> ou #offre=<jeton> (dos de la carte Wallet) : la carte est reconnue, puis le jeton quitte l'adresse. */
  const reconnaitre = () => {
    const m = /^#(carte|offre)=([\w-]{20,64})$/.exec(location.hash);
    if (!m) return;
    jeton = m[2];
    invite = null;
    ecrire(CLES.carte, jeton);
    ecrire(CLES.numero, null);
    history.replaceState(null, '', `${location.pathname}${location.search}#${m[1]}`);
  };
  reconnaitre();

  /* ---------- Échanges avec l'app ---------- */
  const poster = (corps, plus) => ({ method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corps), ...plus });
  const appeler = async (chemin, corps) => {
    const r = await fetch(`${api}${chemin}`, corps ? poster(corps) : undefined);
    return { ...(await r.json().catch(() => ({}))), code: r.status, ok: r.ok };
  };
  const evenement = (type, plus = {}) => (jeton ? fetch(`${api}/evenement`, poster({ jeton, type, ...plus }, { keepalive: true })) : Promise.reject(new Error('sans carte')));
  const chargerCarte = async () => {
    if (!jeton) return;
    const r = await appeler(`/carte/${encodeURIComponent(jeton)}`).catch(() => null);
    if (r && r.code === 404) { jeton = null; ecrire(CLES.carte, null); }
    if (r) carte = r.ok ? r : null;
  };
  const chargerInvite = async () => {
    const numero = lire(CLES.numero);
    if (!numero || invite || (carte && carte.numero === numero)) return;
    const r = await appeler('/numero', { numero }).catch(() => null);
    if (r && r.ok) invite = { numero: r.numero, points: r.points, total: r.total };
    else if (r && r.code === 404) ecrire(CLES.numero, null);
  };
  let preparation = null;
  const preparer = () => (preparation ||= (async () => {
    const p = await appeler('').catch(() => null);
    if (!p || !p.ok) { preparation = null; return false; }
    programme = p;
    await chargerCarte();
    await chargerInvite();
    return true;
  })());

  /* Un numéro tapé passe avant la carte de l'appareil : on peut acheter pour une autre carte. */
  const active = () => invite || (carte && carte.active ? carte : null);
  /* `points` : place dans le tour de cadeaux. Le total, seul montré, ne repart jamais à zéro. */
  const total = (c) => c.total ?? c.points, base = (c) => total(c) - c.points;
  const prochain = (points) => programme.paliers.find((p) => p.points > points);
  const offreNouvelle = () => !!(!invite && carte && carte.active && carte.offre && lire(CLES.offre) !== carte.offre.id);

  /* ---------- Barre, sur téléphone ---------- */
  const cleMasque = () => (active() ? `${CLES.masque}-client` : CLES.masque);
  const majBarre = () => {
    if (!programme) return;
    const c = active(), p = c && prochain(c.points), mettre = (s, t) => { $(s, barre).textContent = t; };
    barre.classList.toggle('is-client', !!c);
    mettre('[data-fid-solde]', c ? nombre(total(c)) : '');
    if (offreNouvelle()) {
      mettre('[data-fid-titre]', carte.offre.titre);
      mettre('[data-fid-texte]', `${carte.prenom}, une offre vous attend.`);
      mettre('[data-fid-bouton]', 'Voir');
    } else if (c) {
      const n = c.cadeaux ? c.cadeaux.length : 0;
      mettre('[data-fid-titre]', c.prenom ? `Bonjour ${c.prenom}` : 'Bonjour');
      mettre('[data-fid-texte]', `Vous avez ${pluriel(total(c), 'point')}. ${n ? `${pluriel(n, 'cadeau', 'x')} à récupérer.` : p ? `Encore ${nombre(p.points - c.points)} avant un cadeau.` : ''}`);
      mettre('[data-fid-bouton]', 'Voir');
    } else {
      mettre('[data-fid-titre]', programme.titre);
      mettre('[data-fid-texte]', programme.texte);
      mettre('[data-fid-bouton]', 'Ouvrir');
    }
    // Fermée, elle se tait une semaine ; une nouvelle offre passe quand même.
    barre.hidden = (!offreNouvelle() && Date.now() - Number(lire(cleMasque()) || 0) < 7 * JOUR) || (!c && !programme.ouvert);
    surDefilement();
  };
  let image = 0;
  const surDefilement = () => {
    image ||= requestAnimationFrame(() => {
      image = 0;
      const visible = racine.classList.contains('fid-visible');
      // Un client reconnu est accueilli dès l'arrivée ; sinon la barre attend un vrai défilement.
      const montrer = telephone.matches && !barre.hidden && !document.querySelector('.idz-preloader:not(.is-ready)')?.checkVisibility() && (!!active() || scrollY > (visible ? 24 : 160));
      if (montrer !== visible) {
        racine.classList.toggle('fid-visible', montrer);
        // Montrée tout en haut de la page : elle pousse le site au lieu de le recouvrir.
        racine.classList.toggle('fid-pousse', montrer && scrollY < 24);
      }
      barre.inert = !montrer;
    });
  };
  $('[data-fid-masquer]', barre).addEventListener('click', () => {
    ecrire(cleMasque(), String(Date.now()));
    if (offreNouvelle()) ecrire(CLES.offre, carte.offre.id);
    racine.classList.remove('fid-visible', 'fid-pousse');
    setTimeout(() => { barre.hidden = true; }, 500);
  });

  /* ---------- Fenêtre ---------- */
  const piste = $('[data-fid-piste]'), pied = $('[data-fid-pied]'), suite = $('[data-fid-suite]'), retour = $('[data-fid-retour]');
  let vue = '', rang = 0;
  const allerA = (i) => piste.scrollTo({ left: i * piste.clientWidth, behavior: reduit.matches ? 'auto' : 'smooth' });
  const poser = (html, nom) => { vue = nom; piste.innerHTML = html; piste.scrollLeft = 0; rang = 0; majPied(); };
  const majPied = () => {
    const n = piste.children.length, plusieurs = vue === 'presentation';
    pied.hidden = !plusieurs;
    retour.hidden = !plusieurs || !rang;
    [...piste.children].forEach((e, i) => { e.inert = i !== rang; e.classList.toggle('is-vu', i === rang); });
    if (!plusieurs) return arreter();
    $('[data-fid-points]').innerHTML = Array.from({ length: n }, (_, i) => `<i${i === rang ? ' class="is-actif"' : ''}></i>`).join('');
    suite.textContent = rang === n - 1 ? 'Créer ma carte' : 'Continuer';
    if (rang === 1) rouler(); else arreter();
  };
  piste.addEventListener('scroll', () => {
    const i = Math.round(piste.scrollLeft / Math.max(1, piste.clientWidth));
    if (i !== rang) { rang = i; majPied(); }
  }, { passive: true });

  /* La carte noire, la même partout. */
  const carteNoire = ({ points, somme = points, dessin, legende, qr, numero }) => `
    <div class="fid-pass">
      <div class="fid-pass__haut">${logo()}<span class="fid-pass__solde"><strong>${nombre(somme)}</strong>${somme > 1 ? 'points' : 'point'}</span></div>
      <div class="fid-pass__sillage" role="img" aria-label="${pluriel(somme, 'point')} sur le chemin de vos cadeaux"${dessin ? '' : ` data-fid-sillage="${points}"`}>${dessin ? isoler(dessin) : ''}</div>
      <p class="fid-pass__suite">${legende}</p>
      ${qr ? `<div class="fid-pass__qr"><img src="${esc(qr)}" alt="QR code de votre carte ${esc(numero)}" width="150" height="150"><span>${esc(numero)}</span></div>` : ''}
    </div>`;
  const legende = (points) => { const p = prochain(points); return p ? `<span>Prochain cadeau<b>${esc(p.libelle)}</b></span><span>Encore<b>${pluriel(p.points - points, 'point')}</b></span>` : '<span>Bravo<b>Tous les cadeaux sont débloqués</b></span>'; };
  const dessins = new Map();
  const poserDessins = () => fenetre.querySelectorAll('[data-fid-sillage]').forEach(async (e) => {
    const n = e.dataset.fidSillage;
    if (!dessins.has(n)) dessins.set(n, fetch(`${api}/route-cadeaux?points=${n}`).then((r) => (r.ok ? r.text() : ''), () => ''));
    const svg = await dessins.get(n);
    if (svg) e.innerHTML = isoler(svg); else dessins.delete(n);
  });
  const palier = (p, i, plus = 0) => `<li style="--i:${i}"><i>${p.dessin}</i><div><b>${esc(p.libelle)}</b>${p.ou ? `<span>ou ${esc(p.ou)}</span>` : ''}${p.description ? `<span>${esc(p.description)}</span>` : ''}</div><em>${pluriel(plus + p.points, 'pt')}</em></li>`;
  /* « Vos cadeaux » : paquet ouvert = débloqué, clair = le prochain, sombre = plus tard. */
  const paquets = (c) => {
    const { points } = c;
    const s = programme.scene, suivant = prochain(points);
    return programme.paliers.map((p, i) => {
      const [etat, dessin, mot] = p.points <= points ? ['ouvert', s.ouvert, 'débloqué'] : p === suivant ? ['prochain', s.prochain, 'le prochain'] : ['ferme', s.ferme, 'plus tard'];
      return palier({ ...p, dessin: isoler(`<svg viewBox="0 0 96 96" role="img" aria-label="Cadeau, ${mot}"><defs>${s.teintes}</defs>${dessin}</svg>`) }, i, base(c)).replace('<li', `<li class="is-${etat}"`);
    }).join('');
  };
  const champ = (nom, libelle, attributs) => `<label class="fid-champ"><span>${libelle}</span><input name="${nom}" ${attributs}><small data-erreur="${nom}"></small></label>`;

  const montrerPresentation = () => {
    const p = programme;
    poser(`
      <section class="fid__ecran">
        <div class="fid__scene"><div class="fid-tel" aria-hidden="true">
          <div class="fid-tel__coque"><i class="fid-tel__ile"></i><span class="fid-tel__ok">${COCHE}</span><b>Carte ajoutée</b></div>
          <div class="fid-tel__carte"><div>${logo()}<span><strong>${nombre(p.bonusBienvenue || 0)}</strong>points</span></div><p>Votre prénom ici</p></div>
          <div class="fid-tel__poche"></div>
        </div></div>
        <h2>Votre carte IDZ, toujours dans votre téléphone.</h2>
        <p class="fid__texte">Présentez-la en boutique à Cergy, elle vous suit aussi sur le site.</p>
        <button type="button" class="fid-lien" data-fid-deja>J'ai déjà une carte</button>
      </section>
      <section class="fid__ecran">
        <div class="fid__scene fid__scene--large">${scene(p)}</div>
        <h2>1\u00a0€ dépensé, ${pluriel(p.pointsParEuro, 'point')} pour vous.</h2>
        <p class="fid__texte">Vos achats vous rapprochent de vos cadeaux.${p.bonusBienvenue ? ` Vous commencez avec ${pluriel(p.bonusBienvenue, 'point')}.` : ''}</p>
      </section>
      <section class="fid__ecran">
        <h2>${p.paliers.length > 1 ? `${nombre(p.paliers.length)} cadeaux à débloquer.` : 'Un cadeau à débloquer.'}</h2>
        <ol class="fid-paliers fid-paliers--liste">${p.paliers.map((x, i) => palier(x, i)).join('')}</ol>
        <p class="fid__texte">${p.paliers.some((x) => x.ou) ? 'À chaque étape, choisissez le cadeau ou la remise. ' : ''}Vos points ne se dépensent pas. Après le dernier cadeau, un nouveau tour commence.</p>
      </section>
      <section class="fid__ecran">
        <h2>À quel nom, votre carte\u00a0?</h2>
        <form class="fid-form" data-fid-form novalidate>
          <div class="fid-form__duo">${champ('prenom', 'Prénom', 'autocomplete="given-name" maxlength="60" enterkeyhint="next"')}${champ('nom', 'Nom', 'autocomplete="family-name" maxlength="60" enterkeyhint="next"')}</div>
          ${champ('telephone', 'Téléphone', 'type="tel" autocomplete="tel" maxlength="24" enterkeyhint="next"')}
          ${champ('email', 'E-mail', 'type="email" autocomplete="email" autocapitalize="off" maxlength="160" enterkeyhint="done"')}
          <label class="fid-coche"><input type="checkbox" name="accord"><span>${esc(p.accord)} <small>Facultatif.</small></span></label>
          <div class="fid-form__piege" aria-hidden="true"><input name="site_web" tabindex="-1" autocomplete="off"></div>
          <button type="submit" hidden></button>
        </form>
        <p class="fid-alerte" data-fid-alerte role="alert"></p>
        <p class="fid-mention">Vos informations servent à gérer votre carte et vos points. Vous pouvez arrêter les offres à tout moment depuis votre carte. <a href="${esc(config.confidentialite)}" target="_blank" rel="noopener">Confidentialité</a></p>
      </section>`, 'presentation');
  };

  /* ---------- Les cadeaux : trois paquets s'ouvrent l'un après l'autre, puis se rassemblent ---------- */
  const PAQUETS = [
    { l: 104, h: 78, papier: 'url(#noir)', couvercle: 'url(#noirc)', ruban: 'url(#orv)', soie: '#f4d9b4', objet: 92, filet: '#b98a5e' },
    { l: 92, h: 92, papier: 'url(#orb)', couvercle: 'url(#orb)', ruban: '#0d0b09', soie: '#1f1914', objet: 88 },
    { l: 116, h: 72, papier: 'url(#noir)', couvercle: 'url(#noirc)', ruban: 'url(#orv)', soie: '#f4d9b4', objet: 98, filet: '#b98a5e' },
  ];
  const TABLE = 252, OUVERTURE = 2300, FINAL = 3000;
  /* Chaque paquet est dessiné autour de son pied : x = 0 au centre, y = 0 sur la table. */
  const dessinPaquet = (b, objet, i, noeud) => {
    const g = -b.l / 2, haut = -b.h, bord = b.filet ? `stroke="${b.filet}" stroke-width="1"` : '', dents = [0.02, 0.18, 0.34, 0.5, 0.66, 0.82, 0.98].map((x, k) => `L${(g + 4 + (b.l - 8) * x).toFixed(1)} ${haut - (k % 2 ? 15 : 5)}`).join('');
    return `<g data-paquet><clipPath id="fente${i}"><rect x="${g - 40}" y="-320" width="${b.l + 80}" height="${320 + haut + 6}"/></clipPath>
      <g data-soie><path d="M${g + 4} ${haut + 8}${dents}V${haut + 8}Z" fill="${b.soie}" opacity=".92"/></g>
      <g clip-path="url(#fente${i})"><g data-objet>${objet.replace('<svg ', `<svg x="${-b.objet / 2}" y="${-b.objet}" width="${b.objet}" height="${b.objet}" `)}</g></g>
      <path d="M${g} ${haut}H${-g}V-4q0 4-4 4H${g + 4}q-4 0-4-4Z" fill="${b.papier}" ${bord}/><path d="M${g} ${haut}h${b.l}v5H${g}Z" fill="#000" opacity=".18"/><rect data-bande x="-6.500" y="${haut}" width="13" height="${b.h}" fill="${b.ruban}"/>
      <g data-couvercle><rect x="${g - 5}" y="${haut - 17}" width="${b.l + 10}" height="19" rx="2.500" fill="${b.couvercle}" ${bord}/><rect x="-6.500" y="${haut - 17}" width="13" height="19" fill="${b.ruban}"/>
        <g data-noeud transform="translate(0 ${haut - 17})"><g transform="translate(0 -3) scale(.16)">${noeud}</g></g></g></g>`;
  };
  const scene = (p) => isoler(`<div class="fid-fete" role="img" aria-label="Des paquets cadeaux s'ouvrent et dévoilent des parfums"><svg viewBox="0 0 300 300" aria-hidden="true"><defs>${p.scene.teintes}</defs>${PAQUETS.map((b, i) => dessinPaquet(b, p.scene.objets[i], i, p.scene.noeud)).join('')}</svg></div>`);
  let trame = 0;
  const arreter = () => { cancelAnimationFrame(trame); trame = 0; };
  const rouler = () => {
    const bloc = $('.fid-fete');
    if (!bloc || trame) return;
    const paquets = [...bloc.querySelectorAll('[data-paquet]')].map((e, i) => ({ ...PAQUETS[i], e, ...Object.fromEntries(['objet', 'couvercle', 'noeud', 'soie'].map((n) => [`${n}E`, e.querySelector(`[data-${n}]`)])) }));
    const entre = (t, a, b) => Math.min(1, Math.max(0, (t - a) / (b - a))), sort = (q) => 1 - (1 - q) ** 3, doux = (q) => (q < 0.5 ? 4 * q ** 3 : 1 - (2 - 2 * q) ** 3 / 2), ressort = (q) => (q >= 1 ? 1 : 1 - Math.exp(-6.500 * q) * Math.cos(9 * q));
    const DUREE = OUVERTURE * 3 + FINAL;
    const dessiner = (t0) => {
      const t = t0 % DUREE, tf = t - OUVERTURE * 3, groupe = doux(entre(tf, 0, 800)), voile = 1 - entre(tf, FINAL - 420, FINAL - 40);
      paquets.forEach((b, i) => {
        const d = t - i * OUVERTURE, entree = i ? 1 : ressort(entre(d, 0, 900)), visible = i ? 1 : entre(d, 0, 180);
        // La caméra glisse d'un paquet au suivant ; à la fin, elle recule et les montre tous.
        const camera = [1, 2].reduce((n, k) => n + doux(entre(t, k * OUVERTURE - 380, k * OUVERTURE + 260)), 0);
        const x = 150 + (i - camera) * 250 * (1 - groupe) + (i - 1) * 93 * groupe, taille = 1.500 + (0.780 - 1.500) * groupe;
        const elan = Math.sin(entre(d, 620, 860) * Math.PI), secousse = Math.sin(entre(d, 860, 1160) * Math.PI);
        b.e.setAttribute('opacity', (visible * voile).toFixed(2));
        b.e.setAttribute('transform', `translate(${x.toFixed(1)} ${(TABLE + (1 - entree) * -70 - 18 * groupe).toFixed(1)}) scale(${(taille * (1 + elan * 0.045 - secousse * 0.02)).toFixed(3)} ${(taille * (1 - elan * 0.075 + secousse * 0.035)).toFixed(3)})`);
        // Le nœud se défait, le couvercle bascule et se pose contre le paquet, le cadeau monte.
        const defait = doux(entre(d, 420, 760)), leve = sort(entre(d, 840, 1120)), pose = doux(entre(d, 1080, 1560)), monte = ressort(entre(d, 980, 2100));
        b.noeudE.setAttribute('transform', `translate(0 ${-b.h - 17}) scale(${(1 + defait * 0.35).toFixed(2)} ${(1 - defait).toFixed(2)})`);
        b.noeudE.setAttribute('opacity', defait >= 1 ? 0 : 1);
        const lx = pose * (b.l / 2 + 15), ly = -leve * 46 * (1 - pose) + pose * (b.h - 26), la = leve * 9 * (1 - pose) + pose * 74;
        b.couvercleE.setAttribute('transform', `translate(${lx.toFixed(1)} ${ly.toFixed(1)}) rotate(${la.toFixed(1)} 0 ${-b.h - 8})`);
        b.couvercleE.setAttribute('opacity', (1 - groupe).toFixed(2));
        b.soieE.setAttribute('transform', `translate(0 ${((1 - sort(entre(d, 900, 1250))) * 24).toFixed(1)})`);
        b.soieE.setAttribute('opacity', d > 860 ? 1 : 0);
        const sortie = d > 940 ? monte : 0;
        b.objetE.setAttribute('transform', `translate(0 ${(-b.h + b.objet - sortie * (b.objet * 0.9) + Math.sin(t / 620 + i) * 1.500 * sortie).toFixed(1)}) rotate(${((1 - Math.min(1, sortie)) * -7).toFixed(1)})`);
        b.objetE.setAttribute('opacity', d > 940 ? 1 : 0);
      });
    };
    if (reduit.matches) return dessiner(OUVERTURE * 3 + 1400);
    let debut = 0;
    const suivre = (t) => { debut ||= t; dessiner(t - debut); trame = requestAnimationFrame(suivre); };
    trame = requestAnimationFrame(suivre);
  };

  /* ---------- Inscription ---------- */
  const inscrire = async () => {
    const form = $('[data-fid-form]'), alerte = $('[data-fid-alerte]');
    if (suite.disabled) return;
    const f = new FormData(form), v = (k) => String(f.get(k) || '').trim();
    const montrerErreurs = (champs) => {
      let premier = null;
      form.querySelectorAll('[data-erreur]').forEach((e) => { const m = champs[e.dataset.erreur] || '', c = form.elements[e.dataset.erreur]; e.textContent = m; c.setAttribute('aria-invalid', String(!!m)); if (m) premier ||= c; });
      if (premier) premier.focus();
      return !!premier;
    };
    alerte.textContent = '';
    if (montrerErreurs({ prenom: v('prenom') ? '' : 'Indiquez votre prénom.', nom: v('nom') ? '' : 'Indiquez votre nom.', telephone: v('telephone').replace(/\D/g, '').length < 9 ? 'Numéro de téléphone incomplet.' : '', email: /^\S+@\S+\.\S{2,}$/.test(v('email')) ? '' : 'Adresse e-mail invalide.' })) return;
    suite.disabled = true;
    suite.textContent = 'Création de votre carte…';
    try {
      const r = await appeler('/inscription', { prenom: v('prenom'), nom: v('nom'), telephone: v('telephone'), email: v('email'), accord: f.get('accord') === 'on', site_web: v('site_web') });
      if (r.ok && r.jeton) {
        jeton = r.jeton; carte = r.carte; invite = null;
        ecrire(CLES.carte, jeton);
        ecrire(CLES.numero, null);
        majTout();
        if (navigator.vibrate) navigator.vibrate([15, 40, 25]);
        montrerInstallation();
      } else if (r.ok) alerte.textContent = r.emailEnvoye ? 'Vous avez déjà une carte. Nous venons de vous envoyer son lien par e-mail.' : 'Une carte existe déjà avec ce téléphone ou cet e-mail. Écrivez-nous sur WhatsApp, nous vous la retrouvons.';
      else if (!montrerErreurs(r.champs || {})) alerte.textContent = r.message || 'L’inscription n’a pas abouti. Réessayez dans un instant.';
    } catch (_) {
      alerte.textContent = ERREUR_RESEAU;
    } finally {
      suite.disabled = false;
      if (vue === 'presentation') { suite.textContent = 'Créer ma carte'; if (alerte.textContent) alerte.scrollIntoView({ block: 'nearest' }); }
    }
  };

  /* ---------- Wallet ---------- */
  const NOMS = { apple: 'Apple', google: 'Google' };
  const boutonsWallet = () => {
    const ua = navigator.userAgent, ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1), android = /Android/.test(ua);
    return ['apple', 'google'].filter((t) => carte.wallets[t] !== 'absent' && (programme.demo || (t === 'apple' ? !android : !ios)))
      .map((t) => `<a class="fid-bt" data-fid-wallet="${t}" ${carte.wallets[t] === 'demo' ? 'href="#" data-demo' : `href="${esc(carte.ajouter[t])}"`}>Ajouter à ${NOMS[t]} Wallet</a>`).join('');
  };
  const boutonsReseaux = () => {
    const snap = lienSur(carte.snapchat);
    return snap ? `<a class="fid-bt fid-bt--snap" data-fid-snap href="${snap}" target="_blank" rel="noopener">${SNAP}Nous suivre sur Snapchat</a>` : '';
  };
  const maCarte = (qr) => carteNoire({ points: carte.points, somme: total(carte), dessin: carte.sillage, legende: legende(carte.points), qr: qr && carte.qr, numero: carte.numero });
  const montrerInstallation = () => {
    const boutons = boutonsWallet();
    poser(`<section class="fid__ecran"><h2 tabindex="-1" data-fid-titre-vue>${boutons ? `Plus qu'un geste, ${esc(carte.prenom)}.` : `C'est fait, ${esc(carte.prenom)}.`}</h2><p class="fid__texte">${boutons ? 'Rangez votre carte dans votre téléphone : vos points s’y mettent à jour tout seuls.' : 'Votre carte est gardée sur cet appareil. Rouvrez-la ici quand vous voulez.'}</p>${maCarte(false)}<div class="fid-actions">${boutons}<button type="button" class="${boutons ? 'fid-lien' : 'fid-bt'}" data-fid-apres>${boutons ? 'Plus tard' : 'Continuer'}</button></div><p class="fid-alerte" data-fid-alerte role="status"></p></section>`, 'installation');
    $('[data-fid-titre-vue]').focus({ preventScroll: true });
  };
  const montrerMerci = (range) => {
    arreterVeille();
    if (range && navigator.vibrate) navigator.vibrate([12, 60, 30]);
    const p = prochain(carte.points);
    poser(`<section class="fid__ecran fid-merci"><div class="fid__scene"><span class="fid-ok" aria-hidden="true">${COCHE}</span></div><h2 tabindex="-1" data-fid-titre-vue>${range ? `Merci ${esc(carte.prenom)}, votre carte est dans votre Wallet.` : `Merci ${esc(carte.prenom)}, votre carte est prête.`}</h2><p class="fid__texte">${p ? `Votre prochain cadeau : à ${pluriel(base(carte) + p.points, 'point')}.` : 'Tous vos cadeaux vous attendent.'}</p>${blocDouble()}<div class="fid-actions"><button type="button" class="fid-bt" data-fid-fermer>Continuer mes achats</button>${boutonsReseaux()}<button type="button" class="fid-lien" data-fid-voir>Voir ma carte</button></div></section>`, 'merci');
    $('[data-fid-titre-vue]').focus({ preventScroll: true });
  };
  /* Safari ne dit pas que la carte est ajoutée. L'iPhone, lui, s'inscrit auprès de l'app : on le lui demande. */
  let veille = 0, veilleFin = 0, aide = 0;
  const arreterVeille = () => { clearTimeout(veille); clearTimeout(aide); veilleFin = 0; };
  const demanderWallet = async () => {
    clearTimeout(veille);
    if (!veilleFin) return;
    if (!document.hidden) {
      const r = await appeler(`/carte/${encodeURIComponent(jeton)}/wallet`).catch(() => null);
      if (!veilleFin) return;
      if (r && r.apple) { await chargerCarte(); return carte && fenetre.open ? montrerMerci(true) : arreterVeille(); }
    }
    if (Date.now() < veilleFin) veille = setTimeout(demanderWallet, 1500); else arreterVeille();
  };
  document.addEventListener('visibilitychange', () => { if (!document.hidden) demanderWallet(); });
  const attendreWallet = (type) => {
    const bouton = $(`[data-fid-wallet="${type}"]`), texte = bouton.textContent;
    arreterVeille();
    bouton.classList.add('is-attente');
    bouton.textContent = 'En attente de votre carte…';
    aide = setTimeout(() => {
      if (!bouton.isConnected) return;
      bouton.classList.remove('is-attente');
      bouton.textContent = texte;
      if ($('[data-fid-range]')) return;
      const integre = /Instagram|FBAN|FBAV|Snapchat|TikTok|musical_ly|Bytedance/i.test(navigator.userAgent);
      bouton.closest('.fid-actions').insertAdjacentHTML('afterbegin', `<p class="fid-note">${integre ? 'Cette application bloque souvent le Wallet : ouvrez idzfragrances.fr dans Safari ou Chrome.' : `Touchez « Ajouter » dans la fenêtre ${NOMS[type]} Wallet.`}</p>`);
      bouton.insertAdjacentHTML('afterend', '<button type="button" class="fid-bt fid-bt--clair" data-fid-range>C\'est fait, elle y est</button>');
    }, type === 'apple' ? 9000 : 1500);
    if (type === 'apple') { veilleFin = Date.now() + 180000; veille = setTimeout(demanderWallet, 1200); }
  };

  /* ---------- Ma carte, l'offre, la carte retrouvée ---------- */
  const blocDouble = () => {
    const a = carte.autreCarte;
    return a ? `<div class="fid-note" data-fid-double><b>Une autre carte IDZ est dans ce téléphone.</b><span>${esc(a.numero)}, ${pluriel(a.total ?? a.points, 'point')}. Vos points peuvent être réunis sur ${a.gardee === a.numero ? 'celle-là' : 'celle-ci'}.</span><button type="button" class="fid-bt" data-fid-reunir>N'en garder qu'une</button></div>` : '';
  };
  const montrerCarte = (annonce = '') => {
    const range = carte.dansWallet && carte.dansWallet.apple && !/Android/.test(navigator.userAgent);
    poser(`<section class="fid__ecran">
      ${maCarte(true)}${annonce}
      ${carte.active ? blocDouble() : '<p class="fid-note"><b>Cette carte est bloquée.</b>Écrivez-nous sur WhatsApp pour la réactiver.</p>'}
      ${carte.active ? carte.cadeaux.map((c) => `<div class="fid-cadeau">${isoler(c.dessin)}<div><b>${esc(c.libelle)}</b>${c.ou ? `Ou ${esc(c.ou)}. ` : ''}Montrez votre carte en boutique.</div></div>`).join('') : ''}
      ${carte.active ? `<div class="fid-actions">${range ? `<p class="fid-range">${COCHE}Votre carte est dans votre Wallet</p>` : boutonsWallet()}${boutonsReseaux()}</div>` : ''}
      <p class="fid-alerte" data-fid-alerte role="status"></p>
      ${carte.messages.length ? `<h3>Vos messages</h3><ul class="fid-messages">${carte.messages.slice(0, 4).map((m) => `<li><b>${esc(m.titre)}</b>${esc(m.message)}</li>`).join('')}</ul>${carte.offre ? '<button type="button" class="fid-lien" data-fid-offre>Voir la dernière offre</button>' : ''}` : ''}
      <h3>Vos cadeaux</h3><ol class="fid-paliers fid-paliers--paquets">${paquets(carte)}</ol>
      <button type="button" class="fid-lien" data-fid-accord>${carte.accordOffres ? 'Ne plus recevoir les offres' : 'Recevoir les offres et nouveautés'}</button>
    </section>`, 'carte');
  };
  const montrerOffre = () => {
    const o = carte.offre, s = programme.scene;
    ecrire(CLES.offre, o.id);
    majBarre();
    const texte = `Bonjour IDZ Fragrances, je souhaite profiter de l'offre « ${o.titre} ». Ma carte : ${carte.numero}`;
    poser(`<section class="fid__ecran fid-offre"><div class="fid__scene"><div class="fid-offre__paquet" aria-hidden="true">${isoler(`<svg viewBox="0 -4 96 100"><defs>${s.teintes}</defs>${s.ouvert}</svg>`)}</div></div><h2 tabindex="-1" data-fid-titre-vue>${esc(o.titre)}</h2><p class="fid__texte">${esc(o.message)}</p><div class="fid-actions">${config.whatsapp ? `<a class="fid-bt" href="https://wa.me/${esc(config.whatsapp)}?text=${encodeURIComponent(texte)}" target="_blank" rel="noopener">J'en profite sur WhatsApp</a>` : ''}<button type="button" class="fid-lien" data-fid-voir>Voir ma carte et mes points</button></div></section>`, 'offre');
    $('[data-fid-titre-vue]').focus({ preventScroll: true });
  };
  const montrerRetrouver = () => {
    poser(`<section class="fid__ecran"><h2>Retrouvez votre carte.</h2><p class="fid__texte">Ouvrez-la dans votre Wallet ou depuis son lien, puis recopiez le numéro écrit sous le QR code.</p><form class="fid-form" data-fid-retrouver novalidate>${champ('numero', 'Numéro de carte', 'placeholder="IDZ-XXXX-XXXX" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="20" enterkeyhint="done"')}<button type="submit" class="fid-bt">Retrouver mes points</button></form><button type="button" class="fid-lien" data-fid-creer>Je n'ai pas encore de carte</button></section>`, 'retrouver');
  };
  const montrerInvite = () => {
    poser(`<section class="fid__ecran">${carteNoire({ points: invite.points, somme: total(invite), legende: legende(invite.points) })}<h2>Heureux de vous revoir.</h2><p class="fid__texte">La carte ${esc(invite.numero)} est reliée à votre panier : vos prochains achats lui donnent des points.</p><div class="fid-actions"><button type="button" class="fid-bt" data-fid-fermer>Continuer mes achats</button><button type="button" class="fid-lien" data-fid-oublier>Ce n'est pas ma carte</button></div></section>`, 'invite');
    poserDessins();
  };
  const retrouver = async (form) => {
    const c = form.elements.numero, erreur = $('[data-erreur]', form), bouton = $('button', form);
    if (!c.value.trim()) return c.focus();
    bouton.disabled = true;
    const r = await appeler('/numero', { numero: c.value.trim() }).catch(() => null);
    bouton.disabled = false;
    if (r && r.ok) return adopter(r), montrerInvite();
    erreur.textContent = r ? r.message || 'Carte introuvable.' : ERREUR_RESEAU;
    c.setAttribute('aria-invalid', 'true');
    c.focus();
  };
  const adopter = (r) => { invite = carte && carte.numero === r.numero ? null : { numero: r.numero, points: r.points, total: r.total }; ecrire(CLES.numero, invite && invite.numero); majTout(); };
  const oublier = () => { invite = null; ecrire(CLES.numero, null); majTout(); };
  const reunir = async (bouton) => {
    bouton.disabled = true;
    const r = await appeler(`/carte/${encodeURIComponent(jeton)}/reunir`, {}).catch(() => null);
    if (!r || !r.ok) { bouton.disabled = false; $('[data-fid-double] span').textContent = r ? r.message : ERREUR_RESEAU; return; }
    jeton = r.jeton; carte = r.carte;
    ecrire(CLES.carte, jeton);
    majTout();
    montrerCarte(`<p class="fid-note" role="status"><b>C'est réuni : ${pluriel(total(carte), 'point')}.</b>Vous pouvez supprimer la carte ${esc(r.retiree)} de votre Wallet.</p>`);
  };
  const changerAccord = async (bouton) => {
    const accord = !carte.accordOffres, alerte = $('[data-fid-alerte]');
    bouton.disabled = true;
    const r = await evenement('offres', { accord }).catch(() => null);
    bouton.disabled = false;
    if (!r || !r.ok) { bouton.textContent = 'Cela n’a pas abouti. Réessayer'; return; }
    carte.accordOffres = accord;
    if (!accord) carte.offre = null;
    bouton.textContent = accord ? 'Ne plus recevoir les offres' : 'Recevoir les offres et nouveautés';
    alerte.textContent = accord ? 'C’est noté : vous recevrez les offres.' : 'C’est noté : vous ne recevrez plus d’offres.';
    majBarre();
  };

  const ouvrir = async (surOffre = false) => {
    if (!programme && !(await preparer())) return;
    if (jeton && !invite) await chargerCarte();
    if (!invite && !carte && !programme.ouvert) return;
    majTout();
    if (invite) montrerInvite(); else if (!carte) montrerPresentation(); else if (carte.offre && (surOffre || offreNouvelle())) montrerOffre(); else montrerCarte();
    // Le tiroir du panier est aussi une fenêtre : la carte passe au-dessus.
    if (!fenetre.open) fenetre.showModal();
    fenetre.style.removeProperty('--glisse');
    requestAnimationFrame(() => requestAnimationFrame(() => fenetre.classList.add('is-open')));
  };
  const fermer = () => {
    if (!fenetre.open) return;
    fenetre.classList.remove('is-open', 'is-glisse');
    arreter();
    arreterVeille();
    setTimeout(() => fenetre.close(), reduit.matches ? 0 : 380);
    if (/^#(carte|offre)$/.test(location.hash)) history.replaceState(null, '', location.pathname + location.search);
  };
  document.addEventListener('click', (e) => { if (e.target.closest('[data-fidelite-ouvrir]')) { e.preventDefault(); ouvrir(); } });
  fenetre.addEventListener('cancel', (e) => { e.preventDefault(); fermer(); });
  fenetre.addEventListener('submit', (e) => { e.preventDefault(); if (e.target.matches('[data-fid-retrouver]')) retrouver(e.target); else inscrire(); });
  fenetre.addEventListener('click', (e) => {
    if (e.target === fenetre) return fermer();
    const sur = (s) => e.target.closest(s);
    if (sur('[data-fid-fermer]')) return fermer();
    if (sur('[data-fid-retour]')) return allerA(rang - 1);
    if (sur('[data-fid-suite]')) return rang === piste.children.length - 1 ? inscrire() : allerA(rang + 1);
    if (sur('[data-fid-apres]')) return montrerMerci(false);
    if (sur('[data-fid-range]')) return montrerMerci(true);
    if (sur('[data-fid-voir]')) return montrerCarte();
    if (sur('[data-fid-offre]')) return montrerOffre();
    if (sur('[data-fid-deja]')) return montrerRetrouver();
    if (sur('[data-fid-creer]')) return programme.ouvert ? montrerPresentation() : fermer();
    if (sur('[data-fid-oublier]')) { oublier(); return carte ? montrerCarte() : programme.ouvert ? montrerPresentation() : fermer(); }
    if (sur('[data-fid-reunir]')) return reunir(sur('[data-fid-reunir]'));
    if (sur('[data-fid-accord]')) return changerAccord(sur('[data-fid-accord]'));
    if (sur('[data-fid-snap]')) evenement('snapchat').catch(() => {});
    const wallet = sur('[data-fid-wallet]');
    if (!wallet) return;
    if (!wallet.hasAttribute('data-demo')) return attendreWallet(wallet.dataset.fidWallet);
    e.preventDefault();
    $('[data-fid-alerte]').textContent = `Essai local : la carte ira dans ${NOMS[wallet.dataset.fidWallet]} Wallet dès que le compte sera relié.`;
    if (vue === 'installation') setTimeout(() => { if (vue === 'installation') montrerMerci(true); }, 1600);
  });
  /* Tirer la fenêtre vers le bas pour la fermer. */
  const tete = $('[data-fid-tete]');
  let depart = null;
  tete.addEventListener('pointerdown', (e) => { if (e.target.closest('button')) return; depart = { y: e.clientY, t: performance.now() }; tete.setPointerCapture(e.pointerId); fenetre.classList.add('is-glisse'); });
  tete.addEventListener('pointermove', (e) => { if (depart) fenetre.style.setProperty('--glisse', `${Math.max(0, e.clientY - depart.y)}px`); });
  const lacher = (e) => {
    if (!depart) return;
    const d = e.clientY - depart.y, vite = d / Math.max(1, performance.now() - depart.t) > 0.6;
    depart = null;
    fenetre.classList.remove('is-glisse');
    if (d > 130 || (vite && d > 30)) fermer(); else fenetre.style.setProperty('--glisse', '0px');
  };
  tete.addEventListener('pointerup', lacher);
  tete.addEventListener('pointercancel', lacher);

  /* ---------- Panier ---------- */
  const entetes = { 'Content-Type': 'application/json', Accept: 'application/json' };
  const majPanier = async (corps) => {
    const r = await fetch(config.panier.replace(/(\.js)?$/, '.js'), { method: 'POST', headers: entetes, body: JSON.stringify(corps) });
    if (!r.ok) throw new Error('panier');
    return r.json();
  };
  /* Le numéro de carte suit la commande : elle donnera ses points toute seule. */
  const jetonPanier = () => (/(?:^|; )cart=([^;]+)/.exec(document.cookie) || [])[1] || '';
  let relie = null;
  const relierPanier = () => {
    const c = active(), numero = c ? c.numero : '', bloc = document.querySelector('[data-fid-code]');
    const connu = relie ?? (bloc ? bloc.dataset.carte : (() => { try { return sessionStorage.getItem(CLES.panier) === `${numero}|${jetonPanier()}` ? numero : ''; } catch (_) { return ''; } })());
    if (connu === numero) { relie = numero; return; }
    relie = numero;
    majPanier({ attributes: { [programme.attribut]: numero } }).then(() => { try { sessionStorage.setItem(CLES.panier, `${numero}|${jetonPanier()}`); } catch (_) {} }, () => { relie = null; });
  };
  const blocPoints = (total) => {
    const c = active(), avant = c ? c.points : 0, gain = Math.max(0, Math.floor((total * programme.pointsParEuro) / 100)), apres = avant + gain;
    const gagnes = programme.paliers.filter((p) => p.points > avant && p.points <= apres), p = prochain(apres), s = programme.scene;
    const base = p ? (programme.paliers.filter((x) => x.points <= apres).at(-1) || { points: 0 }).points : 0, part = p ? (apres - base) / (p.points - base) : 1;
    const phrase = gagnes.length > 1 ? `${gagnes.length} cadeaux débloqués avec cette commande` : gagnes.length ? `Cadeau débloqué : ${esc(minuscule(gagnes[0].libelle))}` : p ? `Encore ${pluriel(p.points - apres, 'point')} : ${esc(minuscule(p.libelle))}` : 'Tous vos cadeaux sont débloqués';
    return `<div class="fid-gain"><div class="fid-gain__paquet" aria-hidden="true">${isoler(`<svg viewBox="0 -4 96 100"><defs>${s.teintes}</defs>${gagnes.length || !p ? s.ouvert : s.prochain}</svg>`)}</div><div><p><b>+${pluriel(gain, 'point')}</b> avec cette commande</p><i style="--part:${Math.max(0.04, part).toFixed(3)}"></i><span>${phrase}</span></div></div>${!c && programme.ouvert ? '<button type="button" class="fid-gain__creer" data-fidelite-ouvrir>Pas encore de carte ? La créer</button>' : ''}`;
  };
  const remplirPaniers = () => {
    if (!programme) return;
    relierPanier();
    const c = active();
    document.querySelectorAll('[data-fid-code]').forEach((bloc) => {
      const total = Number(bloc.dataset.total) || 0, cible = $('[data-fid-panier]', bloc), etat = [total, c && c.numero, c && c.points].join('|');
      if (cible.dataset.etat === etat && cible.firstChild) return;
      cible.dataset.etat = etat;
      const ligne = c ? `<ul class="fid-code__liste" role="list"><li><span><b>${esc(c.numero)}</b> ${pluriel(total(c), 'point')}</span>${c === invite ? `<button type="button" data-fid-changer aria-label="Retirer la carte">${CROIX}</button>` : ''}</li></ul>` : '';
      // Sans relevé des commandes, aucun point n'est promis.
      cible.innerHTML = ligne + (programme.panier && total > 0 && (c || programme.ouvert) ? blocPoints(total) : '');
    });
  };
  const majTout = () => { majBarre(); remplirPaniers(); };

  const memeCode = (a, b) => String(a).toLowerCase() === String(b).toLowerCase();
  const redessiner = async (section, html) => {
    if (!section || !html) return location.reload();
    const { morphSection } = await import('@theme/section-renderer');
    await morphSection(section, html, { mode: section === 'cart-drawer-section' ? 'hydration' : 'full' });
    remplirPaniers();
  };
  const codesPoses = (bloc) => [...bloc.querySelectorAll('[data-fid-promo]')].map((e) => e.dataset.fidPromo);
  const changerCodes = async (bloc, codes, nouveau) => {
    const section = bloc.dataset.section, avant = codesPoses(bloc);
    const r = await majPanier({ discount: codes.join(','), sections: [section] });
    const trouve = nouveau && (r.discount_codes || []).find((d) => memeCode(d.code, nouveau));
    if (nouveau && !(trouve && trouve.applicable)) {
      // Shopify garde aussi les codes refusés : on remet ceux d'avant.
      await majPanier({ discount: avant.join(',') });
      return false;
    }
    await redessiner(section, r.sections && r.sections[section]);
    return true;
  };
  /* Le panier a pu être redessiné entre-temps : on retrouve le champ par son identifiant. */
  const annoncer = (id, texte, erreur) => {
    const c = document.getElementById(id), bloc = c && c.closest('[data-fid-code]');
    if (!bloc) return;
    const info = $('[data-fid-info]', bloc);
    info.textContent = texte;
    info.classList.toggle('is-erreur', !!erreur);
    c.setAttribute('aria-invalid', String(!!erreur));
    if (!erreur) c.value = '';
  };
  const validerCode = async (bloc) => {
    const c = $('[data-fid-numero]', bloc), bouton = $('[data-fid-valider]', bloc), saisie = c.value.trim(), id = c.id;
    if (!saisie) return c.focus();
    if (bouton.disabled) return;
    bouton.disabled = true;
    try {
      const brut = saisie.toUpperCase().replace(/[^0-9A-Z]/g, ''), numeroComplet = /^[I1L]DZ.{8}$/.test(brut);
      let r = null;
      if (numeroComplet || /^[0-9A-Z]{8}$/.test(brut)) {
        r = await appeler('/numero', { numero: saisie }).catch(() => ({ code: 0 }));
        if (r.ok) { await preparer(); adopter(r); return annoncer(id, 'Carte reliée à cette commande.'); }
      }
      if (!numeroComplet && (await changerCodes(bloc, [...codesPoses(bloc).filter((x) => !memeCode(x, saisie)), saisie], saisie))) return annoncer(id, 'Code promo ajouté.');
      const panne = r && (r.code === 0 || r.code === 429 || r.code >= 500);
      annoncer(id, panne ? r.message || 'La carte ne peut pas être vérifiée. Réessayez dans un instant.' : numeroComplet ? 'Carte introuvable. Vérifiez le numéro, sous le QR code.' : 'Ce code n’est pas valable pour ce panier.', true);
    } catch (_) {
      annoncer(id, ERREUR_RESEAU, true);
    } finally {
      bouton.disabled = false;
    }
  };
  document.addEventListener('click', (e) => {
    const bloc = e.target.closest('[data-fid-code]');
    if (!bloc) return;
    const id = $('[data-fid-numero]', bloc).id, retrait = e.target.closest('[data-fid-retirer]');
    if (e.target.closest('[data-fid-valider]')) return void validerCode(bloc);
    if (e.target.closest('[data-fid-changer]')) { oublier(); return annoncer(id, 'Carte retirée.'); }
    if (!retrait) return;
    retrait.disabled = true;
    changerCodes(bloc, codesPoses(bloc).filter((x) => !memeCode(x, retrait.dataset.fidRetirer))).then(() => annoncer(id, 'Code promo retiré.'), () => { retrait.disabled = false; annoncer(id, ERREUR_RESEAU, true); });
  });
  /* « Entrée » validerait la commande au lieu du code. */
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || !(e.target instanceof Element) || !e.target.matches('[data-fid-numero]')) return;
    e.preventDefault();
    validerCode(e.target.closest('[data-fid-code]'));
  }, true);
  /* Le thème redessine le panier à chaque changement : on le remplit à nouveau. */
  let attente = 0;
  const surveiller = () => {
    const zones = [document.getElementById('cart-drawer'), document.querySelector('#MainContent [data-fid-code]')?.closest('.shopify-section')].filter(Boolean);
    const vu = new MutationObserver(() => { attente ||= requestAnimationFrame(() => { attente = 0; if (document.querySelector('[data-fid-code]')) preparer().then((ok) => ok && remplirPaniers()); }); });
    zones.forEach((z) => vu.observe(z, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-total'] }));
    // Article ajouté par un client reconnu : relance possible s'il laisse son panier.
    try { new PerformanceObserver((l) => { if (jeton && l.getEntries().some((x) => /\/cart\/add/.test(x.name))) evenement('panier').catch(() => {}); }).observe({ type: 'resource' }); } catch (_) {}
  };

  /* ---------- Démarrage ---------- */
  const demarrer = async () => {
    if (!(await preparer())) return;
    addEventListener('scroll', surDefilement, { passive: true });
    telephone.addEventListener('change', surDefilement);
    majTout();
    // L'accueil attend la fin de l'animation d'arrivée du site.
    if (document.querySelector('.idz-preloader')) for (const t of [600, 1500, 3000]) setTimeout(surDefilement, t);
  };
  const versCarte = () => { reconnaitre(); if (location.hash === '#carte') ouvrir(); else if (location.hash === '#offre') ouvrir(true); };
  addEventListener('hashchange', () => { if (/^#(carte|offre)=/.test(location.hash)) preparation = null; versCarte(); });
  const lancer = () => {
    surveiller();
    if (telephone.matches || jeton || lire(CLES.numero) || document.querySelector('[data-fid-code]')) demarrer(); else telephone.addEventListener('change', demarrer, { once: true });
    versCarte();
  };
  if ('requestIdleCallback' in window) requestIdleCallback(lancer, { timeout: 1500 }); else setTimeout(lancer, 300);
})();
