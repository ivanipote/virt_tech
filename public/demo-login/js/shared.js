// ================================================================
// FICHIER : VirtMarket/js/shared.js
// DESCRIPTION : Helpers partagés (api, loader, session, google auth)
// VERSION : 7.0 - Retrait Firebase Messaging (garde Google Auth)
// ================================================================

(function () {
    'use strict';

    if (!window.VL) window.VL = {};

    // ============================================================
    // SESSION (stockage local user)
    // ============================================================
    window.VL.session = {
        user: null,
        loaded: false,

        save(user) {
            this.user = user;
            this.loaded = true;
            try {
                localStorage.setItem(window.VL.config.storage.user, JSON.stringify(user));
            } catch (e) {}
        },

        load() {
            try {
                const raw = localStorage.getItem(window.VL.config.storage.user);
                if (raw) {
                    this.user = JSON.parse(raw);
                    this.loaded = true;
                }
            } catch (e) {}
            return this.user;
        },

        clear() {
            this.user = null;
            this.loaded = false;
            try {
                localStorage.removeItem(window.VL.config.storage.user);
            } catch (e) {}
        }
    };


    // ============================================================
    // API FETCH centralisé
    // ============================================================
    window.VL.api = async function (url, options = {}) {
        const fetchOptions = {
            method: options.method || 'GET',
            credentials: 'include',
            headers: {
                'Content-Type': 'application/json',
                ...(options.headers || {})
            }
        };

        if (options.body) {
            fetchOptions.body = typeof options.body === 'string'
                ? options.body
                : JSON.stringify(options.body);
        }

        try {
            const res = await fetch(url, fetchOptions);

            let data = {};
            try { data = await res.json(); } catch (e) {}

            return { ok: res.ok, status: res.status, data };

        } catch (err) {
            console.error('❌ [VL.api] Erreur:', err);
            return {
                ok: false,
                status: 0,
                data: { success: false, error: 'Erreur de connexion au serveur' }
            };
        }
    };


    // ============================================================
    // LOADER OVERLAY (carré central VirtMark)
    // ============================================================
    let loaderTimer = null;

    window.VL.loader = {
        show(text = 'Chargement...', sub = '') {
            let overlay = document.getElementById('vlLoaderOverlay');

            if (!overlay) {
                overlay = document.createElement('div');
                overlay.id = 'vlLoaderOverlay';
                overlay.className = 'vl-overlay';
                overlay.innerHTML = `
                    <div class="vl-loader-box">
                        <div class="vl-logo-spinner">
                            <div class="vl-ring"></div>
                            <div class="vl-v">V</div>
                        </div>
                        <div class="vl-loader-text" id="vlLoaderText">Chargement...</div>
                        <div class="vl-loader-sub" id="vlLoaderSub"></div>
                        <div class="vl-dots">
                            <span></span><span></span><span></span>
                        </div>
                    </div>
                `;
                document.body.appendChild(overlay);
            }

            document.getElementById('vlLoaderText').textContent = text;
            document.getElementById('vlLoaderSub').textContent = sub;

            overlay.classList.add('active');
        },

        hide() {
            const overlay = document.getElementById('vlLoaderOverlay');
            if (overlay) overlay.classList.remove('active');
            if (loaderTimer) {
                clearTimeout(loaderTimer);
                loaderTimer = null;
            }
        }
    };


    // ============================================================
    // HELPERS
    // ============================================================
    function escapeHtml(str) {
        if (str === null || str === undefined) return '';
        return String(str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#039;');
    }

    window.VL.escapeHtml = escapeHtml;


    // ============================================================
    // FIREBASE AUTH (Google Sign-In uniquement)
    // ⚠️ Firebase Messaging (push) a été retiré — sera géré par l'APK
    // ============================================================
    const FIREBASE_CONFIG = {
        apiKey: "AIzaSyDWgBteFXgfDPQtdfCNkgJS90ZY05gllwY",
        authDomain: "virtmark-v1.firebaseapp.com",
        projectId: "virtmark-v1",
        storageBucket: "virtmark-v1.firebasestorage.app",
        messagingSenderId: "162113371081",
        appId: "1:162113371081:web:ebf8a2decc0a2dd60a4618"
    };

    let firebaseApp = null;
    let authInstance = null;
    let firebaseInitialized = false;

    // ---- Initialiser Firebase (SDK modulaire via CDN) — Auth uniquement ----
    async function initFirebaseClient() {
        if (firebaseInitialized) {
            return { app: firebaseApp, auth: authInstance };
        }

        try {
            const { initializeApp } = await import('https://www.gstatic.com/firebasejs/12.19.0/firebase-app.js');
            const { getAuth } = await import('https://www.gstatic.com/firebasejs/12.19.0/firebase-auth.js');

            firebaseApp = initializeApp(FIREBASE_CONFIG);
            authInstance = getAuth(firebaseApp);

            firebaseInitialized = true;
            console.log('✅ Firebase Client initialisé (Auth uniquement)');

            return { app: firebaseApp, auth: authInstance };

        } catch (err) {
            console.error('❌ Erreur init Firebase Client:', err);
            return false;
        }
    }


    // ============================================================
    // GOOGLE SIGN-IN
    // ============================================================
    async function googleSignIn() {
        try {
            const fb = await initFirebaseClient();
            if (!fb || !fb.auth) {
                return { success: false, error: 'Firebase Auth non initialisé' };
            }

            const { GoogleAuthProvider, signInWithPopup } = await import('https://www.gstatic.com/firebasejs/12.19.0/firebase-auth.js');

            const provider = new GoogleAuthProvider();
            provider.setCustomParameters({
                prompt: 'select_account'
            });

            const result = await signInWithPopup(fb.auth, provider);
            const idToken = await result.user.getIdToken();

            if (!idToken) {
                return { success: false, error: 'Pas de token Google' };
            }

            console.log('✅ Google Sign-In: token obtenu');

            const res = await VL.api('/api/client/auth/google', {
                method: 'POST',
                body: { idToken }
            });

            if (!res.ok || !res.data.success) {
                return {
                    success: false,
                    error: res.data.error || 'Erreur connexion Google'
                };
            }

            console.log('✅ Google auth backend OK:', res.data.client.username);

            VL.session.save(res.data.client);

            return {
                success: true,
                is_new: res.data.is_new,
                client: res.data.client
            };

        } catch (err) {
            console.error('❌ Erreur Google Sign-In:', err);

            if (err.code === 'auth/popup-closed-by-user') {
                return { success: false, error: 'cancelled' };
            }

            if (err.code === 'auth/popup-blocked') {
                return { success: false, error: 'Pop-up bloqué. Autorisez les pop-ups pour ce site.' };
            }

            if (err.code === 'auth/network-request-failed') {
                return { success: false, error: 'Erreur réseau' };
            }

            return { success: false, error: err.message || 'Erreur Google' };
        }
    }


    // ============================================================
    // API PUBLIQUE
    // ============================================================
    window.VL.googleSignIn = googleSignIn;

    // (VL.firebase.* supprimé — push retiré)


    // ============================================================
    // INIT AUTO
    // ============================================================
    document.addEventListener('DOMContentLoaded', () => {
        window.VL.session.load();
    });

    console.log('✅ [shared.js] VL helpers chargés (v7.0 — Auth only)');
})();
