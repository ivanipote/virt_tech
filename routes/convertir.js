// --- routes/convertir.js ---
// Convertit une vidéo WebM (enregistrée par le navigateur) en MP4 lisible sur téléphone.

const express = require('express');
const router = express.Router();
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { spawn, spawnSync } = require('child_process');

let cheminFfmpeg = null;
try { cheminFfmpeg = require('ffmpeg-static'); } catch (e) { cheminFfmpeg = null; }

// Repli : ffmpeg installé sur la machine (ex. Windows avec winget)
if (!cheminFfmpeg) {
    try {
        const essai = spawnSync('ffmpeg', ['-version']);
        if (essai.status === 0) cheminFfmpeg = 'ffmpeg';
    } catch (e) { /* rien */ }
}

const TAILLE_MAX = 400 * 1024 * 1024; // 400 Mo

// État du convertisseur : `GET /api/convertir/etat`
router.get('/etat', function (req, res) {
    let version = '';

    if (cheminFfmpeg) {
        try {
            const essai = spawnSync(cheminFfmpeg, ['-version']);
            if (essai.status === 0) version = (essai.stdout || '').toString().split('\n')[0];
        } catch (e) { /* rien */ }
    }

    res.json({
        succes: true,
        ffmpeg: !!(cheminFfmpeg && version),
        version: version,
        tailleMaxMo: Math.round(TAILLE_MAX / (1024 * 1024))
    });
});

router.post('/', function (req, res) {
    if (!cheminFfmpeg || !fs.existsSync(cheminFfmpeg)) {
        return res.status(503).json({ succes: false, message: "Conversion indisponible sur ce serveur (ffmpeg manquant)." });
    }

    const identifiant = crypto.randomBytes(8).toString('hex');
    const entree = path.join(os.tmpdir(), 'virttech-' + identifiant + '.webm');
    const sortie = path.join(os.tmpdir(), 'virttech-' + identifiant + '.mp4');

    const flux = fs.createWriteStream(entree);
    let taille = 0;
    let trop = false;

    req.on('data', function (morceau) {
        taille += morceau.length;
        if (taille > TAILLE_MAX && !trop) {
            trop = true;
            req.unpipe(flux);
            flux.destroy();
            res.status(413).json({ succes: false, message: "Vidéo trop lourde (400 Mo maximum)." });
            req.destroy();
        }
    });

    req.pipe(flux);

    flux.on('error', function () {
        if (!trop) res.status(500).json({ succes: false, message: "Écriture impossible." });
    });

    flux.on('finish', function () {
        if (trop) return;

        if (!taille) {
            try { fs.unlinkSync(entree); } catch (e) { /* rien */ }
            return res.status(400).json({ succes: false, message: "Aucune vidéo reçue." });
        }

        // Encodage le plus compatible possible avec les téléphones :
        // H.264 Main, niveau 4.0, débit fixe d'images, AAC 44.1 kHz
        const args = [
            '-y', '-i', entree,
            '-vf', 'scale=trunc(iw/2)*2:trunc(ih/2)*2',
            '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '23',
            '-pix_fmt', 'yuv420p',
            '-profile:v', 'main', '-level', '4.0',
            '-fps_mode', 'cfr', '-r', '30',
            '-c:a', 'aac', '-b:a', '128k', '-ar', '44100',
            '-movflags', '+faststart',
            sortie
        ];

        let erreur = '';
        const ffmpeg = spawn(cheminFfmpeg, args);

        ffmpeg.stderr.on('data', function (d) { erreur += d.toString().slice(-300); });

        ffmpeg.on('error', function (e) {
            try { fs.unlinkSync(entree); } catch (e2) { /* rien */ }
            res.status(500).json({ succes: false, message: "ffmpeg n'a pas pu démarrer." });
        });

        ffmpeg.on('close', function (code) {
            try { fs.unlinkSync(entree); } catch (e) { /* rien */ }

            if (code !== 0 || !fs.existsSync(sortie)) {
                console.error('[convertir]', erreur);
                return res.status(500).json({ succes: false, message: "Conversion impossible." });
            }

            const stat = fs.statSync(sortie);
            res.setHeader('Content-Type', 'video/mp4');
            res.setHeader('Content-Disposition', 'attachment; filename="virttech-video.mp4"');
            res.setHeader('Content-Length', stat.size);

            const lecture = fs.createReadStream(sortie);
            lecture.pipe(res);
            lecture.on('close', function () { try { fs.unlinkSync(sortie); } catch (e) { /* rien */ } });
        });
    });
});

module.exports = router;
