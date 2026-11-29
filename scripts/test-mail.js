// --- scripts/test-mail.js ---
// Teste l'envoi d'un email avec le fournisseur configuré (Brevo ou SendGrid).
// Usage : node scripts/test-mail.js

require('dotenv').config();
const { envoyer, fournisseurActif, expediteur } = require('../services/mailService');

(async () => {
    const fournisseur = fournisseurActif();
    const from = expediteur();

    console.log("Fournisseur : " + (fournisseur || "AUCUN"));
    console.log("Expéditeur  : " + (from.email || "AUCUN"));

    if (!fournisseur || !from.email) {
        console.log("Ajoute BREVO_API_KEY et BREVO_FROM_EMAIL dans .env, puis relance.");
        process.exit(0);
    }

    try {
        const resultat = await envoyer({
            to: from.email,
            subject: "Test VirtTech — envoi " + fournisseur,
            html: '<h2 style="color:#161F27">VirtTech — test d\'envoi</h2>' +
                  '<p>Si tu reçois ce mail, le service fonctionne.</p>' +
                  '<p style="font-size:26px;font-weight:bold;letter-spacing:8px;color:#D4AF37">4821</p>',
            text: "Test VirtTech. Code : 4821"
        });

        console.log("SUCCES via " + resultat.fournisseur);
    } catch (e) {
        console.log("ECHEC : " + (e.status || "") + " " + e.message);
    }

    process.exit(0);
})();
