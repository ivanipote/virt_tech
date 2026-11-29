// --- site-publie.js ---
// Slide « Rendre mon site accessible en ligne » (PC).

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

    const BASE = location.origin;
    let suppressionArmee = false;

    function alea(alphabet, taille) {
        let s = '';
        for (let i = 0; i < taille; i++) {
            s += alphabet[Math.floor(Math.random() * alphabet.length)];
        }
        return s;
    }

    function fichiersTexte() {
        if (!window.VirtProjet) return {};

        const tous = window.VirtProjet.fichiers() || {};
        const gardes = {};

        Object.keys(tous).forEach(function (c) {
            if (window.VirtProjet.estMedia && window.VirtProjet.estMedia(c)) return;
            if (!/\.(html?|css|js|json|txt|md|svg|xml)$/i.test(c)) return;
            gardes[c] = String(tous[c]);
        });

        return gardes;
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

    function majLien(slug) {
        if (!slug) {
            lien.hidden = true;
            return;
        }

        adresse.textContent = BASE + '/l/' + slug + '/';
        lien.hidden = false;
    }

    function dire(texte, enLigne) {
        statut.textContent = texte;
        statut.classList.toggle('en-ligne', !!enLigne);
    }

    function verifier() {
        const slug = champCode.value.trim().toLowerCase();
        if (!slug) return;

        fetch('/api/sites/' + encodeURIComponent(slug))
            .then(function (r) { return r.json(); })
            .then(function (d) {
                if (d.succes) {
                    dire('En ligne — dernière mise à jour : ' +
                        new Date(d.site.maj_le).toLocaleDateString('fr-FR') +
                        ' · page d\'ouverture : ' + d.site.entree, true);
                    majLien(slug);
                    btnSupprimer.hidden = false;
                } else {
                    dire('Ce projet n\'est pas encore en ligne.', false);
                    majLien(null);
                    btnSupprimer.hidden = true;
                }
            })
            .catch(function () {
                dire('Impossible de vérifier le statut.', false);
            });
    }

    function ouvrirSlide() {
        if (window.Panneaux) window.Panneaux.noter('site');
        if (typeof window.VirtFermerAutres === 'function') window.VirtFermerAutres('site');

        if (!champSecret.value) champSecret.value = alea('ABCDEFGHJKMNPQRSTUVWXYZ23456789', 8);
        if (!champCode.value) champCode.value = 'v-' + alea('abcdefghjkmnpqrstuvwxyz23456789', 6);

        remplirEntrees();
        suppressionArmee = false;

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

        if (!/^[a-z0-9][a-z0-9-]{1,58}[a-z0-9]$/.test(slug)) {
            return dire('Code du site invalide : 3 à 60 caractères, minuscules, chiffres, tirets.', false);
        }

        if (code.length < 4) {
            return dire('Le code secret doit faire au moins 4 caractères.', false);
        }

        if (!entree) {
            return dire('Choisis une page d\'accueil.', false);
        }

        btnPublier.disabled = true;
        dire('Publication en cours…', false);

        fetch('/api/sites', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ slug: slug, code: code, entree: entree, fichiers: fichiers })
        })
            .then(function (r) { return r.json(); })
            .then(function (d) {
                if (!d.succes) return dire(d.message || 'Publication impossible.', false);

                dire('En ligne ! Partage ce lien : ' + BASE + d.url, true);
                majLien(slug);
                btnSupprimer.hidden = false;
            })
            .catch(function () { dire('Connexion impossible.', false); })
            .finally(function () { btnPublier.disabled = false; });
    }

    function supprimer() {
        const slug = champCode.value.trim().toLowerCase();

        if (!suppressionArmee) {
            suppressionArmee = true;
            return dire('Clique encore sur Supprimer pour confirmer.', false);
        }

        fetch('/api/sites/' + encodeURIComponent(slug), {
            method: 'DELETE',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ code: champSecret.value.trim() })
        })
            .then(function (r) { return r.json(); })
            .then(function (d) {
                suppressionArmee = false;

                if (!d.succes) return dire(d.message || 'Suppression impossible.', false);

                dire('Site supprimé.', false);
                majLien(null);
                btnSupprimer.hidden = true;
            })
            .catch(function () { dire('Connexion impossible.', false); });
    }

    bouton.addEventListener('click', ouvrirSlide);
    fermer.addEventListener('click', fermerSlide);

    btnPublier.addEventListener('click', publier);
    btnSupprimer.addEventListener('click', supprimer);

    btnCopier.addEventListener('click', function () {
        if (!adresse.textContent) return;

        navigator.clipboard.writeText(adresse.textContent)
            .then(function () { dire('Lien copié !', true); })
            .catch(function () { dire('Copie impossible.', false); });
    });

    btnOuvrir.addEventListener('click', function () {
        if (adresse.textContent) window.open(adresse.textContent, '_blank');
    });

    champCode.addEventListener('blur', verifier);

    window.SiteOuvrir = ouvrirSlide;
    window.SiteFermer = fermerSlide;
});
