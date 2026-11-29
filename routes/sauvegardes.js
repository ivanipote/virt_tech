// --- routes/sauvegardes.js ---

const express = require('express');
const router = express.Router();
const service = require('../services/sauvegardeService');

// Anti force brute (code à 4 chiffres)
const tentatives = new Map();
const FENETRE = 10 * 60 * 1000;
const MAX = 20;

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
            const resultat = await fonction(req);
            res.json({ succes: true, ...resultat });
        } catch (e) {
            const status = e.status || 500;
            if (status >= 500) console.error("[sauvegardes]", e.message);
            res.status(status).json({ succes: false, message: e.message });
        }
    };
}

router.post('/', gerer(async (req) => {
    return await service.enregistrer((req.body || {}).code, (req.body || {}).fichiers);
}));

router.post('/recuperer', limiter, gerer(async (req) => {
    return await service.recuperer((req.body || {}).code);
}));

module.exports = router;
