// --- telechargementService.js ---
// Enregistre les clics sur le bouton « Télécharger VirtScan » et fournit les statistiques.

const crypto = require('crypto');
const { pool } = require('../database');

const SOURCES = ['virtscan'];
const SLUG_ACTIVITE = 'virtscan';

function erreur(status, message) {
    const err = new Error(message);
    err.status = status;
    return err;
}

function hasherIp(ip) {
    return crypto.createHash('sha256').update('virttech-ip|' + String(ip || '')).digest('hex');
}

// Enregistre un clic : détail + compteur global (activites_clics)
async function enregistrer({ source, ip, userAgent }) {
    const src = SOURCES.includes(source) ? source : 'virtscan';

    await pool.query(
        `INSERT INTO telechargements (source, ip_hash, user_agent)
         VALUES ($1, $2, $3)`,
        [src, hasherIp(ip), String(userAgent || '').slice(0, 255)]
    );

    const res = await pool.query(
        `INSERT INTO activites_clics (slug, clics)
         VALUES ($1, 1)
         ON CONFLICT (slug)
         DO UPDATE SET clics = activites_clics.clics + 1,
                       derniere_maj = CURRENT_TIMESTAMP
         RETURNING clics`,
        [SLUG_ACTIVITE]
    );

    return Number(res.rows[0].clics);
}

// Statistiques pour l'analyse
async function stats() {
    const total = await pool.query('SELECT COUNT(*) AS n FROM telechargements');

    const aujourdhui = await pool.query(
        `SELECT COUNT(*) AS n FROM telechargements WHERE cree_le >= CURRENT_DATE`
    );

    const semaine = await pool.query(
        `SELECT COUNT(*) AS n FROM telechargements WHERE cree_le >= CURRENT_DATE - INTERVAL '6 days'`
    );

    const parJour = await pool.query(
        `SELECT TO_CHAR(cree_le, 'YYYY-MM-DD') AS jour, COUNT(*) AS n
         FROM telechargements
         WHERE cree_le >= CURRENT_DATE - INTERVAL '29 days'
         GROUP BY jour
         ORDER BY jour ASC`
    );

    const parSource = await pool.query(
        `SELECT source, COUNT(*) AS n FROM telechargements GROUP BY source ORDER BY n DESC`
    );

    return {
        total: Number(total.rows[0].n),
        aujourdhui: Number(aujourdhui.rows[0].n),
        semaine: Number(semaine.rows[0].n),
        parJour: parJour.rows.map(function (r) { return { jour: r.jour, n: Number(r.n) }; }),
        parSource: parSource.rows.map(function (r) { return { source: r.source, n: Number(r.n) }; })
    };
}

module.exports = { enregistrer, stats, SOURCES, SLUG_ACTIVITE };
