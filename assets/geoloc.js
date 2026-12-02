/**
 * Position GPS de chaque cas notifié (alerte, décès) — module partagé par les formulaires du relais communautaire.
 *
 * Le relais prend sa position avec le GPS de son téléphone (le GPS fonctionne SANS réseau). La position est cherchée
 * automatiquement à l'ouverture du formulaire, puis le relais peut l'actualiser. Pour une bonne précision on laisse le
 * GPS affiner la position quelques secondes (jusqu'à ±25 m, au plus 20 s) et on garde la meilleure mesure.
 *
 * La position est OBLIGATOIRE pour envoyer la notification. Seule exception : si le téléphone ne peut vraiment pas la
 * donner (localisation refusée, GPS éteint, pas de signal), le relais peut cocher « Je ne peux pas obtenir ma
 * position » : la notification part quand même (une alerte retardée serait pire qu'un point manquant sur la carte) et
 * elle est signalée « sans position » côté serveur (colonne GPSSource = Indisponible).
 *
 * Utilisation :  const gps = Geoloc.attacher(form);  puis, à l'envoi :
 *   const pos = await gps.assurerPosition();  const erreur = gps.verifier();  Object.assign(payload, gps.champs());
 */
(function (global) {
  'use strict';
  var PRECISION_CIBLE_M = 25, DELAI_MS = 20000, AGE_MAX_MS = 10 * 60 * 1000, PRECISION_FAIBLE_M = 100;

  function esc(t) { return String(t == null ? '' : t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  function messageErreur(code) {
    if (code === 'refuse') return 'Localisation refusée : autorisez la localisation pour ce site dans les réglages du navigateur, puis appuyez sur « Prendre ma position ».';
    if (code === 'delai') return 'Position introuvable pour le moment : placez-vous à l\'air libre, activez le GPS du téléphone puis réessayez.';
    if (global.isSecureContext === false) return 'La localisation n\'est possible que sur une page sécurisée (https).';
    return 'La géolocalisation n\'est pas disponible sur cet appareil.';
  }

  // Cherche la position : garde la meilleure mesure obtenue en 20 s au plus (arrêt dès ±25 m).
  // Résout { lat, lon, precision (m), date (ISO) } ; rejette { code: 'refuse' | 'delai' | 'indisponible', message }.
  function prendre(opts) {
    opts = opts || {};
    return new Promise(function (resolve, reject) {
      if (!global.navigator || !navigator.geolocation) return reject({ code: 'indisponible', message: messageErreur('indisponible') });
      var meilleure = null, fini = false, id = null, minuteur = null;
      function terminer(erreur) {
        if (fini) return; fini = true;
        try { if (id !== null) navigator.geolocation.clearWatch(id); } catch (e) { /* ignoré */ }
        clearTimeout(minuteur);
        if (meilleure) resolve(meilleure); else reject(erreur || { code: 'delai', message: messageErreur('delai') });
      }
      try {
        id = navigator.geolocation.watchPosition(function (p) {
          var c = p.coords;
          if (!isFinite(c.latitude) || !isFinite(c.longitude)) return;
          var pos = { lat: c.latitude, lon: c.longitude, precision: Math.round(c.accuracy || 0), date: new Date().toISOString() };
          if (!meilleure || pos.precision <= meilleure.precision) meilleure = pos;
          if (opts.surProgres) opts.surProgres(meilleure);
          if (meilleure.precision <= PRECISION_CIBLE_M) terminer();
        }, function (e) {
          var code = e && e.code === 1 ? 'refuse' : (e && e.code === 3 ? 'delai' : 'indisponible');
          if (code === 'refuse' || !meilleure) terminer({ code: code, message: messageErreur(code) }); else terminer();
        }, { enableHighAccuracy: true, maximumAge: 0, timeout: DELAI_MS });
      } catch (e) { return reject({ code: 'indisponible', message: messageErreur('indisponible') }); }
      minuteur = setTimeout(function () { terminer({ code: 'delai', message: messageErreur('delai') }); }, DELAI_MS + 500);
    });
  }

  // Bloc HTML à insérer dans le formulaire (avant le bouton d'envoi).
  function bloc() {
    return '<fieldset class="geo-notif">' +
      '<legend>📍 Position GPS du cas (obligatoire)</legend>' +
      '<div class="geo-ligne"><span class="geo-etat" data-geo-etat role="status" aria-live="polite">Position non prise.</span>' +
      '<button type="button" class="btn-secondary btn-mini" data-geo-btn>📍 Prendre ma position</button></div>' +
      '<div class="petit">Placez-vous à l\'endroit du cas (ou de votre village). Le GPS du téléphone fonctionne sans réseau ; cette position servira à placer le cas sur la carte de vos superviseurs.</div>' +
      '<label class="geo-indispo" data-geo-indispo-zone hidden><input type="checkbox" data-geo-indispo> Je ne peux pas obtenir ma position (la notification partira sans coordonnées, elle sera signalée « sans position »).</label>' +
      '</fieldset>';
  }

  function attacher(form) {
    var etat = { pos: null, indispo: false, enCours: null, erreur: '', aEchoue: false };
    function q(s) { return form.querySelector(s); }

    function afficher() {
      var span = q('[data-geo-etat]'), btn = q('[data-geo-btn]'), zone = q('[data-geo-indispo-zone]'), cb = q('[data-geo-indispo]');
      if (!span) return;
      span.className = 'geo-etat';
      if (etat.enCours) {
        span.textContent = etat.pos ? 'Affinage de la position… (±' + etat.pos.precision + ' m)' : 'Recherche de la position…';
        btn.disabled = true;
      } else if (etat.pos) {
        var faible = etat.pos.precision > PRECISION_FAIBLE_M;
        span.classList.add(faible ? 'avert' : 'ok');
        span.textContent = '✔ Position enregistrée : ' + etat.pos.lat.toFixed(6) + ', ' + etat.pos.lon.toFixed(6) + ' (±' + etat.pos.precision + ' m)' + (faible ? ' — précision faible, sortez à l\'air libre et actualisez' : '');
        btn.disabled = false; btn.textContent = '📍 Actualiser ma position';
      } else if (etat.erreur) {
        span.classList.add('err'); span.textContent = etat.erreur; btn.disabled = false; btn.textContent = '📍 Prendre ma position';
      } else {
        span.textContent = 'Position non prise.'; btn.disabled = false; btn.textContent = '📍 Prendre ma position';
      }
      // L'échappatoire n'apparaît qu'après un échec réel de la localisation, et reste là tant qu'aucune position n'est obtenue
      // (même pendant une nouvelle tentative : elle ne doit pas disparaître sous le doigt du relais).
      if (zone) zone.hidden = !(etat.aEchoue && !etat.pos);
      if (cb) { cb.checked = !!etat.indispo && !etat.pos; cb.disabled = !!etat.pos; }
    }

    // Lance (ou rejoint) une recherche de position. Résout la position, ou null en cas d'échec.
    function capturer(silencieux) {
      if (etat.enCours) return etat.enCours;
      etat.erreur = '';
      var garde = etat.pos;
      etat.enCours = prendre({ surProgres: function (p) { etat.pos = p; afficher(); } }).then(function (p) {
        etat.pos = p; etat.indispo = false; etat.erreur = ''; etat.aEchoue = false; return p;
      }, function (e) {
        etat.pos = garde; // en cas d'échec d'une actualisation, la position précédente reste valable
        if (!garde) { etat.erreur = e && e.message ? e.message : messageErreur('indisponible'); etat.aEchoue = true; }
        else if (!silencieux && global.toast) global.toast('Actualisation impossible : la position précédente est conservée.', true);
        return garde || null;
      }).then(function (r) { etat.enCours = null; afficher(); return r; });
      afficher();
      return etat.enCours;
    }

    var btn = q('[data-geo-btn]'), cb = q('[data-geo-indispo]');
    if (btn) btn.addEventListener('click', function () { capturer(false); });
    if (cb) cb.addEventListener('change', function () { etat.indispo = cb.checked; });

    // Recherche automatique quand le formulaire s'affiche (onglet ouvert) ou qu'on commence à le remplir.
    // Après un échec, on ne relance pas tout seul à chaque clic (la demande d'autorisation reviendrait sans cesse) :
    // c'est le bouton « Prendre ma position » qui permet de réessayer.
    function auto() { if (!etat.enCours && !etat.aEchoue && (!etat.pos || Date.now() - new Date(etat.pos.date).getTime() > AGE_MAX_MS)) capturer(true); }
    if ('IntersectionObserver' in global) {
      new IntersectionObserver(function (entrees) { if (entrees.some(function (e) { return e.isIntersecting; })) auto(); }, { threshold: 0.01 }).observe(form);
    }
    form.addEventListener('focusin', auto);
    afficher();

    return {
      position: function () { return etat.pos; },
      capturer: capturer,
      // À l'envoi : garantit une position récente si possible (relance si absente ou vieille de plus de 10 minutes).
      assurerPosition: function () {
        var vieille = etat.pos && Date.now() - new Date(etat.pos.date).getTime() > AGE_MAX_MS;
        if (etat.pos && !vieille && !etat.enCours) return Promise.resolve(etat.pos);
        return capturer(true);
      },
      // Message d'erreur à afficher si l'envoi ne peut pas partir, sinon ''.
      verifier: function () {
        if (etat.pos || etat.indispo) return '';
        if (etat.enCours) return 'La position GPS est en cours de recherche : patientez quelques secondes.';
        return etat.erreur ? 'Position GPS obligatoire. ' + etat.erreur + ' Si votre téléphone ne peut vraiment pas la donner, cochez « Je ne peux pas obtenir ma position ».' : 'Prenez votre position GPS avant d\'envoyer la notification.';
      },
      // Champs à joindre à la notification.
      champs: function () {
        var p = etat.pos;
        return { gpsLat: p ? p.lat : '', gpsLon: p ? p.lon : '', gpsPrecision: p ? p.precision : '', gpsDate: p ? p.date : '', gpsIndisponible: !p && !!etat.indispo };
      },
      // Après un envoi réussi : la position appartenait à ce cas, la suivante sera reprise.
      reinitialiser: function () { etat.pos = null; etat.indispo = false; etat.erreur = ''; etat.aEchoue = false; afficher(); }
    };
  }

  global.Geoloc = { prendre: prendre, bloc: bloc, attacher: attacher, esc: esc };
})(window);
