// --- pc-barres.js ---
// Espace de code de VirtEmulator PC : les 3 barres.
//   1. Code     : switch de langage + symboles
//   2. Outils   : actions du fichier, slides, outils à venir
//   3. Fichiers : fichiers ouverts, fichier en cours
//
// Ce module gère :
//   - plier / déplier une barre (Alt+1 / 2 / 3, Alt+0 pour toutes)
//   - le défilement clair : flèches, barre fine, flèches du clavier
//   - la poignée de redimensionnement des slides (largeur mémorisée)
//
// Il ne touche PAS au contenu des slides, ni aux fichiers du mobile.

(function () {
    'use strict';

    var CLE_PLIEES = 'virtemulator_barres_pliees';
    var CLE_LARGEUR = 'virtemulator_largeur_panneau';

    var LARGEUR_MIN = 320;
    var LARGEUR_MAX_RATIO = 0.7;

    var BARRES = [];

    // Icônes Font Awesome des 20 mini-projets (plus d'emoji dans les boutons)
    var ICONES_PROJETS = {
        calc: 'fa-calculator',
        login: 'fa-right-to-bracket',
        portfolio: 'fa-briefcase',
        bouton: 'fa-hand-pointer',
        profil: 'fa-user',
        contact: 'fa-envelope',
        galerie: 'fa-images',
        horloge: 'fa-clock',
        compteur: 'fa-hashtag',
        todo: 'fa-list-check',
        menu: 'fa-bars',
        typing: 'fa-keyboard',
        loader: 'fa-spinner',
        accordeon: 'fa-circle-question',
        tabs: 'fa-table-columns',
        modal: 'fa-comment-dots',
        quizHtml: 'fa-bullseye',
        quizCss: 'fa-palette',
        quizJs: 'fa-bolt',
        quizWeb: 'fa-globe'
    };

    function $(id) {
        return document.getElementById(id);
    }

    function rafraichirEditeur() {
        if (window.VirtEditor && typeof window.VirtEditor.refresh === 'function') {
            window.VirtEditor.refresh();
        }
    }

    /* =========================================================
       MINI-PROJETS : libellés propres + icône
       ========================================================= */
    function embellirProjets() {
        var boutons = document.querySelectorAll('.btn-project');

        Array.prototype.forEach.call(boutons, function (bouton) {
            var cle = bouton.getAttribute('data-project');
            var nom = bouton.textContent.trim();

            if (!cle || !nom) return;

            var icone = ICONES_PROJETS[cle] || 'fa-cube';

            bouton.innerHTML = '<i class="fa-solid ' + icone + '" aria-hidden="true"></i>' + nom;
            bouton.title = 'Créer le mini-projet ' + nom;
        });
    }

    /* =========================================================
       BARRES : PLIER / DÉPLIER
       ========================================================= */
    function initialiserBarres() {
        BARRES = [];

        ['code', 'outils', 'fichiers'].forEach(function (cle) {
            var barre = document.querySelector('.barre[data-barre="' + cle + '"]');
            if (!barre) return;

            var etiquette = barre.querySelector('.barre-label');

            var objet = {
                cle: cle,
                nom: etiquette ? etiquette.textContent.trim() : cle,
                barre: barre,
                defile: barre.querySelector('.defile'),
                plier: barre.querySelector('.barre-plier'),
                gauche: barre.querySelector('.barre-fleche[data-fleche="gauche"]'),
                droite: barre.querySelector('.barre-fleche[data-fleche="droite"]')
            };

            if (!objet.defile || !objet.plier) return;

            BARRES.push(objet);
            brancherBarre(objet);
        });

        restaurerPliage();
        majToutesFleches();
    }

    function brancherBarre(b) {
        function pas() {
            return Math.max(160, Math.round(b.defile.clientWidth * 0.7));
        }

        b.plier.addEventListener('click', function () {
            basculerPliage(b);
        });

        if (b.gauche) {
            b.gauche.addEventListener('click', function () {
                b.defile.scrollBy({ left: -pas(), behavior: 'smooth' });
            });
        }

        if (b.droite) {
            b.droite.addEventListener('click', function () {
                b.defile.scrollBy({ left: pas(), behavior: 'smooth' });
            });
        }

        // Défilement au clavier quand la zone est sélectionnée
        b.defile.addEventListener('keydown', function (e) {
            if (e.key === 'ArrowRight') {
                e.preventDefault();
                b.defile.scrollBy({ left: pas(), behavior: 'smooth' });
            } else if (e.key === 'ArrowLeft') {
                e.preventDefault();
                b.defile.scrollBy({ left: -pas(), behavior: 'smooth' });
            } else if (e.key === 'Home') {
                e.preventDefault();
                b.defile.scrollTo({ left: 0, behavior: 'smooth' });
            } else if (e.key === 'End') {
                e.preventDefault();
                b.defile.scrollTo({ left: b.defile.scrollWidth, behavior: 'smooth' });
            }
        });

        // Un bouton qui prend le focus reste visible
        b.defile.addEventListener('focusin', function (e) {
            if (e.target === b.defile) return;
            e.target.scrollIntoView({ block: 'nearest', inline: 'nearest' });
        });

        b.defile.addEventListener('scroll', function () {
            majFleches(b);
        }, { passive: true });
    }

    function majFleches(b) {
        if (!b.gauche || !b.droite) return;

        var max = b.defile.scrollWidth - b.defile.clientWidth;

        if (max <= 4) {
            b.gauche.classList.remove('visible');
            b.droite.classList.remove('visible');
            return;
        }

        b.gauche.classList.toggle('visible', b.defile.scrollLeft > 4);
        b.droite.classList.toggle('visible', b.defile.scrollLeft < max - 4);
    }

    function majToutesFleches() {
        BARRES.forEach(majFleches);
    }

    function basculerPliage(b) {
        appliquerPliage(b, !b.barre.classList.contains('pliee'));
    }

    function appliquerPliage(b, plie) {
        b.barre.classList.toggle('pliee', plie);
        b.plier.setAttribute('aria-expanded', String(!plie));

        // Un menu de langues ouvert n'a plus de sens sur une barre pliée
        if (plie) {
            var menu = $('langMenu');
            var switchLangue = $('btnSwitch');
            if (menu && menu.classList.contains('ouvert')) menu.classList.remove('ouvert');
            if (switchLangue) switchLangue.classList.remove('ouvert');
        }

        enregistrerPliage();
        rendreRallonge();
        majToutesFleches();

        setTimeout(rafraichirEditeur, 260);
    }

    function etatPliees() {
        return BARRES
            .filter(function (b) { return b.barre.classList.contains('pliee'); })
            .map(function (b) { return b.cle; });
    }

    function enregistrerPliage() {
        try {
            localStorage.setItem(CLE_PLIEES, JSON.stringify(etatPliees()));
        } catch (e) { /* stockage plein */ }
    }

    function restaurerPliage() {
        var pliees = [];

        try {
            pliees = JSON.parse(localStorage.getItem(CLE_PLIEES) || '[]') || [];
        } catch (e) {
            pliees = [];
        }

        BARRES.forEach(function (b) {
            if (pliees.indexOf(b.cle) === -1) return;
            b.barre.classList.add('pliee');
            b.plier.setAttribute('aria-expanded', 'false');
        });

        rendreRallonge();
    }

    function rendreRallonge() {
        var zone = $('rallonge');
        if (!zone) return;

        var pliees = BARRES.filter(function (b) {
            return b.barre.classList.contains('pliee');
        });

        zone.innerHTML = '';

        if (!pliees.length) {
            zone.hidden = true;
            return;
        }

        pliees.forEach(function (b) {
            var bouton = document.createElement('button');
            bouton.type = 'button';
            bouton.className = 'pastille';
            bouton.title = 'Rouvrir la barre ' + b.nom;
            bouton.innerHTML = '<i class="fa-solid fa-chevron-down" aria-hidden="true"></i>' + b.nom;

            bouton.addEventListener('click', function () {
                appliquerPliage(b, false);
            });

            zone.appendChild(bouton);
        });

        zone.hidden = false;
    }

    function brancherRaccourcis() {
        document.addEventListener('keydown', function (e) {
            if (!e.altKey || e.ctrlKey || e.metaKey) return;

            // e.key dépend du clavier (AZERTY : Alt+1 donne « & »),
            // e.code suit la position physique de la touche : on accepte les deux.
            var parTouche = { '1': 'code', '2': 'outils', '3': 'fichiers' };
            var parCode = { Digit1: 'code', Digit2: 'outils', Digit3: 'fichiers' };
            var cle = parTouche[e.key] || parCode[e.code];

            if (cle) {
                e.preventDefault();
                BARRES.forEach(function (b) {
                    if (b.cle === cle) basculerPliage(b);
                });
                return;
            }

            if (e.key === '0' || e.code === 'Digit0') {
                e.preventDefault();

                var toutPlie = BARRES.every(function (b) {
                    return b.barre.classList.contains('pliee');
                });

                BARRES.forEach(function (b) {
                    appliquerPliage(b, !toutPlie);
                });
            }
        });
    }

    /* =========================================================
       BARRE 2 : ordre des boutons (pc-boost ajoute les siens)
       ========================================================= */
    function ordonnerOutils() {
        var actions = document.querySelector('.barre-outils .editor-actions');
        if (!actions) return;

        function poids(b) {
            var titre = b.getAttribute('title') || '';

            if (b.id === 'btnFolder') return 0;
            if (b.id === 'btnConsole') return 1;
            if (b.id === 'btnSite') return 2;
            if (b.id === 'btnVersions') return 3;
            if (b.id === 'btnVirtIA') return 4;
            if (b.id === 'btnSaveCode') return 5;
            if (b.id === 'btnExportCode') return 6;

            // Boutons ajoutés par pc-boost
            if (/importer/i.test(titre)) return 7;
            if (/zip/i.test(titre)) return 8;
            if (/formater/i.test(titre)) return 9;
            if (/enregistrer/i.test(titre)) return 10;

            return 20;
        }

        var liste = Array.prototype.map.call(actions.children, function (b, i) {
            return { bouton: b, rang: i, poids: poids(b) };
        });

        liste.sort(function (a, b) {
            return a.poids - b.poids || a.rang - b.rang;
        });

        liste.forEach(function (x) {
            actions.appendChild(x.bouton);
        });
    }

    /* =========================================================
       SLIDES : poignée de redimensionnement
       ========================================================= */
    function appliquerLargeur(largeur) {
        var max = Math.floor(window.innerWidth * LARGEUR_MAX_RATIO);
        var propre = Math.min(max, Math.max(LARGEUR_MIN, Math.round(largeur)));

        document.documentElement.style.setProperty('--pc-panneau', propre + 'px');

        try {
            localStorage.setItem(CLE_LARGEUR, String(propre));
        } catch (e) { /* stockage plein */ }

        rafraichirEditeur();
    }

    function activerRedimensionnement() {
        var panneaux = document.querySelectorAll('.slide-panel, .ia-panel, .fld-panel, .console-panel, .site-panel');

        Array.prototype.forEach.call(panneaux, function (panneau) {
            if (panneau.querySelector('.pc-poignee')) return;

            var poignee = document.createElement('div');
            poignee.className = 'pc-poignee';
            poignee.title = 'Glisser pour redimensionner';
            panneau.appendChild(poignee);

            poignee.addEventListener('pointerdown', function (e) {
                e.preventDefault();

                var depart = e.clientX;
                var largeurDepart = panneau.getBoundingClientRect().width;

                function deplacer(ev) {
                    appliquerLargeur(largeurDepart + (depart - ev.clientX));
                }

                function relacher() {
                    document.removeEventListener('pointermove', deplacer);
                    document.removeEventListener('pointerup', relacher);
                    document.body.classList.remove('pc-redimensionnement');
                }

                document.body.classList.add('pc-redimensionnement');
                document.addEventListener('pointermove', deplacer);
                document.addEventListener('pointerup', relacher);
            });
        });
    }

    function restaurerLargeur() {
        var largeur = 0;

        try {
            largeur = parseInt(localStorage.getItem(CLE_LARGEUR) || '0', 10);
        } catch (e) {
            largeur = 0;
        }

        if (largeur > 0) appliquerLargeur(largeur);
    }

    /* =========================================================
       DÉMARRAGE
       ========================================================= */
    function demarrer() {
        // Le bouton Run est maintenant dans la barre 2 : il doit rester visible
        var run = $('btnPlay');
        if (run) run.style.removeProperty('display');

        embellirProjets();
        initialiserBarres();
        brancherRaccourcis();
        activerRedimensionnement();
        restaurerLargeur();

        // Les largeurs se stabilisent après les polices et les boutons de pc-boost
        setTimeout(function () {
            ordonnerOutils();
            majToutesFleches();
        }, 300);

        setTimeout(function () {
            ordonnerOutils();
            majToutesFleches();
            activerRedimensionnement();
        }, 1200);

        // Un panneau ouvert change la largeur de l'éditeur : on remesure
        if (window.ResizeObserver) {
            var cible = document.querySelector('.emulator-container');
            if (cible) {
                new ResizeObserver(function () {
                    majToutesFleches();
                }).observe(cible);
            }
        }

        window.addEventListener('resize', majToutesFleches);
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', demarrer);
    } else {
        demarrer();
    }
})();
