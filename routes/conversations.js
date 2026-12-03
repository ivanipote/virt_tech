// --- routes/conversations.js ---
// Conversations VirtIA du compte connecté : lecture, enregistrement, suppression.

const express = require('express');
const router = express.Router();
const service = require('../services/conversationService');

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
            if (status >= 500) console.error('[conversations]', e.message);
            res.status(status).json({ succes: false, message: e.message });
        }
    };
}

// La conversation la plus récente du compte (nouvel appareil)
router.get('/', gerer(async (req, userId) => {
    return await service.derniere(userId);
}));

// Lire une conversation
router.get('/:conversationId', gerer(async (req, userId) => {
    return await service.lire(userId, req.params.conversationId);
}));

// Enregistrer (créer ou remplacer)
router.put('/:conversationId', gerer(async (req, userId) => {
    return await service.enregistrer(userId, req.params.conversationId, req.body || {});
}));

// Supprimer
router.delete('/:conversationId', gerer(async (req, userId) => {
    return await service.supprimer(userId, req.params.conversationId);
}));

module.exports = router;
