/**
 * Carte des cas notifiés — tableau de bord des niveaux au-dessus du relais (ASCQ, PF CNLS-TP, RCSE, Département, National).
 *
 * Un point par alerte ou décès, placé à la position GPS prise par le relais au moment de la notification. Chaque type
 * d'événement (rougeole, choléra… décès maternel…) a sa propre FORME et sa propre COULEUR ; la légende (cliquable)
 * permet de masquer / réafficher un type. Point plein = cas validé (alerte validée / décès confirmé par l'ASCQ) ;
 * point creux = cas encore à traiter par l'ASCQ (visible seulement de l'ASCQ, les niveaux supérieurs ne voient que
 * du validé, comme partout ailleurs dans l'application).
 *
 * Le périmètre et les règles de validation sont appliqués par le serveur (action getCarteCas). Aucun nom de patient
 * n'est transmis. La bibliothèque Leaflet est embarquée (assets/vendor/leaflet) et chargée à la demande ; le fond de
 * carte (OpenStreetMap) demande une connexion, les points s'affichent même sans lui.
 *
 * renderCarteCas(idConteneur)
 */
(function (global) {
  'use strict';

  // Forme + couleur de chaque type. Même famille = même forme (cercle : maladies à potentiel épidémique ; carré : fièvres
  // hémorragiques et charbon ; triangle : rage et morsures ; losange : animaux ; croix : décès).
  var STYLES = {
    A01: ['cercle', '#d62728'], A02: ['cercle', '#1f77b4'], A03: ['cercle', '#7b3fb5'], A04: ['cercle', '#ff7f0e'], A07: ['cercle', '#c9a100'],
    A08: ['cercle', '#17becf'], A10: ['cercle', '#8c564b'], A13: ['cercle', '#6b7280'], A14: ['cercle', '#e377c2'],
    A05: ['carre', '#d62728'], A06: ['carre', '#7f1d1d'], A09: ['carre', '#374151'],
    A11: ['hexagone', '#2ca02c'],
    A12: ['triangle', '#d62728'], A15: ['triangle', '#ff7f0e'], A16: ['triangle', '#2ca02c'], A17: ['triangle', '#8c564b'],
    A18: ['losange', '#7b3fb5'], A19: ['losange', '#111827'],
    A20: ['etoile', '#f59e0b'],
    D1: ['croix', '#e377c2'], D2: ['croix', '#7b3fb5'], D3: ['croix', '#ff7f0e'], D4: ['croix', '#1f77b4'], D5: ['croix', '#111827']
  };
  var LIBELLES = {
    A01: 'Rougeole', A02: 'Choléra', A03: 'Méningite', A04: 'PFA', A05: 'FHV Lassa', A06: 'FHV Ebola', A07: 'Fièvre jaune', A08: 'Dengue', A09: 'Anthrax',
    A10: 'Shigellose', A11: 'Grippes aviaires', A12: 'Rage', A13: 'COVID-19', A14: 'Mpox', A15: 'Morsure de chien', A16: 'Morsure de serpent',
    A17: 'Morsure d\'autres animaux', A18: 'Animaux malades', A19: 'Animaux morts', A20: 'Autre événement inhabituel',
    D1: 'Décès maternel', D2: 'Décès de bébé (0-28 jours)', D3: 'Décès d\'enfant 1 mois à 1 an', D4: 'Décès d\'enfant 1 à 5 ans', D5: 'Décès de personne de plus de 5 ans'
  };
  var ORDRE = Object.keys(STYLES);
  var PERIODES = [['tout', 'Toute la période'], ['7', '7 derniers jours'], ['30', '30 derniers jours'], ['90', '90 derniers jours'], ['annee', 'Cette année']];
  var BENIN = { lat: 9.3, lon: 2.35, zoom: 6 };

  function esc(t) { return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', '\'': '&#39;' }[c]; }); }
  function style(cle) { return STYLES[cle] || STYLES.A20; }

  // ---------------------------------------------------------------- Symboles (SVG)
  function etoile() {
    var pts = [], i, a, r;
    for (i = 0; i < 10; i++) { a = -Math.PI / 2 + i * Math.PI / 5; r = i % 2 ? 4.6 : 10.4; pts.push((12 + r * Math.cos(a)).toFixed(2) + ',' + (12.6 + r * Math.sin(a)).toFixed(2)); }
    return pts.join(' ');
  }
  var FORMES = {
    cercle: '<circle cx="12" cy="12" r="8"/>',
    carre: '<rect x="4.5" y="4.5" width="15" height="15" rx="1.5"/>',
    triangle: '<polygon points="12,3 21.5,20.5 2.5,20.5"/>',
    losange: '<polygon points="12,2 22,12 12,22 2,12"/>',
    hexagone: '<polygon points="12,2.5 20.7,7.25 20.7,16.75 12,21.5 3.3,16.75 3.3,7.25"/>',
    croix: '<polygon points="9,3 15,3 15,9 21,9 21,15 15,15 15,21 9,21 9,15 3,15 3,9 9,9"/>',
    etoile: '<polygon points="' + etoile() + '"/>'
  };
  // plein = cas validé (rempli) ; sinon creux (cas encore à traiter).
  function svg(cle, taille, plein) {
    var s = style(cle), f = FORMES[s[0]];
    var attrs = plein ? 'fill="' + s[1] + '" stroke="#ffffff" stroke-width="1.8"' : 'fill="#ffffff" stroke="' + s[1] + '" stroke-width="3"';
    return '<svg xmlns="http://www.w3.org/2000/svg" width="' + taille + '" height="' + taille + '" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><g ' + attrs + ' stroke-linejoin="round">' + f + '</g></svg>';
  }

  // ---------------------------------------------------------------- Chargement de Leaflet (à la demande)
  var chargement = null;
  function chargerLeaflet() {
    if (global.L && global.L.map) return Promise.resolve();
    if (chargement) return chargement;
    chargement = new Promise(function (ok, ko) {
      var css = document.createElement('link'); css.rel = 'stylesheet'; css.href = 'assets/vendor/leaflet/leaflet.css'; document.head.appendChild(css);
      var s = document.createElement('script'); s.src = 'assets/vendor/leaflet/leaflet.js';
      s.onload = function () { ok(); }; s.onerror = function () { chargement = null; ko(new Error('La bibliothèque de carte n\'a pas pu être chargée (ouvrez la page une fois avec une connexion).')); };
      document.head.appendChild(s);
    });
    return chargement;
  }

  // ---------------------------------------------------------------- Utilitaires
  function dateFr(iso) { var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || '')); return m ? m[3] + '/' + m[2] + '/' + m[1] : '—'; }
  function dateIso(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function debutPeriode(p) {
    if (p === 'tout') return '';
    var d = new Date();
    if (p === 'annee') return d.getFullYear() + '-01-01';
    d.setDate(d.getDate() - Number(p)); return dateIso(d);
  }
  // Deux cas exactement à la même position : on écarte légèrement l'affichage (≈ 7 m) pour qu'aucun ne cache l'autre.
  function ecarter(points) {
    var vus = {};
    return points.map(function (p) {
      var k = p.lat.toFixed(5) + ',' + p.lon.toFixed(5), n = vus[k] || 0; vus[k] = n + 1;
      if (!n) return { p: p, lat: p.lat, lon: p.lon };
      var a = n * 2.4, r = 0.00005 * (1 + Math.floor(n / 6));
      return { p: p, lat: p.lat + r * Math.sin(a), lon: p.lon + r * Math.cos(a) / Math.max(0.2, Math.cos(p.lat * Math.PI / 180)) };
    });
  }
  function popup(p) {
    var lieu = [p.village && ('Village : ' + esc(p.village)), p.arrondissement && ('Arrondissement : ' + esc(p.arrondissement)), p.commune && ('Commune : ' + esc(p.commune))].filter(Boolean).join('<br>');
    var nb = p.kind === 'DECES' ? '' : 'Personnes touchées : ' + p.touches + ' · décédées : ' + p.morts + (p.animaux ? ' · animaux : ' + p.animaux : '') + '<br>';
    var osm = 'https://www.openstreetmap.org/?mlat=' + p.lat + '&mlon=' + p.lon + '#map=17/' + p.lat + '/' + p.lon;
    return '<div class="carte-popup"><strong>' + esc(p.label) + '</strong>' + (p.detail ? ' <span>(' + esc(p.detail) + ')</span>' : '') + '<br>' +
      '<span class="carte-statut ' + (p.valide ? 'ok' : 'att') + '">' + esc(p.statut) + '</span><br>' +
      'Notifié le ' + dateFr(p.date) + (p.semaine ? ' · semaine ' + esc(p.semaine) + (p.annee ? ' / ' + esc(p.annee) : '') : '') + '<br>' + lieu + '<br>' + nb +
      '<span class="carte-coord">Position : ' + p.lat.toFixed(5) + ', ' + p.lon.toFixed(5) + (p.precision !== '' ? ' (±' + esc(p.precision) + ' m)' : '') + '</span><br>' +
      '<a href="' + osm + '" target="_blank" rel="noopener">Ouvrir dans OpenStreetMap</a></div>';
  }

  // ---------------------------------------------------------------- Composant
  async function renderCarteCas(idConteneur) {
    var cont = document.getElementById(idConteneur);
    if (!cont) return;
    cont.innerHTML = '<div class="petit">Chargement de la carte…</div>';
    var donnees;
    try {
      var reponses = await Promise.all([Api.call('getCarteCas', {}), chargerLeaflet()]);
      donnees = reponses[0];
    } catch (e) { cont.innerHTML = '<div class="empty-state">Carte indisponible : ' + esc(e.message || 'erreur de chargement') + '</div>'; return; }

    var etat = { points: donnees.points || [], masques: {}, periode: 'tout', statut: 'tous', carte: null, couche: null, tuilesEnErreur: false };
    var mix = etat.points.some(function (p) { return p.valide; }) && etat.points.some(function (p) { return !p.valide; });
    var cle = function (s) { return idConteneur + s; };

    cont.innerHTML =
      '<div class="carte-barre">' +
        '<label>Période <select data-c="periode">' + PERIODES.map(function (x) { return '<option value="' + x[0] + '">' + x[1] + '</option>'; }).join('') + '</select></label>' +
        (mix ? '<label>Cas <select data-c="statut"><option value="tous">Tous les cas</option><option value="valide">Validés par l\'ASCQ</option><option value="traiter">Encore à traiter</option></select></label>' : '') +
        '<button type="button" class="btn-secondary btn-mini" data-c="actualiser">↻ Actualiser</button>' +
      '</div>' +
      '<div class="carte-resume petit" role="status" aria-live="polite"></div>' +
      '<div class="carte-map" id="' + cle('Map') + '" role="region" aria-label="Carte des cas notifiés"></div>' +
      '<div class="carte-note petit" hidden></div>' +
      '<div class="carte-legende" data-c="legende" aria-label="Légende : cliquez un type pour le masquer ou l\'afficher"></div>' +
      '<details class="carte-cle"><summary>Toutes les formes et couleurs</summary><div class="carte-cle-liste">' +
        ORDRE.map(function (k) { return '<span class="carte-cle-item">' + svg(k, 18, true) + esc(LIBELLES[k]) + '</span>'; }).join('') +
        '<p class="petit">Point plein : cas validé par l\'ASCQ. Point creux : cas encore à investiguer ou à confirmer.</p></div></details>';

    var q = function (s) { return cont.querySelector('[data-c="' + s + '"]'); };

    // Fond de carte + calque des points
    var carte = etat.carte = L.map(cle('Map'), { zoomControl: true, attributionControl: true, worldCopyJump: false }).setView([BENIN.lat, BENIN.lon], BENIN.zoom);
    var tuiles = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>' }).addTo(carte);
    tuiles.on('tileerror', function () {
      if (etat.tuilesEnErreur) return; etat.tuilesEnErreur = true;
      var n = cont.querySelector('.carte-note'); n.hidden = false; n.textContent = 'Fond de carte indisponible (pas de connexion) : les points restent affichés à leur position.';
    });
    tuiles.on('tileload', function () { if (etat.tuilesEnErreur) { etat.tuilesEnErreur = false; cont.querySelector('.carte-note').hidden = true; } });
    etat.couche = L.layerGroup().addTo(carte);
    if (global.ResizeObserver) new ResizeObserver(function () { carte.invalidateSize(); }).observe(cont.querySelector('.carte-map'));

    function filtres() {
      var depuis = debutPeriode(etat.periode);
      return etat.points.filter(function (p) {
        if (depuis && String(p.date || '') < depuis) return false;
        if (etat.statut === 'valide' && !p.valide) return false;
        if (etat.statut === 'traiter' && p.valide) return false;
        return true;
      });
    }

    function dessiner(recadrer) {
      var base = filtres(), visibles = base.filter(function (p) { return !etat.masques[p.cle]; });
      // Légende : seulement les types présents, avec leur nombre ; cliquable pour masquer / afficher.
      var parCle = {}; base.forEach(function (p) { parCle[p.cle] = (parCle[p.cle] || 0) + 1; });
      var cles = ORDRE.filter(function (k) { return parCle[k]; }).concat(Object.keys(parCle).filter(function (k) { return ORDRE.indexOf(k) === -1; }));
      var leg = q('legende');
      leg.innerHTML = cles.length ? cles.map(function (k) {
        var libelle = LIBELLES[k] || (base.find(function (p) { return p.cle === k; }) || {}).label || k, off = !!etat.masques[k];
        return '<button type="button" class="carte-leg' + (off ? ' off' : '') + '" data-k="' + esc(k) + '" aria-pressed="' + (!off) + '" title="' + (off ? 'Afficher' : 'Masquer') + ' : ' + esc(libelle) + '">' + svg(k, 20, true) + '<span>' + esc(libelle) + '</span><b>' + parCle[k] + '</b></button>';
      }).join('') : '<span class="petit">Aucun cas géolocalisé sur cette période.</span>';

      etat.couche.clearLayers();
      var bornes = [];
      ecarter(visibles).forEach(function (x) {
        var p = x.p, m = L.marker([x.lat, x.lon], {
          icon: L.divIcon({ className: 'carte-pt', html: svg(p.cle, 26, p.valide), iconSize: [26, 26], iconAnchor: [13, 13], popupAnchor: [0, -12] }),
          title: p.label + ' — ' + dateFr(p.date), riseOnHover: true, keyboard: true
        });
        m.bindPopup(popup(p), { maxWidth: 280 });
        m.addTo(etat.couche); bornes.push([x.lat, x.lon]);
      });
      if (recadrer) {
        if (bornes.length > 1) carte.fitBounds(L.latLngBounds(bornes).pad(0.2), { maxZoom: 15 });
        else if (bornes.length === 1) carte.setView(bornes[0], 14);
        else carte.setView([BENIN.lat, BENIN.lon], BENIN.zoom);
      }
      var sans = donnees.sansPosition || 0;
      q('legende').parentNode.querySelector('.carte-resume').textContent =
        visibles.length + ' cas affiché' + (visibles.length > 1 ? 's' : '') + ' sur la carte' + (visibles.length !== base.length ? ' (' + (base.length - visibles.length) + ' masqué' + (base.length - visibles.length > 1 ? 's' : '') + ')' : '') +
        (sans ? ' · ' + sans + ' cas sans position GPS (non cartographié' + (sans > 1 ? 's' : '') + (donnees.indisponibles ? ', dont ' + donnees.indisponibles + ' position' + (donnees.indisponibles > 1 ? 's' : '') + ' indisponible' + (donnees.indisponibles > 1 ? 's' : '') : '') + ')' : '') +
        (donnees.tronque ? ' · affichage limité aux 3000 cas les plus récents' : '') + '.';
    }

    cont.addEventListener('change', function (e) {
      var c = e.target.getAttribute && e.target.getAttribute('data-c');
      if (c === 'periode') { etat.periode = e.target.value; dessiner(true); }
      if (c === 'statut') { etat.statut = e.target.value; dessiner(true); }
    });
    cont.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('.carte-leg');
      if (b) { var k = b.getAttribute('data-k'); etat.masques[k] = !etat.masques[k]; dessiner(false); return; }
      var a = e.target.closest && e.target.closest('[data-c="actualiser"]');
      if (a) {
        a.disabled = true;
        Api.call('getCarteCas', {}).then(function (d) { donnees = d; etat.points = d.points || []; dessiner(true); if (global.toast) global.toast('Carte actualisée.'); },
          function (err) { if (global.toast) global.toast('Actualisation impossible : ' + err.message, true); }).then(function () { a.disabled = false; });
      }
    });
    dessiner(true);
  }

  global.renderCarteCas = renderCarteCas;
  global.CarteCas = { svg: svg, styles: STYLES, libelles: LIBELLES };
})(window);
