// --- virtia-ui.js ---
// Coquille de VirtIA (PC) : menu de l'en-tête et ligne de contexte.
// Le moteur du chat reste dans virtia-chat-pc.js.

(function () {
    'use strict';

    function $(id) {
        return document.getElementById(id);
    }

    /* =========================================================
       MENU DE L'EN-TÊTE
       ========================================================= */
    function ouvrirMenu() {
        const menu = $('ia-menu');
        const bouton = $('ia-menu-btn');

        if (!menu) return;

        menu.hidden = false;
        if (bouton) bouton.setAttribute('aria-expanded', 'true');
    }

    function fermerMenu() {
        const menu = $('ia-menu');
        const bouton = $('ia-menu-btn');

        if (!menu || menu.hidden) return;

        menu.hidden = true;
        if (bouton) bouton.setAttribute('aria-expanded', 'false');
    }

    function basculerMenu() {
        const menu = $('ia-menu');
        if (!menu) return;

        if (menu.hidden) ouvrirMenu();
        else fermerMenu();
    }

    /* =========================================================
       LIGNE DE CONTEXTE
       ========================================================= */
    function majContexte() {
        const nom = $('ia-contexte-nom');
        if (!nom) return;

        let actif = '';
        let fichiers = 0;

        try {
            actif = (window.VirtProjet && window.VirtProjet.actif()) || '';

            const tous = (window.VirtProjet && window.VirtProjet.fichiers()) || {};

            fichiers = Object.keys(tous).filter(function (c) {
                return !(window.VirtProjet.estMedia && window.VirtProjet.estMedia(c));
            }).length;
        } catch (e) {
            actif = '';
        }

        if (!actif) {
            nom.textContent = 'le projet';
            return;
        }

        nom.textContent = fichiers > 1
            ? actif + ' · ' + fichiers + ' fichiers'
            : actif;
    }

    /* =========================================================
       BRANCHEMENTS
       ========================================================= */
    function demarrer() {
        const boutonMenu = $('ia-menu-btn');
        const menu = $('ia-menu');

        if (boutonMenu) {
            boutonMenu.addEventListener('click', function (e) {
                e.stopPropagation();
                basculerMenu();
            });
        }

        if (menu) {
            menu.addEventListener('click', function (e) {
                if (e.target.closest('button')) fermerMenu();
            });
        }

        document.addEventListener('click', function (e) {
            if (!e.target.closest || !e.target.closest('.ia-entete')) fermerMenu();
        });

        document.addEventListener('keydown', function (e) {
            if (e.key === 'Escape') fermerMenu();
        });

        // Le contexte suit le fichier actif, sans toucher au contenu des messages
        const ouvrir = $('btnVirtIA');
        if (ouvrir) {
            ouvrir.addEventListener('click', function () {
                setTimeout(majContexte, 0);
            });
        }

        const champ = $('ia-input');
        if (champ) champ.addEventListener('focus', majContexte);

        majContexte();
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', demarrer);
    } else {
        demarrer();
    }
})();
