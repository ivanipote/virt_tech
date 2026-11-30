// --- versions-pc.js ---
// Slide « Sauvegarder mon code » (PC) : 10 versions par projet, rangées sur le serveur.
//
// L'état du projet reste dans emulateur-pc.js : ce module ne fait que
// l'interface et les appels /api/versions.
//   window.VirtVersions.etat()      -> { projetId, nomProjet, entree, instantane }
//   window.VirtVersions.restaurer(instantane, entree)

(function () {
    'use strict';

    var panneau = null;
    var liste = null;
    var compteur = null;
    var message = null;
    var champ = null;
    var bouton = null;

    var versions = [];
    var ouverte = null;      // id de la version dépliée
    var confirmation = null; // id de la version dont la restauration attend un 2e clic
    var enCours = false;
    var maximum = 10;        // limite renvoyée par le serveur

    function $(id) {
        return document.getElementById(id);
    }

    function dire(texte, type) {
        if (!message) return;

        message.textContent = texte || '';
        message.className = 'versions-message' + (type ? ' ' + type : '');
    }

    function dateLisible(iso) {
        var d = new Date(iso);
        if (isNaN(d.getTime())) return '';

        return d.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' }) +
            ' à ' + d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
    }

    function taille(octets) {
        var n = Number(octets) || 0;
        if (n < 1024) return n + ' o';

        return (n / 1024).toFixed(1).replace('.', ',') + ' Ko';
    }

    function etatProjet() {
        if (!window.VirtVersions) return null;

        try {
            return window.VirtVersions.etat();
        } catch (e) {
            return null;
        }
    }

    /* =========================================================
       OUVERTURE / FERMETURE
       ========================================================= */
    function ouvrir() {
        if (!panneau) return;

        if (window.Panneaux) window.Panneaux.noter('versions');
        if (typeof window.VirtFermerAutres === 'function') window.VirtFermerAutres('versions');

        var etat = etatProjet();

        dire(etat && etat.projetId ? '' : 'Ouvre un projet pour le sauvegarder.', etat && etat.projetId ? '' : 'ko');

        ouverte = null;
        confirmation = null;

        panneau.classList.add('ouvert');

        if (typeof window.MajClassePanneau === 'function') window.MajClassePanneau();

        charger();
    }

    function fermer() {
        if (!panneau) return;

        panneau.classList.remove('ouvert');

        if (typeof window.MajClassePanneau === 'function') window.MajClassePanneau();
    }

    /* =========================================================
       CHARGEMENT DE LA LISTE
       ========================================================= */
    async function charger() {
        var etat = etatProjet();

        if (!etat || !etat.projetId) {
            versions = [];
            rendre();
            return;
        }

        essayer('chargement');

        try {
            var reponse = await fetch('/api/versions?projet=' + encodeURIComponent(etat.projetId), {
                credentials: 'same-origin'
            });

            var data = await reponse.json().catch(function () { return {}; });

            if (reponse.status === 401) {
                versions = [];
                rendre();
                dire('Connecte-toi pour retrouver tes versions.', 'ko');
                return;
            }

            if (!reponse.ok || !data.succes) {
                throw new Error(data.message || 'Chargement impossible.');
            }

            versions = Array.isArray(data.versions) ? data.versions : [];
            if (typeof data.maximum === 'number') maximum = data.maximum;

            rendre();
            dire('', '');
        } catch (e) {
            versions = [];
            rendre();
            dire(e.message || 'Chargement impossible.', 'ko');
        }
    }

    function essayer(quoi) {
        if (quoi === 'chargement') dire('Chargement des versions…', '');
    }

    /* =========================================================
       AFFICHAGE
       ========================================================= */
    function rendre() {
        if (!liste || !compteur) return;

        compteur.textContent = versions.length + ' / ' + maximum;
        liste.innerHTML = '';

        if (!versions.length) {
            var vide = document.createElement('p');
            vide.className = 'versions-vide';
            vide.textContent = 'Aucune version pour l’instant. Clique sur « Sauvegarder une version » pour créer la première.';
            liste.appendChild(vide);
            return;
        }

        versions.forEach(function (v) {
            liste.appendChild(construireVersion(v));
        });
    }

    function construireVersion(v) {
        var bloc = document.createElement('div');
        bloc.className = 'version' + (ouverte === v.id ? ' ouverte' : '');

        var ligne = document.createElement('button');
        ligne.type = 'button';
        ligne.className = 'version-ligne';
        ligne.title = 'Déplier la version du ' + dateLisible(v.cree_le);

        var puce = document.createElement('span');
        puce.className = 'version-puce';

        var infos = document.createElement('span');
        infos.className = 'version-infos';

        var date = document.createElement('span');
        date.className = 'version-date';
        date.textContent = dateLisible(v.cree_le);

        var note = document.createElement('span');
        note.className = 'version-note';
        note.textContent = v.commentaire || 'Sans commentaire';

        infos.append(date, note);

        var poids = document.createElement('span');
        poids.className = 'version-poids';
        poids.textContent = taille(v.poids);

        var chevron = document.createElement('i');
        chevron.className = 'fa-solid fa-chevron-down version-chevron';
        chevron.setAttribute('aria-hidden', 'true');

        ligne.append(puce, infos, poids, chevron);

        ligne.addEventListener('click', function () {
            ouverte = ouverte === v.id ? null : v.id;
            confirmation = null;
            rendre();
        });

        var actions = document.createElement('div');
        actions.className = 'version-actions';

        var restaurer = document.createElement('button');
        restaurer.type = 'button';
        restaurer.className = 'version-btn' + (confirmation === v.id ? ' confirmer' : '');
        restaurer.innerHTML = '<i class="fa-solid ' + (confirmation === v.id ? 'fa-check' : 'fa-rotate-left') + '" aria-hidden="true"></i>' +
            (confirmation === v.id ? 'Confirmer' : 'Restaurer');

        restaurer.addEventListener('click', function () { demanderRestauration(v); });

        var zip = document.createElement('button');
        zip.type = 'button';
        zip.className = 'version-btn';
        zip.innerHTML = '<i class="fa-solid fa-file-zipper" aria-hidden="true"></i>ZIP';
        zip.addEventListener('click', function () { telechargerZip(v, zip); });

        actions.append(restaurer, zip);

        bloc.append(ligne, actions);

        return bloc;
    }

    /* =========================================================
       ENREGISTRER UNE VERSION
       ========================================================= */
    async function enregistrer() {
        if (enCours) return;

        var etat = etatProjet();

        if (!etat || !etat.projetId) {
            dire('Ouvre un projet pour le sauvegarder.', 'ko');
            return;
        }

        enCours = true;
        if (bouton) bouton.disabled = true;
        dire('Enregistrement…', '');

        try {
            var reponse = await fetch('/api/versions', {
                method: 'POST',
                credentials: 'same-origin',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    projetId: etat.projetId,
                    nomProjet: etat.nomProjet,
                    entree: etat.entree,
                    commentaire: champ ? champ.value.trim() : '',
                    instantane: etat.instantane
                })
            });

            var data = await reponse.json().catch(function () { return {}; });

            if (reponse.status === 401) {
                dire('Connecte-toi pour sauvegarder ton code.', 'ko');
                return;
            }

            if (!reponse.ok || !data.succes) {
                throw new Error(data.message || 'Sauvegarde impossible.');
            }

            if (champ) champ.value = '';

            var nombre = typeof data.nombre === 'number' ? data.nombre : null;
            dire('Version enregistrée' + (nombre ? ' (' + nombre + ' / ' + maximum + ')' : '') + '.', 'ok');

            if (typeof window.virtToast === 'function') window.virtToast('Version sauvegardée');

            await charger();
        } catch (e) {
            dire(e.message || 'Sauvegarde impossible.', 'ko');
        } finally {
            enCours = false;
            if (bouton) bouton.disabled = false;
        }
    }

    /* =========================================================
       RESTAURER (2 clics)
       ========================================================= */
    function demanderRestauration(v) {
        if (confirmation !== v.id) {
            confirmation = v.id;
            ouverte = v.id;
            rendre();
            return;
        }

        confirmation = null;
        restaurer(v);
    }

    async function restaurer(v) {
        dire('Restauration…', '');

        try {
            var reponse = await fetch('/api/versions/' + encodeURIComponent(v.id), {
                credentials: 'same-origin'
            });

            var data = await reponse.json().catch(function () { return {}; });

            if (!reponse.ok || !data.succes) {
                throw new Error(data.message || 'Restauration impossible.');
            }

            if (!window.VirtVersions || typeof window.VirtVersions.restaurer !== 'function') {
                throw new Error('Éditeur indisponible.');
            }

            window.VirtVersions.restaurer(data.instantane, data.entree || v.entree);

            rendre();
            dire('Version du ' + dateLisible(v.cree_le) + ' restaurée.', 'ok');

            if (typeof window.virtToast === 'function') window.virtToast('Version restaurée');
        } catch (e) {
            dire(e.message || 'Restauration impossible.', 'ko');
        }
    }

    /* =========================================================
       TÉLÉCHARGER EN ZIP
       ========================================================= */
    async function telechargerZip(v, boutonZip) {
        if (!window.JSZip) {
            dire('ZIP indisponible (JSZip non chargé).', 'ko');
            return;
        }

        var ancien = boutonZip.innerHTML;
        boutonZip.disabled = true;
        boutonZip.textContent = 'Préparation…';

        try {
            var reponse = await fetch('/api/versions/' + encodeURIComponent(v.id), {
                credentials: 'same-origin'
            });

            var data = await reponse.json().catch(function () { return {}; });

            if (!reponse.ok || !data.succes) {
                throw new Error(data.message || 'Téléchargement impossible.');
            }

            var fichiers = (data.instantane && data.instantane.files) || {};
            var zip = new JSZip();

            Object.keys(fichiers).forEach(function (chemin) {
                zip.file(chemin, fichiers[chemin]);
            });

            var blob = await zip.generateAsync({ type: 'blob' });
            var url = URL.createObjectURL(blob);

            var lien = document.createElement('a');
            lien.href = url;
            lien.download = (data.nom_projet || 'projet') + '-' + String(v.cree_le).slice(0, 10) + '.zip';
            document.body.appendChild(lien);
            lien.click();
            lien.remove();

            setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
            dire('ZIP téléchargé.', 'ok');
        } catch (e) {
            dire(e.message || 'Téléchargement impossible.', 'ko');
        } finally {
            boutonZip.disabled = false;
            boutonZip.innerHTML = ancien;
        }
    }

    /* =========================================================
       DÉMARRAGE
       ========================================================= */
    function demarrer() {
        panneau = $('versionsPanel');
        if (!panneau) return;

        liste = $('versionsListe');
        compteur = $('versionsCompteur');
        message = $('versionsMessage');
        champ = $('versionsCommentaire');
        bouton = $('versionsEnregistrer');

        var fermerBtn = $('versionsFermer');
        if (fermerBtn) fermerBtn.addEventListener('click', function () {
            fermer();
            if (window.Panneaux) window.Panneaux.reinitialiser();
        });

        var ouvrirBtn = $('btnVersions');
        if (ouvrirBtn) ouvrirBtn.addEventListener('click', ouvrir);

        if (bouton) bouton.addEventListener('click', enregistrer);

        if (champ) {
            champ.addEventListener('keydown', function (e) {
                if (e.key === 'Enter') {
                    e.preventDefault();
                    enregistrer();
                }
            });
        }

        document.addEventListener('keydown', function (e) {
            if (e.key === 'Escape' && panneau.classList.contains('ouvert')) fermer();
        });
    }

    window.VersionsOuvrir = ouvrir;
    window.VersionsFermer = fermer;

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', demarrer);
    } else {
        demarrer();
    }
})();
