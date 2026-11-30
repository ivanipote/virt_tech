// --- versionService.js ---
// « Sauvegarder mon code » : 10 versions maximum par projet, rangées en base,
// rattachées au compte de l'utilisateur.
//
// Une version = un instantané complet des fichiers texte du projet
// + sa page d'accueil + ses onglets ouverts au moment de la sauvegarde.
// Les images et vidéos ne sont pas stockées (elles restent dans le navigateur).

const { pool } = require('../database');

const MAX_VERSIONS = 10;
const MAX_FICHIERS = 80;
const MAX_TAILLE = 2 * 1024 * 1024; // 2 Mo de texte

// Images, sons, vidéos, polices, archives, PDF : jamais envoyés au serveur
const INTERDITES = [
    'png', 'jpg', 'jpeg', 'gif', 'webp', 'ico', 'bmp', 'avif', 'tif', 'tiff',
    'mp3', 'wav', 'ogg', 'm4a', 'aac', 'flac',
    'mp4', 'webm', 'mov', 'avi', 'mkv',
    'woff', 'woff2', 'ttf', 'otf', 'eot',
    'pdf', 'zip', 'rar', '7z', 'gz'
];

function erreur(status, message) {
    const err = new Error(message);
    err.status = status;
    return err;
}

function estInterdite(chemin) {
    const extension = String(chemin).split('.').pop().toLowerCase();
    return INTERDITES.indexOf(extension) !== -1;
}

// Ne garde que les fichiers texte et vérifie les limites
function preparerFichiers(fichiers) {
    if (!fichiers || typeof fichiers !== 'object' || Array.isArray(fichiers)) {
        throw erreur(400, "Projet vide : rien à sauvegarder.");
    }

    const propres = {};
    let total = 0;
    let nombre = 0;

    Object.keys(fichiers).forEach(function (chemin) {
        if (estInterdite(chemin)) return;

        const contenu = fichiers[chemin];

        if (typeof contenu !== 'string') return;
        if (contenu.indexOf('\u0000') !== -1) return;

        propres[chemin] = contenu;
        total += contenu.length;
        nombre++;
    });

    if (!nombre) throw erreur(400, "Aucun fichier texte à sauvegarder.");
    if (nombre > MAX_FICHIERS) throw erreur(400, "Trop de fichiers (" + MAX_FICHIERS + " maximum).");
    if (total > MAX_TAILLE) throw erreur(400, "Projet trop lourd (2 Mo de texte maximum).");

    return { fichiers: propres, poids: total };
}

function verifierProjet(projetId) {
    const propre = String(projetId || '').trim();

    if (!/^[A-Za-z0-9_-]{4,60}$/.test(propre)) {
        throw erreur(400, "Identifiant de projet invalide.");
    }

    return propre;
}

async function enregistrer(userId, donnees) {
    const projetId = verifierProjet(donnees && donnees.projetId);

    const nomProjet = String((donnees && donnees.nomProjet) || 'Projet').trim().slice(0, 120) || 'Projet';
    const entree = String((donnees && donnees.entree) || 'index.html').trim().slice(0, 200) || 'index.html';
    const commentaire = String((donnees && donnees.commentaire) || '').trim().slice(0, 120);

    const instantane = (donnees && donnees.instantane) || {};
    const prepare = preparerFichiers(instantane.files);

    const propre = {
        files: prepare.fichiers,
        dossiers: Array.isArray(instantane.dossiers) ? instantane.dossiers.slice(0, 200) : [],
        ouverts: Array.isArray(instantane.ouverts) ? instantane.ouverts.slice(0, 40) : [],
        actif: typeof instantane.actif === 'string' ? instantane.actif.slice(0, 200) : entree,
        dossiersFermes: Array.isArray(instantane.dossiersFermes) ? instantane.dossiersFermes.slice(0, 200) : []
    };

    const res = await pool.query(
        `INSERT INTO versions (user_id, projet_id, nom_projet, entree, commentaire, instantane, poids)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         RETURNING id, cree_le, poids`,
        [userId, projetId, nomProjet, entree, commentaire, propre, prepare.poids]
    );

    // Purge : on ne garde que les 10 versions les plus récentes du projet
    await pool.query(
        `DELETE FROM versions
          WHERE user_id = $1
            AND projet_id = $2
            AND id NOT IN (
                SELECT id FROM versions
                 WHERE user_id = $1 AND projet_id = $2
                 ORDER BY cree_le DESC, id DESC
                 LIMIT $3
            )`,
        [userId, projetId, MAX_VERSIONS]
    );

    const nombre = await compter(userId, projetId);

    return {
        version: {
            id: res.rows[0].id,
            cree_le: res.rows[0].cree_le,
            poids: res.rows[0].poids
        },
        nombre: nombre,
        maximum: MAX_VERSIONS
    };
}

async function compter(userId, projetId) {
    const res = await pool.query(
        'SELECT COUNT(*)::int AS nombre FROM versions WHERE user_id = $1 AND projet_id = $2',
        [userId, projetId]
    );

    return res.rows[0] ? res.rows[0].nombre : 0;
}

async function liste(userId, projetId) {
    const propre = verifierProjet(projetId);

    const res = await pool.query(
        `SELECT id, nom_projet, entree, commentaire, poids, cree_le
           FROM versions
          WHERE user_id = $1 AND projet_id = $2
          ORDER BY cree_le DESC, id DESC`,
        [userId, propre]
    );

    return { versions: res.rows, maximum: MAX_VERSIONS };
}

async function lire(userId, id) {
    const res = await pool.query(
        `SELECT id, nom_projet, entree, commentaire, instantane, poids, cree_le
           FROM versions
          WHERE id = $1 AND user_id = $2`,
        [Number(id), userId]
    );

    if (!res.rows.length) throw erreur(404, "Version introuvable.");

    return res.rows[0];
}

async function supprimer(userId, id) {
    const res = await pool.query(
        'DELETE FROM versions WHERE id = $1 AND user_id = $2 RETURNING id',
        [Number(id), userId]
    );

    if (!res.rows.length) throw erreur(404, "Version introuvable.");

    return { supprimee: res.rows[0].id };
}

module.exports = { enregistrer, liste, lire, supprimer, compter, MAX_VERSIONS };
