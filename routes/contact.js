const express = require('express');
const router = express.Router();
const { envoyerEmailContact } = require('../services/emailService');

// Route POST pour le formulaire de contact
router.post('/', async (req, res) => {
    const nom = String(req.body.nom || '').trim().slice(0, 80);
    const email = String(req.body.email || '').trim().slice(0, 120);
    const type = String(req.body.type || 'Autre').trim().slice(0, 40);
    const message = String(req.body.message || '').trim().slice(0, 3000);

    // Vérification des champs
    if (!nom || !email || !message) {
        return res.status(400).json({ succes: false, message: "Tous les champs sont obligatoires." });
    }

    try {
        const resultat = await envoyerEmailContact(nom, email, message, type);
        res.status(200).json(resultat);
    } catch (error) {
        res.status(502).json({ succes: false, message: "L'envoi a échoué. Réessaie ou contacte-nous sur WhatsApp." });
    }
});

module.exports = router;