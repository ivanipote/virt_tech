// --- authService.js ---
// Authentification VirtTech : inscription, code à 4 chiffres, sessions.

const crypto = require('crypto');
const { pool } = require('../database');
const { envoyer, expediteur } = require('./mailService');

const DUREE_CODE_MIN = 10;
const DUREE_SESSION_JOURS = 30;
const MAX_TENTATIVES = 5;

function erreur(status, message) {
    const err = new Error(message);
    err.status = status;
    return err;
}

// ---------- Mots de passe ----------
function hacherMotDePasse(mdp) {
    const sel = crypto.randomBytes(16).toString('hex');
    const derive = crypto.scryptSync(String(mdp), sel, 64).toString('hex');
    return 'scrypt$' + sel + '$' + derive;
}

function verifierMotDePasse(mdp, hache) {
    try {
        const parties = String(hache).split('$');
        if (parties.length !== 3 || parties[0] !== 'scrypt') return false;
        const derive = crypto.scryptSync(String(mdp), parties[1], 64).toString('hex');
        return crypto.timingSafeEqual(Buffer.from(derive, 'hex'), Buffer.from(parties[2], 'hex'));
    } catch (e) {
        return false;
    }
}

// ---------- Codes ----------
function hasherCode(code) {
    return crypto.createHash('sha256').update('virttech-code|' + String(code)).digest('hex');
}

function nouveauCode() {
    return String(crypto.randomInt(1000, 10000));
}

// ---------- Sessions ----------
function hasherToken(token) {
    return crypto.createHash('sha256').update(token).digest('hex');
}

function nouveauToken() {
    return crypto.randomBytes(32).toString('hex');
}

// ---------- Validation ----------
function validerInscription({ email, username, password }) {
    const e = String(email || '').trim().toLowerCase();
    const u = String(username || '').trim().toLowerCase();

    if (!/^[a-z0-9_.-]{3,20}$/.test(u)) {
        throw erreur(400, "Le nom d'utilisateur doit faire 3 à 20 caractères (lettres, chiffres, _ . -).");
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e)) {
        throw erreur(400, "L'adresse email est invalide.");
    }

    if (String(password || '').length < 6) {
        throw erreur(400, "Le mot de passe doit faire au moins 6 caractères.");
    }

    return { email: e, username: u, password: String(password) };
}

// ---------- Inscription ----------
async function inscrire(donnees) {
    const { email, username, password } = validerInscription(donnees);

    const existant = await pool.query(
        'SELECT id, email, username FROM users WHERE email = $1 OR username = $2',
        [email, username]
    );

    if (existant.rows.length) {
        throw erreur(409, "Un compte existe déjà avec cet email ou ce nom d'utilisateur.");
    }

    const res = await pool.query(
        `INSERT INTO users (email, username, password_hash, role, email_verifie)
         VALUES ($1, $2, $3, 'user', FALSE)
         RETURNING id, email, username`,
        [email, username, hacherMotDePasse(password)]
    );

    const utilisateur = res.rows[0];
    await envoyerCode(utilisateur);

    return { utilisateur };
}

async function envoyerCode(utilisateur) {
    const code = nouveauCode();
    const expiration = new Date(Date.now() + DUREE_CODE_MIN * 60 * 1000);

    await pool.query(
        `INSERT INTO verifications_email (user_id, code_hash, expiration)
         VALUES ($1, $2, $3)`,
        [utilisateur.id, hasherCode(code), expiration]
    );

    const from = expediteur();

    await envoyer({
        to: utilisateur.email,
        subject: 'VirtTech â€” ton code de vérification',
        text: 'Ton code VirtTech : ' + code + '\nIl expire dans ' + DUREE_CODE_MIN + ' minutes.',
        html: `
            <div style="font-family:Arial,sans-serif;padding:24px;background:#f4f6f7;border-radius:12px;">
                <h2 style="color:#161F27;margin:0 0 8px;">VirtTech</h2>
                <p style="color:#3F4C55;margin:0 0 14px;">Voici ton code de vérification :</p>
                <p style="font-size:30px;font-weight:bold;letter-spacing:10px;color:#D4AF37;margin:0 0 14px;">${code}</p>
                <p style="color:#9aa7b0;font-size:12px;margin:0;">Il expire dans ${DUREE_CODE_MIN} minutes. Si tu n'es pas à l'origine de cette inscription, ignore cet email.</p>
            </div>
        `
    });

    return { email: utilisateur.email, expire: expiration.toISOString() };
}

