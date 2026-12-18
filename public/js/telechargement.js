// --- telechargement.js ---
// Compte les clics sur les boutons « Télécharger VirtScan » (data-telecharger="virtscan")
// et lance le téléchargement SANS quitter la page.

(function () {
    'use strict';

    const NOM_IFRAME = 'virttech-telechargement';

    function iframeTelechargement() {
        let iframe = document.getElementById(NOM_IFRAME);

        if (!iframe) {
            iframe = document.createElement('iframe');
            iframe.id = NOM_IFRAME;
            iframe.name = NOM_IFRAME;
            iframe.setAttribute('aria-hidden', 'true');
            iframe.tabIndex = -1;
            iframe.style.cssText = 'position:absolute;width:0;height:0;border:0;visibility:hidden;';
            document.body.appendChild(iframe);
        }

        return iframe;
    }

    function compter(source) {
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

    function lancer(url) {
        // Le téléchargement part dans une iframe cachée : la page reste ouverte.
        const iframe = iframeTelechargement();
        iframe.src = url;
    }

    document.addEventListener('click', function (e) {
        const lien = e.target.closest('[data-telecharger]');
        if (!lien) return;

        e.preventDefault();
        compter(lien.getAttribute('data-telecharger'));
        lancer(lien.getAttribute('href'));
    });
})();
