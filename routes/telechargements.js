// --- routes/telechargements.js ---
// POST /api/telechargements  : enregistre un clic sur le bouton de téléchargement
// GET  /api/telechargements/stats : statistiques (protégé par ADMIN_TOKEN)

const express = require('express');
const router = express.Router();
const service = require('../services/telechargementService');

function admin(req, res, next) {
    const attendu = process.env.ADMIN_TOKEN;

    if (!attendu) {
        return res.status(503).json({ succes: false, message: "Administration non configurée (ADMIN_TOKEN)." });
    }

    if (req.get('x-admin-token') !== attendu) {
        return res.status(401).json({ succes: false, message: "Jeton administrateur invalide." });
    }

    next();
}

// Anti-spam simple par IP (le clic est envoyé par le navigateur)
const clicsParIp = new Map();
const FENETRE = 60 * 1000;
const MAX = 20;

function limiter(req, res, next) {
    const ip = req.ip;
    const maintenant = Date.now();
    let e = clicsParIp.get(ip);

    if (!e || e.fin <= maintenant) {
        e = { n: 0, fin: maintenant + FENETRE };
        clicsParIp.set(ip, e);
    }

    if (e.n >= MAX) {
        return res.status(429).json({ succes: false, message: "Trop de clics." });
    }

    e.n++;
    next();
}

router.post('/', limiter, async (req, res) => {
    try {
        const total = await service.enregistrer({
            source: req.body && req.body.source,
            ip: req.ip,
            userAgent: req.get('user-agent')
        });

        res.json({ succes: true, total });
    } catch (e) {
        console.error('[telechargements]', e.message);
        res.status(500).json({ succes: false, message: "Enregistrement impossible." });
    }
});

router.get('/stats', admin, async (req, res) => {
    try {
        res.json({ succes: true, data: await service.stats() });
    } catch (e) {
        console.error('[telechargements]', e.message);
        res.status(500).json({ succes: false, message: "Statistiques indisponibles." });
    }
});

module.exports = router;
