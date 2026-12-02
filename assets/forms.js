/**
 * Construit dynamiquement les formulaires 1 (alertes) et 2 (décès)
 * en reprenant fidèlement les rubriques des fiches papier du Bénin.
 */

const TYPES_ALERTE = [
  '1. Rougeole','2. Choléra','3. Méningite','4. PFA','5. FHV Lassa','6. FHV Ebola','7. Fièvre jaune',
  '8. Dengue','9. Anthrax','10. Shigellose','11. Grippes aviaires','12. Rage','13. COVID-19','14. Mpox',
  '15. Morsure de chien','16. Morsure de serpent','17. Morsure d\'autre animaux','18. Animaux malades',
  '19. Animaux morts','20. Autre événement inhabituel'
];

const SIGNES = ['Fièvre','Bouton sur le corps','Diarrhée aqueuse','Vomissement','Selles avec du sang',
  'Maux de tête','Saignements inexpliqués','Raideur nuque','Altération conscience','Bombement fontanelle',
  'Peur de la lumière','Peur de l\'eau ou des bruits de l\'eau','Convulsions','Yeux jaune','Fatigue intense',
  'Nausée','Maux de gorge','Toux','Douleurs abdominales','Manque d\'appétit',
  'Paralysie ou difficultés à marcher','Courbatures ou fatigues','Douleurs musculaires ou articulaires',
  'Présence de sang dans les urines','Irritabilité ou agressivité','Gonflement des ganglions',
  'Crachats teintés de sang','Lésions cutanées','Difficultés respiratoires'];

const TYPES_DECES = [
  {v:'1', l:'1 - Décès maternel'}, {v:'2', l:'2 - Décès de bébé (0-28 jours)'},
  {v:'3', l:'3 - Décès d\'enfant 1 mois à 1 an'}, {v:'4', l:'4 - Décès d\'enfant 1 à 5 ans'},
  {v:'5', l:'5 - Décès de personne de plus de 5 ans'}
];
const LIEUX_DECES = [
  {v:'1', l:'1 - Domicile'}, {v:'2', l:'2 - Accoucheuse'}, {v:'3', l:'3 - Lieu de culte'},
  {v:'4', l:'4 - Au cours du transport'}, {v:'5', l:'5 - À l\'étranger'}, {v:'6', l:'6 - Autre'}
];
const CIRCONSTANCES_DECES = [
  {v:'1', l:'1 - Grossesse/Avortement/Accouchement/Suites de couches'}, {v:'2', l:'2 - Maladie'},
  {v:'3', l:'3 - Accident de route'}, {v:'4', l:'4 - Accident domestique'}, {v:'5', l:'5 - Mort subite'},
  {v:'6', l:'6 - Violence'}, {v:'7', l:'7 - Autre'}
];

function todayISO() { return new Date().toISOString().slice(0, 10); }

