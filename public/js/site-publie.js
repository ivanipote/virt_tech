// --- site-publie.js ---
// Slide « En ligne » : publier, sauvegarder (code 4 chiffres), récupérer (site ou sauvegarde).

document.addEventListener('DOMContentLoaded', function () {
    const bouton = document.getElementById('btnSite');
    const panel = document.getElementById('sitePanel');

    if (!bouton || !panel) return;

    const fermer = document.getElementById('siteFermer');
    const statut = document.getElementById('siteStatut');
    const champCode = document.getElementById('siteCode');
    const champEntree = document.getElementById('siteEntree');
    const champSecret = document.getElementById('siteSecret');
    const lien = document.getElementById('siteLien');
    const adresse = document.getElementById('siteAdresse');
    const btnCopier = document.getElementById('siteCopier');
    const btnOuvrir = document.getElementById('siteOuvrir');
    const btnPublier = document.getElementById('sitePublier');
    const btnSupprimer = document.getElementById('siteSupprimer');

    const champSauvegarde = document.getElementById('sauvegardeCode');
    const btnSauvegarder = document.getElementById('siteSauvegarder');
    const msgSauvegarde = document.getElementById('sauvegardeMessage');

    const recupSlug = document.getElementById('recupSlug');
    const recupSecret = document.getElementById('recupSecret');
    const recupCode = document.getElementById('recupCode');
    const btnRecupSite = document.getElementById('recupSite');
    const btnRecupSauvegarde = document.getElementById('recupSauvegarde');
    const msgRecup = document.getElementById('recupMessage');
    const recupActions = document.getElementById('recupActions');
    const btnCharger = document.getElementById('recupCharger');
    const btnZip = document.getElementById('recupZip');

    const BASE = location.origin;

    const INTERDITES = [
        'png', 'jpg', 'jpeg', 'gif', 'webp', 'ico', 'bmp', 'avif', 'tif', 'tiff',
        'mp3', 'wav', 'ogg', 'm4a', 'aac', 'flac',
        'mp4', 'webm', 'mov', 'avi', 'mkv',
        'woff', 'woff2', 'ttf', 'otf', 'eot',
        'pdf', 'zip', 'rar', '7z', 'gz'
    ];

    let recupere = null;
    let suppressionArmee = false;
    let chargementArme = false;

    function alea(alphabet, taille) {
        let s = '';
        for (let i = 0; i < taille; i++) s += alphabet[Math.floor(Math.random() * alphabet.length)];
        return s;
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

    function dire(el, texte, ok) {
        el.textContent = texte;
        el.className = 'site-message' + (ok === undefined ? '' : ok ? ' ok' : ' ko');
    }

    function majLien(slug) {
        if (!slug) {
            lien.hidden = true;
            return;
        }

        adresse.textContent = BASE + '/l/' + slug + '/';
        lien.hidden = false;
    }

    function verifier() {
        const slug = champCode.value.trim().toLowerCase();
        if (!slug) return;

        fetch('/api/sites/' + encodeURIComponent(slug))
            .then(function (r) { return r.json(); })
            .then(function (d) {
                if (d.succes) {
                    statut.textContent = 'En ligne — page d\'ouverture : ' + d.site.entree;
                    statut.classList.add('en-ligne');
                    majLien(slug);
                    btnSupprimer.hidden = false;
                } else {
                    statut.textContent = 'Ce projet n\'est pas encore en ligne.';
                    statut.classList.remove('en-ligne');
                    majLien(null);
                    btnSupprimer.hidden = true;
                }
            })
            .catch(function () { statut.textContent = 'Impossible de vérifier le statut.'; });
    }

    function remplirEntrees() {
        const files = fichiersTexte();
        const ancienne = champEntree.value;

        champEntree.innerHTML = '';

        Object.keys(files).filter(function (c) { return /\.html?$/i.test(c); }).forEach(function (c) {
            const option = document.createElement('option');
            option.value = c;
            option.textContent = c;
            champEntree.appendChild(option);
        });

        if (ancienne && files[ancienne] !== undefined) champEntree.value = ancienne;
    }

    function ouvrirSlide() {
        if (window.Panneaux) window.Panneaux.noter('site');
        if (typeof window.VirtFermerAutres === 'function') window.VirtFermerAutres('site');

        if (!champSecret.value) champSecret.value = alea('ABCDEFGHJKMNPQRSTUVWXYZ23456789', 8);
        if (!champCode.value) champCode.value = 'v-' + alea('abcdefghjkmnpqrstuvwxyz23456789', 6);
        if (!champSauvegarde.value) champSauvegarde.value = alea('0123456789', 4);

        remplirEntrees();
        suppressionArmee = false;
        recupere = null;
        recupActions.hidden = true;
        dire(msgRecup, '', true);
        dire(msgSauvegarde, '', true);

        panel.classList.add('ouvert');
        if (typeof window.MajClassePanneau === 'function') window.MajClassePanneau();

        verifier();
    }

    function fermerSlide() {
        panel.classList.remove('ouvert');
        if (typeof window.MajClassePanneau === 'function') window.MajClassePanneau();
    }

    function publier() {
        const slug = champCode.value.trim().toLowerCase();
        const code = champSecret.value.trim();
        const fichiers = fichiersTexte();
        const entree = champEntree.value;

        if (!/^[a-z0-9][a-z0-9-]{2,58}[a-z0-9]$/.test(slug)) {
            return dire(statut, 'Code du site invalide : 3 à 60 caractères, minuscules, chiffres, tirets.', false);
        }

        if (code.length < 4) {
            return dire(statut, 'Le code secret doit faire au moins 4 caractères.', false);
        }

        if (!entree) {
            return dire(statut, 'Choisis une page d\'accueil.', false);
        }

        btnPublier.disabled = true;
        statut.textContent = 'Publication en cours…';

        fetch('/api/sites', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ slug: slug, code: code, entree: entree, fichiers: fichiers })
        })
            .then(function (r) { return r.json(); })
            .then(function (d) {
                if (!d.succes) {
                    statut.textContent = d.message || 'Publication impossible.';
                    statut.classList.remove('en-ligne');
                    return;
                }

                statut.textContent = 'En ligne ! Ton lien est prêt.';
                statut.classList.add('en-ligne');
                majLien(slug);
                btnSupprimer.hidden = false;
                if (window.virtToast) window.virtToast('Site publié : ' + BASE + d.url);
            })
            .catch(function () { statut.textContent = 'Connexion impossible.'; })
            .finally(function () { btnPublier.disabled = false; });
    }

    function supprimer() {
        const slug = champCode.value.trim().toLowerCase();

        if (!suppressionArmee) {
            suppressionArmee = true;
            return dire(statut, 'Clique encore sur Supprimer pour confirmer.', false);
        }

        fetch('/api/sites/' + encodeURIComponent(slug), {
            method: 'DELETE',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ code: champSecret.value.trim() })
        })
            .then(function (r) { return r.json(); })
            .then(function (d) {
                suppressionArmee = false;

                if (!d.succes) return dire(statut, d.message || 'Suppression impossible.', false);

                statut.textContent = 'Site supprimé.';
                statut.classList.remove('en-ligne');
                majLien(null);
                btnSupprimer.hidden = true;
            })
            .catch(function () { dire(statut, 'Connexion impossible.', false); });
    }

    function sauvegarder() {
        const code = champSauvegarde.value.trim();
        const fichiers = fichiersTexte();

        if (!/^\d{4}$/.test(code)) {
            return dire(msgSauvegarde, 'Le code doit contenir 4 chiffres.', false);
        }

        if (!Object.keys(fichiers).length) {
            return dire(msgSauvegarde, 'Aucun fichier texte à sauvegarder.', false);
        }

        btnSauvegarder.disabled = true;
        dire(msgSauvegarde, 'Sauvegarde en cours…', true);

        fetch('/api/sauvegardes', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ code: code, fichiers: fichiers })
        })
            .then(function (r) { return r.json(); })
            .then(function (d) {
                if (!d.succes) return dire(msgSauvegarde, d.message || 'Sauvegarde impossible.', false);
                dire(msgSauvegarde, 'Sauvegardé ! Note ton code : ' + code, true);
            })
            .catch(function () { dire(msgSauvegarde, 'Connexion impossible.', false); })
            .finally(function () { btnSauvegarder.disabled = false; });
    }

    function afficherRecupere(donnees, entree) {
        recupere = { fichiers: donnees, entree: entree || '' };
        chargementArme = false;

        recupActions.hidden = false;
        btnCharger.textContent = 'Charger dans l\'éditeur';
        dire(msgRecup, 'Contenu récupéré : ' + Object.keys(donnees).length + ' fichier(s).', true);
    }

    function recupSite() {
        const slug = recupSlug.value.trim().toLowerCase();
        const code = recupSecret.value.trim();

        if (!slug || code.length < 4) {
            return dire(msgRecup, 'Renseigne le code du site et le code secret.', false);
        }

        fetch('/api/sites/' + encodeURIComponent(slug) + '/recuperer', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ code: code })
        })
            .then(function (r) { return r.json(); })
            .then(function (d) {
                if (!d.succes) return dire(msgRecup, d.message || 'Récupération impossible.', false);
                afficherRecupere(d.fichiers, d.entree);
            })
            .catch(function () { dire(msgRecup, 'Connexion impossible.', false); });
    }

    function recupSauvegarde() {
        const code = recupCode.value.trim();

        if (!/^\d{4}$/.test(code)) {
            return dire(msgRecup, 'Le code doit contenir 4 chiffres.', false);
        }

        fetch('/api/sauvegardes/recuperer', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ code: code })
        })
            .then(function (r) { return r.json(); })
            .then(function (d) {
                if (!d.succes) return dire(msgRecup, d.message || 'Récupération impossible.', false);
                afficherRecupere(d.fichiers, '');
            })
            .catch(function () { dire(msgRecup, 'Connexion impossible.', false); });
    }

    function chargerDansEditeur() {
        if (!recupere) return;

        if (!chargementArme) {
            chargementArme = true;
            btnCharger.textContent = 'Confirmer le remplacement';
            return dire(msgRecup, 'Attention : cela remplace tout le projet actuel. Clique encore pour confirmer.', false);
        }

        if (window.VirtProjet && typeof window.VirtProjet.remplacer === 'function') {
            window.VirtProjet.remplacer(recupere.fichiers);
            dire(msgRecup, 'Projet chargé dans l\'éditeur.', true);
            btnCharger.textContent = 'Charger dans l\'éditeur';
            chargementArme = false;
        }
    }

    function telechargerZip() {
        if (!recupere) return;

        if (!window.JSZip) {
            return dire(msgRecup, 'ZIP indisponible dans ce navigateur.', false);
        }

        const zip = new JSZip();

        Object.keys(recupere.fichiers).forEach(function (c) {
            zip.file(c, recupere.fichiers[c]);
        });

        zip.generateAsync({ type: 'blob' }).then(function (blob) {
            const a = document.createElement('a');
            a.href = URL.createObjectURL(blob);
            a.download = 'virttech-site.zip';
            a.click();
            URL.revokeObjectURL(a.href);
        });
    }

    bouton.addEventListener('click', ouvrirSlide);
    fermer.addEventListener('click', fermerSlide);
    btnPublier.addEventListener('click', publier);
    btnSupprimer.addEventListener('click', supprimer);
    btnSauvegarder.addEventListener('click', sauvegarder);
    btnRecupSite.addEventListener('click', recupSite);
    btnRecupSauvegarde.addEventListener('click', recupSauvegarde);
    btnCharger.addEventListener('click', chargerDansEditeur);
    btnZip.addEventListener('click', telechargerZip);

    btnCopier.addEventListener('click', function () {
        if (!adresse.textContent) return;

        navigator.clipboard.writeText(adresse.textContent)
            .then(function () { dire(statut, 'Lien copié !', true); })
            .catch(function () { dire(statut, 'Copie impossible.', false); });
    });

    btnOuvrir.addEventListener('click', function () {
        if (adresse.textContent) window.open(adresse.textContent, '_blank');
    });

    champCode.addEventListener('blur', verifier);

    window.SiteOuvrir = ouvrirSlide;
    window.SiteFermer = fermerSlide;
});
