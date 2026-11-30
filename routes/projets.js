// --- routes/projets.js ---
// Projets de l'éditeur, par compte : liste, lecture, enregistrement, suppression.

const express = require('express');
const router = express.Router();
const service = require('../services/projetService');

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
            if (status >= 500) console.error('[projets]', e.message);
            res.status(status).json({ succes: false, message: e.message });
        }
    };
}

// Liste des projets du compte (sans les fichiers)
router.get('/', gerer(async (req, userId) => {
    return await service.lister(userId);
}));

// Un projet complet (avec ses fichiers)
router.get('/:projetId', gerer(async (req, userId) => {
    return await service.lire(userId, req.params.projetId);
}));

// Créer ou mettre à jour
router.put('/:projetId', gerer(async (req, userId) => {
    const corps = req.body || {};

    return await service.enregistrer(userId, {
        projetId: req.params.projetId,
        nom: corps.nom,
        entree: corps.entree,
        donnees: corps.donnees
    });
}));

// Supprimer
router.delete('/:projetId', gerer(async (req, userId) => {
    return await service.supprimer(userId, req.params.projetId);
}));

module.exports = router;
