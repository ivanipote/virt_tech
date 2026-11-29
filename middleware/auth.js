// --- middleware/auth.js ---
// Session utilisateur : chargement + protection des pages et API.

const crypto = require('crypto');
const { pool } = require('../database');

const NOM_COOKIE = 'vtsess';

function lireCookies(req) {
    const brut = req.headers.cookie || '';
    const cookies = {};

    brut.split(';').forEach(function (morceau) {
        const i = morceau.indexOf('=');
        if (i === -1) return;
        cookies[morceau.slice(0, i).trim()] = decodeURIComponent(morceau.slice(i + 1).trim());
    });

    return cookies;
}

function hasherToken(token) {
    return crypto.createHash('sha256').update(token).digest('hex');
}

// Charge req.utilisateur si une session valide existe
async function chargerUtilisateur(req, res, next) {
    req.utilisateur = null;

    const token = lireCookies(req)[NOM_COOKIE];
    if (!token) return next();

    try {
        const res2 = await pool.query(
            `SELECT u.id, u.username, u.email, u.role, u.email_verifie
             FROM sessions s
             JOIN users u ON u.id = s.user_id
             WHERE s.token_hash = $1 AND s.expire_le > CURRENT_TIMESTAMP`,
            [hasherToken(token)]
        );

        req.utilisateur = res2.rows[0] || null;
    } catch (e) {
        req.utilisateur = null;
    }

    next();
}

// Refuse l'accÃ¨s si non connectÃ©
function exigerConnexion(req, res, next) {
    if (req.utilisateur) return next();

    if (req.originalUrl.indexOf('/api/') === 0 || req.xhr) {
        return res.status(401).json({ succes: false, message: "Connexion requise." });
    }

    return res.redirect('/connexion?suite=' + encodeURIComponent(req.originalUrl));
}

module.exports = { chargerUtilisateur, exigerConnexion, lireCookies, NOM_COOKIE };
