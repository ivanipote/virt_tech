// ================================================================
// FICHIER : VirtMarket/js/config.js
// DESCRIPTION : Configuration globale (URLs + constantes)
// VERSION : 1.0
// ================================================================

(function () {
    'use strict';

    const IS_LOCAL = window.location.hostname === 'localhost'
                  || window.location.hostname === '127.0.0.1';

    // ⚠️ En local, on utilise l'origine réelle de la page (le port
    //    depuis lequel elle est servie). Coder le port en dur provoque
    //    une erreur CORS dès qu'on change de port.
    const API_BASE = IS_LOCAL
        ? window.location.origin
        : 'https://virtmarkbeta.onrender.com';

    window.VL = window.VL || {};

    window.VL.config = {
        // ---------- API ----------
        apiBase: API_BASE,

        api: {
            // Auth client
            register:     `${API_BASE}/api/client/auth/register`,
            login:        `${API_BASE}/api/client/auth/login`,
            logout:       `${API_BASE}/api/client/auth/logout`,
            verifyInfo:   `${API_BASE}/api/client/auth/verify-info`,
            verifyCheck:  `${API_BASE}/api/client/auth/verify-check`,
            verifyResend: `${API_BASE}/api/client/auth/verify-resend`,
            verify:       `${API_BASE}/api/client/auth/verify`
        },

        // ---------- Routes pages ----------
        routes: {
            home:     '/',
            login:    'login.html',
            register: 'register.html',
            verifyid: 'verifyid.html'
        },

        // ---------- Validation ----------
        validation: {
            usernameRegex: /^[a-z][a-z0-9_]{2,19}$/,
            emailRegex: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
            minPassword: 6,
            maxUsername: 20,
            minUsername: 3
        },

        // ---------- LocalStorage ----------
        storage: {
            user: 'virtmark_client_user'
        }
    };

    console.log('✅ [config.js] VL.config chargé', window.VL.config.apiBase);
})();
