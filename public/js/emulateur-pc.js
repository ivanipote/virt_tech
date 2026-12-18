// --- emulateur.js ---
// Cœur de VirtEmulator MOBILE : CodeMirror, fichiers, slide, téléphones,
// navigation, paramètres, horloge, chrono, save/export.
//
// + DÉTECTION PC : affiche un overlay "Mauvaise version détectée"
// + Détecte si l'utilisateur est sur PC (>= 900px) et bloque l'accès mobile.

document.addEventListener("DOMContentLoaded", function() {
    'use strict';

    // ==========================================
    // DÉTECTION PC — OVERLAY
    // ==========================================
    const estPC = window.matchMedia('(min-width: 900px)').matches;

    // PC : pas d'overlay, on utilise l'éditeur complet

    function afficherOverlayPC() {
        // Éviter les doublons
        if (document.getElementById('pcOverlay')) return;

        // Cacher le contenu mobile
        const mainLayout = document.querySelector('.main-layout');
        if (mainLayout) mainLayout.style.display = 'none';

        const btnPlay = document.getElementById('btnPlay');
        if (btnPlay) btnPlay.style.display = 'none';

        const slidePanel = document.getElementById('slidePanel');
        if (slidePanel) slidePanel.style.display = 'none';

        const slideOverlay = document.getElementById('slideOverlay');
        if (slideOverlay) slideOverlay.style.display = 'none';

        // Bloquer le scroll
        document.body.style.overflow = 'hidden';

        // Créer l'overlay
        const overlay = document.createElement('div');
        overlay.id = 'pcOverlay';
        overlay.className = 'pc-overlay';
        overlay.innerHTML = `
            <div class="pc-modal">
                <div class="pc-icon">
                    <i class="fa-solid fa-desktop"></i>
                </div>
                <div class="pc-content">
                    <h3>Mauvaise version détectée</h3>
                    <p>Tu utilises VirtEmulator Mobile sur PC. Pour une meilleure expérience, utilise la version PC.</p>
                    <a href="/virtemulator-pc" class="pc-btn">
                        <i class="fa-solid fa-arrow-right"></i>
                        Aller sur VirtEmulator PC
                    </a>
                </div>
            </div>
        `;
        document.body.appendChild(overlay);
    }

    // ==========================================
    // ÉTAT GLOBAL
    // ==========================================
    let files = {};
    let dossiers = [];                  // dossiers vides (chemins)
    const dossiersFermes = new Set();   // dossiers repliés dans le slide
    const mediasUrls = new Map();       // chemin -> URL blob (images / vidéos)
    let activeFile = "index.html";
    let ouverts = [];

    // ==========================================
    // PROJETS (Folder) : rangés sur le compte
    // ==========================================
    // Les projets suivent le compte : on les retrouve sur un autre navigateur.
    // Le navigateur garde une copie locale (clé préfixée par l'id du compte)
    // et pousse les modifications au serveur 1,5 s après la dernière frappe.
    const MAX_PROJETS = 3;
    const CLE_PROJETS = 'virtemulator_projets';
    const CLE_PROJET_ACTIF = 'virtemulator_projet_actif';
    const PREFIXE_DONNEES = 'virtemulator_projet_';
    const CLE_COMPTE = 'virtemulator_compte';

    let uid = null;          // id du compte connecté
    let projets = [];        // [{ id, nom, entree, cree, maj }]
    let projetActif = null;  // id du projet ouvert
    let fldVue = 'liste';    // 'liste' ou 'projet'
    let fldVueAffichee = null; // pour la transition entre les deux pages
    let minuteurEnvoi = null;

    const CONTENU_DEPART = {
        'index.html': '<!DOCTYPE html>\n<html lang="fr">\n<head>\n  <meta charset="UTF-8">\n  <title>Mon projet</title>\n  <link rel="stylesheet" href="css/style.css">\n</head>\n<body>\n  <h1>Bonjour VirtTech</h1>\n  <script src="js/app.js"></script>\n</body>\n</html>',
        'css/style.css': 'body {\n  font-family: system-ui, sans-serif;\n  background: #161F27;\n  color: #fff;\n  padding: 40px;\n}\n\nh1 {\n  color: #D4AF37;\n}\n',
        'js/app.js': 'console.log("Prêt.");\n'
    };

    // API lecture seule pour VirtIA
    window.VirtProjet = {
        fichiers: function () { return files; },
        actif: function () { return activeFile; },
        arbre: function () { return construireArbre(); },
        resoudre: function (base, href) { return resoudreChemin(base, href); },
        estMedia: function (chemin) { return estMedia(chemin); },
        ecrire: function (chemin, contenu) { ecrireFichier(chemin, contenu); },
        dossier: function (chemin) {
            const propre = String(chemin || '').replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
            if (!propre) return;

            if (dossiers.indexOf(propre) === -1) dossiers.push(propre);
            sauvegarder();

            rendreDossier();
        },
        supprimer: function (chemin) {
            const propre = String(chemin || '').replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
            if (!propre) return;

            if (files[propre] !== undefined) {
                supprimerFichier(propre);
                return;
            }

            const prefixe = propre + '/';
            Object.keys(files).forEach(function (c) {
                if (c.indexOf(prefixe) === 0) delete files[c];
            });

            dossiers = dossiers.filter(function (d) {
                return d !== propre && d.indexOf(prefixe) !== 0;
            });

            sauvegarder();
            mettreAJourOnglets();
            rendreDossier();
        },
        renommer: function (ancien, nouveau) {
            const a = String(ancien || '').replace(/\\/g, '/');
            const n = String(nouveau || '').replace(/\\/g, '/');
            if (!a || !n || a === n) return;

            if (files[a] !== undefined) {
                files[n] = files[a];
                delete files[a];
                if (activeFile === a) activeFile = n;
            }

            const prefixe = a + '/';
            Object.keys(files).forEach(function (c) {
                if (c.indexOf(prefixe) === 0) {
                    files[n + '/' + c.slice(a.length + 1)] = files[c];
                    delete files[c];
                }
            });

            dossiers = dossiers.map(function (d) {
                if (d === a) return n;
                if (d.indexOf(prefixe) === 0) return n + d.slice(a.length);
                return d;
            });

            sauvegarder();
            mettreAJourOnglets();
            rendreDossier();
        },
        importer: function (objets) {
            Object.keys(objets || {}).forEach(function (c) { files[c] = String(objets[c]); });
            sauvegarder();
            mettreAJourOnglets();
            rendreDossier();
            rafraichirNavigateurSiOuvert();
        },
        remplacer: function (objets) {
            Object.keys(files).forEach(function (c) { delete files[c]; });
            Object.keys(objets || {}).forEach(function (c) { files[c] = String(objets[c]); });

            sauvegarder();
            mettreAJourOnglets();
            rendreDossier();

            const premier = objets && objets['index.html'] !== undefined ? 'index.html' : Object.keys(objets || {})[0];
            ouverts = ouverts.filter(function (c) { return files[c] !== undefined; });
            sauvegarder();
            if (premier) ouvrirFichier(premier);
        }
    };
    // API pour le slide « Sauvegarder mon code » (versions en ligne)
    window.VirtVersions = {
        etat: function () {
            const p = projetParId(projetActif);

            return {
                projetId: projetActif,
                nomProjet: p ? p.nom : 'Projet',
                entree: p ? p.entree : 'index.html',
                instantane: donneesActuelles()
            };
        },

        restaurer: function (instantane, entree) {
            if (!instantane || typeof instantane !== 'object') return false;

            const nouveaux = {};
            Object.keys(instantane.files || {}).forEach(function (c) {
                nouveaux[c] = String(instantane.files[c]);
            });

            if (!Object.keys(nouveaux).length) return false;

            files = nouveaux;
            dossiers = Array.isArray(instantane.dossiers) ? instantane.dossiers.slice() : [];

            ouverts = (Array.isArray(instantane.ouverts) ? instantane.ouverts : [])
                .filter(function (c) { return files[c] !== undefined; });

            const demande = entree || (projetParId(projetActif) || {}).entree;

            activeFile = (typeof instantane.actif === 'string' && files[instantane.actif] !== undefined)
                ? instantane.actif
                : (demande && files[demande] !== undefined ? demande : Object.keys(files)[0]);

            dossiersFermes.clear();
            (Array.isArray(instantane.dossiersFermes) ? instantane.dossiersFermes : []).forEach(function (c) {
                dossiersFermes.add(c);
            });

            // La page d'accueil de la version restaurée redevient celle du projet
            const p = projetParId(projetActif);
            if (p && entree && files[entree] !== undefined) {
                p.entree = entree;
                p.maj = new Date().toISOString();
                ecrireIndex();
            }

            sauvegarder();
            chargerMedias();
            rafraichirEditeurProjet();

            return true;
        }
    };

    let editor;
    let zoomLevel = 1;
    let debounceTimer;
    let modeNuit = false;
    let modeleActif = 'samsung';
    let chromeMasque = false;
    let pageActive = 'launcher';
    let historique = ["index.html"];
    let indexHistorique = 0;
    let chronoEnCours = false;
    let chronoStartTime = 0;
    let chronoElapsed = 0;
    let chronoInterval = null;

    // ==========================================
    // ÉLÉMENTS DOM
    // ==========================================
    const slideOverlay = document.getElementById('slideOverlay');
    const slidePanel = document.getElementById('slidePanel');
    const btnFermerSlide = document.getElementById('btnFermerSlide');
    const btnAccueilHeader = document.getElementById('btnAccueil');
    const btnZoomIn = document.getElementById('btnZoomIn');
    const btnZoomOut = document.getElementById('btnZoomOut');
    const btnToggleChrome = document.getElementById('btnToggleChrome');
    const iconToggleChrome = document.getElementById('iconToggleChrome');
    const phoneSamsung = document.getElementById('phoneSamsung');
    const phoneIphone = document.getElementById('phoneIphone');

    // ==========================================
    // CODE DE BIENVENUE
    // ==========================================
    const CODE_BIENVENUE = `<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="UTF-8">
  <title>VirtEmulator</title>
  <style>
    body { margin: 0; height: 100vh; display: flex; flex-direction: column; justify-content: center; align-items: center; background: #1a1a1a; color: white; font-family: 'Segoe UI', sans-serif; text-align: center; padding: 20px; }
    img { width: 120px; height: 120px; margin-bottom: 20px; border-radius: 20px; box-shadow: 0 10px 20px rgba(0,0,0,0.5); }
    h1 { color: #D4AF37; font-size: 1.5rem; margin-bottom: 10px; }
    p { color: #aaa; font-size: 0.9rem; line-height: 1.5; max-width: 250px; }
    .badge { margin-top: 20px; padding: 5px 15px; border: 1px solid #444; border-radius: 20px; font-size: 0.8rem; color: #888; }
  </style>
</head>
<body>
  <img src="https://virttech.site/virtemulator-logo.png" alt="Logo VirtEmulator">
  <h1>Bienvenue sur VirtEmulator</h1>
  <p>Commence à écrire ton code dans l'éditeur.</p>
  <div class="badge">VirtTech - Apprends, crée, partage</div>
</body>
</html>`;

    // ==========================================
    // UTILITAIRES
    // ==========================================
    function normaliserNom(nom) {
        if (!nom) return "";
        nom = nom.replace(' (introuvable)', '').trim();
        return nom.indexOf('.') === -1 ? nom + '.html' : nom;
    }

    function getPrefix() {
        return modeleActif === 'iphone' ? 'iphone' : 'samsung';
    }

    function getEl(suffixe) {
        return document.getElementById(getPrefix() + '-' + suffixe);
    }

    // ==========================================
    // PROJETS : stockage, chargement, ouverture
    // ==========================================
    function lireStockage(cle, defaut) {
        try {
            const brut = localStorage.getItem(cle);
            if (brut === null) return defaut;
            const valeur = JSON.parse(brut);
            return valeur === null ? defaut : valeur;
        } catch (e) {
            return defaut;
        }
    }

    function ecrireStockage(cle, valeur) {
        try {
            localStorage.setItem(cle, JSON.stringify(valeur));
            return true;
        } catch (e) {
            console.error('Stockage plein :', e);
            return false;
        }
    }

    function nouvelId() {
        return 'p_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    }

    function projetParId(id) {
        return projets.filter(function (p) { return p.id === id; })[0] || null;
    }

    // Les clés locales sont propres à chaque compte
    function cleProjets() {
        return CLE_PROJETS + (uid ? '_' + uid : '');
    }

    function cleActif() {
        return CLE_PROJET_ACTIF + (uid ? '_' + uid : '');
    }

    function cleDonnees(id) {
        return PREFIXE_DONNEES + (uid ? uid + '_' : '') + id;
    }

    function ecrireIndex() {
        ecrireStockage(cleProjets(), projets);
    }

    function dateLisible(iso) {
        if (!iso) return '';
        const d = new Date(iso);
        if (isNaN(d.getTime())) return '';

        return d.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' }) +
            ' à ' + d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
    }

    // État courant de l'éditeur, tel qu'il sera rangé dans le projet
    function donneesActuelles() {
        return {
            files: files,
            dossiers: dossiers,
            ouverts: ouverts,
            actif: activeFile,
            dossiersFermes: Array.from(dossiersFermes)
        };
    }

    let revisionLocale = 0;
    let envoiEnCours = false;

    function sauvegarder() {
        if (!projetActif) return;

        revisionLocale++;
        ecrireStockage(cleDonnees(projetActif), donneesActuelles());

        const p = projetParId(projetActif);
        if (p) {
            p.maj = new Date().toISOString();
            p.modifie = true;
            ecrireIndex();
        }

        // Envoi vers le compte, groupé (1,5 s après la dernière frappe)
        planifierEnvoi();
    }

    // Installe les données d'un projet dans l'éditeur
    function appliquerDonneesProjet(donnees) {
        const p = projetParId(projetActif);

        files = (donnees && donnees.files && typeof donnees.files === 'object' && !Array.isArray(donnees.files))
            ? donnees.files
            : { 'index.html': '' };

        dossiers = (donnees && Array.isArray(donnees.dossiers)) ? donnees.dossiers : [];

        ouverts = (donnees && Array.isArray(donnees.ouverts))
            ? donnees.ouverts.filter(function (c) { return typeof c === 'string' && files[c] !== undefined; })
            : [];

        activeFile = (donnees && donnees.actif && files[donnees.actif] !== undefined)
            ? donnees.actif
            : (p && files[p.entree] !== undefined ? p.entree : null);

        if (!activeFile) {
            activeFile = files['index.html'] !== undefined ? 'index.html' : (Object.keys(files)[0] || 'index.html');
        }

        dossiersFermes.clear();
        (donnees && Array.isArray(donnees.dossiersFermes) ? donnees.dossiersFermes : []).forEach(function (c) {
            dossiersFermes.add(c);
        });
    }

    // ---------- Compte et synchronisation ----------
    async function chargerCompte() {
        const cache = lireStockage(CLE_COMPTE, null);

        try {
            const reponse = await fetch('/api/auth/moi', { credentials: 'same-origin' });

            if (reponse.ok) {
                const data = await reponse.json();

                if (data && data.utilisateur && data.utilisateur.id) {
                    uid = data.utilisateur.id;
                    ecrireStockage(CLE_COMPTE, uid);
                    return;
                }
            }
        } catch (e) {
            // hors ligne : on garde le dernier compte connu
        }

        uid = cache;
    }

    async function listeProjetsServeur() {
        if (!uid) return null;

        try {
            const reponse = await fetch('/api/projets', { credentials: 'same-origin' });
            const data = await reponse.json().catch(function () { return {}; });

            if (!reponse.ok || !data.succes) return null;

            return Array.isArray(data.projets) ? data.projets : [];
        } catch (e) {
            return null; // hors ligne
        }
    }

    async function lireProjetServeur(id) {
        if (!uid) return null;

        try {
            const reponse = await fetch('/api/projets/' + encodeURIComponent(id), { credentials: 'same-origin' });
            const data = await reponse.json().catch(function () { return {}; });

            if (!reponse.ok || !data.succes || !data.projet) return null;

            return data.projet;
        } catch (e) {
            return null;
        }
    }

    function planifierEnvoi() {
        if (!uid) return;

        if (minuteurEnvoi) clearTimeout(minuteurEnvoi);

        minuteurEnvoi = setTimeout(function () {
            minuteurEnvoi = null;
            if (projetActif) pousserProjet(projetActif);
        }, 1500);
    }

    function envoyerMaintenant() {
        if (minuteurEnvoi) {
            clearTimeout(minuteurEnvoi);
            minuteurEnvoi = null;
        }

        if (projetActif && uid) pousserProjet(projetActif);
    }

    async function pousserProjet(id) {
        const p = projetParId(id);
        if (!p || !uid) return;

        const revision = revisionLocale;
        envoiEnCours = true;

        const donnees = (id === projetActif) ? donneesActuelles() : lireStockage(cleDonnees(id), null);
        if (!donnees) return;

        try {
            const reponse = await fetch('/api/projets/' + encodeURIComponent(id), {
                method: 'PUT',
                credentials: 'same-origin',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ nom: p.nom, entree: p.entree, donnees: donnees })
            });

            const data = await reponse.json().catch(function () { return {}; });

            if (reponse.ok && data.succes && data.projet) {
                p.majServeur = data.projet.maj_le || p.majServeur;
                envoiEnCours = false;

                if (revision === revisionLocale) p.modifie = false;

                ecrireIndex();
                return;
            }

            if (reponse.status === 401) return; // non connecté : le local reste

            console.warn('[projets]', data.message || 'envoi impossible');
        } catch (e) {
            // hors ligne : le local reste la référence
        }

        envoiEnCours = false;
    }

    // Aligne le projet local sur la version du compte quand elle est plus récente
    async function rafraichirDepuisServeur(id, appliquer) {
        if (id === projetActif && (envoiEnCours || (projetParId(id) || {}).modifie)) {
            return false; // un travail local attend d'être envoyé : on ne l'écrase pas
        }

        const distant = await lireProjetServeur(id);
        if (!distant) return false;

        const p = projetParId(id);
        const local = lireStockage(cleDonnees(id), null);

        const derniereServeurConnue = p && p.majServeur ? new Date(p.majServeur).getTime() : 0;
        const majLocale = p && p.maj ? new Date(p.maj).getTime() : 0;
        const majDistante = distant.maj_le ? new Date(distant.maj_le).getTime() : 0;

        const serveurPlusRecent = derniereServeurConnue
            ? majDistante > derniereServeurConnue
            : majDistante > majLocale;

        if (!local || serveurPlusRecent) {
            ecrireStockage(cleDonnees(id), distant.donnees);

            if (p) {
                p.maj = distant.maj_le || p.maj;
                p.majServeur = distant.maj_le || p.majServeur;
                p.nom = distant.nom || p.nom;
                p.entree = distant.entree || p.entree;
                p.modifie = false;
                ecrireIndex();
            }

            if (appliquer && id === projetActif) appliquerDonneesProjet(distant.donnees);

            return true;
        }

        return false;
    }

    async function chargerProjets() {
        await chargerCompte();

        let index = lireStockage(cleProjets(), null);
        let actifAncien = null;

        // 1. Reprise des données d'avant le compte
        if (!Array.isArray(index)) {
            const ancien = lireStockage(CLE_PROJETS, null);

            if (Array.isArray(ancien)) {
                actifAncien = lireStockage(CLE_PROJET_ACTIF, null);
                index = adopterAnciennesDonnees(ancien);
            } else {
                index = migrerAncienProjetUnique();
            }
        }

        projets = Array.isArray(index) ? index : [];

        // 2. Le compte fait foi pour la liste
        const liste = await listeProjetsServeur();

        if (Array.isArray(liste)) {
            if (liste.length) {
                // Projets créés localement mais pas encore arrivés sur le compte
                const pasEncoreEnvoyes = projets.filter(function (l) {
                    return !liste.some(function (s) { return s.projet_id === l.id; });
                });

                projets = liste.map(function (s) {
                    const local = projets.filter(function (x) { return x.id === s.projet_id; })[0];
                    const localePlusRecente = local && local.maj && new Date(local.maj) > new Date(s.maj_le);

                    return {
                        id: s.projet_id,
                        nom: s.nom,
                        entree: s.entree,
                        cree: s.cree_le,
                        maj: localePlusRecente ? local.maj : s.maj_le
                    };
                }).concat(pasEncoreEnvoyes);

                ecrireIndex();
                pasEncoreEnvoyes.forEach(function (p) { pousserProjet(p.id); });
            } else if (projets.length) {
                // Premier passage sur le serveur : on y envoie les projets locaux
                projets.forEach(function (p) { pousserProjet(p.id); });
            } else {
                // Compte sans aucun projet : on lui en ouvre un
                creerProjetInitial();
            }
        }

        // 3. Projet ouvert
        projetActif = lireStockage(cleActif(), null) || actifAncien;

        if (!projetActif || !projetParId(projetActif)) {
            projetActif = projets.length ? projets[0].id : null;
        }

        appliquerDonneesProjet(projetActif ? lireStockage(cleDonnees(projetActif), null) : null);

        if (projetActif) {
            ecrireStockage(cleActif(), projetActif);
            await rafraichirDepuisServeur(projetActif, true);
        }
    }

    // Projet de départ d'un compte tout neuf (aucune fenêtre, aucun message)
    function creerProjetInitial() {
        const id = nouvelId();
        const maintenant = new Date().toISOString();

        const contenu = {};
        Object.keys(CONTENU_DEPART).forEach(function (c) { contenu[c] = CONTENU_DEPART[c]; });

        projets = [{ id: id, nom: 'Mon projet', entree: 'index.html', cree: maintenant, maj: maintenant }];

        ecrireStockage(cleDonnees(id), {
            files: contenu,
            dossiers: ['css', 'js'],
            ouverts: ['index.html'],
            actif: 'index.html',
            dossiersFermes: []
        });

        ecrireIndex();
        ecrireStockage(cleActif(), id);
        projetActif = id;

        pousserProjet(id);
    }

    // Les anciennes clés (sans compte) reviennent au compte qui se connecte
    function adopterAnciennesDonnees(ancien) {
        ancien.forEach(function (p) {
            if (!p || !p.id) return;

            const donnees = lireStockage(PREFIXE_DONNEES + p.id, null);

            if (donnees && !lireStockage(cleDonnees(p.id), null)) {
                ecrireStockage(cleDonnees(p.id), donnees);
            }
        });

        ecrireStockage(cleProjets(), ancien);

        // L'index sans compte est retiré pour qu'un autre compte n'hérite pas.
        // Les clés « virtemulator_files » restent : le mobile s'en sert encore.
        try {
            localStorage.removeItem(CLE_PROJETS);
            localStorage.removeItem(CLE_PROJET_ACTIF);
            localStorage.setItem('virtemulator_projet_initial', '1');
        } catch (e) { /* rien */ }

        return ancien;
    }

    // Reprise du projet unique des toutes premières versions (une seule fois)
    function migrerAncienProjetUnique() {
        if (lireStockage('virtemulator_projet_initial', null)) return [];

        const anciensFichiers = lireStockage('virtemulator_files', null);
        if (!anciensFichiers) return [];

        const id = nouvelId();
        const maintenant = new Date().toISOString();

        const anciensDossiers = lireStockage('virtemulator_dossiers', null);
        const anciensOuverts = lireStockage('virtemulator_ouverts', null);

        const donnees = {
            files: (anciensFichiers && typeof anciensFichiers === 'object' && !Array.isArray(anciensFichiers))
                ? anciensFichiers
                : { 'index.html': '' },
            dossiers: Array.isArray(anciensDossiers) ? anciensDossiers : [],
            ouverts: Array.isArray(anciensOuverts) ? anciensOuverts : ['index.html'],
            actif: 'index.html',
            dossiersFermes: []
        };

        if (!Object.keys(donnees.files).length) donnees.files['index.html'] = '';

        const index = [{ id: id, nom: 'Projet 1', entree: 'index.html', cree: maintenant, maj: maintenant }];

        ecrireStockage(cleDonnees(id), donnees);
        ecrireStockage(cleProjets(), index);
        ecrireStockage(cleActif(), id);
        ecrireStockage('virtemulator_projet_initial', '1');

        // On ne supprime pas « virtemulator_files » : le mobile s'en sert encore.
        return index;
    }

    // Recharge l'éditeur, les onglets et l'arbre après un changement de projet
    function rafraichirEditeurProjet() {
        if (!editor) return;

        editor.setOption('mode', activeFile ? modeDe(activeFile) : 'htmlmixed');
        editor.setValue(activeFile && files[activeFile] !== undefined ? files[activeFile] : '');
        editor.setOption('readOnly', !projetActif || !activeFile);
        editor.clearHistory();

        mettreAJourOnglets();
        rendreDossier();
        genererUserApps();
        rafraichirNavigateurSiOuvert();
    }

    // Installe un projet comme projet actif et recharge l'éditeur
    function activerProjet(id) {
        const p = projetParId(id);
        if (!p) return false;

        if (id !== projetActif) {
            sauvegarder();
            envoyerMaintenant(); // on ne perd pas la dernière frappe de l'ancien projet
        }

        projetActif = id;
        ecrireStockage(cleActif(), id);
        appliquerDonneesProjet(lireStockage(cleDonnees(id), null));

        historique = [activeFile];
        indexHistorique = 0;

        chargerMedias();
        rafraichirEditeurProjet();

        // Si le compte a une version plus récente de ce projet, on la prend
        rafraichirDepuisServeur(id, true).then(function (change) {
            if (change) rafraichirEditeurProjet();
        });

        return true;
    }

    // 1 clic sur un projet : ouvert dans l'éditeur, le slide reste ouvert
    function ouvrirProjet(id) {
        const p = projetParId(id);
        if (!activerProjet(id)) return;

        fldVue = 'projet';
        rendreDossier();
    }

    function verifierNomProjet(nom, saufId) {
        const propre = String(nom || '').trim().replace(/\s+/g, ' ');

        if (propre.length < 2) return { ok: false, message: 'Le nom doit contenir au moins 2 caractères.' };
        if (propre.length > 40) return { ok: false, message: 'Le nom doit faire 40 caractères maximum.' };

        const doublon = projets.some(function (p) {
            return p.id !== saufId && p.nom.toLowerCase() === propre.toLowerCase();
        });

        if (doublon) return { ok: false, message: 'Un projet porte déjà ce nom.' };

        return { ok: true, nom: propre };
    }

    function creerProjet(nom) {
        if (projets.length >= MAX_PROJETS) {
            toast(MAX_PROJETS + ' projets maximum. Supprime un projet pour en créer un autre.');
            return false;
        }

        const verif = verifierNomProjet(nom);
        if (!verif.ok) { toast(verif.message); return false; }

        if (projetActif) sauvegarder();

        const id = nouvelId();
        const maintenant = new Date().toISOString();

        const contenu = {};
        Object.keys(CONTENU_DEPART).forEach(function (c) { contenu[c] = CONTENU_DEPART[c]; });

        projets.unshift({ id: id, nom: verif.nom, entree: 'index.html', cree: maintenant, maj: maintenant });
        ecrireStockage(cleDonnees(id), {
            files: contenu,
            dossiers: ['css', 'js'],
            ouverts: ['index.html'],
            actif: 'index.html',
            dossiersFermes: []
        });
        ecrireIndex();

        projetActif = id;
        ecrireStockage(cleActif(), id);
        appliquerDonneesProjet(lireStockage(cleDonnees(id), null));

        historique = [activeFile];
        indexHistorique = 0;

        chargerMedias();
        rafraichirEditeurProjet();

        // Le projet existe aussi sur le compte
        pousserProjet(id);

        // On reste dans le slide, sur l'arborescence du projet créé
        fldVue = 'projet';
        rendreDossier();
        toast('Projet « ' + verif.nom + ' » créé');

        return true;
    }

    function renommerProjet(id, nom) {
        const p = projetParId(id);
        if (!p) return false;

        const verif = verifierNomProjet(nom, id);
        if (!verif.ok) { toast(verif.message); return false; }

        p.nom = verif.nom;
        p.maj = new Date().toISOString();
        ecrireIndex();
        pousserProjet(id);
        rendreDossier();
        toast('Projet renommé : ' + p.nom);

        return true;
    }

    function supprimerProjet(id) {
        const p = projetParId(id);
        if (!p) return;

        VirtDialogue.confirmer({
            titre: 'Supprimer le projet',
            message: 'Supprimer « ' + p.nom + ' », ses fichiers et son site en ligne ? Les versions sauvegardées restent disponibles.',
            confirmer: 'Supprimer',
            danger: true
        }).then(function (ok) {
            if (!ok) return;

            // Le lien public du projet disparaît aussi (les versions, elles, restent)
            if (window.fetch) {
                fetch('/api/sites/projet/' + encodeURIComponent(id), {
                    method: 'DELETE',
                    credentials: 'same-origin'
                }).catch(function () { /* hors ligne */ });

                // Le projet disparaît aussi du compte
                fetch('/api/projets/' + encodeURIComponent(id), {
                    method: 'DELETE',
                    credentials: 'same-origin'
                }).catch(function () { /* hors ligne */ });
            }

            projets = projets.filter(function (x) { return x.id !== id; });

            try { localStorage.removeItem(cleDonnees(id)); } catch (e) { /* rien */ }

            // Médias du projet supprimé (IndexedDB)
            if (window.MediaStore && typeof window.MediaStore.vider === 'function') {
                window.MediaStore.definirProjet(id);
                window.MediaStore.vider().then(function () {
                    window.MediaStore.definirProjet(projetActif || '');
                }).catch(function () {
                    window.MediaStore.definirProjet(projetActif || '');
                });
            }

            ecrireIndex();

            if (projetActif === id) {
                projetActif = projets.length ? projets[0].id : null;

                if (projetActif) {
                    ecrireStockage(cleActif(), projetActif);
                    appliquerDonneesProjet(lireStockage(cleDonnees(projetActif), null));
                } else {
                    try { localStorage.removeItem(cleActif()); } catch (e) { /* rien */ }
                    files = {};
                    dossiers = [];
                    ouverts = [];
                    activeFile = null;
                    dossiersFermes.clear();
                }

                fldVue = 'liste';
                chargerMedias();
                rafraichirEditeurProjet();
            }

            rendreDossier();
            toast('Projet supprimé');
        });
    }

    // Écriture d'un fichier par VirtIA (PC) : contenu complet appliqué
    function ecrireFichier(chemin, contenu) {
        const texte = String(contenu || '');

        files[chemin] = texte;
        sauvegarder();

        if (activeFile === chemin) {
            editor.setOption('mode', modeDe(chemin));
            editor.setValue(texte);
        } else {
            ouvrirFichier(chemin);
        }

        mettreAJourOnglets();
        rendreDossier();
        rafraichirNavigateurSiOuvert();
        toast('Appliqué : ' + chemin);
    }

    function toast(message, duree) {
        if (window.virtToast) {
            window.virtToast(message, duree);
        } else {
            console.log('[Toast]', message);
        }
    }

    // ==========================================
    // INITIALISATION
    // ==========================================
    async function init() {
        // PC : on initialise normalement (plus de blocage)

        // 1. Compte, projets et projet ouvert (le serveur fait foi)
        await chargerProjets();

        // Les médias sont rangés par projet : le préfixe doit être posé tout de suite
        if (window.MediaStore && typeof window.MediaStore.definirProjet === 'function') {
            window.MediaStore.definirProjet(projetActif || '');
        }

        // 2. Restaurer le modèle choisi
        const savedModele = localStorage.getItem('virtemulator_modele');
        if (savedModele === 'iphone' || savedModele === 'samsung') {
            modeleActif = savedModele;
        }

        // 3. INIT CODEMIRROR
        const codeInput = document.getElementById('codeInput');
        const editorBody = document.getElementById('editorBody');
        if (!codeInput || !editorBody) {
            console.error('CodeMirror : éléments DOM manquants');
            return;
        }

        editor = CodeMirror.fromTextArea(codeInput, {
            mode: "htmlmixed",
            theme: "dracula",
            lineNumbers: true,
            lineWrapping: false,
            indentUnit: 2,
            tabSize: 2,
            viewportMargin: Infinity,
            autoCloseBrackets: true,
            autoCloseTags: true,
            matchBrackets: true,
            extraKeys: {
                "Ctrl-Space": "autocomplete",
                "Ctrl-/": "toggleComment"
            }
        });
        editorBody.appendChild(editor.getWrapperElement());
        window.VirtEditor = editor;
        window.VirtSauver = sauvegarder;

        // 4. Donner l'instance à toolsemulator.js
        if (window.setEditorInstance) {
            window.setEditorInstance(editor);
        }

        // 5. Brancher le callback projets
        if (window.setOnProjetClick) {
            window.setOnProjetClick(gererCreationProjet);
        }

        // 6. Charger le fichier actif du projet
        if (!activeFile || files[activeFile] === undefined) {
            const projet = projetParId(projetActif);
            activeFile = (projet && files[projet.entree] !== undefined)
                ? projet.entree
                : (files['index.html'] !== undefined ? 'index.html' : Object.keys(files)[0] || 'index.html');
        }

        editor.setOption('mode', modeDe(activeFile));
        editor.setValue(files[activeFile] !== undefined ? files[activeFile] : "");
        // Sans projet, on n'écrit pas dans le vide
        editor.setOption('readOnly', !projetActif);

        // 7. Mise à jour UI
        mettreAJourOnglets();
        mettreAJourHorloge();
        appliquerModele();
        genererUserApps();
        brancherEvenements();

        // 8. Horloge en temps réel
        setInterval(mettreAJourHorloge, 1000);

        // 9. Écoute des modifications
        editor.on('change', function() {
            if (activeFile) files[activeFile] = editor.getValue();
            sauvegarder();
            clearTimeout(debounceTimer);
            debounceTimer = setTimeout(function() {
                rafraichirNavigateurSiOuvert();
            }, 500);
        });

        // 9 bis. Suggestions de code (balises, propriétés CSS, JS)
        let hintTimer = null;

        editor.on('inputRead', function(cm, change) {
            const texte = change.text && change.text[0] ? change.text[0] : '';
            if (!texte || !/[a-zA-Z0-9<>]/.test(texte)) return;

            clearTimeout(hintTimer);
            hintTimer = setTimeout(function() {
                const mode = cm.getMode().name;
                if (mode !== 'htmlmixed' && mode !== 'css' && mode !== 'javascript') return;

                const curseur = cm.getCursor();
                const avant = cm.getLine(curseur.line).slice(0, curseur.ch);
                const mot = (avant.match(/[a-zA-Z0-9-]+$/) || [''])[0];

                if (mot.length < 2 && texte !== '<') return;

                try {
                    cm.showHint({ completeSingle: false });
                } catch (e) {
                    // Pas de suggestion disponible pour ce mode
                }
            }, 120);
        });

        // 10. Restaurer nom téléphone
        const savedName = localStorage.getItem('virttech_device_name');
        if (savedName) {
            ['samsung', 'iphone'].forEach(function(prefix) {
                const input = document.getElementById(prefix + '-deviceNameInput');
                if (input) input.value = savedName;
            });
        }

        // 11. Restaurer mode nuit
        if (localStorage.getItem('virttech_dark_mode') === 'true') {
            modeNuit = false;
            basculerTheme();
        }

        // 12. Restaurer zoom
        const savedZoom = localStorage.getItem('virtemulator_zoom');
        if (savedZoom) zoomLevel = parseFloat(savedZoom);
        appliquerZoom();

        // 13. Médias du projet (IndexedDB), rangés par projet
        migrerMediasAnciens().then(chargerMedias);
    }

    // Médias : une seule fois, les anciennes clés (sans préfixe) rejoignent le projet migré
    function migrerMediasAnciens() {
        if (!window.MediaStore || typeof window.MediaStore.adopterAnciens !== 'function') return Promise.resolve();
        if (!projetActif) return Promise.resolve();

        try {
            if (localStorage.getItem('virtemulator_media_projet') === '1') return Promise.resolve();
        } catch (e) {
            return Promise.resolve();
        }

        return window.MediaStore.adopterAnciens(projetActif).then(function (n) {
            try { localStorage.setItem('virtemulator_media_projet', '1'); } catch (e) { /* plein */ }
            if (n > 0) console.log('[médias] ' + n + ' ancien(s) média(s) rattaché(s) au projet.');
        }).catch(function () {
            // IndexedDB indisponible
        });
    }

    // Charge les médias du projet courant, et seulement les siens
    function chargerMedias() {
        if (!window.MediaStore || typeof window.MediaStore.definirProjet !== 'function') return;

        window.MediaStore.definirProjet(projetActif || '');

        mediasUrls.forEach(function (url) {
            try { URL.revokeObjectURL(url); } catch (e) { /* rien */ }
        });
        mediasUrls.clear();

        window.MediaStore.toutLire().then(function (liste) {
            liste.forEach(function (m) {
                if (!m || !m.blob) return;
                if (files[m.chemin] === undefined) return; // pas de fichier fantôme
                if (!mediasUrls.has(m.chemin)) mediasUrls.set(m.chemin, URL.createObjectURL(m.blob));
            });

            rafraichirNavigateurSiOuvert();
        }).catch(function () {
            // IndexedDB indisponible : les médias ne seront pas affichés
        });
    }

    // ==========================================
    // GESTION DES PROJETS
    // ==========================================
    function gererCreationProjet(projKey, contenuProjet) {
        const nomFichier = 'projet-' + projKey + '.html';

        if (files[nomFichier]) {
            ouvrirFichier(nomFichier);
            return;
        }

        files[nomFichier] = contenuProjet;
        sauvegarder();
        ouvrirFichier(nomFichier);
        genererUserApps();
        toast('Mini-projet « ' + projKey + ' » ajouté');
    }

    // ==========================================
    // BRANCHEMENT DES ÉVÉNEMENTS
    // ==========================================
    function brancherEvenements() {
        // --- Play (ouvre le slide) ---
        const btnPlay = document.getElementById('btnPlay');
        if (btnPlay) btnPlay.onclick = ouvrirSlide;

        // --- Fermer slide ---
        if (btnFermerSlide) btnFermerSlide.onclick = function () {
            fermerSlide();
            window.Panneaux.reinitialiser();
        };
        if (slideOverlay) slideOverlay.onclick = fermerSlide;

        // --- Zoom ---
        if (btnZoomIn) {
            btnZoomIn.onclick = function() {
                if (zoomLevel < 1.5) {
                    zoomLevel = Math.min(1.5, zoomLevel + 0.1);
                    appliquerZoom();
                    localStorage.setItem('virtemulator_zoom', zoomLevel);
                }
            };
        }
        if (btnZoomOut) {
            btnZoomOut.onclick = function() {
                if (zoomLevel > 0.5) {
                    zoomLevel = Math.max(0.5, zoomLevel - 0.1);
                    appliquerZoom();
                    localStorage.setItem('virtemulator_zoom', zoomLevel);
                }
            };
        }

        // --- Accueil header ---
        if (btnAccueilHeader) {
            btnAccueilHeader.onclick = function() {
                afficherPage('launcher');
            };
        }

        // --- Dossier (remplace l'onglet « + ») ---
        const btnFolder = document.getElementById('btnFolder');
        if (btnFolder) btnFolder.onclick = ouvrirDossier;

        const fldFermer = document.getElementById('fldFermer');
        if (fldFermer) fldFermer.onclick = function () {
            fermerDossier();
            window.Panneaux.reinitialiser();
        };

        const fldOverlay = document.getElementById('fldOverlay');
        if (fldOverlay) fldOverlay.onclick = fermerDossier;

        // --- Folder : liste des projets ---
        const fldNouveau = document.getElementById('fldNouveau');
        const fldFormProjet = document.getElementById('fldFormProjet');
        const fldNomProjet = document.getElementById('fldNomProjet');
        const fldAnnulerProjet = document.getElementById('fldAnnulerProjet');
        const fldRetour = document.getElementById('fldRetour');

        if (fldNouveau && fldFormProjet) {
            fldNouveau.onclick = function () {
                fldFormProjet.hidden = !fldFormProjet.hidden;

                if (!fldFormProjet.hidden && fldNomProjet) fldNomProjet.focus();
            };
        }

        if (fldFormProjet) {
            fldFormProjet.onsubmit = function (e) {
                e.preventDefault();

                const ok = creerProjet(fldNomProjet ? fldNomProjet.value : '');

                if (ok) {
                    fldFormProjet.reset();
                    fldFormProjet.hidden = true;
                }
            };
        }

        if (fldAnnulerProjet && fldFormProjet) {
            fldAnnulerProjet.onclick = function () {
                fldFormProjet.reset();
                fldFormProjet.hidden = true;
            };
        }

        if (fldRetour) {
            fldRetour.onclick = function () {
                fldVue = 'liste';
                rendreDossier();
            };
        }

        const fldAnnuler = document.getElementById('fldAnnuler');
        if (fldAnnuler) fldAnnuler.onclick = fermerModalFichier;

        const fldValider = document.getElementById('fldValider');
        if (fldValider) fldValider.onclick = validerModalFichier;

        const fldModal = document.getElementById('fldModal');
        if (fldModal) {
            fldModal.onclick = function (e) { if (e.target === fldModal) fermerModalFichier(); };
        }

        const fldNom = document.getElementById('fldNom');
        if (fldNom) {
            fldNom.addEventListener('keydown', function (e) {
                if (e.key === 'Enter') validerModalFichier();
            });
        }

        document.addEventListener('click', function (e) {
            if (!e.target.closest || !e.target.closest('.fld-menu-wrap')) fermerMenus();
        });

        const fldTypeEl = document.getElementById('fldType');
        if (fldTypeEl) {
            fldTypeEl.addEventListener('change', function () {
                majChampMedia(fldTypeEl.value);
            });
        }

        document.addEventListener('keydown', function (e) {
            if (e.key !== 'Escape') return;

            const modal = document.getElementById('fldModal');
            if (modal && !modal.hidden) { fermerModalFichier(); return; }

            const dossierPanel = document.getElementById('fldPanel');
            if (dossierPanel && dossierPanel.classList.contains('ouvert')) fermerDossier();
        });

        // --- Save & Export ---
        brancherSaveExport();
    }

    // ==========================================
    // ZOOM
    // ==========================================
    function appliquerZoom() {
        if (phoneSamsung) phoneSamsung.style.transform = 'scale(' + zoomLevel + ')';
        if (phoneIphone) phoneIphone.style.transform = 'scale(' + zoomLevel + ')';
    }

    // ==========================================
    // CHANGER DE MODÈLE
    // ==========================================
    window.changerModele = function(modele) {
        if (modele !== 'samsung' && modele !== 'iphone') return;
        modeleActif = modele;
        localStorage.setItem('virtemulator_modele', modele);
        appliquerModele();
        afficherPage('launcher');
        genererUserApps();
        mettreAJourHorloge();
        chromeMasque = false;
        appliquerMasquageChrome();
        if (iconToggleChrome) iconToggleChrome.className = 'fa-solid fa-eye';
        if (btnToggleChrome) btnToggleChrome.style.display = 'none';
    };

    function appliquerModele() {
        if (!phoneSamsung || !phoneIphone) return;
        const btnSamsung = document.getElementById('btnModelSamsung');
        const btnIphone = document.getElementById('btnModelIphone');

        if (modeleActif === 'iphone') {
            phoneSamsung.style.display = 'none';
            phoneIphone.style.display = 'flex';
            if (btnSamsung) btnSamsung.classList.remove('active');
            if (btnIphone) btnIphone.classList.add('active');
        } else {
            phoneIphone.style.display = 'none';
            phoneSamsung.style.display = 'flex';
            if (btnIphone) btnIphone.classList.remove('active');
            if (btnSamsung) btnSamsung.classList.add('active');
        }
    }

    // ==========================================
    // NAVIGATION INTERNE
    // ==========================================
    window.afficherPage = function(nom) {
        const pages = ['launcher', 'googleHome', 'browser', 'settings', 'clock'];
        pageActive = nom;

        pages.forEach(function(p) {
            const id = getPrefix() + '-' + p + 'Page';
            const el = document.getElementById(id);
            if (!el) return;
            el.className = 'page';
            if (p === (nom === 'google' ? 'googleHome' : nom)) {
                el.classList.add('active');
            } else {
                el.classList.add('behind');
            }
        });

        if (btnToggleChrome) {
            btnToggleChrome.style.display = (nom === 'browser') ? 'flex' : 'none';
        }
        appliquerMasquageChrome();
    };

    // ==========================================
    // GÉNÉRATION DES APPS USER
    // ==========================================
    function genererUserApps() {
        ['samsung', 'iphone'].forEach(function(prefix) {
            const grid = document.getElementById(prefix + '-userAppsGrid');
            if (!grid) return;
            grid.innerHTML = '';
            Object.keys(files).forEach(function(chemin) {
                if (!/\.html?$/i.test(chemin)) return;

                const div = document.createElement('div');
                div.className = 'app-icon';
                div.onclick = function() { ouvrirNavigateur(chemin); };

                const boite = document.createElement('span');
                boite.className = 'icon-box icon-web';
                boite.innerHTML = '<i class="fa-solid fa-code"></i>';

                const label = document.createElement('span');
                label.className = 'app-label';
                label.textContent = chemin.split('/').pop().replace(/\.html?$/i, '');

                div.append(boite, label);
                grid.appendChild(div);
            });
        });
    }

    // ==========================================
    // NAVIGATEUR
    // ==========================================
    window.ouvrirNavigateur = function(page) {
        const nom = normaliserNom(page || 'index');
        historique = [nom];
        indexHistorique = 0;
        afficherPage('browser');
        chargerPage(nom, false);
    };

    window.ouvrirPageActuelle = function() {
        const estPage = /\.html?$/i.test(activeFile);
        if (estPage) { ouvrirNavigateur(activeFile); return; }

        if (files["index.html"] !== undefined) { ouvrirNavigateur("index.html"); return; }

        const premiere = Object.keys(files).find(function (n) { return /\.html?$/i.test(n); });
        if (premiere) ouvrirNavigateur(premiere);
        else toast("Crée une page HTML pour lancer l'aperçu");
    };

    window.fermerEmulateur = function() {
        fermerSlide();
    };

    window.ouvrirModalNouveauFichier = function() {
        fermerSlide();
        setTimeout(function() {
            ouvrirDossier();
            setTimeout(function() { ouvrirModalFichier('fichier', '', null); }, 350);
        }, 300);
    };

    window.homeSearchEnter = function(e) {
        if (e.key === 'Enter') {
            const input = getEl('homeSearchInput');
            if (!input) return;
            const val = input.value.trim();
            if (!val) return;
            const nom = normaliserNom(val);
            ouvrirNavigateur(nom);
            input.value = '';
        }
    };

    // Intercepte les liens cliqués dans l'aperçu : navigation interne au projet
    function brancherLiensIframe(doc, cheminPage) {
        if (!doc) return;

        doc.addEventListener('click', function (e) {
            const lien = e.target && e.target.closest ? e.target.closest('a') : null;
            if (!lien) return;

            const href = lien.getAttribute('href');
            if (!href) return;

            // Ancre interne : on laisse faire
            if (href.charAt(0) === '#') return;

            // Lien externe ou spécial
            if (/^(https?:|mailto:|tel:|javascript:)/i.test(href)) {
                e.preventDefault();
                if (/^https?:/i.test(href)) {
                    window.open(href, '_blank', 'noopener');
                }
                return;
            }

            // Lien interne au projet
            e.preventDefault();

            const base = cheminPage.indexOf('/') !== -1 ? cheminPage.slice(0, cheminPage.lastIndexOf('/')) : "";
            const cible = resoudreChemin(base, href);
            if (!cible) return;

            chargerPage(normaliserNom(cible), true);
        });
    }

    function chargerPage(nom, ajouterHistorique) {
        if (ajouterHistorique === undefined) ajouterHistorique = true;

        const iframe = getEl('browserIframe');
        const pageContent = getEl('pageContent');
        const page404 = getEl('page404');
        const loadingBar = getEl('loadingBar');
        const urlInput = getEl('urlInput');
        const nomComplet = normaliserNom(nom);

        if (!iframe) return;

        if (ajouterHistorique) {
            historique = historique.slice(0, indexHistorique + 1);
            if (historique[historique.length - 1] !== nomComplet) {
                historique.push(nomComplet);
                indexHistorique = historique.length - 1;
            }
        }

        if (pageContent) pageContent.style.display = 'none';
        if (page404) page404.style.display = 'none';
        iframe.style.display = 'none';
        if (loadingBar) loadingBar.classList.add('active');

        setTimeout(function() {
            if (loadingBar) loadingBar.classList.remove('active');
            if (files[nomComplet] !== undefined && /\.html?$/i.test(nomComplet)) {
                iframe.style.display = 'block';
                const doc = iframe.contentDocument || iframe.contentWindow.document;
                doc.open();
                doc.write(construirePage(nomComplet));
                doc.close();
                brancherLiensIframe(doc, nomComplet);
                if (window.PcBoost) window.PcBoost.hookConsole(iframe);
                if (urlInput) urlInput.value = nomComplet;
            } else {
                if (page404) page404.style.display = 'flex';
                if (urlInput) urlInput.value = nomComplet + " (introuvable)";
            }
            mettreAJourBoutonsNavigation();
        }, 500);
    }

    function rafraichirNavigateurSiOuvert() {
        if (pageActive === 'browser' && indexHistorique >= 0) {
            const nomActuel = historique[indexHistorique];
            if (nomActuel && files[nomActuel] !== undefined) {
                const iframe = getEl('browserIframe');
                if (iframe && iframe.style.display !== 'none') {
                    const doc = iframe.contentDocument || iframe.contentWindow.document;
                    doc.open();
                    doc.write(construirePage(nomActuel));
                    doc.close();
                    brancherLiensIframe(doc, nomActuel);
                    if (window.PcBoost) window.PcBoost.hookConsole(iframe);
                }
            }
        }
    }

    window.handleEnter = function(e) {
        if (e.key === 'Enter') {
            const input = getEl('urlInput');
            if (!input) return;
            let nom = input.value.trim();
            if (!nom) return;
            nom = normaliserNom(nom);
            chargerPage(nom, true);
        }
    };

    window.retourArriere = function() {
        if (indexHistorique > 0) {
            indexHistorique--;
            chargerPage(historique[indexHistorique], false);
        }
    };

    window.allerAvant = function() {
        if (indexHistorique < historique.length - 1) {
            indexHistorique++;
            chargerPage(historique[indexHistorique], false);
        }
    };

    window.rechargerPage = function() {
        if (indexHistorique >= 0) chargerPage(historique[indexHistorique], false);
    };

    function mettreAJourBoutonsNavigation() {
        const btnBack = getEl('btnBack');
        const btnForward = getEl('btnForward');
        if (btnBack) btnBack.classList.toggle('desactive', indexHistorique <= 0);
        if (btnForward) btnForward.classList.toggle('desactive', indexHistorique >= historique.length - 1);
    }

    // ==========================================
    // TOGGLE CHROME BAR
    // ==========================================
    window.toggleChromeBar = function() {
        chromeMasque = !chromeMasque;
        appliquerMasquageChrome();
        if (iconToggleChrome) {
            iconToggleChrome.className = chromeMasque ? 'fa-solid fa-eye-slash' : 'fa-solid fa-eye';
        }
        if (btnToggleChrome) {
            btnToggleChrome.title = chromeMasque ? 'Afficher la barre' : 'Masquer la barre';
        }
    };

    function appliquerMasquageChrome() {
        ['samsung', 'iphone'].forEach(function(prefix) {
            const bar = document.getElementById(prefix + '-chromeBar');
            if (bar) bar.classList.toggle('hidden', chromeMasque);
        });
    }

    // ==========================================
    // EXTENSIONS, APERÇU, FUSION DES FICHIERS
    // ==========================================
    function modeDe(chemin) {
        const ext = String(chemin).split('.').pop().toLowerCase();
        if (ext === 'html' || ext === 'htm') return 'htmlmixed';
        if (ext === 'css') return 'css';
        if (ext === 'js' || ext === 'mjs') return 'javascript';
        if (ext === 'json') return { name: 'javascript', json: true };
        if (ext === 'md') return 'markdown';
        return null;
    }

    function estImage(chemin) {
        return /\.(png|jpe?g|gif|webp|svg)$/i.test(chemin);
    }

    function estVideo(chemin) {
        return /\.(mp4|webm|ogg|ogv|mov)$/i.test(chemin);
    }

    function estMedia(chemin) {
        return estImage(chemin) || estVideo(chemin);
    }

    // Remplace les sources de médias par les URL des fichiers importés
    function remplacerMedias(html, base) {
        if (!mediasUrls.size) return html;

        html = html.replace(/\b(src|poster)\s*=\s*["']([^"']+)["']/gi, function (tag, attr, href) {
            const cible = resoudreChemin(base, href);
            if (!cible || !mediasUrls.has(cible)) return tag;
            return attr + '="' + mediasUrls.get(cible) + '"';
        });

        html = html.replace(/url\(\s*["']?([^"')]+)["']?\s*\)/gi, function (tag, href) {
            const cible = resoudreChemin(base, href);
            if (!cible || !mediasUrls.has(cible)) return tag;
            return 'url("' + mediasUrls.get(cible) + '")';
        });

        return html;
    }

    // Résout un chemin relatif par rapport au dossier du fichier
    function resoudreChemin(base, href) {
        if (!href || /^(https?:|data:|blob:|mailto:|tel:|#)/i.test(href)) return null;

        const cible = href.split('?')[0].split('#')[0];
        if (!cible) return null;
        if (cible.charAt(0) === '/') return cible.slice(1);

        const parties = (base ? base.split('/') : []).concat(cible.split('/'));
        const sortie = [];

        parties.forEach(function (p) {
            if (!p || p === '.') return;
            if (p === '..') { sortie.pop(); return; }
            sortie.push(p);
        });

        return sortie.join('/');
    }

    // Construit la page : le CSS et le JS liés sont fusionnés dans le HTML
    function construirePage(chemin) {
        let html = files[chemin];
        if (html === undefined) return "";

        const base = chemin.indexOf('/') !== -1 ? chemin.slice(0, chemin.lastIndexOf('/')) : "";

        html = html.replace(/<link\b[^>]*>/gi, function (tag) {
            if (!/rel\s*=\s*["']stylesheet["']/i.test(tag)) return tag;
            const m = tag.match(/href\s*=\s*["']([^"']+)["']/i);
            if (!m) return tag;
            const cible = resoudreChemin(base, m[1]);
            if (!cible || files[cible] === undefined) return tag;
            const baseCss = cible.indexOf('/') !== -1 ? cible.slice(0, cible.lastIndexOf('/')) : "";
            const css = remplacerMedias(String(files[cible]), baseCss).replace(/<\/style/gi, '<\\/style');
            return '<style>\n' + css + '\n</style>';
        });

        html = html.replace(/<script\b([^>]*)><\/script>/gi, function (tag, attrs) {
            const m = attrs.match(/src\s*=\s*["']([^"']+)["']/i);
            if (!m) return tag;
            const cible = resoudreChemin(base, m[1]);
            if (!cible || files[cible] === undefined) return tag;
            // Le JS peut contenir la chaîne "</script" (ex. innerHTML) : on l'échappe
            const js = String(files[cible]).replace(/<\/script/gi, '<\\/script');
            return '<script>\n' + js + '\n</script>';
        });

        html = remplacerMedias(html, base);

        return html;
    }

    // ==========================================
    // ONGLETS
    // ==========================================
    function mettreAJourOnglets() {
        const header = document.getElementById('editorHeader');
        if (!header) return;
        header.innerHTML = '';

        // Le fichier actif a toujours un onglet
        if (files[activeFile] !== undefined && ouverts.indexOf(activeFile) === -1) {
            ouverts.push(activeFile);
            sauvegarder();
        }

        if (!ouverts.length) {
            const vide = document.createElement('span');
            vide.className = 'tab-vide';
            vide.textContent = 'Aucun fichier ouvert';
            header.appendChild(vide);
            return;
        }

        ouverts.forEach(function (chemin) {
            if (files[chemin] === undefined) return;
            if (estMedia(chemin)) return; // pas d'onglet pour les médias

            const tab = document.createElement('div');
            tab.className = 'tab' + (chemin === activeFile ? ' active' : '');
            tab.title = chemin;

            const nom = document.createElement('span');
            nom.className = 'tab-name';
            nom.textContent = chemin.split('/').pop();

            const croix = document.createElement('span');
            croix.className = 'tab-close';
            croix.dataset.file = chemin;
            croix.textContent = '✕';

            tab.append(nom, croix);
            tab.onclick = function (e) {
                if (e.target.classList.contains('tab-close')) {
                    fermerOnglet(e.target.dataset.file);
                } else {
                    ouvrirFichier(chemin);
                }
            };

            header.appendChild(tab);
        });
    }

    function fermerOnglet(chemin) {
        ouverts = ouverts.filter(function (c) { return c !== chemin; });
        sauvegarder();
        if (activeFile === chemin) {
            if (ouverts.length) {
                ouvrirFichier(ouverts[ouverts.length - 1]);
                return;
            }
        }

        mettreAJourOnglets();
    }

    function ouvrirFichier(chemin) {
        if (activeFile && files[activeFile] !== undefined) {
            files[activeFile] = editor.getValue();
            sauvegarder();
        }

        activeFile = chemin;

        if (ouverts.indexOf(chemin) === -1) {
            ouverts.push(chemin);
            sauvegarder();
        }

        editor.setOption('mode', modeDe(chemin));
        editor.setValue(files[chemin] !== undefined ? files[chemin] : "");
        editor.setOption('readOnly', false);
        mettreAJourOnglets();

        // Aperçu en direct : si le téléphone est ouvert, il suit la page active
        if (document.body.classList.contains('pc-phone-ouvert') && /\.html?$/i.test(chemin)) {
            window.ouvrirNavigateur(chemin);
        } else {
            rafraichirNavigateurSiOuvert();
        }
    }

    function supprimerFichier(chemin) {
        if (Object.keys(files).length <= 1) {
            toast("Impossible : dernier fichier");
            return;
        }
        if (chemin === "index.html") {
            toast("index.html protégé");
            return;
        }

        delete files[chemin];
        sauvegarder();

        if (activeFile === chemin) {
            activeFile = Object.keys(files)[0] || "index.html";
            if (files[activeFile] === undefined) files[activeFile] = "";
            editor.setOption('mode', modeDe(activeFile));
            editor.setValue(files[activeFile]);
        }

        mettreAJourOnglets();
        genererUserApps();
    }

    // ==========================================
    // DOSSIER : ARBORESCENCE
    // ==========================================
    function construireArbre() {
        const racine = { type: 'dossier', nom: 'VirtEmulator', chemin: '', enfants: [] };
        const index = new Map();
        index.set('', racine);

        function dossierPour(chemin) {
            if (index.has(chemin)) return index.get(chemin);

            const parties = chemin.split('/');
            let courant = '';
            let noeud = racine;

            parties.forEach(function (p) {
                const suivant = courant ? courant + '/' + p : p;
                let enfant = null;

                noeud.enfants.forEach(function (e) {
                    if (e.type === 'dossier' && e.nom === p) enfant = e;
                });

                if (!enfant) {
                    enfant = { type: 'dossier', nom: p, chemin: suivant, enfants: [] };
                    noeud.enfants.push(enfant);
                }

                index.set(suivant, enfant);
                noeud = enfant;
                courant = suivant;
            });

            return noeud;
        }

        dossiers.forEach(function (d) { if (d) dossierPour(d); });

        Object.keys(files).forEach(function (chemin) {
            const parties = chemin.split('/');
            const nom = parties.pop();
            const parent = dossierPour(parties.join('/'));
            parent.enfants.push({ type: 'fichier', nom: nom, chemin: chemin });
        });

        (function trier(noeud) {
            noeud.enfants.sort(function (a, b) {
                if (a.type !== b.type) return a.type === 'dossier' ? -1 : 1;
                return a.nom.localeCompare(b.nom, 'fr');
            });
            noeud.enfants.forEach(function (e) { if (e.type === 'dossier') trier(e); });
        })(racine);

        return racine;
    }

    let fldMode = null;
    let fldParent = null;
    let fldNoeud = null;

    function ouvrirDossier() {
        fermerAutresSlides('dossier');
        window.Panneaux.noter('dossier');
        const overlay = document.getElementById('fldOverlay');
        const panel = document.getElementById('fldPanel');
        if (!overlay || !panel) return;

        rendreDossier();
        overlay.classList.add('ouvert');
        panel.classList.add('ouvert');
        window.MajClassePanneau();
        document.body.style.overflow = 'hidden';

        const fermer = document.getElementById('fldFermer');
        if (fermer) fermer.focus();
    }

    function fermerDossier() {
        const overlay = document.getElementById('fldOverlay');
        const panel = document.getElementById('fldPanel');
        if (overlay) overlay.classList.remove('ouvert');
        if (panel) panel.classList.remove('ouvert');
        window.MajClassePanneau();
        document.body.style.overflow = '';
    }

    function rendreDossier() {
        const vueListe = document.getElementById('fldVueListe');
        const vueProjet = document.getElementById('fldVueProjet');
        if (!vueListe || !vueProjet) return;

        const panneau = document.getElementById('fldPanel');
        const panneauOuvert = !!(panneau && panneau.classList.contains('ouvert'));

        const surProjet = fldVue === 'projet' && !!projetParId(projetActif);
        const vueAffichee = surProjet ? 'projet' : 'liste';

        vueListe.hidden = surProjet;
        vueProjet.hidden = !surProjet;

        // Courte transition entre les deux pages du slide
        if (panneauOuvert && fldVueAffichee && fldVueAffichee !== vueAffichee) {
            const cible = surProjet ? vueProjet : vueListe;

            cible.classList.remove('fld-glisse-droite', 'fld-glisse-gauche');
            void cible.offsetWidth;
            cible.classList.add(surProjet ? 'fld-glisse-droite' : 'fld-glisse-gauche');
        }

        fldVueAffichee = vueAffichee;

        if (surProjet) rendreVueProjet();
        else rendreVueListe();
    }

    // ---------- Vue 1 : la liste des projets ----------
    function rendreVueListe() {
        const compteur = document.getElementById('fldCompteur');
        const zone = document.getElementById('fldProjets');
        const bouton = document.getElementById('fldNouveau');
        const form = document.getElementById('fldFormProjet');

        if (compteur) compteur.textContent = projets.length + ' / ' + MAX_PROJETS;

        if (bouton) {
            bouton.disabled = projets.length >= MAX_PROJETS;
            bouton.title = projets.length >= MAX_PROJETS
                ? 'Limite atteinte : ' + MAX_PROJETS + ' projets maximum'
                : 'Créer un projet';
        }

        if (form && projets.length >= MAX_PROJETS) form.hidden = true;
        if (!zone) return;

        zone.innerHTML = '';

        if (!projets.length) {
            const vide = document.createElement('p');
            vide.className = 'fld-liste-vide';
            vide.textContent = 'Aucun projet pour l’instant. Crée ton premier projet.';
            zone.appendChild(vide);
            return;
        }

        projets.forEach(function (p) {
            zone.appendChild(construireCarteProjet(p));
        });
    }

    function construireCarteProjet(p) {
        const actif = p.id === projetActif;

        const carte = document.createElement('button');
        carte.type = 'button';
        carte.className = 'fld-projet' + (actif ? ' actif' : '');
        carte.dataset.id = p.id;
        carte.title = 'Ouvrir le projet ' + p.nom;

        const icone = document.createElement('i');
        icone.className = 'fa-solid ' + (actif ? 'fa-folder-open' : 'fa-folder') + ' fld-projet-icone';
        icone.setAttribute('aria-hidden', 'true');

        const infos = document.createElement('span');
        infos.className = 'fld-projet-infos';

        const nom = document.createElement('span');
        nom.className = 'fld-projet-nom';
        nom.textContent = p.nom;

        if (actif) {
            const badge = document.createElement('span');
            badge.className = 'fld-badge';
            badge.textContent = 'Actif';
            nom.appendChild(badge);
        }

        const meta = document.createElement('span');
        meta.className = 'fld-projet-meta';
        meta.textContent = p.entree + ' · ' + dateLisible(p.maj);

        infos.append(nom, meta);

        const fleche = document.createElement('i');
        fleche.className = 'fa-solid fa-chevron-right fld-projet-fleche';
        fleche.setAttribute('aria-hidden', 'true');

        carte.append(icone, infos, fleche);
        carte.addEventListener('click', function () { ouvrirProjet(p.id); });

        return carte;
    }

    // ---------- Vue 2 : le projet ouvert ----------
    function rendreVueProjet() {
        const p = projetParId(projetActif);
        const cible = document.getElementById('fldArbre');
        const entete = document.getElementById('fldEnteteProjet');
        if (!p || !cible) return;

        if (entete) rendreEnteteProjet(p, entete);

        cible.innerHTML = '';
        cible.appendChild(construireNoeudDossier(construireArbre(), true));
    }

    function rendreEnteteProjet(p, entete) {
        entete.innerHTML = '';

        const titre = document.createElement('div');
        titre.className = 'fld-projet-titre';

        const icone = document.createElement('i');
        icone.className = 'fa-solid fa-folder-open fld-pastille-projet';
        icone.setAttribute('aria-hidden', 'true');

        const bloc = document.createElement('span');
        bloc.className = 'fld-projet-infos';

        const nom = document.createElement('strong');
        nom.className = 'fld-projet-nom';
        nom.textContent = p.nom;

        const meta = document.createElement('small');
        meta.className = 'fld-projet-meta';
        meta.textContent = Object.keys(files).length + ' fichier(s) · ' + dateLisible(p.maj);

        bloc.append(nom, meta);
        titre.append(icone, bloc, construireMenuProjet(p));

        // Page d'accueil du projet (sert à l'aperçu)
        const ligneEntree = document.createElement('label');
        ligneEntree.className = 'fld-projet-entree';

        const texte = document.createElement('span');
        texte.textContent = 'Page d’accueil';

        const select = document.createElement('select');
        select.id = 'fldEntree';

        const pages = Object.keys(files)
            .filter(function (c) { return /\.html?$/i.test(c); })
            .sort();

        if (!pages.length) pages.push('index.html');

        pages.forEach(function (c) {
            const option = document.createElement('option');
            option.value = c;
            option.textContent = c;
            if (c === p.entree) option.selected = true;
            select.appendChild(option);
        });

        select.addEventListener('change', function () {
            p.entree = select.value;
            p.maj = new Date().toISOString();
            ecrireIndex();
            rendreDossier();
            toast('Page d’accueil : ' + p.entree);
        });

        ligneEntree.append(texte, select);
        entete.append(titre, ligneEntree);
    }

    function construireMenuProjet(p) {
        const enveloppe = document.createElement('span');
        enveloppe.className = 'fld-menu-wrap';

        const bouton = document.createElement('button');
        bouton.type = 'button';
        bouton.className = 'fld-bouton-plus';
        bouton.setAttribute('aria-label', 'Options du projet ' + p.nom);
        bouton.setAttribute('aria-haspopup', 'menu');
        bouton.setAttribute('aria-expanded', 'false');
        bouton.innerHTML = '<i class="fa-solid fa-ellipsis-vertical" aria-hidden="true"></i>';

        const menu = document.createElement('div');
        menu.className = 'fld-menu';
        menu.setAttribute('role', 'menu');
        menu.hidden = true;

        const renommer = document.createElement('button');
        renommer.type = 'button';
        renommer.setAttribute('role', 'menuitem');
        renommer.innerHTML = '<i class="fa-solid fa-pen" aria-hidden="true"></i> Renommer';

        const supprimer = document.createElement('button');
        supprimer.type = 'button';
        supprimer.className = 'danger';
        supprimer.setAttribute('role', 'menuitem');
        supprimer.innerHTML = '<i class="fa-solid fa-trash" aria-hidden="true"></i> Supprimer';

        renommer.addEventListener('click', function (e) {
            e.stopPropagation();
            fermerMenus();
            ouvrirModalProjet(p);
        });

        supprimer.addEventListener('click', function (e) {
            e.stopPropagation();
            fermerMenus();
            supprimerProjet(p.id);
        });

        bouton.addEventListener('click', function (e) {
            e.stopPropagation();
            const etaitFerme = menu.hidden;
            fermerMenus();
            menu.hidden = !etaitFerme;
            bouton.setAttribute('aria-expanded', menu.hidden ? 'false' : 'true');
        });

        menu.append(renommer, supprimer);
        enveloppe.append(bouton, menu);

        return enveloppe;
    }

    function boutonMini(action, titre, icone) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'fld-mini' + (action === 'supprimer' ? ' danger' : '');
        b.title = titre;
        b.setAttribute('aria-label', titre);
        b.dataset.action = action;
        b.innerHTML = '<i class="' + icone + '" aria-hidden="true"></i>';
        return b;
    }

    // Menu « ⋯ » : Renommer / Supprimer
    function fermerMenus() {
        document.querySelectorAll('.fld-menu').forEach(function (m) { m.hidden = true; });
        document.querySelectorAll('.fld-bouton-plus').forEach(function (b) {
            b.setAttribute('aria-expanded', 'false');
        });
    }

    function construireMenu(noeud) {
        const enveloppe = document.createElement('span');
        enveloppe.className = 'fld-menu-wrap';

        const bouton = document.createElement('button');
        bouton.type = 'button';
        bouton.className = 'fld-bouton-plus';
        bouton.setAttribute('aria-label', "Plus d'options pour " + noeud.nom);
        bouton.setAttribute('aria-haspopup', 'menu');
        bouton.setAttribute('aria-expanded', 'false');
        bouton.innerHTML = '<i class="fa-solid fa-ellipsis-vertical" aria-hidden="true"></i>';

        const menu = document.createElement('div');
        menu.className = 'fld-menu';
        menu.setAttribute('role', 'menu');
        menu.hidden = true;

        const renommer = document.createElement('button');
        renommer.type = 'button';
        renommer.setAttribute('role', 'menuitem');
        renommer.innerHTML = '<i class="fa-solid fa-pen" aria-hidden="true"></i> Renommer';

        const supprimer = document.createElement('button');
        supprimer.type = 'button';
        supprimer.className = 'danger';
        supprimer.setAttribute('role', 'menuitem');
        supprimer.innerHTML = '<i class="fa-solid fa-trash" aria-hidden="true"></i> Supprimer';

        renommer.addEventListener('click', function (e) {
            e.stopPropagation();
            fermerMenus();
            ouvrirModalFichier('renommer', null, noeud);
        });

        supprimer.addEventListener('click', function (e) {
            e.stopPropagation();
            fermerMenus();

            const estDossier = noeud.type === 'dossier';

            VirtDialogue.confirmer({
                titre: estDossier ? 'Supprimer le dossier' : 'Supprimer le fichier',
                message: 'Supprimer « ' + noeud.nom + ' »' + (estDossier ? ' et tout son contenu' : '') + ' ?',
                confirmer: 'Supprimer',
                danger: true
            }).then(function (ok) {
                if (!ok) return;

                supprimerChemin(noeud.chemin, estDossier);
                rendreDossier();
                toast('Supprimé : ' + noeud.nom);
            });
        });

        bouton.addEventListener('click', function (e) {
            e.stopPropagation();
            const etaitFerme = menu.hidden;
            fermerMenus();
            menu.hidden = !etaitFerme;
            bouton.setAttribute('aria-expanded', menu.hidden ? 'false' : 'true');
        });

        menu.append(renommer, supprimer);
        enveloppe.append(bouton, menu);
        return enveloppe;
    }

    function construireNoeudDossier(noeud, racine) {
        const ouvert = racine || !dossiersFermes.has(noeud.chemin);

        const bloc = document.createElement('div');
        bloc.className = 'fld-noeud' + (racine ? ' fld-racine' : '');
        bloc.setAttribute('role', 'treeitem');
        bloc.setAttribute('aria-expanded', ouvert ? 'true' : 'false');

        const ligne = document.createElement('div');
        ligne.className = 'fld-ligne';

        const chevron = document.createElement('button');
        chevron.type = 'button';
        chevron.className = 'fld-chevron';
        chevron.setAttribute('aria-label', (ouvert ? 'Replier ' : 'Déplier ') + noeud.nom);
        chevron.innerHTML = '<i class="fa-solid fa-chevron-' + (ouvert ? 'down' : 'right') + '" aria-hidden="true"></i>';
        chevron.addEventListener('click', function () {
            if (dossiersFermes.has(noeud.chemin)) dossiersFermes.delete(noeud.chemin);
            else dossiersFermes.add(noeud.chemin);
            rendreDossier();
        });

        const icone = document.createElement('i');
        icone.className = 'fa-solid ' + (ouvert ? 'fa-folder-open' : 'fa-folder') + ' fld-icone dossier';
        icone.setAttribute('aria-hidden', 'true');

        const nom = document.createElement('span');
        nom.className = 'fld-nom' + (racine ? ' fld-nom-racine' : '');
        nom.textContent = noeud.nom;

        const actions = document.createElement('span');
        actions.className = 'fld-actions';

        const bFichier = boutonMini('fichier', 'Nouveau fichier dans ' + noeud.nom, 'fa-solid fa-file-circle-plus');
        const bDossier = boutonMini('dossier', 'Nouveau dossier dans ' + noeud.nom, 'fa-solid fa-folder-plus');

        bFichier.addEventListener('click', function (e) {
            e.stopPropagation();
            ouvrirModalFichier('fichier', noeud.chemin, null);
        });
        bDossier.addEventListener('click', function (e) {
            e.stopPropagation();
            ouvrirModalFichier('dossier', noeud.chemin, null);
        });

        actions.append(bFichier, bDossier);

        if (!racine) actions.appendChild(construireMenu(noeud));

        ligne.append(chevron, icone, nom, actions);
        bloc.appendChild(ligne);

        const enfants = document.createElement('div');
        enfants.className = 'fld-enfants';
        enfants.setAttribute('role', 'group');
        if (!ouvert) enfants.hidden = true;

        if (!noeud.enfants.length && ouvert) {
            const vide = document.createElement('div');
            vide.className = 'fld-vide';
            vide.textContent = 'Dossier vide';
            enfants.appendChild(vide);
        }

        noeud.enfants.forEach(function (enfant) {
            enfants.appendChild(enfant.type === 'dossier'
                ? construireNoeudDossier(enfant, false)
                : construireNoeudFichier(enfant));
        });

        bloc.appendChild(enfants);
        return bloc;
    }

    function construireNoeudFichier(noeud) {
        const ext = noeud.nom.split('.').pop().toLowerCase();
        let classe = 'fa-solid fa-file';
        let teinte = 'texte';

        if (ext === 'html' || ext === 'htm') { classe = 'fa-brands fa-html5'; teinte = 'html'; }
        else if (ext === 'css') { classe = 'fa-brands fa-css3-alt'; teinte = 'css'; }
        else if (ext === 'js' || ext === 'mjs') { classe = 'fa-brands fa-js'; teinte = 'js'; }
        else if (ext === 'json') { classe = 'fa-solid fa-file-code'; teinte = 'json'; }
        else if (ext === 'md' || ext === 'txt') { classe = 'fa-solid fa-file-lines'; teinte = 'texte'; }
        else if (estImage(noeud.nom)) { classe = 'fa-solid fa-file-image'; teinte = 'image'; }

        const bloc = document.createElement('div');
        bloc.className = 'fld-noeud fld-fichier' + (activeFile === noeud.chemin ? ' actif' : '');
        bloc.setAttribute('role', 'treeitem');
        bloc.setAttribute('tabindex', '0');
        bloc.dataset.chemin = noeud.chemin;

        const ligne = document.createElement('div');
        ligne.className = 'fld-ligne';

        const vide = document.createElement('span');
        vide.className = 'fld-chevron-vide';

        const icone = document.createElement('i');
        icone.className = classe + ' fld-icone ' + teinte;
        icone.setAttribute('aria-hidden', 'true');

        const nom = document.createElement('span');
        nom.className = 'fld-nom';
        nom.textContent = noeud.nom;

        const actions = document.createElement('span');
        actions.className = 'fld-actions';
        actions.appendChild(construireMenu(noeud));
        ligne.append(vide, icone, nom, actions);
        bloc.appendChild(ligne);

        function choisir() {
            ouvrirDepuisDossier(noeud.chemin);
        }

        bloc.addEventListener('click', choisir);
        bloc.addEventListener('keydown', function (e) {
            if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                choisir();
            }
        });

        return bloc;
    }

    function ouvrirDepuisDossier(chemin) {
        if (estMedia(chemin)) {
            toast("Média : ouvre-le avec le bouton ▶ de l'aperçu");
            return;
        }

        ouvrirFichier(chemin);
        rendreDossier();
    }

    // ==========================================
    // DOSSIER : MODALE + ACTIONS
    // ==========================================
    function majChampMedia(type) {
        const wrap = document.getElementById('fldMediaWrap');
        const input = document.getElementById('fldMedia');
        const aide = document.getElementById('fldMediaAide');
        if (!wrap || !input) return;

        const estTypeMedia = /^(svg|png|jpe?g|gif|webp|mp4|webm|ogg|mov)$/i.test(type || '');
        wrap.hidden = !estTypeMedia;

        if (estTypeMedia) {
            input.accept = /^(mp4|webm|ogg|mov)$/i.test(type) ? 'video/*' : 'image/*';
            input.value = '';
            if (aide) aide.textContent = '25 Mo maximum.';
        }
    }

    // Modale de renommage d'un projet (réutilise la modale du dossier)
    function ouvrirModalProjet(p) {
        const overlay = document.getElementById('fldModal');
        const titre = document.getElementById('fldModalTitre');
        const nom = document.getElementById('fldNom');
        const typeWrap = document.getElementById('fldTypeWrap');
        const erreur = document.getElementById('fldErreur');
        const valider = document.getElementById('fldValider');
        if (!overlay || !titre || !nom || !p) return;

        fldMode = 'projet';
        fldParent = null;
        fldNoeud = p;

        if (erreur) erreur.hidden = true;
        titre.textContent = 'Renommer le projet';
        if (typeWrap) typeWrap.hidden = true;
        majChampMedia('');

        nom.value = p.nom;
        nom.placeholder = 'ex : Mon portfolio';
        if (valider) valider.textContent = 'Renommer';

        overlay.hidden = false;
        nom.focus();
        nom.select();
    }

    function ouvrirModalFichier(mode, parentChemin, noeud) {
        const overlay = document.getElementById('fldModal');
        const titre = document.getElementById('fldModalTitre');
        const nom = document.getElementById('fldNom');
        const typeWrap = document.getElementById('fldTypeWrap');
        const erreur = document.getElementById('fldErreur');
        const valider = document.getElementById('fldValider');
        if (!overlay || !titre || !nom) return;

        fldMode = mode;
        fldParent = parentChemin;
        fldNoeud = noeud;

        if (erreur) erreur.hidden = true;

        if (mode === 'fichier') {
            titre.textContent = 'Nouveau fichier';
            if (typeWrap) typeWrap.hidden = false;
            nom.value = '';
            nom.placeholder = 'ex : style.css';
            if (valider) valider.textContent = 'Créer';

            const mediaInput = document.getElementById('fldMedia');
            if (mediaInput) mediaInput.value = '';
            const typeEl = document.getElementById('fldType');
            majChampMedia(typeEl ? typeEl.value : 'html');
        } else if (mode === 'dossier') {
            titre.textContent = 'Nouveau dossier';
            if (typeWrap) typeWrap.hidden = true;
            majChampMedia('');
            nom.value = '';
            nom.placeholder = 'ex : assets';
            if (valider) valider.textContent = 'Créer';
        } else {
            titre.textContent = 'Renommer';
            if (typeWrap) typeWrap.hidden = true;
            majChampMedia('');
            nom.value = noeud ? noeud.nom : '';
            if (valider) valider.textContent = 'Renommer';
        }

        overlay.hidden = false;
    }

    function fermerModalFichier() {
        const overlay = document.getElementById('fldModal');
        if (overlay) overlay.hidden = true;
        fldMode = null;
        fldParent = null;
        fldNoeud = null;
    }

    function erreurModalFichier(message) {
        const erreur = document.getElementById('fldErreur');
        if (erreur) { erreur.textContent = message; erreur.hidden = false; }
    }

    function validerModalFichier() {
        const nomEl = document.getElementById('fldNom');
        if (!nomEl) return;

        const typeEl = document.getElementById('fldType');
        const mediaInput = document.getElementById('fldMedia');
        const typeChoisi = typeEl ? typeEl.value : 'html';
        const estMediaType = fldMode === 'fichier' && /^(svg|png|jpe?g|gif|webp|mp4|webm|ogg|mov)$/i.test(typeChoisi);

        let nom = nomEl.value.trim();

        // Renommage d'un projet : nom libre, pas d'extension
        if (fldMode === 'projet') {
            const p = fldNoeud;

            if (!p) { fermerModalFichier(); return; }

            if (renommerProjet(p.id, nom)) {
                fermerModalFichier();
                rendreDossier();
            } else {
                erreurModalFichier('Nom invalide, ou déjà utilisé par un autre projet.');
            }

            return;
        }

        if (estMediaType) {
            if (!mediaInput || !mediaInput.files || !mediaInput.files[0]) {
                return erreurModalFichier('Choisis un fichier à importer.');
            }

            const fichier = mediaInput.files[0];

            if (fichier.size > 25 * 1024 * 1024) {
                return erreurModalFichier('Fichier trop lourd (25 Mo maximum).');
            }

            if (!nom) nom = fichier.name.replace(/\.[^.]+$/, '');
        }

        if (!nom) return erreurModalFichier('Donne un nom.');
        if (nom.length > 40) return erreurModalFichier('40 caractères maximum.');
        if (/\/|\\|\.\./.test(nom)) return erreurModalFichier('Pas de / ni de .. dans le nom.');
        if (/\.$/.test(nom)) return erreurModalFichier('Nom invalide.');

        if (fldMode === 'fichier' && nom.indexOf('.') === -1) {
            if (estMediaType) {
                const m = mediaInput.files[0].name.match(/\.([a-z0-9]+)$/i);
                nom = nom + '.' + (m ? m[1].toLowerCase() : typeChoisi);
            } else {
                nom = nom + '.' + typeChoisi;
            }
        }

        const base = fldParent || '';
        const chemin = base ? base + '/' + nom : nom;

        if (fldMode === 'renommer') {
            if (!fldNoeud) return;
            if (chemin === fldNoeud.chemin) { fermerModalFichier(); return; }

            const existe = files[chemin] !== undefined
                || dossiers.indexOf(chemin) !== -1
                || Object.keys(files).some(function (c) { return c.indexOf(chemin + '/') === 0; });

            if (existe) return erreurModalFichier('Ce nom existe déjà ici.');

            renommerChemin(fldNoeud.chemin, chemin);
            const ancien = fldNoeud.nom;
            fermerModalFichier();
            rendreDossier();
            toast('Renommé : ' + ancien + ' → ' + nom);
            return;
        }

        const existe = files[chemin] !== undefined
            || dossiers.indexOf(chemin) !== -1
            || Object.keys(files).some(function (c) { return c.indexOf(chemin + '/') === 0; });

        if (existe) return erreurModalFichier('Ce nom existe déjà ici.');

        if (fldMode === 'fichier') {
            if (estMediaType) {
                const fichier = mediaInput.files[0];

                if (!window.MediaStore) {
                    return erreurModalFichier('Stockage des médias indisponible.');
                }

                MediaStore.enregistrer(chemin, fichier).then(function () {
                    files[chemin] = '';
                    mediasUrls.set(chemin, URL.createObjectURL(fichier));
                    sauvegarder();
                    fermerModalFichier();
                    genererUserApps();
                    rendreDossier();
                    toast('Importé : ' + chemin);
                }).catch(function () {
                    erreurModalFichier('Import impossible (stockage du navigateur).');
                });
                return;
            }

            files[chemin] = '';
            sauvegarder();
            fermerModalFichier();
            genererUserApps();
            ouvrirFichier(chemin);
            rendreDossier();
            toast('Créé : ' + chemin);
        } else {
            dossiers.push(chemin);
            sauvegarder();
            fermerModalFichier();
            rendreDossier();
            toast('Créé : ' + chemin);
        }
    }

    function renommerChemin(ancien, nouveau) {
        if (files[ancien] !== undefined) {
            files[nouveau] = files[ancien];
            delete files[ancien];
            if (activeFile === ancien) activeFile = nouveau;
        } else {
            Object.keys(files).forEach(function (c) {
                if (c.indexOf(ancien + '/') === 0) {
                    const suite = c.slice(ancien.length);
                    files[nouveau + suite] = files[c];
                    delete files[c];
                    if (activeFile === c) activeFile = nouveau + suite;
                }
            });

            dossiers = dossiers.map(function (d) {
                if (d === ancien) return nouveau;
                if (d.indexOf(ancien + '/') === 0) return nouveau + d.slice(ancien.length);
                return d;
            });
        }

        // Médias : renommer les fichiers (et ceux des sous-dossiers)
        const mediasARenommer = [];
        mediasUrls.forEach(function (url, c) {
            if (c === ancien || c.indexOf(ancien + '/') === 0) {
                mediasARenommer.push([c, nouveau + c.slice(ancien.length)]);
            }
        });

        mediasARenommer.forEach(function (paire) {
            const a = paire[0];
            const n = paire[1];

            if (!window.MediaStore) return;

            MediaStore.lire(a).then(function (blob) {
                if (!blob) return;
                return MediaStore.enregistrer(n, blob).then(function () {
                    MediaStore.supprimer(a);
                    const url = mediasUrls.get(a);
                    if (url) URL.revokeObjectURL(url);
                    mediasUrls.delete(a);
                    mediasUrls.set(n, URL.createObjectURL(blob));
                });
            }).catch(function () {});
        });

        sauvegarder();
        mettreAJourOnglets();
        genererUserApps();
    }

    function supprimerChemin(chemin, estDossier) {
        function oublierMedia(c) {
            if (!mediasUrls.has(c)) return;
            try { URL.revokeObjectURL(mediasUrls.get(c)); } catch (e) { /* déjà révoqué */ }
            mediasUrls.delete(c);
            if (window.MediaStore) MediaStore.supprimer(c).catch(function () {});
        }

        if (estDossier) {
            Object.keys(files).forEach(function (c) {
                if (c.indexOf(chemin + '/') === 0) {
                    delete files[c];
                    oublierMedia(c);
                }
            });
            dossiers = dossiers.filter(function (d) {
                return d !== chemin && d.indexOf(chemin + '/') !== 0;
            });
        } else {
            delete files[chemin];
            oublierMedia(chemin);
        }

        if (activeFile === chemin || activeFile.indexOf(chemin + '/') === 0) {
            activeFile = Object.keys(files)[0] || 'index.html';
            if (files[activeFile] === undefined) files[activeFile] = '';
            editor.setOption('mode', modeDe(activeFile));
            editor.setValue(files[activeFile]);
            mettreAJourOnglets();
        }

        sauvegarder();
        genererUserApps();
    }

    // ==========================================
    // SLIDE
    // ==========================================
    // Un seul panneau ouvert à la fois : téléphone, Folder, VirtIA, console
    function fermerAutresSlides(sauf) {
        if (sauf !== 'telephone') fermerSlide();
        if (sauf !== 'dossier') fermerDossier();
        if (sauf !== 'virtia' && typeof window.VirtIAFermer === 'function') window.VirtIAFermer();
        if (sauf !== 'console' && typeof window.VirtConsoleFermer === 'function') window.VirtConsoleFermer();
        if (sauf !== 'site' && typeof window.SiteFermer === 'function') window.SiteFermer();
        if (sauf !== 'versions' && typeof window.VersionsFermer === 'function') window.VersionsFermer();
    }

    // Classe globale : un panneau est ouvert -> l'éditeur se réduit
    window.MajClassePanneau = function () {
        const ouverts = document.querySelectorAll('.slide-panel.ouvert, .fld-panel.ouvert, .ia-panel.ouvert, .console-panel.ouvert, .site-panel.ouvert, .versions-panel.ouvert');
        document.body.classList.toggle('pc-phone-ouvert', ouverts.length > 0);
    };

    // Pile des panneaux : bouton « retour » des slides
    window.Panneaux = {
        pile: [],
        courant: null,
        silencieux: false,

        noter: function (id) {
            if (this.silencieux) return;
            if (this.courant && this.courant !== id) this.pile.push(this.courant);
            this.courant = id;
            this.majBoutons();
        },

        retour: function () {
            const precedent = this.pile.pop();
            if (!precedent) return;

            this.courant = precedent;
            this.silencieux = true;
            ouvrirParId(precedent);
            this.silencieux = false;
            this.majBoutons();
        },

        reinitialiser: function () {
            this.pile = [];
            this.courant = null;
            this.majBoutons();
        },

        majBoutons: function () {
            const visibles = this.pile.length > 0;
            document.querySelectorAll('.btn-retour-slide').forEach(function (b) {
                b.hidden = !visibles;
            });
        }
    };

    function ouvrirParId(id) {
        if (id === 'telephone') { ouvrirSlide(); return; }
        if (id === 'dossier') { ouvrirDossier(); return; }
        if (id === 'virtia' && typeof window.VirtIAOuvrir === 'function') { window.VirtIAOuvrir(); return; }
        if (id === 'console' && typeof window.VirtConsoleOuvrir === 'function') { window.VirtConsoleOuvrir(); return; }
        if (id === 'versions' && typeof window.VersionsOuvrir === 'function') { window.VersionsOuvrir(); return; }
        if (id === 'site' && typeof window.SiteOuvrir === 'function') { window.SiteOuvrir(); }
    }

    window.VirtFermerAutres = fermerAutresSlides;

    function ouvrirSlide() {
        fermerAutresSlides('telephone');
        window.Panneaux.noter('telephone');
        if (slideOverlay) slideOverlay.classList.add('ouvert');
        if (slidePanel) slidePanel.classList.add('ouvert');
        window.MajClassePanneau();

        // PC : afficher directement la page en cours (aperçu en direct)
        window.ouvrirPageActuelle();

        chromeMasque = false;
        appliquerMasquageChrome();
        if (iconToggleChrome) iconToggleChrome.className = 'fa-solid fa-eye';

        const savedZoom = localStorage.getItem('virtemulator_zoom');
        if (savedZoom) zoomLevel = parseFloat(savedZoom);
        appliquerZoom();

        mettreAJourHorloge();
        genererUserApps();

        setTimeout(function () { if (editor) editor.refresh(); }, 360);
    }

    function fermerSlide() {
        if (slideOverlay) slideOverlay.classList.remove('ouvert');
        if (slidePanel) slidePanel.classList.remove('ouvert');
        window.MajClassePanneau();
        afficherPage('launcher');
        chromeMasque = false;
        appliquerMasquageChrome();
        if (iconToggleChrome) iconToggleChrome.className = 'fa-solid fa-eye';

        setTimeout(function () { if (editor) editor.refresh(); }, 360);
    }

    // ==========================================
    // HORLOGE
    // ==========================================
    function mettreAJourHorloge() {
        const maintenant = new Date();
        const heure = String(maintenant.getHours()).padStart(2, '0') + ':' + String(maintenant.getMinutes()).padStart(2, '0');

        const jours = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
        const mois = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
        const dateStr = jours[maintenant.getDay()] + ' ' + maintenant.getDate() + ' ' + mois[maintenant.getMonth()];

        ['samsung', 'iphone'].forEach(function(prefix) {
            ['statusTime', 'googleStatusTime', 'browserStatusTime', 'settingsStatusTime', 'clockStatusTime'].forEach(function(suffix) {
                const el = document.getElementById(prefix + '-' + suffix);
                if (el) el.textContent = heure;
            });
            const bigTime = document.getElementById(prefix + '-bigTime');
            if (bigTime) bigTime.textContent = heure;
            const clockT = document.getElementById(prefix + '-clockCurrentTime');
            if (clockT) clockT.textContent = heure;

            const bigDate = document.getElementById(prefix + '-bigDate');
            if (bigDate) bigDate.textContent = dateStr;
            const clockD = document.getElementById(prefix + '-clockCurrentDate');
            if (clockD) clockD.textContent = dateStr;
        });
    }

    // ==========================================
    // CHRONO
    // ==========================================
    function formaterChrono(ms) {
        const tc = Math.floor(ms / 10);
        const c = tc % 100;
        const ts = Math.floor(tc / 100);
        const s = ts % 60;
        const m = Math.floor(ts / 60);
        return String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0') + '.' + String(c).padStart(2, '0');
    }

    window.toggleStopwatch = function() {
        const btn = getEl('swStartBtn');
        const icon = getEl('swStartIcon');
        const reset = getEl('swResetBtn');
        if (!btn) return;

        if (!chronoEnCours) {
            chronoEnCours = true;
            chronoStartTime = Date.now() - chronoElapsed;
            chronoInterval = setInterval(function() {
                chronoElapsed = Date.now() - chronoStartTime;
                const disp = getEl('stopwatchDisplay');
                if (disp) disp.textContent = formaterChrono(chronoElapsed);
            }, 10);
            btn.classList.add('running');
            if (icon) icon.className = 'fa-solid fa-pause';
            if (reset) reset.classList.remove('disabled');
        } else {
            chronoEnCours = false;
            clearInterval(chronoInterval);
            btn.classList.remove('running');
            if (icon) icon.className = 'fa-solid fa-play';
        }
    };

    window.resetStopwatch = function() {
        chronoEnCours = false;
        clearInterval(chronoInterval);
        chronoElapsed = 0;
        const disp = getEl('stopwatchDisplay');
        if (disp) disp.textContent = '00:00.00';
        const startBtn = getEl('swStartBtn');
        if (startBtn) startBtn.classList.remove('running');
        const startIcon = getEl('swStartIcon');
        if (startIcon) startIcon.className = 'fa-solid fa-play';
        const resetBtn = getEl('swResetBtn');
        if (resetBtn) resetBtn.classList.add('disabled');
    };

    // ==========================================
    // PARAMÈTRES
    // ==========================================
    window.basculerTheme = function() {
        modeNuit = !modeNuit;
        if (phoneSamsung) phoneSamsung.classList.toggle('dark-mode', modeNuit);
        if (phoneIphone) phoneIphone.classList.toggle('dark-mode', modeNuit);

        ['samsung', 'iphone'].forEach(function(prefix) {
            const toggle = document.getElementById(prefix + '-themeToggle');
            const value = document.getElementById(prefix + '-themeValue');
            const icon = document.getElementById(prefix + '-themeIcon');
            if (toggle) toggle.classList.toggle('active', modeNuit);
            if (value) value.textContent = modeNuit ? 'Activé' : 'Désactivé';
            if (icon) icon.className = modeNuit ? 'fa-solid fa-sun' : 'fa-solid fa-moon';
        });

        localStorage.setItem('virttech_dark_mode', modeNuit ? 'true' : 'false');
    };

    window.changerNom = function(val) {
        localStorage.setItem('virttech_device_name', val);
        ['samsung', 'iphone'].forEach(function(prefix) {
            const input = document.getElementById(prefix + '-deviceNameInput');
            if (input && input.value !== val) input.value = val;
        });
    };

    // ==========================================
    // SAVE & EXPORT
    // ==========================================
    function brancherSaveExport() {
        const btnSave = document.getElementById('btnSaveCode');
        const btnExport = document.getElementById('btnExportCode');

        if (btnSave) {
            btnSave.onclick = function() {
                files[activeFile] = editor.getValue();
                sauvegarder();
                genererUserApps();
                btnSave.innerHTML = "✅ Sauvegardé";
                setTimeout(function() {
                    btnSave.innerHTML = '<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><path d="M17 3H5c-1.11 0-2 .9-2 2v14c0 1.1.89 2 2 2h14c1.1 0 2-.9 2-2V7l-4-4zm-5 16c-1.66 0-3-1.34-3-3s1.34-3 3-3 3 1.34 3 3-1.34 3-3 3zm3-10H5V5h10v4z"/></svg> Save';
                }, 2000);
            };
        }

        if (btnExport) {
            btnExport.onclick = function() {
                const code = editor.getValue();
                const blob = new Blob([code], { type: 'text/html' });
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = activeFile.split('/').pop() || 'fichier.html';
                document.body.appendChild(a);
                a.click();
                document.body.removeChild(a);
                URL.revokeObjectURL(url);
                btnExport.innerHTML = "✅ Exporté";
                setTimeout(function() {
                    btnExport.innerHTML = '<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><path d="M19 9h-4V3H9v6H5l7 7 7-7zM5 18v2h14v-2H5z"/></svg> Exporter';
                }, 2000);
            };
        }
    }

    // ==========================================
    // LANCEMENT
    // ==========================================
    document.querySelectorAll('.btn-retour-slide').forEach(function (bouton) {
        bouton.addEventListener('click', function () {
            if (window.Panneaux) window.Panneaux.retour();
        });
    });

    // Rien ne doit rester en attente d'envoi quand on quitte la page
    window.addEventListener('beforeunload', envoyerMaintenant);
    document.addEventListener('visibilitychange', function () {
        if (document.visibilityState === 'hidden') envoyerMaintenant();
    });

    /* ==========================================
       OUVRIR LA PAGE EN COURS SUR LE PC
       Ouvre un vrai onglet, à la largeur du PC, en local.
       ========================================== */
    window.VirtOuvrirPc = function (bouton) {
        const libelle = bouton ? bouton.innerHTML : "";

        function retour(texte, duree) {
            if (!bouton) return;
            bouton.innerHTML = '<i class="fa-solid fa-triangle-exclamation" aria-hidden="true"></i> ' + texte;
            setTimeout(function () { bouton.innerHTML = libelle; }, duree || 2600);
        }

        try {
            const projet = (typeof projetParId === "function") ? projetParId(projetActif) : null;

            const page = /\.html?$/i.test(activeFile)
                ? activeFile
                : (projet && files[projet.entree] !== undefined ? projet.entree : "index.html");

            let contenu = "";

            if (typeof construirePage === "function") contenu = construirePage(page);
            if (!contenu && files[page] !== undefined) contenu = files[page];

            if (!contenu) {
                retour("Aucune page à ouvrir");
                return;
            }

            const fenetre = window.open("", "_blank");

            if (!fenetre) {
                retour("Pop-up bloqué");
                return;
            }

            fenetre.document.open();
            fenetre.document.write(contenu);
            fenetre.document.close();

            if (bouton) {
                bouton.innerHTML = '<i class="fa-solid fa-check" aria-hidden="true"></i> Ouverte';
                setTimeout(function () { bouton.innerHTML = libelle; }, 2000);
            }
        } catch (e) {
            console.error("[ouvrir sur PC]", e);
            retour("Oups : " + (e.message || "erreur"));
        }
    };

    init().catch(function (e) {
        console.error('Initialisation de l\'éditeur :', e);
    });
});

/* ==========================================
   RÉINITIALISER L'APPAREIL (paramètres du téléphone)
   Efface les préférences du téléphone et recharge l'émulateur
   sans cache. Les projets, fichiers, versions et médias ne
   sont jamais touchés.
   ========================================== */
window.reinitialiserAppareil = function (bouton) {
    if (!bouton) return;

    if (bouton.dataset.confirme !== "1") {
        bouton.dataset.confirme = "1";
        bouton.classList.add("confirmer");
        bouton.innerHTML = '<i class="fa-solid fa-triangle-exclamation" aria-hidden="true"></i> Clique encore pour confirmer';

        clearTimeout(bouton._minuteur);
        bouton._minuteur = setTimeout(function () {
            window.annulerReinit(bouton);
        }, 5000);

        return;
    }

    clearTimeout(bouton._minuteur);
    bouton.disabled = true;
    bouton.classList.remove("confirmer");
    bouton.innerHTML = '<i class="fa-solid fa-spinner fa-spin" aria-hidden="true"></i> Réinitialisation…';

    try {
        [
            "virttech_device_name",
            "virttech_dark_mode",
            "virtemulator_modele",
            "virtemulator_zoom"
        ].forEach(function (cle) { localStorage.removeItem(cle); });

        sessionStorage.clear();
    } catch (e) { /* stockage bloqué */ }

    // purge des caches navigateur éventuels
    try {
        if (window.caches && caches.keys) {
            caches.keys().then(function (noms) {
                noms.forEach(function (nom) { caches.delete(nom); });
            }).catch(function () { /* rien */ });
        }
    } catch (e) { /* pas de Cache API */ }

    // rechargement sans cache : l'URL change, le navigateur redemande tout
    setTimeout(function () {
        location.href = location.pathname + "?appareil=neuf&t=" + Date.now();
    }, 350);
};

window.annulerReinit = function (bouton) {
    if (!bouton) return;

    delete bouton.dataset.confirme;
    bouton.classList.remove("confirmer");
    bouton.innerHTML = '<i class="fa-solid fa-rotate-left" aria-hidden="true"></i> Réinitialiser l\'appareil';
};