// Date du jour sur le téléphone (heure locale) : sert à interdire les dates futures.
function aujourdhuiLocal_() { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
const vide_ = (v) => String(v == null ? '' : v).replace(/[\s ]+/g, '') === '';

// Contrôle d'une notification AVANT envoi : aucune notification « à blanc » (le serveur refait les mêmes contrôles).
// Retourne { champ, message } pour la première anomalie, ou null si tout est correct.
function controleAlerte_(fd) {
  const nb = ['personnesTouchees', 'personnesMortes', 'animauxMalades', 'animauxMorts'].map(k => vide_(fd.get(k)) ? 0 : Number(fd.get(k)));
  const type = String(fd.get('typeAlerte') || '');
  const auj = aujourdhuiLocal_(), debut = fd.get('dateDebutMaladie'), notif = fd.get('dateNotification');
  if (vide_(fd.get('nom')) || String(fd.get('nom')).trim().length < 2) return { champ: 'nom', message: 'Indiquez le nom et les prénoms du cas.' };
  if (!type) return { champ: 'typeAlerte', message: 'Choisissez un type d\'alerte.' };
  if (/^20\./.test(type) && vide_(fd.get('autrePreciser'))) return { champ: 'autrePreciser', message: 'Précisez l\'événement inhabituel (champ « Si Autre, préciser »).' };
  if (vide_(debut)) return { champ: 'dateDebutMaladie', message: 'Indiquez la date de début de la maladie.' };
  if (vide_(notif)) return { champ: 'dateNotification', message: 'Indiquez la date de notification.' };
  if (debut > auj || notif > auj) return { champ: debut > auj ? 'dateDebutMaladie' : 'dateNotification', message: 'Les dates ne peuvent pas être dans le futur.' };
  if (debut > notif) return { champ: 'dateDebutMaladie', message: 'La date de début de la maladie ne peut pas être après la date de notification.' };
  if (nb.some(n => !isFinite(n) || n < 0 || Math.floor(n) !== n)) return { champ: 'personnesTouchees', message: 'Les nombres de personnes et d\'animaux doivent être des entiers positifs ou nuls.' };
  if (nb.reduce((a, b) => a + b, 0) < 1) return { champ: 'personnesTouchees', message: 'Indiquez au moins une personne ou un animal touché (ou décédé).' };
  if (vide_(fd.get('centreSante'))) return { champ: 'centreSante', message: 'Indiquez le centre de santé rattaché.' };
  return null;
}
function controleDeces_(fd) {
  const auj = aujourdhuiLocal_(), dDeces = fd.get('dateDeces'), notif = fd.get('dateNotification');
  if (vide_(fd.get('nom')) || String(fd.get('nom')).trim().length < 2) return { champ: 'nom', message: 'Indiquez le nom et les prénoms du défunt.' };
  if (vide_(fd.get('typeDeces'))) return { champ: 'typeDeces', message: 'Choisissez le type de décès.' };
  if (vide_(dDeces)) return { champ: 'dateDeces', message: 'Indiquez la date du décès.' };
  if (vide_(notif)) return { champ: 'dateNotification', message: 'Indiquez la date de notification.' };
  if (dDeces > auj || notif > auj) return { champ: dDeces > auj ? 'dateDeces' : 'dateNotification', message: 'Les dates ne peuvent pas être dans le futur.' };
  if (dDeces > notif) return { champ: 'dateDeces', message: 'La date du décès ne peut pas être après la date de notification.' };
  if (vide_(fd.get('lieuDeces'))) return { champ: 'lieuDeces', message: 'Indiquez le lieu du décès.' };
  if (vide_(fd.get('circonstances'))) return { champ: 'circonstances', message: 'Indiquez les circonstances du décès.' };
  if (vide_(fd.get('centreSante'))) return { champ: 'centreSante', message: 'Indiquez le centre de santé rattaché.' };
  return null;
}
// Affiche le problème et place le curseur sur la rubrique concernée.
function signalerChamp_(form, anomalie) {
  form.querySelectorAll('[aria-invalid]').forEach(e => e.removeAttribute('aria-invalid'));
  const el = form.elements[anomalie.champ];
  if (el) { el.setAttribute('aria-invalid', 'true'); try { el.focus(); el.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (e) { /* ignoré */ } }
  toast(anomalie.message, true);
}

// Semaine épidémiologique en cours, déterminée depuis le calendrier importé par le National —
// jamais saisie manuellement par le RC : un cas est toujours notifié dans la semaine en cours.
async function semaineCouranteAffichage_() {
  try {
    const { calendrier } = await Api.call('listCalendrier', {});
    const today = new Date();
    const cur = (calendrier || []).find(r => debutJournee_(r.DateDebut) <= today && today <= finJournee_(r.DateFin));
    return cur ? { annee: cur.Annee, semaine: cur.SemaineEpi, label: `Semaine ${cur.SemaineEpi} / ${cur.Annee}` } : null;
  } catch (e) { return null; }
}

function periodeHeader_(semaineInfo) {
  if (!semaineInfo) {
    return `
    <fieldset>
      <legend>Période</legend>
      <p style="color:#B23; font-size:.85rem">Aucun calendrier épidémiologique importé pour la date d'aujourd'hui — contactez le compte national. La notification ne peut pas être enregistrée sans semaine épidémiologique valide.</p>
    </fieldset>`;
  }
  return `
  <fieldset>
    <legend>Période (semaine en cours — non modifiable)</legend>
    <div class="field"><input value="${semaineInfo.label}" disabled></div>
    <input type="hidden" name="annee" value="${semaineInfo.annee}">
    <input type="hidden" name="semaineEpi" value="${semaineInfo.semaine}">
  </fieldset>`;
}

// Grappe(s) couverte(s) par ce RC — pré-remplie si une seule, à choisir si plusieurs (voir
// assignGrappeRc_ côté ASCQ, qui permet à un RC de couvrir plusieurs grappes).
async function grappeHeader_(user) {
  try {
    const [{ perimetres }, { geo }] = await Promise.all([Api.call('listGrappesRc', {}), Api.call('listGeo', {})]);
    const grappeNomById = {}; (geo.grappes || []).forEach(g => grappeNomById[g.ID] = g.Nom);
    const mesGrappes = perimetres.map(p => ({ id: p.CibleId, nom: grappeNomById[p.CibleId] || p.CibleId })).filter(g => g.nom);
    if (mesGrappes.length > 1) {
      return `<div class="field"><label>Grappe concernée par ce cas</label>
        <select name="grappeNom">${mesGrappes.map(g => `<option value="${g.nom}">${g.nom}</option>`).join('')}</select></div>`;
    }
    const seule = mesGrappes[0];
    return `<div class="field"><label>Grappe</label><input value="${seule ? seule.nom : 'Non assignée'}" disabled>
      <input type="hidden" name="grappeNom" value="${seule ? seule.nom : ''}"></div>`;
  } catch (e) {
    return `<div class="field"><label>Grappe</label><input value="Non assignée" disabled></div>`;
  }
}

function geoHeader_(user, grappeHtml) {
  return `
  <fieldset>
    <legend>Localisation (pré-remplie depuis votre compte)</legend>
    <div class="grid grid-2">
      <div class="field"><label>Département</label><input value="${user.DepartementNom||''}" disabled></div>
      <div class="field"><label>Commune</label><input value="${user.CommuneNom||''}" disabled></div>
      <div class="field"><label>Arrondissement</label><input value="${user.ArrondissementNom||''}" disabled></div>
      <div class="field"><label>Village</label><input value="${user.VillageNom||''}" disabled></div>
      ${grappeHtml}
    </div>
  </fieldset>`;
}

async function buildAlerteForm(form, user) {
  const semaineInfo = await semaineCouranteAffichage_();
  const grappeHtml = await grappeHeader_(user);
  form.innerHTML = `
    ${periodeHeader_(semaineInfo)}
    ${geoHeader_(user, grappeHtml)}
    ${Geoloc.bloc()}
    <fieldset>
      <legend>Identification du cas</legend>
      <div class="field"><label>Nom(s) & prénoms du cas</label><input name="nom" required minlength="2"></div>
      <div class="grid grid-2">
        <div class="field"><label>Sexe</label><select name="sexe"><option value="M">M</option><option value="F">F</option></select></div>
        <div class="field"><label>Téléphone du cas (ou parent)</label><input name="telephone"></div>
      </div>
      <div class="grid grid-2">
        <div class="field"><label>Date de naissance (ou laisser vide)</label><input name="dateNaissance" type="date"></div>
        <div class="field"><label>Âge (si date de naissance inconnue)</label><input name="age" placeholder="Ex: 5 ans"></div>
      </div>
      <div class="field"><label>Adresse / repère</label><input name="adresse" placeholder="Ex: près du marché, quartier..."></div>
    </fieldset>
    <fieldset>
      <legend>Type d'alerte</legend>
      <div class="field"><label>Type d'alerte</label>
        <select name="typeAlerte" required>${TYPES_ALERTE.map(t => `<option>${t}</option>`).join('')}</select>
      </div>
      <div class="field"><label>Si "Autre", préciser</label><input name="autrePreciser"></div>
      <div class="grid grid-2">
        <div class="field"><label>Date de début de la maladie</label><input name="dateDebutMaladie" type="date" max="${aujourdhuiLocal_()}" required></div>
        <div class="field"><label>Date de notification</label><input name="dateNotification" type="date" value="${aujourdhuiLocal_()}" max="${aujourdhuiLocal_()}" required></div>
      </div>
    </fieldset>
    <fieldset>
      <legend>Signes et symptômes (cocher tout ce qui s'applique)</legend>
      <div class="checks">${SIGNES.map(s => `<label><input type="checkbox" name="signes" value="${s}">${s}</label>`).join('')}</div>
    </fieldset>
    <fieldset>
      <legend>Ampleur de l'événement</legend>
      <div class="grid grid-4">
        <div class="field"><label>Personnes touchées</label><input name="personnesTouchees" type="number" min="0" value="1"></div>
        <div class="field"><label>Personnes décédées</label><input name="personnesMortes" type="number" min="0" value="0"></div>
        <div class="field"><label>Animaux malades</label><input name="animauxMalades" type="number" min="0" value="0"></div>
        <div class="field"><label>Animaux morts</label><input name="animauxMorts" type="number" min="0" value="0"></div>
      </div>
      <div class="field"><label>L'événement est-il en cours ?</label>
        <select name="enCours"><option value="Oui">Oui</option><option value="Non">Non</option></select>
      </div>
    </fieldset>
    <fieldset>
      <legend>Notificateur</legend>
      <div class="grid grid-2">
        <div class="field"><label>Nom prénom</label><input name="notifNomManuel" value="${user.Prenom} ${user.Nom}" disabled></div>
        <div class="field"><label>Qualification</label><input name="notifQualifManuel" value="Relais Communautaire" disabled></div>
        <div class="field"><label>Centre de santé rattaché *</label><input name="centreSante" required></div>
      </div>
    </fieldset>
    <button type="submit" class="btn-block" ${semaineInfo ? '' : 'disabled'}>Envoyer la notification d'alerte</button>
  `;
  const gps = Geoloc.attacher(form);
  let enCours = false;
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (enCours) return;
    const anomalie = controleAlerte_(new FormData(form));
    if (anomalie) return signalerChamp_(form, anomalie);
    enCours = true;
    const bouton = form.querySelector('button[type=submit]'); bouton.disabled = true;
    try {
      // La position GPS est obligatoire : on s'assure qu'elle est là (et récente) avant d'envoyer.
      if (!gps.position()) toast('Recherche de votre position GPS…');
      await gps.assurerPosition();
      const erreurGps = gps.verifier();
      if (erreurGps) { toast(erreurGps, true); return; }
      const fd = new FormData(form);
      const signes = fd.getAll('signes');
      const t = (k) => String(fd.get(k) == null ? '' : fd.get(k)).trim();
      const payload = Object.assign({
        annee: fd.get('annee'), semaineEpi: fd.get('semaineEpi'), mois: new Date().getMonth() + 1,
        departement: user.DepartementNom, zoneSanitaire: '', communeId: user.CommuneId, arrondissementId: user.ArrondissementId,
        villageId: user.VillageId, villageNom: user.VillageNom, grappeNom: fd.get('grappeNom'),
        adresse: t('adresse'), nom: t('nom'), sexe: fd.get('sexe'),
        telephone: t('telephone'), dateNaissance: fd.get('dateNaissance'), age: t('age'),
        typeAlerte: fd.get('typeAlerte'), autrePreciser: t('autrePreciser'),
        dateDebutMaladie: fd.get('dateDebutMaladie'), dateNotification: fd.get('dateNotification'),
        signes, personnesTouchees: fd.get('personnesTouchees'), personnesMortes: fd.get('personnesMortes'),
        animauxMalades: fd.get('animauxMalades'), animauxMorts: fd.get('animauxMorts'), enCours: fd.get('enCours'),
        titre: 'Relais Communautaire', centreSante: t('centreSante')
      }, gps.champs());
      const r = await Api.call('submitAlerte', payload);
      toast(r && r.queued ? 'Pas de réseau : alerte enregistrée sur ce téléphone. Elle sera envoyée à votre ASCQ dès le retour de la connexion.' : 'Alerte notifiée avec succès. Votre ASCQ a été informé.');
      form.reset();
      gps.reinitialiser();
    } catch (err) { toast(err.message, true); }
    finally { enCours = false; bouton.disabled = !semaineInfo; }
  });
}

