// --- demo-api.js ---
// Démo sans backend : simule l'API d'authentification dans le navigateur.
// À charger APRÈS shared.js et AVANT login.js / register.js / verifyid.js.

(function () {
    'use strict';

    if (!window.VL) return;

    const CLES = {
        utilisateurs: 'virttech_demo_users',
        attente: 'virttech_demo_pending',
        session: 'virttech_demo_session'
    };

    function lire(cle, defaut) {
        try {
            const v = JSON.parse(localStorage.getItem(cle) || 'null');
            return v === null ? defaut : v;
        } catch (e) {
            return defaut;
        }
    }

    function ecrire(cle, valeur) {
        try { localStorage.setItem(cle, JSON.stringify(valeur)); } catch (e) { /* plein */ }
    }

    function utilisateurs() { return lire(CLES.utilisateurs, []); }

    function trouver(identifiant) {
        const id = String(identifiant || '').trim().toLowerCase();
        return utilisateurs().find(function (u) {
            return u.username.toLowerCase() === id || u.email.toLowerCase() === id;
        }) || null;
    }

    function nouveauCode() {
        return String(Math.floor(1000 + Math.random() * 9000));
    }

    function reponse(ok, data) {
        return Promise.resolve({ ok: ok, data: data });
    }

    window.VL.api = function (url, options) {
        const chemin = String(url || '');
        const corps = (options && options.body) || {};
        const utilisateur = trouver(corps.identifier || corps.email || corps.username);

        // ---------- Inscription ----------
        if (chemin.indexOf('/auth/register') !== -1) {
            const username = String(corps.username || '').trim();
            const email = String(corps.email || '').trim();
            const password = String(corps.password || '');

            if (!/^[a-z][a-z0-9_]{2,19}$/.test(username)) {
                return reponse(false, { success: false, error: "Nom d'utilisateur invalide (3-20, commence par une lettre)" });
            }

            if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
                return reponse(false, { success: false, error: 'Email invalide' });
            }

            if (password.length < 6) {
                return reponse(false, { success: false, error: 'Mot de passe : 6 caractères minimum' });
            }

            const liste = utilisateurs();

            if (liste.some(function (u) { return u.username.toLowerCase() === username.toLowerCase(); })) {
                return reponse(false, { success: false, error: "Ce nom d'utilisateur est déjà pris" });
            }

            if (liste.some(function (u) { return u.email.toLowerCase() === email.toLowerCase(); })) {
                return reponse(false, { success: false, error: 'Cet email est déjà utilisé' });
            }

            liste.push({
                username: username,
                email: email,
                password: password,
                verifie: false,
                cree: new Date().toISOString()
            });
            ecrire(CLES.utilisateurs, liste);

            ecrire(CLES.attente, {
                email: email,
                username: username,
                code: nouveauCode(),
                expiration: Date.now() + 10 * 60 * 1000
            });

            return reponse(true, {
                success: true,
                next: 'verifyid.html',
                client: { username: username, email: email }
            });
        }

        // ---------- Connexion ----------
        if (chemin.indexOf('/auth/login') !== -1) {
            const identifiant = String(corps.identifier || '').trim();
            const password = String(corps.password || '');

            if (!utilisateur) {
                return reponse(false, { success: false, error: 'Identifiants incorrects' });
            }

            if (!utilisateur.verifie) {
                return reponse(false, {
                    success: false,
                    error: "Ton compte n'est pas vérifié",
                    next: 'verifyid.html'
                });
            }

            if (utilisateur.password !== password) {
                return reponse(false, { success: false, error: 'Identifiants incorrects' });
            }

            ecrire(CLES.session, {
                username: utilisateur.username,
                email: utilisateur.email,
                connecte: new Date().toISOString()
            });

            return reponse(true, {
                success: true,
                next: '/',
                client: { username: utilisateur.username, email: utilisateur.email }
            });
        }

        // ---------- Infos de vérification ----------
        if (chemin.indexOf('/auth/verify-info') !== -1) {
            const attente = lire(CLES.attente, null);

            if (!attente) {
                return reponse(false, { success: false, error: 'Aucune vérification en cours' });
            }

            return reponse(true, {
                success: true,
                email: attente.email,
                expiresAt: new Date(attente.expiration).toISOString()
            });
        }

        // ---------- Contrôle du code ----------
        if (chemin.indexOf('/auth/verify-check') !== -1) {
            const attente = lire(CLES.attente, null);
            const code = String(corps.code || '');

            if (!attente) {
                return reponse(false, { success: false, error: 'Aucune vérification en cours' });
            }

            if (Date.now() > attente.expiration) {
                return reponse(false, { success: false, error: 'Code expiré, demande un nouveau code' });
            }

            if (code !== String(attente.code)) {
                return reponse(false, { success: false, error: 'Code incorrect' });
            }

            const liste = utilisateurs();
            const u = liste.find(function (x) { return x.username === attente.username; });
            if (u) u.verifie = true;
            ecrire(CLES.utilisateurs, liste);
            ecrire(CLES.attente, null);

            return reponse(true, { success: true });
        }

        // ---------- Renvoyer le code ----------
        if (chemin.indexOf('/auth/verify-resend') !== -1) {
            const attente = lire(CLES.attente, null);

            if (!attente) {
                return reponse(false, { success: false, error: 'Aucune vérification en cours' });
            }

            attente.code = nouveauCode();
            attente.expiration = Date.now() + 10 * 60 * 1000;
            ecrire(CLES.attente, attente);

            return reponse(true, {
                success: true,
                expiresAt: new Date(attente.expiration).toISOString()
            });
        }

        // ---------- Session existante (auto-connexion) ----------
        if (chemin.indexOf('/auth/verify') !== -1) {
            return reponse(false, { success: false });
        }

        // ---------- Déconnexion ----------
        if (chemin.indexOf('/auth/logout') !== -1) {
            ecrire(CLES.session, null);
            return reponse(true, { success: true });
        }

        return reponse(false, { success: false, error: 'Action de démo non prise en charge' });
    };

    console.log('[démo] API locale activée');
})();
