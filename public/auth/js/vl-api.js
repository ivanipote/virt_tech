// --- vl-api.js ---
// Adaptateur : branche la logique des pages (VL.api) sur notre API /api/auth.

(function () {
    'use strict';

    if (!window.VL) return;

    const CLE = 'virttech_pending';

    function lire() {
        try { return JSON.parse(localStorage.getItem(CLE) || 'null'); } catch (e) { return null; }
    }

    function ecrire(valeur) {
        try {
            if (valeur) localStorage.setItem(CLE, JSON.stringify(valeur));
            else localStorage.removeItem(CLE);
        } catch (e) { /* plein */ }
    }

    async function poster(url, corps) {
        const reponse = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'same-origin',
            body: JSON.stringify(corps || {})
        });

        let data = {};
        try { data = await reponse.json(); } catch (e) { /* vide */ }

        return { ok: reponse.ok, data: data };
    }

    window.VL.api = async function (url, options) {
        const chemin = String(url || '');
        const corps = (options && options.body) || {};

        // ---------- Inscription ----------
        if (chemin.indexOf('/auth/register') !== -1) {
            const r = await poster('/api/auth/inscription', {
                email: corps.email,
                username: corps.username,
                password: corps.password
            });

            if (!r.ok || !r.data.succes) {
                return { ok: false, data: { success: false, error: r.data.message || "Inscription impossible" } };
            }

            ecrire({ identifiant: r.data.utilisateur.username, email: r.data.utilisateur.email });

            return { ok: true, data: { success: true, next: '/verification', client: r.data.utilisateur } };
        }

        // ---------- Connexion ----------
        if (chemin.indexOf('/auth/login') !== -1) {
            const r = await poster('/api/auth/connexion', {
                identifiant: corps.identifier,
                password: corps.password
            });

            if (!r.ok || !r.data.succes) {
                if (r.data && /vÃ©rifi/i.test(String(r.data.message || ''))) {
                    ecrire({ identifiant: corps.identifier });
                    return { ok: false, data: { success: false, error: r.data.message, next: '/verification' } };
                }

                return { ok: false, data: { success: false, error: r.data.message || "Identifiants incorrects" } };
            }

            // Retour à la page demandée (suite=…), sinon accueil
            var suite = new URLSearchParams(location.search).get('suite');
            var next = (suite && suite.charAt(0) === '/' && suite.charAt(1) !== '/') ? suite : '/';

            return { ok: true, data: { success: true, next: next, client: r.data.utilisateur } };
        }

        // ---------- Infos de vÃ©rification ----------
        if (chemin.indexOf('/auth/verify-info') !== -1) {
            const p = lire();
            if (!p) return { ok: false, data: { success: false } };

            return {
                ok: true,
                data: {
                    success: true,
                    email: p.email || p.identifiant,
                    expiresAt: new Date(Date.now() + 10 * 60 * 1000).toISOString()
                }
            };
        }

        // ---------- ContrÃ´le du code ----------
        if (chemin.indexOf('/auth/verify-check') !== -1) {
            const p = lire();
            if (!p) return { ok: false, data: { success: false, error: "Aucune vÃ©rification en cours" } };

            const r = await poster('/api/auth/verifier', { identifiant: p.identifiant, code: corps.code });

            if (!r.ok || !r.data.succes) {
                return { ok: false, data: { success: false, error: r.data.message || "Code incorrect" } };
            }

            ecrire({ identifiant: p.identifiant, email: p.email });
            return { ok: true, data: { success: true } };
        }

        // ---------- Renvoyer le code ----------
        if (chemin.indexOf('/auth/verify-resend') !== -1) {
            const p = lire();
            if (!p) return { ok: false, data: { success: false, error: "Aucune vÃ©rification en cours" } };

            const r = await poster('/api/auth/renvoyer', { identifiant: p.identifiant });

            if (!r.ok || !r.data.succes) {
                return { ok: false, data: { success: false, error: r.data.message || "Impossible de renvoyer" } };
            }

            return { ok: true, data: { success: true, expiresAt: new Date(Date.now() + 10 * 60 * 1000).toISOString() } };
        }

        // ---------- Session existante ----------
        if (chemin.indexOf('/auth/verify') !== -1) {
            try {
                const r = await fetch('/api/auth/moi', { credentials: 'same-origin' });
                const d = await r.json().catch(function () { return {}; });
                return { ok: r.ok, data: { success: r.ok && !!d.succes, client: d.utilisateur } };
            } catch (e) {
                return { ok: false, data: { success: false } };
            }
        }

        // ---------- DÃ©connexion ----------
        if (chemin.indexOf('/auth/logout') !== -1) {
            await fetch('/api/auth/deconnexion', { method: 'POST', credentials: 'same-origin' });
            return { ok: true, data: { success: true } };
        }

        return { ok: false, data: { success: false, error: "Action non prise en charge" } };
    };
})();