async function buildDecesForm(form, user) {
  const semaineInfo = await semaineCouranteAffichage_();
  const grappeHtml = await grappeHeader_(user);
  form.innerHTML = `
    ${periodeHeader_(semaineInfo)}
    ${geoHeader_(user, grappeHtml)}
    ${Geoloc.bloc()}
    <fieldset>
      <legend>Identification du/de la défunt(e)</legend>
      <div class="field"><label>Nom(s) & prénoms du défunt(e)</label><input name="nom" required minlength="2"></div>
      <div class="grid grid-2">
        <div class="field"><label>Nom d'un parent ou proche</label><input name="nomParent"></div>
        <div class="field"><label>Téléphone d'un parent ou proche</label><input name="telephoneParent"></div>
      </div>
      <div class="grid grid-2">
        <div class="field"><label>Sexe</label><select name="sexe"><option value="M">M</option><option value="F">F</option></select></div>
        <div class="field"><label>Date de naissance (si connue)</label><input name="dateNaissance" type="date"></div>
      </div>
      <div class="grid grid-2">
        <div class="field"><label>Âge au décès (années)</label><input name="ageAnnees" type="number" min="0"></div>
        <div class="field"><label>Âge au décès (mois, si &lt;1 an)</label><input name="ageMois" type="number" min="0"></div>
      </div>
    </fieldset>
    <fieldset>
      <legend>Circonstances du décès</legend>
      <div class="field"><label>Type de décès</label>
        <select name="typeDeces" required>${TYPES_DECES.map(t => `<option value="${t.v}">${t.l}</option>`).join('')}</select>
      </div>
      <div class="grid grid-2">
        <div class="field"><label>Date du décès</label><input name="dateDeces" type="date" max="${aujourdhuiLocal_()}" required></div>
        <div class="field"><label>Date de notification</label><input name="dateNotification" type="date" value="${aujourdhuiLocal_()}" max="${aujourdhuiLocal_()}" required></div>
      </div>
      <div class="grid grid-2">
        <div class="field"><label>Lieu du décès</label>
          <select name="lieuDeces">${LIEUX_DECES.map(t => `<option value="${t.v}">${t.l}</option>`).join('')}</select>
        </div>
        <div class="field"><label>Circonstances (selon les parents)</label>
          <select name="circonstances">${CIRCONSTANCES_DECES.map(t => `<option value="${t.v}">${t.l}</option>`).join('')}</select>
        </div>
      </div>
    </fieldset>
    <fieldset>
      <legend>Notificateur</legend>
      <div class="grid grid-2">
        <div class="field"><label>Nom prénom</label><input name="notifNomManuel" value="${user.Prenom} ${user.Nom}" disabled></div>
        <div class="field"><label>Qualification</label><input name="notifQualifManuel" value="Relais Communautaire" disabled></div>
        <div class="field"><label>Centre de santé rattaché *</label><input name="centreSante" required></div>
      </div>
    </fieldset>
    <button type="submit" class="btn-block" ${semaineInfo ? '' : 'disabled'}>Envoyer la notification de décès</button>
  `;
  const gps = Geoloc.attacher(form);
  let enCours = false;
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (enCours) return;
    const anomalie = controleDeces_(new FormData(form));
    if (anomalie) return signalerChamp_(form, anomalie);
    enCours = true;
    const bouton = form.querySelector('button[type=submit]'); bouton.disabled = true;
    try {
      if (!gps.position()) toast('Recherche de votre position GPS…');
      await gps.assurerPosition();
      const erreurGps = gps.verifier();
      if (erreurGps) { toast(erreurGps, true); return; }
      const fd = new FormData(form);
      const t = (k) => String(fd.get(k) == null ? '' : fd.get(k)).trim();
      const payload = Object.assign({
        annee: fd.get('annee'), semaineEpi: fd.get('semaineEpi'), mois: new Date().getMonth() + 1,
        departement: user.DepartementNom, zoneSanitaire: '', communeId: user.CommuneId, arrondissementId: user.ArrondissementId,
        villageId: user.VillageId, villageNom: user.VillageNom, grappeNom: fd.get('grappeNom'),
        nom: t('nom'), nomParent: t('nomParent'), telephoneParent: t('telephoneParent'),
        sexe: fd.get('sexe'), dateNaissance: fd.get('dateNaissance'), ageAnnees: fd.get('ageAnnees'), ageMois: fd.get('ageMois'),
        typeDeces: fd.get('typeDeces'), dateDeces: fd.get('dateDeces'), dateNotification: fd.get('dateNotification'),
        lieuDeces: fd.get('lieuDeces'), circonstances: fd.get('circonstances'), titre: 'Relais Communautaire', centreSante: t('centreSante')
      }, gps.champs());
      const r = await Api.call('submitDeces', payload);
      toast(r && r.queued ? 'Pas de réseau : décès enregistré sur ce téléphone. Il sera envoyé à votre ASCQ dès le retour de la connexion.' : 'Décès notifié avec succès. Votre ASCQ a été informé.');
      form.reset();
      gps.reinitialiser();
    } catch (err) { toast(err.message, true); }
    finally { enCours = false; bouton.disabled = !semaineInfo; }
  });
}
