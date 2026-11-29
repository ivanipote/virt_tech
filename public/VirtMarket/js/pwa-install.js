// ================================================================
// FICHIER : VirtMarket/js/pwa-install.js
// DESCRIPTION : Gestion installation PWA (bannière + prompt natif)
// VERSION : 1.0
// ================================================================

'use strict';

(function () {

    // ═══════════════════════════════════════════════════════════
    // ÉTAT
    // ═══════════════════════════════════════════════════════════
    let deferredPrompt = null;

    const STORAGE_KEY = 'virtmark_pwa_dismissed_at';
    const DISMISS_DURATION = 7 * 24 * 60 * 60 * 1000; // 7 jours

    // ═══════════════════════════════════════════════════════════
    // HELPERS
    // ═══════════════════════════════════════════════════════════

    function isStandalone() {
        return window.matchMedia('(display-mode: standalone)').matches
            || window.navigator.standalone === true;
    }

    function isDismissedRecently() {
        try {
            const dismissedAt = parseInt(localStorage.getItem(STORAGE_KEY));
            if (!dismissedAt) return false;
            return (Date.now() - dismissedAt) < DISMISS_DURATION;
        } catch (e) {
            return false;
        }
    }

    function markDismissed() {
        try {
            localStorage.setItem(STORAGE_KEY, String(Date.now()));
        } catch (e) {}
    }

    function showBanner() {
        const banner = document.getElementById('pwaBanner');
        if (banner) banner.classList.add('visible');
    }

    function hideBanner() {
        const banner = document.getElementById('pwaBanner');
        if (banner) banner.classList.remove('visible');
    }

    function showMenuInstallItem() {
        const item = document.getElementById('umInstallBtn');
        if (item) item.style.display = 'flex';
    }

    // ═══════════════════════════════════════════════════════════
    // CAPTURE DU PROMPT D'INSTALLATION
    // ═══════════════════════════════════════════════════════════

    window.addEventListener('beforeinstallprompt', (e) => {
        console.log('📱 [PWA] beforeinstallprompt détecté');

        // Empêcher Chrome d'afficher son propre mini-prompt
        e.preventDefault();

        // Sauvegarder l'événement pour le rejouer au clic
        deferredPrompt = e;

        // Si déjà installé → ne pas afficher
        if (isStandalone()) {
            console.log('📱 [PWA] Déjà installé (standalone)');
            return;
        }

        // Si l'utilisateur a fermé récemment → ne pas afficher
        if (isDismissedRecently()) {
            console.log('📱 [PWA] Bannière masquée (dismiss récent)');
            return;
        }

        // Afficher la bannière + l'item menu après un petit délai
        setTimeout(() => {
            showBanner();
            showMenuInstallItem();
        }, 1500);
    });

    // ═══════════════════════════════════════════════════════════
    // DÉCLENCHER L'INSTALLATION
    // ═══════════════════════════════════════════════════════════

    window.installPWA = async function () {
        if (!deferredPrompt) {
            console.warn('⚠️ [PWA] Pas de prompt disponible');
            // Fallback : expliquer à l'utilisateur
            showFallbackInstructions();
            return;
        }

        // Afficher le prompt natif
        deferredPrompt.prompt();

        // Attendre le choix de l'utilisateur
        const { outcome } = await deferredPrompt.userChoice;
        console.log(`📱 [PWA] Choix utilisateur : ${outcome}`);

        if (outcome === 'accepted') {
            console.log('✅ [PWA] Installation acceptée');
            hideBanner();
        } else {
            console.log('❌ [PWA] Installation refusée');
            markDismissed();
            hideBanner();
        }

        // Le prompt ne peut être utilisé qu'une seule fois
        deferredPrompt = null;
    };

    // ═══════════════════════════════════════════════════════════
    // DEPUIS LE MENU
    // ═══════════════════════════════════════════════════════════

    window.installPWAFromMenu = async function () {
        // Fermer le menu d'abord
        if (typeof closeUserMenu === 'function') {
            closeUserMenu();
        }

        // Petit délai pour laisser le menu se fermer
        setTimeout(() => {
            installPWA();
        }, 250);
    };

    // ═══════════════════════════════════════════════════════════
    // BANNIÈRE — FERMER
    // ═══════════════════════════════════════════════════════════

    window.dismissPWABanner = function () {
        markDismissed();
        hideBanner();
    };

    // ═══════════════════════════════════════════════════════════
    // FALLBACK (iOS Safari / navigateurs sans prompt)
    // ═══════════════════════════════════════════════════════════

    function showFallbackInstructions() {
        const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent);
        const isAndroid = /Android/.test(navigator.userAgent);

        let message = '';

        if (isIOS) {
            message = `Pour installer VirtMark sur iPhone/iPad :
1. Appuyez sur le bouton Partager (📤) en bas de Safari
2. Choisissez "Sur l'écran d'accueil"
3. Appuyez sur "Ajouter"`;
        } else if (isAndroid) {
            message = `Pour installer VirtMark sur Android :
1. Ouvrez le menu Chrome (⋮ en haut à droite)
2. Choisissez "Installer l'application" ou "Ajouter à l'écran d'accueil"`;
        } else {
            message = `Pour installer VirtMark :
Cherchez l'icône d'installation dans la barre d'adresse de votre navigateur.`;
        }

        alert(message);
    }

    // Exposer pour usage manuel si besoin
    window.showPWAInstructions = showFallbackInstructions;

    // ═══════════════════════════════════════════════════════════
    // DÉTECTION — DÉJÀ INSTALLÉ
    // ═══════════════════════════════════════════════════════════

    window.addEventListener('appinstalled', () => {
        console.log('✅ [PWA] VirtMark installé !');
        deferredPrompt = null;
        hideBanner();

        // Cacher aussi l'item du menu
        const item = document.getElementById('umInstallBtn');
        if (item) item.style.display = 'none';
    });

    // Si déjà installé au chargement → cacher tout
    if (isStandalone()) {
        console.log('📱 [PWA] Mode standalone détecté');
        document.addEventListener('DOMContentLoaded', () => {
            hideBanner();
            const item = document.getElementById('umInstallBtn');
            if (item) item.style.display = 'none';
        });
    }

    console.log('✅ [pwa-install.js] Chargé');

})();
