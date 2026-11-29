// --- sauvegardeService.js ---
// « Save my code » : sauvegarde du projet sans publication, code à 4 chiffres.

const crypto = require('crypto');
const { pool } = require('../database');

const MAX_FICHIERS = 20;
const MAX_TAILLE = 1024 * 1024; // 1 Mo
const SALT = 'virttech-sauvegarde';

// Images, sons, vidéos, polices, archives et PDF : refusés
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

function hasher(code) {
    return crypto.createHash('sha256').update(SALT + '|' + String(code)).digest('hex');
}

function verifierFichiers(fichiers) {
    if (!fichiers || typeof fichiers !== 'object' || Array.isArray(fichiers)) {
        throw erreur(400, "Projet vide.");
    }

    const noms = Object.keys(fichiers);

    if (!noms.length) throw erreur(400, "Projet vide.");
    if (noms.length > MAX_FICHIERS) throw erreur(400, "Trop de fichiers (" + MAX_FICHIERS + " maximum).");

    let total = 0;

    for (const nom of noms) {
        const extension = nom.split('.').pop().toLowerCase();

        if (INTERDITES.indexOf(extension) !== -1) {
            throw erreur(400, "Fichier refusé : " + nom + " (images et sons non hébergés, utilise un lien).");
        }

        const contenu = fichiers[nom];

        if (typeof contenu !== "string") {
            throw erreur(400, "Contenu invalide : " + nom);
        }

        if (contenu.indexOf("\u0000") !== -1) {
            throw erreur(400, "Fichier binaire refusé : " + nom);
        }

        total += contenu.length;
    }

    if (total > MAX_TAILLE) throw erreur(400, "Projet trop lourd (1 Mo maximum).");

    return noms;
}

async function enregistrer(code, fichiers) {
    code = String(code || "").trim();

    if (!/^\d{4}$/.test(code)) {
        throw erreur(400, "Le code de sauvegarde doit contenir 4 chiffres.");
    }

    verifierFichiers(fichiers);

    await pool.query(
        `INSERT INTO sauvegardes (code_hash, fichiers)
         VALUES ($1, $2)
         ON CONFLICT (code_hash) DO UPDATE
            SET fichiers = EXCLUDED.fichiers,
                maj_le = CURRENT_TIMESTAMP`,
        [hasher(code), fichiers]
    );

    return { code };
}

async function recuperer(code) {
    code = String(code || "").trim();

    if (!/^\d{4}$/.test(code)) {
        throw erreur(400, "Le code doit contenir 4 chiffres.");
    }

    const res = await pool.query('SELECT fichiers, maj_le FROM sauvegardes WHERE code_hash = $1', [hasher(code)]);

    if (!res.rows.length) {
        throw erreur(404, "Aucune sauvegarde avec ce code.");
    }

    return { fichiers: res.rows[0].fichiers, maj_le: res.rows[0].maj_le };
}

module.exports = { enregistrer, recuperer, verifierFichiers };
