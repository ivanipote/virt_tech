// --- siteService.js ---
// Sites publiés (live links) : HTML/CSS/JS uniquement, 1 Mo max, 20 fichiers.

const crypto = require('crypto');
const { pool } = require('../database');

const MAX_FICHIERS = 20;
const MAX_TAILLE = 1024 * 1024; // 1 Mo
const MOTIF_SLUG = /^[a-z0-9][a-z0-9-]{1,58}[a-z0-9]$/;
const EXTENSIONS = ['html', 'htm', 'css', 'js', 'json', 'txt', 'md', 'svg', 'xml'];

function erreur(status, message) {
    const err = new Error(message);
    err.status = status;
    return err;
}

function hasher(slug, code) {
    return crypto.createHash('sha256').update(String(slug) + '|' + String(code)).digest('hex');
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

        if (EXTENSIONS.indexOf(extension) === -1) {
            throw erreur(400, "Fichier non autorisé : " + nom);
        }

        if (typeof fichiers[nom] !== 'string') {
            throw erreur(400, "Contenu invalide : " + nom);
        }

        total += fichiers[nom].length;
    }

    if (total > MAX_TAILLE) throw erreur(400, "Projet trop lourd (1 Mo maximum).");

    return noms;
}

async function publier({ slug, code, entree, fichiers }) {
    slug = String(slug || '').trim().toLowerCase();
    code = String(code || '').trim();

    if (!MOTIF_SLUG.test(slug)) {
        throw erreur(400, "Code du site invalide : 3 à 60 caractères, minuscules, chiffres et tirets.");
    }

    if (code.length < 4 || code.length > 40) {
        throw erreur(400, "Code secret : 4 à 40 caractères.");
    }

    const noms = verifierFichiers(fichiers);
    entree = String(entree || 'index.html').trim() || 'index.html';

    if (noms.indexOf(entree) === -1) {
        throw erreur(400, "La page d'accueil doit faire partie du projet.");
    }

    const hash = hasher(slug, code);
    const existant = await pool.query('SELECT code_hash FROM sites WHERE slug = $1', [slug]);

    if (existant.rows.length) {
        if (existant.rows[0].code_hash !== hash) {
            throw erreur(403, "Ce code de site est déjà pris.");
        }

        await pool.query(
            'UPDATE sites SET entree = $2, fichiers = $3, maj_le = CURRENT_TIMESTAMP WHERE slug = $1',
            [slug, entree, fichiers]
        );
    } else {
        await pool.query(
            'INSERT INTO sites (slug, code_hash, entree, fichiers) VALUES ($1, $2, $3, $4)',
            [slug, hash, entree, fichiers]
        );
    }

    return {
        slug,
        entree,
        url: '/l/' + slug + '/',
        page: '/l/' + slug + '/' + entree
    };
}

async function infos(slug) {
    const res = await pool.query('SELECT slug, entree, maj_le FROM sites WHERE slug = $1', [slug]);
    if (!res.rows.length) return null;
    return res.rows[0];
}

async function lireFichier(slug, chemin) {
    const res = await pool.query('SELECT entree, fichiers FROM sites WHERE slug = $1', [slug]);
    if (!res.rows.length) return null;

    const site = res.rows[0];
    let nom = String(chemin || '').replace(/^\/+/, '');

    if (!nom) nom = site.entree;

    const contenu = site.fichiers[nom];
    if (contenu === undefined) return null;

    return { nom, contenu, entree: site.entree };
}

async function supprimer(slug, code) {
    const hash = hasher(slug, code);
    const res = await pool.query('DELETE FROM sites WHERE slug = $1 AND code_hash = $2 RETURNING slug', [slug, hash]);

    if (!res.rows.length) throw erreur(403, "Code de site incorrect.");

    return { slug };
}

async function compterVue(slug) {
    await pool.query('UPDATE sites SET vues = vues + 1 WHERE slug = $1', [slug]);
}

module.exports = { publier, infos, lireFichier, supprimer, compterVue };
