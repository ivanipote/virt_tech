// --- mediaStore.js ---
// Stockage des images/vidéos du projet dans IndexedDB
// (localStorage est limité à ~5 Mo, IndexedDB monte à plusieurs centaines de Mo).
//
// Les médias sont rangés PAR PROJET : la clé est « <projetId>::<chemin> ».
// Sans ce préfixe, deux projets contenant « img/logo.png » se partageaient le
// même blob et l'image de l'un apparaissait dans l'autre.

(function () {
    'use strict';

    if (window.MediaStore) return;

    const NOM_DB = 'virtemulator-media';
    const VERSION = 1;
    const STORE = 'fichiers';
    const SEP = '::';

    let dbPromise = null;
    let projet = '';

    function ouvrir() {
        if (dbPromise) return dbPromise;

        dbPromise = new Promise(function (resolve, reject) {
            if (!('indexedDB' in window)) {
                reject(new Error('IndexedDB indisponible'));
                return;
            }

            const requete = indexedDB.open(NOM_DB, VERSION);

            requete.onupgradeneeded = function () {
                const db = requete.result;
                if (!db.objectStoreNames.contains(STORE)) {
                    db.createObjectStore(STORE);
                }
            };

            requete.onsuccess = function () { resolve(requete.result); };
            requete.onerror = function () { reject(requete.error); };
        });

        return dbPromise;
    }

    function avecStore(mode, action) {
        return ouvrir().then(function (db) {
            return new Promise(function (resolve, reject) {
                const tx = db.transaction(STORE, mode);
                const store = tx.objectStore(STORE);
                let resultat;

                action(store, function (valeur) { resultat = valeur; });

                tx.oncomplete = function () { resolve(resultat); };
                tx.onerror = function () { reject(tx.error); };
                tx.onabort = function () { reject(tx.error); };
            });
        });
    }

    // ---------- Projet courant ----------
    function definirProjet(id) {
        projet = String(id || '');
    }

    function prefixe() {
        return projet ? projet + SEP : '';
    }

    function cle(chemin) {
        return prefixe() + chemin;
    }

    function retirerPrefixe(nom) {
        const p = prefixe();
        const s = String(nom);
        return p && s.indexOf(p) === 0 ? s.slice(p.length) : s;
    }

    // ---------- Opérations ----------
    function enregistrer(chemin, blob) {
        return avecStore('readwrite', function (store) {
            store.put(blob, cle(chemin));
        });
    }

    function supprimer(chemin) {
        return avecStore('readwrite', function (store) {
            store.delete(cle(chemin));
        });
    }

    function lire(chemin) {
        return avecStore('readonly', function (store, set) {
            const req = store.get(cle(chemin));
            req.onsuccess = function () { set(req.result || null); };
        });
    }

    // Tous les médias du projet courant seulement
    function toutLire() {
        return ouvrir().then(function (db) {
            return new Promise(function (resolve, reject) {
                const tx = db.transaction(STORE, 'readonly');
                const store = tx.objectStore(STORE);
                const cles = store.getAllKeys();
                const valeurs = store.getAll();

                tx.oncomplete = function () {
                    const p = prefixe();
                    const liste = [];

                    for (let i = 0; i < cles.result.length; i++) {
                        const nom = String(cles.result[i]);

                        // Sans projet courant : on ne renvoie que les anciennes clés
                        if (p && nom.indexOf(p) !== 0) continue;
                        if (!p && nom.indexOf(SEP) !== -1) continue;

                        liste.push({ chemin: retirerPrefixe(nom), blob: valeurs.result[i] });
                    }

                    resolve(liste);
                };

                tx.onerror = function () { reject(tx.error); };
            });
        });
    }

    function renommer(ancien, nouveau) {
        return lire(ancien).then(function (blob) {
            if (!blob) return null;
            return enregistrer(nouveau, blob).then(function () {
                return supprimer(ancien);
            });
        });
    }

    // Suspendre les clés du projet courant (suppression d'un projet)
    function vider() {
        const p = prefixe();

        return ouvrir().then(function (db) {
            return new Promise(function (resolve, reject) {
                const tx = db.transaction(STORE, 'readwrite');
                const store = tx.objectStore(STORE);
                const cles = store.getAllKeys();

                tx.oncomplete = function () { resolve(true); };
                tx.onerror = function () { reject(tx.error); };

                cles.onsuccess = function () {
                    (cles.result || []).forEach(function (nom) {
                        if (p && String(nom).indexOf(p) === 0) store.delete(nom);
                    });
                };
            });
        });
    }

    // Migration : les clés sans préfixe appartiennent à l'ancien projet unique
    function adopterAnciens(id) {
        if (!id) return Promise.resolve(0);

        return ouvrir().then(function (db) {
            return new Promise(function (resolve, reject) {
                const tx = db.transaction(STORE, 'readwrite');
                const store = tx.objectStore(STORE);
                const cles = store.getAllKeys();
                const valeurs = store.getAll();
                let faits = 0;

                tx.oncomplete = function () { resolve(faits); };
                tx.onerror = function () { reject(tx.error); };

                cles.onsuccess = function () {
                    const noms = cles.result || [];
                    const blobs = valeurs.result || [];

                    for (let i = 0; i < noms.length; i++) {
                        if (String(noms[i]).indexOf(SEP) !== -1) continue;

                        store.put(blobs[i], id + SEP + noms[i]);
                        store.delete(noms[i]);
                        faits++;
                    }
                };
            });
        });
    }

    window.MediaStore = {
        enregistrer: enregistrer,
        supprimer: supprimer,
        lire: lire,
        toutLire: toutLire,
        renommer: renommer,
        definirProjet: definirProjet,
        vider: vider,
        adopterAnciens: adopterAnciens
    };
})();
