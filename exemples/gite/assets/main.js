/* Comportements communs : menu mobile et formulaire de contact. */
(function () {
  var burger = document.querySelector(".burger");
  var nav = document.getElementById("nav");
  if (burger && nav) {
    burger.addEventListener("click", function () {
      var ouvert = nav.classList.toggle("ouvert");
      burger.setAttribute("aria-expanded", ouvert ? "true" : "false");
    });
  }

  /* Envoi d'un formulaire selon la configuration (service de formulaires ou messagerie). */
  window.envoyerFormulaire = function (config, champs, sujet, statut) {
    var envoi = (config && config.envoi) || {};
    if (champs.site_web) { return Promise.resolve(); } /* anti-spam : champ piège rempli */
    if (envoi.mode === "demo") { return Promise.resolve("demo"); } /* site de démonstration : rien n'est envoyé */
    if (envoi.mode === "formulaire" && (envoi.endpoint || envoi.cle)) {
      /* "cle" = clé publique Web3Forms (le message arrive par e-mail chez l'hôte) ; "endpoint" = autre service. */
      champs._subject = sujet;
      if (envoi.cle) { champs.access_key = envoi.cle; champs.subject = sujet; champs.from_name = (config && config.nom) || ""; }
      return fetch(envoi.endpoint || "https://api.web3forms.com/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json", "Accept": "application/json" },
        body: JSON.stringify(champs)
      }).then(function (r) {
        if (!r.ok) { throw new Error("envoi"); }
        return r.json().catch(function () { return {}; });
      }).then(function (j) { if (j && j.success === false) { throw new Error("envoi"); } });
    }
    /* Solution de repli : ouvre la messagerie du voyageur. */
    var corps = Object.keys(champs).filter(function (k) { return k !== "consent" && k !== "site_web"; })
      .map(function (k) { return k + " : " + champs[k]; }).join("\n");
    window.location.href = "mailto:" + encodeURIComponent(config.email || "") +
      "?subject=" + encodeURIComponent(sujet) + "&body=" + encodeURIComponent(corps);
    return Promise.resolve();
  };

  window.validerFormulaire = function (form, statut) {
    var ok = true;
    form.querySelectorAll("[required]").forEach(function (c) {
      var vide = c.type === "checkbox" ? !c.checked : !c.value.trim();
      if (vide || (c.type === "email" && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(c.value))) { ok = false; }
    });
    if (!ok) {
      statut.className = "statut ko";
      statut.textContent = "Merci de remplir les champs obligatoires (et d'accepter le traitement de vos données).";
    }
    return ok;
  };

  var form = document.getElementById("form-contact");
  var cfgEl = document.getElementById("config-contact");
  if (form && cfgEl) {
    var config = JSON.parse(cfgEl.textContent);
    var statut = form.querySelector(".statut");
    form.addEventListener("submit", function (ev) {
      ev.preventDefault();
      if (!window.validerFormulaire(form, statut)) { return; }
      var champs = {};
      new FormData(form).forEach(function (v, k) { champs[k] = v; });
      statut.className = "statut"; statut.textContent = "Envoi en cours…";
      window.envoyerFormulaire(config, champs, "Message depuis le site – " + config.nom, statut)
        .then(function (r) {
          statut.className = "statut ok";
          statut.textContent = r === "demo"
            ? "Démonstration : rien n'a été envoyé (établissement fictif). Sur un vrai site, le message arrive directement par e-mail chez l'hôte."
            : "Merci, votre message est envoyé. Nous vous répondons rapidement.";
          form.reset();
        })
        .catch(function () { statut.className = "statut ko"; statut.textContent = "L'envoi a échoué. Merci de nous écrire directement par e-mail."; });
    });
  }
})();
