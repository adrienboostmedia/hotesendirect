/* Module de réservation : identique pour tous les clients.
   Seules les données changent (tarifs par saison, disponibilités, textes), via config-reservation.
   Modèle de nuits : un séjour du 10 au 13 occupe les nuits du 10, 11 et 12.
   Une arrivée le jour du départ d'un autre voyageur reste donc possible. */
(function () {
  "use strict";
  const cfg = JSON.parse(document.getElementById("config-reservation").textContent);
  const MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
  const JOURS = ["lun", "mar", "mer", "jeu", "ven", "sam", "dim"];
  const eur = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR", minimumFractionDigits: 0, maximumFractionDigits: 2 });

  const $ = (id) => document.getElementById(id);
  const elHeb = $("resa-heb"), elCal = $("resa-calendrier"), elDates = $("resa-dates"), elPrix = $("resa-prix"),
        elErr = $("resa-erreur"), elForm = $("resa-form"), elAd = $("resa-adultes"), elEn = $("resa-enfants"),
        btnPrev = $("resa-prev"), btnNext = $("resa-next");

  /* ── Dates (chaînes AAAA-MM-JJ, calculs en UTC pour éviter les décalages d'heure) ── */
  const iso = (d) => d.toISOString().slice(0, 10);
  const parse = (s) => { const p = s.split("-"); return new Date(Date.UTC(+p[0], +p[1] - 1, +p[2])); };
  const plus = (s, n) => { const d = parse(s); d.setUTCDate(d.getUTCDate() + n); return iso(d); };
  const ecart = (a, b) => Math.round((parse(b) - parse(a)) / 864e5);
  const n0 = new Date();
  const aujourdhui = iso(new Date(Date.UTC(n0.getFullYear(), n0.getMonth(), n0.getDate())));
  const joli = (s) => { const d = parse(s); return d.getUTCDate() + " " + MOIS[d.getUTCMonth()] + " " + d.getUTCFullYear(); };

  /* ── Saisons : la dernière période qui contient la nuit l'emporte ── */
  function dansPeriode(s, p) {
    if (p.du.length === 5) { /* MM-JJ : revient chaque année, peut enjamber le 1er janvier */
      const md = s.slice(5);
      return p.du <= p.au ? (md >= p.du && md <= p.au) : (md >= p.du || md <= p.au);
    }
    return s >= p.du && s <= p.au;
  }
  function saisonDe(s) {
    let id = cfg.saison_par_defaut;
    cfg.saisons.forEach((sa) => sa.periodes.forEach((p) => { if (dansPeriode(s, p)) { id = sa.id; } }));
    return id;
  }
  const saison = (id) => cfg.saisons.find((x) => x.id === id);

  /* ── Disponibilités ── */
  const bloquees = {};
  cfg.hebergements.forEach((h) => { bloquees[h.id] = new Set(); });
  cfg.indisponibilites.forEach((x) => {
    if (!bloquees[x.hebergement]) { return; }
    for (let d = x.du; d <= x.au; d = plus(d, 1)) { bloquees[x.hebergement].add(d); }
  });

  /* ── État ── */
  let heb = cfg.hebergements[0], arr = null, dep = null;
  const debut = new Date(Date.UTC(n0.getFullYear(), n0.getMonth(), 1));
  let vue = { y: debut.getUTCFullYear(), m: debut.getUTCMonth() };
  const moisCourant = { y: vue.y, m: vue.m };

  const param = new URLSearchParams(location.search).get("h");
  const initial = cfg.hebergements.find((h) => h.id === param);
  if (initial) { heb = initial; }
  elHeb.value = heb.id;

  const nuitLibre = (s) => s >= aujourdhui && !bloquees[heb.id].has(s);
  function departValide(a, d) {
    if (d <= a) { return false; }
    for (let s = a; s < d; s = plus(s, 1)) { if (!nuitLibre(s)) { return false; } }
    return true;
  }

  /* ── Calendrier ── */
  function moisHtml(y, m) {
    const premier = new Date(Date.UTC(y, m, 1));
    const decalage = (premier.getUTCDay() + 6) % 7;
    const nb = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
    let h = '<div class="mois"><h3>' + MOIS[m] + " " + y + '</h3><div class="jours" role="group" aria-label="' + MOIS[m] + " " + y + '">';
    JOURS.forEach((j) => { h += '<span class="entete-j" aria-hidden="true">' + j + "</span>"; });
    for (let i = 0; i < decalage; i++) { h += '<span class="jour vide"></span>'; }
    for (let j = 1; j <= nb; j++) {
      const s = iso(new Date(Date.UTC(y, m, j)));
      const occupe = bloquees[heb.id].has(s);
      let actif;
      if (arr && !dep) { actif = (s === arr) || nuitLibre(s) || departValide(arr, s); }
      else { actif = nuitLibre(s); }
      let cls = "jour";
      if (occupe) { cls += " occupe"; }
      if (arr && (s === arr || (dep && s === dep))) { cls += " borne"; }
      else if (arr && dep && s > arr && s < dep) { cls += " choix"; }
      const etat = s < aujourdhui ? "passé" : (occupe ? "indisponible" : "disponible");
      h += '<button type="button" class="' + cls + '" data-d="' + s + '"' + (actif ? "" : " disabled") +
           ' aria-label="' + j + " " + MOIS[m] + " " + y + ", " + etat + '">' + j + "</button>";
    }
    return h + "</div></div>";
  }
  function dessinerCalendrier() {
    const suivant = vue.m === 11 ? { y: vue.y + 1, m: 0 } : { y: vue.y, m: vue.m + 1 };
    elCal.innerHTML = '<div class="mois-grille">' + moisHtml(vue.y, vue.m) + moisHtml(suivant.y, suivant.m) + "</div>";
    btnPrev.disabled = vue.y === moisCourant.y && vue.m === moisCourant.m;
  }
  elCal.addEventListener("click", (ev) => {
    const b = ev.target.closest("button[data-d]");
    if (!b || b.disabled) { return; }
    const s = b.dataset.d;
    if (arr && !dep && s === arr) { arr = null; }
    else if (arr && !dep && s > arr && departValide(arr, s)) { dep = s; }
    else { arr = s; dep = null; }
    tout();
  });
  btnPrev.addEventListener("click", () => { vue = vue.m === 0 ? { y: vue.y - 1, m: 11 } : { y: vue.y, m: vue.m - 1 }; dessinerCalendrier(); });
  btnNext.addEventListener("click", () => { vue = vue.m === 11 ? { y: vue.y + 1, m: 0 } : { y: vue.y, m: vue.m + 1 }; dessinerCalendrier(); });

  /* ── Prix ── */
  function calculer() {
    const nuits = ecart(arr, dep);
    const ad = Math.max(1, parseInt(elAd.value, 10) || 1), en = Math.max(0, parseInt(elEn.value, 10) || 0);
    const voy = ad + en;
    const groupes = {};
    for (let s = arr; s < dep; s = plus(s, 1)) {
      const id = saisonDe(s), prix = heb.tarifs[id];
      if (prix === undefined) { return { erreur: "Tarif non disponible pour cette période, merci de nous contacter." }; }
      const cle = id + "|" + prix;
      groupes[cle] = groupes[cle] || { id: id, prix: prix, n: 0 };
      groupes[cle].n++;
    }
    const lignes = Object.keys(groupes).map((k) => groupes[k]);
    let base = lignes.reduce((t, g) => t + g.prix * g.n, 0);
    const suppl = Math.max(0, voy - heb.voyageurs_inclus) * heb.supplement_voyageur_nuit * nuits;
    base += suppl;
    let remise = 0, remisePct = 0;
    cfg.remises.forEach((r) => { if (nuits >= r.nuits_min && r.pourcent > remisePct) { remisePct = r.pourcent; } });
    remise = Math.round(base * remisePct) / 100;
    const taxe = Math.round(cfg.taxe_adulte_nuit * ad * nuits * 100) / 100;
    const total = base - remise + heb.menage + taxe;
    return { nuits: nuits, ad: ad, en: en, voy: voy, lignes: lignes, suppl: suppl, remise: remise, remisePct: remisePct,
             menage: heb.menage, taxe: taxe, total: total, acompte: Math.round(total * cfg.acompte_pourcent) / 100 };
  }

  function recapitulatif() {
    elErr.textContent = "";
    elPrix.innerHTML = "";
    elForm.hidden = true;
    if (!arr) { elDates.textContent = "Sélectionnez votre date d'arrivée."; return; }
    if (!dep) { elDates.textContent = "Arrivée le " + joli(arr) + ". Sélectionnez maintenant votre date de départ."; return; }
    elDates.textContent = "Du " + joli(arr) + " au " + joli(dep) + " (" + ecart(arr, dep) + " nuit" + (ecart(arr, dep) > 1 ? "s" : "") + ")";
    const p = calculer();
    if (p.erreur) { elErr.textContent = p.erreur; return; }
    const mini = saison(saisonDe(arr)).nuits_min;
    if (p.nuits < mini) { elErr.textContent = "Séjour minimum de " + mini + " nuits pour cette période."; return; }
    if (p.voy > heb.capacite) { elErr.textContent = "Cet hébergement accueille " + heb.capacite + " voyageur" + (heb.capacite > 1 ? "s" : "") + " au maximum."; return; }
    let h = "";
    p.lignes.forEach((g) => { h += ligne(g.n + " nuit" + (g.n > 1 ? "s" : "") + " × " + eur.format(g.prix) + " (" + saison(g.id).nom.toLowerCase() + ")", g.prix * g.n); });
    if (p.suppl) { h += ligne("Voyageurs supplémentaires", p.suppl); }
    if (p.remise) { h += ligne("Remise séjour long (" + p.remisePct + " %)", -p.remise); }
    if (p.menage) { h += ligne("Frais de ménage", p.menage); }
    if (p.taxe) { h += ligne("Taxe de séjour", p.taxe); }
    h += '<div class="ligne-prix total"><span>Total estimé</span><span>' + eur.format(p.total) + "</span></div>";
    if (cfg.acompte_pourcent) { h += '<p class="note">Acompte à la confirmation : ' + eur.format(p.acompte) + " (" + cfg.acompte_pourcent + " %).</p>"; }
    h += '<p class="note">Estimation indicative. Votre réservation est définitive après confirmation par ' + esc(cfg.etablissement) + ".</p>";
    elPrix.innerHTML = h;
    elForm.hidden = false;
  }
  const ligne = (t, v) => '<div class="ligne-prix"><span>' + t + "</span><span>" + eur.format(v) + "</span></div>";
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  function tout() { dessinerCalendrier(); recapitulatif(); }

  elHeb.addEventListener("change", () => { heb = cfg.hebergements.find((h) => h.id === elHeb.value); arr = dep = null; tout(); });
  elAd.addEventListener("input", recapitulatif);
  elEn.addEventListener("input", recapitulatif);

  /* ── Envoi de la demande ── */
  const statut = elForm.querySelector(".statut");
  elForm.addEventListener("submit", (ev) => {
    ev.preventDefault();
    if (!arr || !dep || !window.validerFormulaire(elForm, statut)) { return; }
    const p = calculer();
    const champs = {};
    new FormData(elForm).forEach((v, k) => { champs[k] = v; });
    champs.hebergement = heb.nom;
    champs.arrivee = arr; champs.depart = dep; champs.nuits = p.nuits;
    champs.adultes = p.ad; champs.enfants = p.en;
    champs.total_estime = eur.format(p.total);
    champs.resume = heb.nom + " : du " + joli(arr) + " au " + joli(dep) + ", " + p.nuits + " nuit(s), " + p.ad + " adulte(s), " + p.en + " enfant(s), estimation " + eur.format(p.total);
    statut.className = "statut"; statut.textContent = "Envoi en cours…";
    window.envoyerFormulaire(cfg, champs, "Demande de réservation – " + heb.nom + " – " + joli(arr), statut)
      .then((r) => {
        statut.className = "statut ok";
        statut.textContent = r === "demo"
          ? "Démonstration : rien n'a été envoyé (établissement fictif). Sur un vrai site, la demande arrive directement par e-mail chez l'hôte, qui la confirme."
          : "Merci, votre demande est envoyée. Nous vous répondons rapidement pour la confirmer.";
        elForm.reset();
      })
      .catch(() => { statut.className = "statut ko"; statut.textContent = "L'envoi a échoué. Merci de nous écrire directement par e-mail."; });
  });

  tout();
})();
