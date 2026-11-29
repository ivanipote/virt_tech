// --- mailService.js ---
// Envoi d'emails : Brevo en priorité, SendGrid en secours.

const URL_BREVO = 'https://api.brevo.com/v3/smtp/email';

function erreur(status, message) {
    const err = new Error(message);
    err.status = status;
    return err;
}

function expediteur() {
    return {
        email: process.env.BREVO_FROM_EMAIL || process.env.SENDGRID_FROM_EMAIL || '',
        nom: process.env.BREVO_FROM_NAME || 'VirtTech'
    };
}

async function envoyerBrevo({ to, subject, html, text }) {
    const cle = process.env.BREVO_API_KEY;
    const from = expediteur();

    if (!cle || !from.email) throw erreur(500, "Brevo n'est pas configuré.");

    const reponse = await fetch(URL_BREVO, {
        method: 'POST',
        headers: {
            'api-key': cle,
            'Content-Type': 'application/json',
            Accept: 'application/json'
        },
        body: JSON.stringify({
            sender: { name: from.nom, email: from.email },
            to: [{ email: to }],
            subject: subject,
            htmlContent: html || text || '',
            textContent: text || ''
        })
    });

    if (!reponse.ok) {
        let detail = '';
        try { detail = JSON.stringify(await reponse.json()); } catch (e) { /* rien */ }
        console.error('[mail] Brevo', reponse.status, detail);
        throw erreur(502, "L'envoi de l'email a échoué (Brevo).");
    }

    return { fournisseur: 'brevo' };
}

async function envoyerSendgrid({ to, subject, html, text }) {
    const sgMail = require('@sendgrid/mail');
    const cle = process.env.SENDGRID_API_KEY;
    const from = expediteur();

    if (!cle || !from.email) throw erreur(500, "SendGrid n'est pas configuré.");

    sgMail.setApiKey(cle);

    await sgMail.send({
        to: to,
        from: { email: from.email, name: from.nom },
        subject: subject,
        text: text || '',
        html: html || text || ''
    });

    return { fournisseur: 'sendgrid' };
}

async function envoyer({ to, subject, html, text }) {
    if (!to) throw erreur(400, "Destinataire manquant.");

    if (process.env.BREVO_API_KEY && (process.env.BREVO_FROM_EMAIL || process.env.SENDGRID_FROM_EMAIL)) {
        return envoyerBrevo({ to, subject, html, text });
    }

    if (process.env.SENDGRID_API_KEY) {
        return envoyerSendgrid({ to, subject, html, text });
    }

    throw erreur(500, "Aucun service d'email configuré (BREVO_API_KEY ou SENDGRID_API_KEY).");
}

function fournisseurActif() {
    if (process.env.BREVO_API_KEY) return 'brevo';
    if (process.env.SENDGRID_API_KEY) return 'sendgrid';
    return null;
}

module.exports = { envoyer, fournisseurActif, expediteur };
