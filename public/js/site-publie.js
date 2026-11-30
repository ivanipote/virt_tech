// --- site-publie.js ---
// Slide « Publier mon site » : un lien par projet, activable / désactivable.
//
// Chaque publication enregistre côté serveur une version « mise en ligne »
// (visible dans le slide « Sauvegarder mon code »).

document.addEventListener('DOMContentLoaded', function () {
    const bouton = document.getElementById('btnSite');
    const panneau = document.getElementById('sitePanel');

    if (!bouton || !panneau) return;

    const fermer = document.getElementById('siteFermer');
    const statut = document.getElementById('siteStatut');
    const zoneInitiale = document.getElementById('siteZoneInitiale');
    const zoneMaj = document.getElementById('siteZoneMaj');
    const zoneDanger = document.getElementById('siteZoneDanger');

    const champCode = document.getElementById('siteCode');
    const champEntree = document.getElementById('siteEntree');
    const champCommit = document.getElementById('siteCommit');
    const champCommitMaj = document.getElementById('siteCommitMaj');

    const btnPublier = document.getElementById('sitePublier');
    const btnMettreAJour = document.getElementById('siteMettreAJour');
    const btnSupprimer = document.getElementById('siteSupprimer');

    const lien = document.getElementById('siteLien');
    const adresse = document.getElementById('siteAdresse');
    const btnCopier = document.getElementById('siteCopier');
    const btnOuvrir = document.getElementById('siteOuvrir');

    const zoneEtat = document.getElementById('siteEtat');
    const texteEtat = document.getElementById('siteEtatTexte');
    const bascule = document.getElementById('siteActif');

    const derniere = document.getElementById('siteDerniere');
    const message = document.getElementById('siteMessage');

    const INTERDITES = [
        'png', 'jpg', 'jpeg', 'gif', 'webp', 'ico', 'bmp', 'avif', 'tif', 'tiff',
        'mp3', 'wav', 'ogg', 'm4a', 'aac', 'flac',
        'mp4', 'webm', 'mov', 'avi', 'mkv',
        'woff', 'woff2', 'ttf', 'otf', 'eot',
        'pdf', 'zip', 'rar', '7z', 'gz'
    ];

    let site = null;
    let enCours = false;
    let suppressionArmee = false;

    /* =========================================================
       OUTILS
       ========================================================= */
    function dire(texte, type) {
        message.textContent = texte || '';
        message.className = 'site-message' + (type ? ' ' + type : '');
    }

    function dateLisible(iso) {
        if (!iso) return '';

        const d = new Date(iso);
        if (isNaN(d.getTime())) return '';

        return d.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' }) +
            ' à ' + d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
    }

    function fichiersTexte() {
        if (!window.VirtProjet) return {};

        const tous = window.VirtProjet.fichiers() || {};
        const gardes = {};

        Object.keys(tous).forEach(function (c) {
            const extension = c.split('.').pop().toLowerCase();

            if (INTERDITES.indexOf(extension) !== -1) return;
            if (window.VirtProjet.estMedia && window.VirtProjet.estMedia(c)) return;

            gardes[c] = String(tous[c]);
        });

        return gardes;
    }

    function projetId() {
        if (!window.VirtVersions) return null;

        try {
            return window.VirtVersions.etat().projetId;
        } catch (e) {
            return null;
        }
    }

    function nomProjet() {
        if (!window.VirtVersions) return 'Projet';

        try {
            return window.VirtVersions.etat().nomProjet;
        } catch (e) {
            return 'Projet';
        }
    }

    function slugifier(texte) {
        return String(texte || '')
            .toLowerCase()
            .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-+|-+$/g, '')
            .slice(0, 40);
    }

    function remplirEntrees() {
        if (!champEntree) return;

        const fichiers = fichiersTexte();
        const pages = Object.keys(fichiers).filter(function (c) { return /\.html?$/i.test(c); }).sort();

        champEntree.innerHTML = '';

        if (!pages.length) pages.push('index.html');

        pages.forEach(function (c) {
            const option = document.createElement('option');
            option.value = c;
            option.textContent = c;
            champEntree.appendChild(option);
        });

        if (site && site.entree && pages.indexOf(site.entree) !== -1) {
            champEntree.value = site.entree;
        }
    }

    /* =========================================================
       AFFICHAGE
       ========================================================= */
    function afficher() {
        const publie = !!site;

        if (zoneInitiale) zoneInitiale.hidden = publie;
        if (zoneMaj) zoneMaj.hidden = !publie;
        if (zoneDanger) zoneDanger.hidden = !publie;
        if (lien) lien.hidden = !publie;
        if (zoneEtat) zoneEtat.hidden = !publie;

        if (!publie) {
            statut.textContent = 'Ce projet n’est pas encore en ligne.';
            statut.classList.remove('en-ligne');
            if (derniere) derniere.textContent = '';
            suppressionArmee = false;
            return;
        }

        const actif = site.actif !== false;

        statut.textContent = actif
            ? 'Ce projet est en ligne.'
            : 'Site désactivé : le lien répond 404.';

        statut.classList.toggle('en-ligne', actif);

        if (adresse) adresse.textContent = location.origin + '/l/' + site.slug + '/';

        if (texteEtat) {
            texteEtat.textContent = actif ? 'En ligne' : 'Désactivé (404)';
            texteEtat.classList.toggle('hors', !actif);
        }

        if (bascule) bascule.checked = actif;

        if (derniere) {
            derniere.textContent = 'Dernière mise en ligne : ' + dateLisible(site.maj_le || site.publie_le) +
                (site.commit ? ' — « ' + site.commit + ' »' : '') +
                (typeof site.nombre_fichiers === 'number' ? ' · ' + site.nombre_fichiers + ' fichier(s)' : '');
        }

        if (btnSupprimer) {
            btnSupprimer.textContent = suppressionArmee ? 'Confirmer la suppression' : 'Supprimer le site';
        }
    }

    /* =========================================================
       CHARGEMENT
       ========================================================= */
    async function charger() {
        const id = projetId();

        site = null;

        if (!id) {
            statut.textContent = 'Ouvre un projet pour le publier.';
            afficher();
            return;
        }

        try {
            const reponse = await fetch('/api/sites?projet=' + encodeURIComponent(id), {
                credentials: 'same-origin'
            });

            const data = await reponse.json().catch(function () { return {}; });

            if (reponse.status === 401) {
                dire('Connecte-toi pour publier ton site.', 'ko');
                afficher();
                return;
            }

            if (!reponse.ok || !data.succes) throw new Error(data.message || 'Chargement impossible.');

            site = data.site || null;
            dire('', '');
        } catch (e) {
            dire(e.message || 'Chargement impossible.', 'ko');
        }

        remplirEntrees();
        afficher();
    }

    /* =========================================================
       PUBLIER / METTRE À JOUR
       ========================================================= */
    async function publier(miseAJour) {
        if (enCours) return;

        const id = projetId();
        if (!id) { dire('Ouvre un projet pour le publier.', 'ko'); return; }

        const commit = (miseAJour ? champCommitMaj : champCommit).value.trim();

        if (commit.length < 3) {
            dire('Écris un message de mise en ligne (3 caractères minimum).', 'ko');
            (miseAJour ? champCommitMaj : champCommit).focus();
            return;
        }

        const fichiers = fichiersTexte();
        const nombre = Object.keys(fichiers).length;

        if (!nombre) { dire('Aucun fichier texte à publier.', 'ko'); return; }

        enCours = true;
        (miseAJour ? btnMettreAJour : btnPublier).disabled = true;
        dire(miseAJour ? 'Mise à jour…' : 'Publication…', '');

        try {
            const reponse = await fetch('/api/sites', {
                method: 'POST',
                credentials: 'same-origin',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    projetId: id,
                    nomProjet: nomProjet(),
                    slug: miseAJour && site ? site.slug : (champCode ? champCode.value.trim().toLowerCase() : ''),
                    entree: champEntree ? champEntree.value : 'index.html',
                    commit: commit,
                    fichiers: fichiers
                })
            });

            const data = await reponse.json().catch(function () { return {}; });

            if (!reponse.ok || !data.succes) throw new Error(data.message || 'Publication impossible.');

            site = data.site;

            if (champCommit) champCommit.value = '';
            if (champCommitMaj) champCommitMaj.value = '';

            afficher();

            dire((miseAJour ? 'Site mis à jour' : 'Site publié') + ' · ' + nombre + ' fichier(s)' +
                (data.version ? ' · version enregistrée' : '') + '.', 'ok');

            if (typeof window.virtToast === 'function') {
                window.virtToast(miseAJour ? 'Site mis à jour' : 'Site publié');
            }
        } catch (e) {
            dire(e.message || 'Publication impossible.', 'ko');
        } finally {
            enCours = false;
            (miseAJour ? btnMettreAJour : btnPublier).disabled = false;
        }
    }

    /* =========================================================
       ACTIVER / DÉSACTIVER
       ========================================================= */
    async function changerEtat(actif) {
        if (!site) return;

        try {
            const reponse = await fetch('/api/sites/activer', {
                method: 'POST',
                credentials: 'same-origin',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ projetId: projetId(), actif: !!actif })
            });

            const data = await reponse.json().catch(function () { return {}; });

            if (!reponse.ok || !data.succes) throw new Error(data.message || 'Changement impossible.');

            site.actif = data.actif;
            afficher();
            dire(actif ? 'Site réactivé.' : 'Site désactivé : le lien répond 404.', 'ok');
        } catch (e) {
            if (bascule) bascule.checked = site.actif !== false;
            dire(e.message || 'Changement impossible.', 'ko');
        }
    }

    /* =========================================================
       SUPPRIMER
       ========================================================= */
    async function supprimer() {
        if (!site) return;

        if (!suppressionArmee) {
            suppressionArmee = true;
            afficher();
            dire('Clique à nouveau pour supprimer définitivement le site.', '');
            return;
        }

        try {
            const reponse = await fetch('/api/sites/projet/' + encodeURIComponent(projetId()), {
                method: 'DELETE',
                credentials: 'same-origin'
            });

            const data = await reponse.json().catch(function () { return {}; });

            if (!reponse.ok || !data.succes) throw new Error(data.message || 'Suppression impossible.');

            site = null;
            suppressionArmee = false;

            if (champCode) champCode.value = '';
            if (champCommit) champCommit.value = '';

            afficher();
            dire('Site supprimé. Tes versions restent dans « Sauvegarder mon code ».', 'ok');
        } catch (e) {
            suppressionArmee = false;
            afficher();
            dire(e.message || 'Suppression impossible.', 'ko');
        }
    }

    /* =========================================================
       OUVERTURE / FERMETURE
       ========================================================= */
    function ouvrir() {
        if (window.Panneaux) window.Panneaux.noter('site');
        if (typeof window.VirtFermerAutres === 'function') window.VirtFermerAutres('site');

        suppressionArmee = false;
        dire('', '');

        remplirEntrees();

        // Nom de site proposé à partir du nom du projet (modifiable)
        if (!site && champCode && !champCode.value) {
            const propose = slugifier(nomProjet());
            if (propose.length >= 3) champCode.value = propose;
        }

        panneau.classList.add('ouvert');

        if (typeof window.MajClassePanneau === 'function') window.MajClassePanneau();

        charger();
    }

    function fermerPanneau() {
        panneau.classList.remove('ouvert');

        if (typeof window.MajClassePanneau === 'function') window.MajClassePanneau();
    }

    /* =========================================================
       BRANCHEMENTS
       ========================================================= */
    if (bouton) bouton.addEventListener('click', ouvrir);
    if (fermer) fermer.addEventListener('click', function () {
        fermerPanneau();
        if (window.Panneaux) window.Panneaux.reinitialiser();
    });

    if (btnPublier) btnPublier.addEventListener('click', function () { publier(false); });
    if (btnMettreAJour) btnMettreAJour.addEventListener('click', function () { publier(true); });
    if (btnSupprimer) btnSupprimer.addEventListener('click', supprimer);

    if (bascule) bascule.addEventListener('change', function () { changerEtat(bascule.checked); });

    if (btnCopier) btnCopier.addEventListener('click', function () {
        if (!site) return;

        const url = location.origin + '/l/' + site.slug + '/';

        if (navigator.clipboard) navigator.clipboard.writeText(url);

        btnCopier.textContent = 'Copié';
        setTimeout(function () { btnCopier.textContent = 'Copier'; }, 1500);
    });

    if (btnOuvrir) btnOuvrir.addEventListener('click', function () {
        if (site) window.open('/l/' + site.slug + '/', '_blank', 'noopener');
    });

    [champCommit, champCommitMaj].forEach(function (champ) {
        if (!champ) return;

        champ.addEventListener('keydown', function (e) {
            if (e.key !== 'Enter') return;
            e.preventDefault();
            publier(champ === champCommitMaj);
        });
    });

    document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape' && panneau.classList.contains('ouvert')) fermerPanneau();
    });

    window.SiteOuvrir = ouvrir;
    window.SiteFermer = fermerPanneau;
});
