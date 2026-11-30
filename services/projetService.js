// --- projetService.js ---
// Projets de l'éditeur, rangés sur le compte : on les retrouve sur un autre
// navigateur, et chaque compte ne voit que les siens.

const { pool } = require('../database');

const MAX_PROJETS = 3;
const MAX_FICHIERS = 100;
const MAX_TAILLE = 2 * 1024 * 1024; // 2 Mo de texte

function erreur(status, message) {
    const err = new Error(message);
    err.status = status;
    return err;
}

function verifierProjetId(projetId) {
    const propre = String(projetId || '').trim();

    if (!/^[A-Za-z0-9_-]{4,60}$/.test(propre)) {
        throw erreur(400, "Identifiant de projet invalide.");
    }

    return propre;
}

function verifierDonnees(donnees) {
    if (!donnees || typeof donnees !== 'object' || Array.isArray(donnees)) {
        throw erreur(400, "Données du projet invalides.");
    }

    const fichiers = donnees.files;

    if (!fichiers || typeof fichiers !== 'object' || Array.isArray(fichiers)) {
        throw erreur(400, "Le projet ne contient aucun fichier.");
    }

    const noms = Object.keys(fichiers);

    if (noms.length > MAX_FICHIERS) {
        throw erreur(400, "Trop de fichiers (" + MAX_FICHIERS + " maximum).");
    }

    let total = 0;

    for (const nom of noms) {
        const contenu = fichiers[nom];

        if (typeof contenu !== 'string') {
            throw erreur(400, "Contenu invalide : " + nom);
        }

        if (contenu.indexOf('\u0000') !== -1) {
            throw erreur(400, "Fichier binaire refusé : " + nom);
        }

        total += contenu.length;
    }

    if (total > MAX_TAILLE) {
        throw erreur(400, "Projet trop lourd (2 Mo de texte maximum).");
    }

    return {
        files: fichiers,
        dossiers: Array.isArray(donnees.dossiers) ? donnees.dossiers.slice(0, 200) : [],
        ouverts: Array.isArray(donnees.ouverts) ? donnees.ouverts.slice(0, 40) : [],
        actif: typeof donnees.actif === 'string' ? donnees.actif.slice(0, 200) : '',
        dossiersFermes: Array.isArray(donnees.dossiersFermes) ? donnees.dossiersFermes.slice(0, 200) : []
    };
}

async function compter(userId) {
    const res = await pool.query('SELECT COUNT(*)::int AS n FROM projets WHERE user_id = $1', [userId]);
    return res.rows[0] ? res.rows[0].n : 0;
}

// Liste légère : sans les fichiers
async function lister(userId) {
    const res = await pool.query(
        `SELECT projet_id, nom, entree, cree_le, maj_le
           FROM projets
          WHERE user_id = $1
          ORDER BY maj_le DESC`,
        [userId]
    );

    return { projets: res.rows, maximum: MAX_PROJETS };
}

async function lire(userId, projetId) {
    const propre = verifierProjetId(projetId);

    const res = await pool.query(
        'SELECT projet_id, nom, entree, donnees, cree_le, maj_le FROM projets WHERE user_id = $1 AND projet_id = $2',
        [userId, propre]
    );

    if (!res.rows.length) throw erreur(404, "Projet introuvable.");

    return { projet: res.rows[0] };
}

// Création ou mise à jour
async function enregistrer(userId, donnees) {
    const projetId = verifierProjetId(donnees && donnees.projetId);
    const nom = String((donnees && donnees.nom) || 'Projet').trim().slice(0, 120) || 'Projet';
    const entree = String((donnees && donnees.entree) || 'index.html').trim().slice(0, 200) || 'index.html';
    const propres = verifierDonnees(donnees && donnees.donnees);

    const existant = await pool.query(
        'SELECT 1 FROM projets WHERE user_id = $1 AND projet_id = $2',
        [userId, projetId]
    );

    if (!existant.rows.length) {
        const nombre = await compter(userId);

        if (nombre >= MAX_PROJETS) {
            throw erreur(409, MAX_PROJETS + " projets maximum. Supprime un projet pour en créer un autre.");
        }
    }

    const res = await pool.query(
        `INSERT INTO projets (user_id, projet_id, nom, entree, donnees)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (user_id, projet_id) DO UPDATE
            SET nom = EXCLUDED.nom,
                entree = EXCLUDED.entree,
                donnees = EXCLUDED.donnees,
                maj_le = CURRENT_TIMESTAMP
         RETURNING projet_id, nom, entree, cree_le, maj_le`,
        [userId, projetId, nom, entree, propres]
    );

    return { projet: res.rows[0] };
}

async function supprimer(userId, projetId) {
    const propre = verifierProjetId(projetId);

    const res = await pool.query(
        'DELETE FROM projets WHERE user_id = $1 AND projet_id = $2 RETURNING projet_id',
        [userId, propre]
    );

    if (!res.rows.length) throw erreur(404, "Projet introuvable.");

    return { supprime: res.rows[0].projet_id };
}

module.exports = { lister, lire, enregistrer, supprimer, compter, MAX_PROJETS };