// ---------- Vérification du code ----------
async function verifierCode({ identifiant, code }) {
    const u = await trouverUtilisateur(identifiant);
    if (!u) throw erreur(404, "Compte introuvable.");
    if (u.email_verifie) return { dejaVerifie: true };

    const res = await pool.query(
        `SELECT id, code_hash, expiration, tentatives
         FROM verifications_email
         WHERE user_id = $1 AND consomme_le IS NULL
         ORDER BY id DESC
         LIMIT 1`,
        [u.id]
    );

    if (!res.rows.length) throw erreur(400, "Aucun code en cours. Demande un nouveau code.");

    const v = res.rows[0];

    if (v.tentatives >= MAX_TENTATIVES) {
        throw erreur(429, "Trop de tentatives. Demande un nouveau code.");
    }

    if (new Date(v.expiration).getTime() < Date.now()) {
        throw erreur(400, "Code expiré. Demande un nouveau code.");
    }

    await pool.query('UPDATE verifications_email SET tentatives = tentatives + 1 WHERE id = $1', [v.id]);

    if (hasherCode(String(code)) !== v.code_hash) {
        throw erreur(400, "Code incorrect.");
    }

    await pool.query('UPDATE verifications_email SET consomme_le = CURRENT_TIMESTAMP WHERE id = $1', [v.id]);
    await pool.query('UPDATE users SET email_verifie = TRUE, maj_le = CURRENT_TIMESTAMP WHERE id = $1', [u.id]);


    // Connexion automatique après vérification
    const token = nouveauToken();
    const expire = new Date(Date.now() + DUREE_SESSION_JOURS * 24 * 60 * 60 * 1000);

    await pool.query(
        'INSERT INTO sessions (token_hash, user_id, expire_le) VALUES ($1, $2, $3)',
        [hasherToken(token), u.id, expire]
    );

    return {
        verifie: true,
        token,
        expire: expire.toISOString(),
        utilisateur: { id: u.id, username: u.username, email: u.email, role: u.role }
    };
}

async function renvoyerCode(identifiant) {
    const u = await trouverUtilisateur(identifiant);
    if (!u) throw erreur(404, "Compte introuvable.");
    if (u.email_verifie) throw erreur(400, "Ce compte est déjà vérifié.");

    const dernier = await pool.query(
        `SELECT cree_le FROM verifications_email WHERE user_id = $1 ORDER BY id DESC LIMIT 1`,
        [u.id]
    );

    if (dernier.rows.length) {
        const ecart = Date.now() - new Date(dernier.rows[0].cree_le).getTime();
        if (ecart < 60000) throw erreur(429, "Attends une minute avant de redemander un code.");
    }

    return await envoyerCode(u);
}

// ---------- Connexion ----------
async function connecter({ identifiant, password }) {
    const u = await trouverUtilisateur(identifiant);
    if (!u) throw erreur(401, "Identifiants incorrects.");

    if (!verifierMotDePasse(password, u.password_hash)) {
        throw erreur(401, "Identifiants incorrects.");
    }

    if (!u.email_verifie) throw erreur(403, "Ton compte n'est pas vérifié. Entre le code reçu par email.");

    if (!u.actif) throw erreur(403, "Ce compte est désactivé.");

    const token = nouveauToken();
    const expire = new Date(Date.now() + DUREE_SESSION_JOURS * 24 * 60 * 60 * 1000);

    await pool.query(
        `INSERT INTO sessions (token_hash, user_id, expire_le)
         VALUES ($1, $2, $3)`,
        [hasherToken(token), u.id, expire]
    );

    await pool.query('UPDATE users SET derniere_connexion = CURRENT_TIMESTAMP WHERE id = $1', [u.id]);

    return {
        token,
        expire: expire.toISOString(),
        utilisateur: { id: u.id, username: u.username, email: u.email, role: u.role }
    };
}

// ---------- Session ----------
async function utilisateurDeToken(token) {
    if (!token) return null;

    const res = await pool.query(
        `SELECT s.id AS session_id, u.id, u.username, u.email, u.role, u.email_verifie
         FROM sessions s
         JOIN users u ON u.id = s.user_id
         WHERE s.token_hash = $1 AND s.expire_le > CURRENT_TIMESTAMP`,
        [hasherToken(token)]
    );

    if (!res.rows.length) return null;

    return res.rows[0];
}

async function deconnecter(token) {
    if (!token) return;
    await pool.query('DELETE FROM sessions WHERE token_hash = $1', [hasherToken(token)]);
}

async function trouverUtilisateur(identifiant) {
    const id = String(identifiant || '').trim().toLowerCase();
    const res = await pool.query(
        'SELECT * FROM users WHERE email = $1 OR username = $1',
        [id]
    );
    return res.rows[0] || null;
}

module.exports = {
    inscrire,
    verifierCode,
    renvoyerCode,
    connecter,
    utilisateurDeToken,
    deconnecter,
    hacherMotDePasse,
    verifierMotDePasse,
    DUREE_SESSION_JOURS
};
