// --- telechargement.js ---
// Compte les clics sur les boutons « Télécharger VirtScan » (data-telecharger="virtscan").

(function () {
    'use strict';

    function envoyer(source) {
        const corps = JSON.stringify({ source: source || 'virtscan' });

        try {
            if (navigator.sendBeacon) {
                const blob = new Blob([corps], { type: 'application/json' });
                if (navigator.sendBeacon('/api/telechargements', blob)) return;
            }
        } catch (e) { /* on tente fetch */ }

        try {
            fetch('/api/telechargements', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: corps,
                keepalive: true
            }).catch(function () { /* silencieux */ });
        } catch (e) { /* silencieux */ }
    }

    document.addEventListener('click', function (e) {
        const lien = e.target.closest('[data-telecharger]');
        if (!lien) return;
        envoyer(lien.getAttribute('data-telecharger'));
    });
})();
