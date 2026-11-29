// --- routes/auth.js ---
// API d'authentification : inscription, code, connexion, session.

const express = require('express');
const router = express.Router();
const service = require('../services/authService');

const NOM_COOKIE = 'vtsess';
const SECURE = process.env.NODE_ENV === 'production';

// ---------- Cookies (sans dépendance) ----------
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

function poserSession(res, token, expireIso) {
    const maxAge = Math.max(0, Math.floor((new Date(expireIso).getTime() - Date.now()) / 1000));
    const morceaux = [
        NOM_COOKIE + '=' + encodeURIComponent(token),
        'HttpOnly',
        'Path=/',
        'SameSite=Lax',
        'Max-Age=' + maxAge
    ];

    if (SECURE) morceaux.push('Secure');

    res.setHeader('Set-Cookie', morceaux.join('; '));
}

function effacerSession(res) {
    res.setHeader('Set-Cookie', NOM_COOKIE + '=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0');
}

// ---------- Anti force brute (simple, par IP) ----------
const tentatives = new Map();
const FENETRE = 10 * 60 * 1000;
const MAX = 15;

function limiter(req, res, next) {
    const ip = req.ip;
    const maintenant = Date.now();
    let e = tentatives.get(ip);

    if (!e || e.fin <= maintenant) {
        e = { n: 0, fin: maintenant + FENETRE };
        tentatives.set(ip, e);
    }

    if (e.n >= MAX) {
        return res.status(429).json({ succes: false, message: "Trop de tentatives. Réessaie dans quelques minutes." });
    }

    e.n++;
    next();
}

function gerer(fonction) {
    return async function (req, res) {
        try {
            const resultat = await fonction(req, res);
            res.json({ succes: true, ...resultat });
        } catch (e) {
            const status = e.status || 500;
            if (status >= 500) console.error("[auth]", e.message);
            res.status(status).json({ succes: false, message: e.message });
        }
    };
}

// ---------- Routes ----------
router.post('/inscription', limiter, gerer(async (req) => {
    const { email, username, password } = req.body || {};
    const resultat = await service.inscrire({ email, username, password });

    return {
        utilisateur: {
            username: resultat.utilisateur.username,
            email: resultat.utilisateur.email
        }
    };
}));

router.post('/verifier', limiter, gerer(async (req, res) => {
    const { identifiant, code } = req.body || {};
    const resultat = await service.verifierCode({ identifiant, code });

    if (resultat.token) poserSession(res, resultat.token, resultat.expire);

    return { verifie: true, utilisateur: resultat.utilisateur };
}));

router.post('/renvoyer', limiter, gerer(async (req) => {
    const { identifiant } = req.body || {};
    return await service.renvoyerCode(identifiant);
}));

router.post('/connexion', limiter, gerer(async (req, res) => {
    const { identifiant, password } = req.body || {};
    const resultat = await service.connecter({ identifiant, password });

    poserSession(res, resultat.token, resultat.expire);

    return { utilisateur: resultat.utilisateur };
}));

router.post('/deconnexion', gerer(async (req) => {
    const token = lireCookies(req)[NOM_COOKIE];
    await service.deconnecter(token);
    effacerSession(res);
    return {};
}));

router.get('/moi', gerer(async (req) => {
    const token = lireCookies(req)[NOM_COOKIE];
    const utilisateur = await service.utilisateurDeToken(token);

    if (!utilisateur) {
        throw Object.assign(new Error("Non connecté."), { status: 401 });
    }

    return {
        utilisateur: {
            id: utilisateur.id,
            username: utilisateur.username,
            email: utilisateur.email,
            role: utilisateur.role
        }
    };
}));

module.exports = { router, lireCookies, NOM_COOKIE };
