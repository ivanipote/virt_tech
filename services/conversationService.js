// --- conversationService.js ---
// Conversations VirtIA, rangées sur le compte : on retrouve sa discussion
// en se connectant depuis un autre navigateur.

const { pool } = require('../database');

const MAX_MESSAGES = 60;
const MAX_TAILLE = 512 * 1024; // 512 Ko de texte

function erreur(status, message) {
    const err = new Error(message);
    err.status = status;
    return err;
}

function verifierId(conversationId) {
    const propre = String(conversationId || '').trim();

    if (!/^[A-Za-z0-9_-]{6,80}$/.test(propre)) {
        throw erreur(400, "Identifiant de conversation invalide.");
    }

    return propre;
}

function verifierMessages(messages) {
    if (!Array.isArray(messages)) throw erreur(400, "Conversation invalide.");

    const propres = [];
    let total = 0;

    for (const m of messages.slice(-MAX_MESSAGES)) {
        if (!m || typeof m !== 'object') continue;

        const role = m.role === 'assistant' ? 'assistant' : (m.role === 'user' ? 'user' : null);
        if (!role) continue;

        const texte = String(m.texte || '').slice(0, 6000);
        if (!texte) continue;

        total += texte.length;
        if (total > MAX_TAILLE) break;

        propres.push({
            id: String(m.id || ''),
            role: role,
            texte: texte,
            date: typeof m.date === 'string' ? m.date : new Date().toISOString(),
            reponseId: m.reponseId || null,
            avis: (m.avis === 1 || m.avis === -1) ? m.avis : 0
        });
    }

    if (!propres.length) throw erreur(400, "Conversation vide.");

    return propres;
}

async function lire(userId, conversationId) {
    const propre = verifierId(conversationId);

    const res = await pool.query(
        'SELECT conversation_id, titre, messages, cree_le, maj_le FROM conversations WHERE user_id = $1 AND conversation_id = $2',
        [userId, propre]
    );

    if (!res.rows.length) return { conversation: null };

    return { conversation: res.rows[0] };
}

// La conversation la plus récente du compte (pour un nouvel appareil)
async function derniere(userId) {
    const res = await pool.query(
        'SELECT conversation_id, titre, messages, cree_le, maj_le FROM conversations WHERE user_id = $1 ORDER BY maj_le DESC LIMIT 1',
        [userId]
    );

    return { conversation: res.rows.length ? res.rows[0] : null };
}

async function enregistrer(userId, conversationId, donnees) {
    const propre = verifierId(conversationId);
    const messages = verifierMessages(donnees && donnees.messages);
    const titre = String((donnees && donnees.titre) || 'Conversation').trim().slice(0, 160) || 'Conversation';

    const res = await pool.query(
        `INSERT INTO conversations (user_id, conversation_id, titre, messages)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (user_id, conversation_id) DO UPDATE
            SET titre = EXCLUDED.titre,
                messages = EXCLUDED.messages,
                maj_le = CURRENT_TIMESTAMP
         RETURNING conversation_id, titre, maj_le`,
        [userId, propre, titre, JSON.stringify(messages)]
    );

    return { conversation: res.rows[0] };
}

async function supprimer(userId, conversationId) {
    const propre = verifierId(conversationId);

    const res = await pool.query(
        'DELETE FROM conversations WHERE user_id = $1 AND conversation_id = $2 RETURNING conversation_id',
        [userId, propre]
    );

    if (!res.rows.length) throw erreur(404, "Conversation introuvable.");

    return { supprimee: res.rows[0].conversation_id };
}

module.exports = { lire, derniere, enregistrer, supprimer };
