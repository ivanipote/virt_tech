// --- emailService.js ---
// Formulaire de contact : envoi via mailService (Brevo puis SendGrid).

const { envoyer, expediteur } = require('./mailService');

async function envoyerEmailContact(nom, email, message, type) {
    const from = expediteur();

    if (!from.email) throw new Error("Service email non configuré.");

    const sujet = `[${type || 'Autre'}] Proposition de ${nom} via VirtTech`;
    const texte = `Type : ${type || 'Autre'}\nNom : ${nom}\nEmail : ${email}\n\nMessage :\n${message}`;
    const html = `
        <div style="font-family: Arial, sans-serif; padding: 20px; background: #f4f6f7; border-radius: 10px;">
            <h3 style="color: #161F27; margin: 0 0 12px;">Nouvelle proposition — ${type || 'Autre'}</h3>
            <p><strong>Nom :</strong> ${nom}</p>
            <p><strong>Email :</strong> ${email}</p>
            <p><strong>Message :</strong></p>
            <p style="white-space: pre-wrap;">${message}</p>
        </div>
    `;

    await envoyer({
        to: from.email,
        subject: sujet,
        html: html,
        text: texte
    });

    return { succes: true, message: "Message envoyé !" };
}

module.exports = { envoyerEmailContact };
