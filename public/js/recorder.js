// --- recorder.js ---
// Bouton « Recorder » dans la bannière d'accueil : enregistreur d'écran avec options.

(function () {
    'use strict';

    document.addEventListener('DOMContentLoaded', function () {
        const banniere = document.querySelector('.banniere-canva');
        if (!banniere) return;
        if (document.getElementById('btnRecorder')) return;

        // ---------- Bouton dans la bannière ----------
        const bouton = document.createElement('button');
        bouton.type = 'button';
        bouton.id = 'btnRecorder';
        bouton.className = 'btn-recorder';
        bouton.title = "Enregistrer l'écran (tutoriel)";
        bouton.innerHTML = '<i class="fa-solid fa-circle-dot" aria-hidden="true"></i> Recorder';
        banniere.appendChild(bouton);

        // ---------- Surcouche ----------
        const voile = document.createElement('div');
        voile.className = 'rec-voile';
        voile.id = 'recVoile';

        voile.innerHTML = `
            <div class="rec-boite" role="dialog" aria-modal="true" aria-labelledby="recTitre">
                <button type="button" class="rec-x" id="recFermer" aria-label="Fermer"><i class="fa-solid fa-xmark"></i></button>

                <div class="rec-tete">
                    <span class="rec-rond"><i class="fa-solid fa-circle-dot"></i></span>
                    <div>
                        <h3 id="recTitre">Enregistreur d'écran</h3>
                        <p>Pour créer un tutoriel : choisis tes options, lance, et télécharge la vidéo.</p>
                    </div>
                </div>

                <div class="rec-options" id="recOptions">
                    <label class="rec-option">
                        <span><i class="fa-solid fa-microphone"></i> Enregistrer le micro</span>
                        <input type="checkbox" id="recMicro" checked>
                    </label>

                    <label class="rec-option">
                        <span><i class="fa-solid fa-volume-high"></i> Son de l'ordinateur</span>
                        <input type="checkbox" id="recSon" checked>
                    </label>

                    <label class="rec-option">
                        <span><i class="fa-solid fa-gauge-high"></i> Qualité</span>
                        <select id="recQualite">
                            <option value="1080">1080p (Full HD)</option>
                            <option value="720">720p (HD)</option>
                            <option value="1440">1440p (2K)</option>
                        </select>
                    </label>

                    <label class="rec-option">
                        <span><i class="fa-solid fa-hourglass-half"></i> Décompte de 3 secondes</span>
                        <input type="checkbox" id="recDecompte" checked>
                    </label>

                    <p class="rec-aide">
                        <i class="fa-solid fa-circle-info"></i>
                        Une fenêtre du navigateur s'ouvrira : choisis <strong>tout l'écran</strong>, une <strong>fenêtre</strong> ou un <strong>onglet</strong>.
                        Pour le <strong>son de l'ordinateur</strong> (Windows) : prends un <strong>onglet</strong> et coche « Partager l'audio de l'onglet ».
                    </p>

                    <button type="button" class="rec-demarrer" id="recDemarrer">
                        <i class="fa-solid fa-circle-dot"></i> Démarrer l'enregistrement
                    </button>
                </div>

                <div class="rec-cours" id="recCours" hidden>
                    <div class="rec-chrono">
                        <span class="rec-point"></span>
                        <span id="recTemps">00:00</span>
                    </div>

                    <div class="rec-actions">
                        <button type="button" class="rec-btn" id="recPause">
                            <i class="fa-solid fa-pause"></i> Pause
                        </button>
                        <button type="button" class="rec-btn rec-stop" id="recStop">
                            <i class="fa-solid fa-stop"></i> Arrêter
                        </button>
                    </div>

                    <p class="rec-audio" id="recAudioAlerte" hidden>
                        <i class="fa-solid fa-triangle-exclamation"></i>
                        Aucun son capté. Pour le son de l'ordinateur (Windows) : choisis <strong>un onglet</strong> et coche « Partager l'audio de l'onglet ».
                    </p>

                    <p class="rec-aide rec-audio-info" id="recAudioInfo"></p>

                    <p class="rec-aide">L'enregistrement continue même si cette fenêtre est fermée. Reviens ici pour l'arrêter.</p>
                </div>

                <div class="rec-resultat" id="recResultat" hidden>
                    <video controls playsinline id="recVideo"></video>

                    <div class="rec-actions">
                        <button type="button" class="rec-btn rec-stop" id="recTelecharger">
                            <i class="fa-solid fa-download"></i> Télécharger le tutoriel
                        </button>
                        <button type="button" class="rec-btn" id="recRecommencer">
                            <i class="fa-solid fa-rotate-left"></i> Recommencer
                        </button>
                    </div>
                </div>

                <div class="rec-decompte" id="recDecompteVoile" hidden><span>3</span></div>
            </div>
        `;

        document.body.appendChild(voile);

        const options = document.getElementById('recOptions');
        const zoneCours = document.getElementById('recCours');
        const zoneResultat = document.getElementById('recResultat');
        const temps = document.getElementById('recTemps');
        const video = document.getElementById('recVideo');
        const decompte = document.getElementById('recDecompteVoile');

        let flux = null;
        let fluxMicro = null;
        let audioContexte = null;
        let enregistreur = null;
        let morceaux = [];
        let blob = null;
        let urlVideo = null;
        let secondes = 0;
        let minuteur = null;
        let enPause = false;

        function toast(message) {
            if (typeof window.virtToast === 'function') window.virtToast(message);
        }

        function ouvrir() { voile.classList.add('ouvert'); }
        function fermer() { voile.classList.remove('ouvert'); }

        function reinitialiser() {
            secondes = 0;
            temps.textContent = '00:00';
            enPause = false;
            morceaux = [];
            blob = null;

            options.hidden = false;
            zoneCours.hidden = true;
            zoneResultat.hidden = true;
            decompte.hidden = true;

            if (urlVideo) { URL.revokeObjectURL(urlVideo); urlVideo = null; }
            video.removeAttribute('src');
            video.load();
        }

        function arreterFlux() {
            if (minuteur) { clearInterval(minuteur); minuteur = null; }

            if (flux) {
                flux.getTracks().forEach(function (t) { t.stop(); });
                flux = null;
            }

            if (fluxMicro) {
                fluxMicro.getTracks().forEach(function (t) { t.stop(); });
                fluxMicro = null;
            }

            if (audioContexte) {
                try { audioContexte.close(); } catch (e) { /* rien */ }
                audioContexte = null;
            }
        }

        function formater(sec) {
            const m = String(Math.floor(sec / 60)).padStart(2, '0');
            const s = String(sec % 60).padStart(2, '0');
            return m + ':' + s;
        }

        function demarrerChrono() {
            minuteur = setInterval(function () {
                if (!enPause) {
                    secondes++;
                    temps.textContent = formater(secondes);
                }
            }, 1000);
        }

        function decomter(callback) {
            if (!document.getElementById('recDecompte').checked) {
                callback();
                return;
            }

            decompte.hidden = false;
            let n = 3;
            decompte.querySelector('span').textContent = String(n);

            const id = setInterval(function () {
                n--;
                if (n <= 0) {
                    clearInterval(id);
                    decompte.hidden = true;
                    callback();
                } else {
                    decompte.querySelector('span').textContent = String(n);
                }
            }, 1000);
        }

        async function demarrer() {
            if (!navigator.mediaDevices || !navigator.mediaDevices.getDisplayMedia) {
                return toast("L'enregistrement d'écran n'est pas disponible sur ce navigateur.");
            }

            const micro = document.getElementById('recMicro').checked;
            const son = document.getElementById('recSon').checked;
            const qualite = parseInt(document.getElementById('recQualite').value, 10) || 1080;

            const hauteur = qualite === 1440 ? 1440 : qualite === 720 ? 720 : 1080;
            const largeur = qualite === 1440 ? 2560 : qualite === 720 ? 1280 : 1920;

            try {
                flux = await navigator.mediaDevices.getDisplayMedia({
                    video: {
                        frameRate: { ideal: 30 },
                        width: { ideal: largeur },
                        height: { ideal: hauteur }
                    },
                    audio: son
                });
            } catch (e) {
                return toast("Partage d'écran annulé.");
            }

            if (micro) {
                try {
                    fluxMicro = await navigator.mediaDevices.getUserMedia({ audio: true });
                } catch (e) {
                    fluxMicro = null;
                    toast('Micro indisponible : enregistrement sans micro.');
                }
            }

            const pistesVideo = flux.getVideoTracks();
            const pistesSon = flux.getAudioTracks();
            const pistesMicro = fluxMicro ? fluxMicro.getAudioTracks() : [];

            let fluxFinal = flux;

            // --- Mélange micro + son système (AudioContext) ---
            if (pistesMicro.length && pistesSon.length) {
                try {
                    audioContexte = new (window.AudioContext || window.webkitAudioContext)();
                    if (audioContexte.state === 'suspended') {
                        try { await audioContexte.resume(); } catch (e) { /* rien */ }
                    }
                    const destination = audioContexte.createMediaStreamDestination();

                    const sourceSon = audioContexte.createMediaStreamSource(flux);
                    sourceSon.connect(destination);

                    const sourceMicro = audioContexte.createMediaStreamSource(fluxMicro);
                    sourceMicro.connect(destination);

                    // On garde les références (sinon le moteur audio peut les libérer)
                    window.__virtAudio = { ctx: audioContexte, son: sourceSon, micro: sourceMicro, dest: destination };

                    fluxFinal = new MediaStream([...pistesVideo, ...destination.stream.getAudioTracks()]);
                } catch (e) {
                    // Secours : les deux pistes audio brutes, sans mélange
                    fluxFinal = new MediaStream([...pistesVideo, ...pistesSon, ...pistesMicro]);
                }
            } else if (pistesMicro.length) {
                // Micro seul : pas besoin de mélange
                fluxFinal = new MediaStream([...pistesVideo, ...pistesMicro]);
            } else if (pistesSon.length) {
                // Son système seul : le flux d'origine contient déjà vidéo + audio
                fluxFinal = new MediaStream([...pistesVideo, ...pistesSon]);
            }

            const alerteAudio = document.getElementById('recAudioAlerte');
            if (alerteAudio) alerteAudio.hidden = fluxFinal.getAudioTracks().length > 0;

            const candidats = [
                'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
                'video/mp4;codecs=avc1',
                'video/mp4',
                'video/webm;codecs=vp9,opus',
                'video/webm;codecs=vp8,opus',
                'video/webm'
            ];
            const type = candidats.find(function (t) { return MediaRecorder.isTypeSupported(t); }) || '';

            try {
                enregistreur = new MediaRecorder(fluxFinal, type ? { mimeType: type } : undefined);
            } catch (e) {
                arreterFlux();
                return toast("L'enregistrement vidéo n'est pas disponible sur ce navigateur.");
            }

            morceaux = [];

            enregistreur.ondataavailable = function (e) {
                if (e.data && e.data.size > 0) morceaux.push(e.data);
            };

            enregistreur.onstop = function () {
                blob = new Blob(morceaux, { type: enregistreur.mimeType || 'video/webm' });
                arreterFlux();
                montrerResultat();
            };

            // Si l'utilisateur arrête le partage depuis la barre du navigateur
            flux.getVideoTracks()[0].addEventListener('ended', function () {
                if (enregistreur && enregistreur.state !== 'inactive') arreter();
            });

            function lancerEnregistrement() {
                secondes = 0;
                enPause = false;
                temps.textContent = '00:00';

                enregistreur.start(1000);

                            const infoAudio = document.getElementById('recAudioInfo');
                            if (infoAudio) {
                                infoAudio.innerHTML = 'Audio à l\'enregistrement : micro ' + (pistesMicro.length ? '✓' : '✗') + ' · son système ' + (pistesSon.length ? '✓' : '✗');
                            }

                options.hidden = true;
                zoneResultat.hidden = true;
                zoneCours.hidden = false;

                demarrerChrono();
            }

            decomter(lancerEnregistrement);
        }

        function montrerResultat() {
            if (minuteur) { clearInterval(minuteur); minuteur = null; }

            zoneCours.hidden = true;
            zoneResultat.hidden = false;

            if (!blob) return;

            urlVideo = URL.createObjectURL(blob);
            video.src = urlVideo;
        }

        function arreter() {
            if (enregistreur && enregistreur.state !== 'inactive') {
                try { enregistreur.stop(); } catch (e) { /* rien */ }
            }
        }

        function basculerPause() {
            if (!enregistreur) return;

            const boutonPause = document.getElementById('recPause');

            if (enregistreur.state === 'recording') {
                enregistreur.pause();
                enPause = true;
                boutonPause.innerHTML = '<i class="fa-solid fa-play"></i> Reprendre';
            } else if (enregistreur.state === 'paused') {
                enregistreur.resume();
                enPause = false;
                boutonPause.innerHTML = '<i class="fa-solid fa-pause"></i> Pause';
            }
        }

        function telecharger() {
            if (!blob) return;

            const d = new Date();
            const horodatage = d.getFullYear() + String(d.getMonth() + 1).padStart(2, '0') +
                String(d.getDate()).padStart(2, '0') + '-' + String(d.getHours()).padStart(2, '0') +
                String(d.getMinutes()).padStart(2, '0');

            const a = document.createElement('a');
            a.href = urlVideo;
            a.download = 'virttech-tuto-' + horodatage + ((enregistreur && /mp4/i.test(enregistreur.mimeType || '')) ? '.mp4' : '.webm');
            document.body.appendChild(a);
            a.click();
            a.remove();
        }

        // ---------- Événements ----------
        bouton.addEventListener('click', function () {
            // Ouvre une fenêtre dédiée : l'enregistrement survit à la navigation
            const fenetre = window.open('/recorder', 'virttech-recorder', 'width=470,height=720,menubar=no,toolbar=no,location=no,status=no');

            if (fenetre) {
                fenetre.focus();
                return;
            }

            // Popup bloquée : on garde le panneau intégré
            ouvrir();
        });
        document.getElementById('recFermer').addEventListener('click', fermer);
        voile.addEventListener('click', function (e) { if (e.target === voile) fermer(); });
        document.addEventListener('keydown', function (e) {
            if (e.key === 'Escape' && voile.classList.contains('ouvert')) fermer();
        });

        document.getElementById('recDemarrer').addEventListener('click', demarrer);
        document.getElementById('recPause').addEventListener('click', basculerPause);
        document.getElementById('recStop').addEventListener('click', arreter);
        document.getElementById('recTelecharger').addEventListener('click', telecharger);
        document.getElementById('recRecommencer').addEventListener('click', function () {
            reinitialiser();
            ouvrir();
        });
    });
})();
