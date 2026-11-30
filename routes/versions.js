// --- routes/versions.js ---
// API « Sauvegarder mon code » : versions d'un projet, sur le compte connecté.

const express = require('express');
const router = express.Router();
const service = require('../services/versionService');

function gerer(fonction) {
    return async function (req, res) {
        try {
            const userId = req.utilisateur ? req.utilisateur.id : null;

            if (!userId) {
                return res.status(401).json({ succes: false, message: "Connexion requise." });
            }

            const resultat = await fonction(req, userId);
            res.json({ succes: true, ...resultat });
        } catch (e) {
            const status = e.status || 500;
            if (status >= 500) console.error('[versions]', e.message);
            res.status(status).json({ succes: false, message: e.message });
        }
    };
}

// Enregistrer une version du projet
router.post('/', gerer(async (req, userId) => {
    return await service.enregistrer(userId, req.body || {});
}));

// Lister les versions d'un projet
router.get('/', gerer(async (req, userId) => {
    return await service.liste(userId, req.query.projet);
}));

// Lire une version complète (restauration)
router.get('/:id', gerer(async (req, userId) => {
    return await service.lire(userId, req.params.id);
}));

// Supprimer une version
router.delete('/:id', gerer(async (req, userId) => {
    return await service.supprimer(userId, req.params.id);
}));

module.exports = router;
