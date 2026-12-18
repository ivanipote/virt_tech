// --- routes/telecharger.js ---
// Téléchargement de l'APK VirtScan via notre serveur (même origine) :
// le navigateur reçoit une pièce jointe → il reste sur la page.

const express = require('express');
const router = express.Router();

const SOURCE = 'https://github.com/ivanipote/virt_tech/releases/download/V.001/VirtScan1.apk';
const NOM_FICHIER = 'VirtScan1.apk';

let enCours = null;

router.get('/virtscan.apk', async (req, res) => {
    try {
        const reponse = await fetch(SOURCE, { redirect: 'follow' });

        if (!reponse.ok) {
            return res.status(502).send("Téléchargement indisponible pour le moment.");
        }

        const taille = reponse.headers.get('content-length');

        res.setHeader('Content-Type', 'application/vnd.android.package-archive');
        res.setHeader('Content-Disposition', 'attachment; filename="' + NOM_FICHIER + '"');
        res.setHeader('Cache-Control', 'no-store');

        if (taille) res.setHeader('Content-Length', taille);

        if (!reponse.body) {
            return res.status(502).send("Flux de téléchargement indisponible.");
        }

        const lecteur = reponse.body.getReader();

        res.on('close', function () {
            try { lecteur.cancel(); } catch (e) { /* rien */ }
        });

        async function pomper() {
            while (true) {
                const { done, value } = await lecteur.read();
                if (done) break;

                if (!res.write(Buffer.from(value))) {
                    await new Promise(function (ok) { res.once('drain', ok); });
                }
            }
            res.end();
        }

        pomper().catch(function (e) {
            console.error('[telecharger]', e.message);
            try { res.end(); } catch (e2) { /* rien */ }
        });
    } catch (e) {
        console.error('[telecharger]', e.message);
        res.status(502).send("Téléchargement indisponible pour le moment.");
    }
});

module.exports = router;
