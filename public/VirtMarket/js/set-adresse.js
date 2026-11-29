// ================================================================
// FICHIER : VirtMarket/js/set-adresse.js
// DESCRIPTION : Logique page adresse (connectée + Nominatim)
// VERSION : 1.0
// ================================================================

'use strict';

(function () {

    // ═══════════════════════════════════════════════════════════
    // ÉTAT
    // ═══════════════════════════════════════════════════════════
    let gpsData = {
        latitude: null,
        longitude: null,
        precision: null,
        altitude: null
    };
    let isDefault = true;
    let isLoaded = false;

    // ═══════════════════════════════════════════════════════════
    // HELPERS
    // ═══════════════════════════════════════════════════════════
    function escapeHtml(str) {
        if (str === null || str === undefined) return '';
        return String(str)
            .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;').replace(/'/g, '&#039;');
    }

    function goBack() {
        if (document.referrer && document.referrer.includes(window.location.host)) {
            history.back();
        } else {
            window.location.href = '/market';
        }
    }

    function markAutofilled(fgId) {
        const fg = document.getElementById(fgId);
        if (!fg) return;
        fg.classList.add('autofilled');
        setTimeout(() => fg.classList.remove('autofilled'), 2000);
    }

    // ═══════════════════════════════════════════════════════════
    // CHARGEMENT ADRESSE
    // ═══════════════════════════════════════════════════════════
    async function loadAdresse() {
        try {
            const res = await fetch(`${VL.config.apiBase}/api/client/adresse`, {
                credentials: 'include'
            });

            if (res.status === 401) {
                window.location.href = '/login';
                return;
            }

            const data = await res.json();
            if (!data.success) throw new Error(data.error);

            const a = data.adresse || {};
            afficherFormulaire(a);

        } catch (err) {
            console.error('❌ Erreur loadAdresse:', err);
            afficherFormulaire({});
        }
    }

    // ═══════════════════════════════════════════════════════════
    // AFFICHAGE FORMULAIRE
    // ═══════════════════════════════════════════════════════════
    function afficherFormulaire(a) {
        const html = `

            <!-- GPS EN PREMIER -->
            <div class="ad-card">
                <div class="ad-card-title">
                    <i class="fas fa-map-marker-alt"></i> Localisation GPS
                    <span class="badge-rec">Recommandé</span>
                </div>

                <button class="ad-gps-btn" id="gpsBtn" onclick="getPosition()">
                    <i class="fas fa-location-arrow"></i> Obtenir ma position
                </button>

                <div class="ad-gps-status" id="gpsStatus"></div>

                <div class="ad-gps-coords hidden" id="gpsCoords">
                    <div class="ad-gps-coord">
                        <div class="lbl">Latitude</div>
                        <div class="val" id="gpsLat">—</div>
                    </div>
                    <div class="ad-gps-coord">
                        <div class="lbl">Longitude</div>
                        <div class="val" id="gpsLng">—</div>
                    </div>
                    <div class="ad-gps-coord">
                        <div class="lbl">Précision</div>
                        <div class="val" id="gpsPrecision">—</div>
                    </div>
                    <div class="ad-gps-coord">
                        <div class="lbl">Altitude</div>
                        <div class="val" id="gpsAltitude">—</div>
                    </div>
                    <a href="#" class="ad-gps-map-link" id="gpsMapLink" target="_blank" rel="noopener">
                        <i class="fas fa-external-link-alt"></i> Voir sur Google Maps
                    </a>
                </div>

                <div class="ad-gps-detected" id="gpsDetected"></div>
            </div>

            <!-- DESTINATAIRE -->
            <div class="ad-card">
                <div class="ad-card-title"><i class="fas fa-user"></i> Destinataire</div>

                <div class="ad-fg">
                    <label>Nom complet <span class="req">*</span></label>
                    <input type="text" id="fNom" placeholder="Ex: Ivan Ipote" maxlength="100" value="${escapeHtml(a.nom || '')}">
                </div>

                <div class="ad-fg">
                    <label>Téléphone principal <span class="req">*</span></label>
                    <input type="tel" id="fTel" placeholder="+225 XX XX XX XX XX" maxlength="20" value="${escapeHtml(a.telephone || '')}">
                </div>

                <div class="ad-fg">
                    <label>Téléphone secondaire <span class="opt">(optionnel)</span></label>
                    <input type="tel" id="fTel2" placeholder="+225 XX XX XX XX XX" maxlength="20" value="${escapeHtml(a.telephone_secondaire || '')}">
                </div>
            </div>

            <!-- ADRESSE -->
            <div class="ad-card">
                <div class="ad-card-title"><i class="fas fa-home"></i> Adresse</div>

                <div class="ad-fg">
                    <label>Ville <span class="req">*</span></label>
                    <select id="fVille">
                        <option value="Abidjan" ${a.ville === 'Abidjan' || !a.ville ? 'selected' : ''}>Abidjan</option>
                        <option value="Yamoussoukro" ${a.ville === 'Yamoussoukro' ? 'selected' : ''}>Yamoussoukro</option>
                        <option value="Bouaké" ${a.ville === 'Bouaké' ? 'selected' : ''}>Bouaké</option>
                        <option value="San-Pédro" ${a.ville === 'San-Pédro' ? 'selected' : ''}>San-Pédro</option>
                        <option value="Korhogo" ${a.ville === 'Korhogo' ? 'selected' : ''}>Korhogo</option>
                        <option value="Daloa" ${a.ville === 'Daloa' ? 'selected' : ''}>Daloa</option>
                    </select>
                </div>

                <div class="ad-fg" id="fgCommune">
                    <label>Commune <span class="req">*</span></label>
                    <input type="text" id="fCommune" placeholder="Ex: Cocody" maxlength="100" value="${escapeHtml(a.commune || '')}">
                </div>

                <div class="ad-fg" id="fgQuartier">
                    <label>Quartier <span class="req">*</span></label>
                    <input type="text" id="fQuartier" placeholder="Ex: Angré, Palmeraie" maxlength="100" value="${escapeHtml(a.quartier || '')}">
                </div>

                <div class="ad-fg" id="fgRue">
                    <label>Rue / Adresse précise <span class="req">*</span></label>
                    <input type="text" id="fRue" placeholder="Ex: Rue 12, Avenue 8" maxlength="200" value="${escapeHtml(a.adresse || '')}">
                </div>

                <div class="ad-fg" id="fgRepere">
                    <label>Repère visuel <span class="req">*</span></label>
                    <input type="text" id="fRepere" placeholder="Ex: En face de la pharmacie X" maxlength="200" value="${escapeHtml(a.repere_visuel || '')}">
                    <div class="hint"><i class="fas fa-info-circle"></i> Un bon repère facilite la livraison</div>
                </div>

                <div class="ad-fg">
                    <label>Instructions de livraison <span class="opt">(optionnel)</span></label>
                    <textarea id="fInstructions" placeholder="Ex: Portail noir, 2e étage..." maxlength="500">${escapeHtml(a.instructions_livraison || '')}</textarea>
                </div>
            </div>

            <!-- OPTIONS -->
            <div class="ad-card">
                <div class="ad-card-title"><i class="fas fa-cog"></i> Options</div>

                <div class="ad-toggle-row ${a.adresse_preferee !== false ? 'active' : ''}" id="toggleDefault" onclick="toggleDefault()">
                    <div>
                        <div class="ad-toggle-txt">Adresse par défaut</div>
                        <div class="ad-toggle-sub">Utiliser cette adresse pour vos prochaines commandes</div>
                    </div>
                    <div class="ad-toggle"></div>
                </div>
            </div>

        `;

        // Fade out skeleton
        const skeleton = document.getElementById('adSkeleton');
        if (skeleton) {
            skeleton.style.transition = 'opacity 0.3s';
            skeleton.style.opacity = '0';
        }

        setTimeout(() => {
            document.getElementById('adMain').innerHTML = html;

            // Restaurer GPS si présent
            if (a.latitude && a.longitude) {
                gpsData = {
                    latitude: parseFloat(a.latitude),
                    longitude: parseFloat(a.longitude),
                    precision: a.position_precision ? parseFloat(a.position_precision) : null,
                    altitude: null
                };
                afficherCoordsGPS();
            }

            // Init toggle
            isDefault = a.adresse_preferee !== false;

            // Afficher footer
            setTimeout(() => {
                document.getElementById('adFooter').style.display = 'block';
                setTimeout(() => {
                    document.getElementById('adFooter').classList.add('visible');
                }, 50);
            }, 200);

            isLoaded = true;

        }, 300);
    }

    // ═══════════════════════════════════════════════════════════
    // GPS
    // ═══════════════════════════════════════════════════════════
    window.getPosition = function () {
        const btn = document.getElementById('gpsBtn');
        const status = document.getElementById('gpsStatus');

        if (!navigator.geolocation) {
            status.className = 'ad-gps-status show error';
            status.innerHTML = '<i class="fas fa-times-circle"></i> Géolocalisation non supportée';
            return;
        }

        btn.disabled = true;
        btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Localisation...';
        status.className = 'ad-gps-status show info';
        status.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Récupération de votre position...';

        navigator.geolocation.getCurrentPosition(
            async (position) => {
                const c = position.coords;

                gpsData = {
                    latitude: c.latitude,
                    longitude: c.longitude,
                    precision: c.accuracy,
                    altitude: c.altitude
                };

                afficherCoordsGPS();

                status.className = 'ad-gps-status show success';
                status.innerHTML = '<i class="fas fa-check-circle"></i> Position obtenue — Détection de l\'adresse...';

                btn.disabled = false;
                btn.innerHTML = '<i class="fas fa-sync-alt"></i> Actualiser ma position';

                await reverseGeocode(c.latitude, c.longitude);
            },
            (error) => {
                let msg = 'Erreur inconnue';
                if (error.code === 1) msg = 'Autorisation refusée. Autorisez la localisation.';
                else if (error.code === 2) msg = 'Position indisponible. Vérifiez votre GPS.';
                else if (error.code === 3) msg = 'Délai dépassé. Réessayez.';

                status.className = 'ad-gps-status show error';
                status.innerHTML = `<i class="fas fa-times-circle"></i> ${msg}`;

                btn.disabled = false;
                btn.innerHTML = '<i class="fas fa-location-arrow"></i> Réessayer';
            },
            { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
        );
    };

    function afficherCoordsGPS() {
        if (!gpsData.latitude) return;

        document.getElementById('gpsCoords').classList.remove('hidden');
        document.getElementById('gpsLat').textContent = gpsData.latitude.toFixed(6);
        document.getElementById('gpsLng').textContent = gpsData.longitude.toFixed(6);
        document.getElementById('gpsPrecision').textContent = gpsData.precision ? `±${Math.round(gpsData.precision)}m` : '—';
        document.getElementById('gpsAltitude').textContent = gpsData.altitude ? `${Math.round(gpsData.altitude)}m` : '—';

        document.getElementById('gpsMapLink').href = `https://www.google.com/maps?q=${gpsData.latitude},${gpsData.longitude}`;
    }

    // ═══════════════════════════════════════════════════════════
    // REVERSE GEOCODING (Nominatim)
    // ═══════════════════════════════════════════════════════════
    async function reverseGeocode(lat, lon) {
        const detected = document.getElementById('gpsDetected');
        const status = document.getElementById('gpsStatus');

        try {
            const url = `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lon}&zoom=18&addressdetails=1&accept-language=fr`;

            const res = await fetch(url, {
                headers: { 'User-Agent': 'VirtMark/1.0 (contact@virtmark.app)' }
            });

            if (!res.ok) throw new Error('Erreur Nominatim');

            const data = await res.json();
            const addr = data.address || {};

            const ville = addr.city || addr.town || addr.village || addr.municipality || '';
            const commune = addr.suburb || addr.city_district || addr.county || '';
            const quartier = addr.neighbourhood || addr.quarter || addr.hamlet || '';
            const rue = addr.road || addr.street || addr.footway || addr.path || '';

            const champsRemplis = [];

            // Ville (select)
            if (ville) {
                const select = document.getElementById('fVille');
                for (let i = 0; i < select.options.length; i++) {
                    const opt = select.options[i];
                    if (opt.value.toLowerCase().includes(ville.toLowerCase()) ||
                        ville.toLowerCase().includes(opt.value.toLowerCase())) {
                        select.value = opt.value;
                        break;
                    }
                }
            }

            // Commune
            if (commune && !document.getElementById('fCommune').value.trim()) {
                document.getElementById('fCommune').value = commune;
                markAutofilled('fgCommune');
                champsRemplis.push('commune');
            }

            // Quartier
            if (quartier && !document.getElementById('fQuartier').value.trim()) {
                document.getElementById('fQuartier').value = quartier;
                markAutofilled('fgQuartier');
                champsRemplis.push('quartier');
            }

            // Rue
            if (rue && !document.getElementById('fRue').value.trim()) {
                document.getElementById('fRue').value = rue;
                markAutofilled('fgRue');
                champsRemplis.push('rue');
            }

            const displayName = data.display_name || '';
            const quartierAffiche = quartier || commune || ville || 'Position GPS';

            detected.className = 'ad-gps-detected show';
            detected.innerHTML = `
                <i class="fas fa-check-circle"></i>
                <div>
                    <strong>📍 Adresse détectée</strong>
                    ${escapeHtml(quartierAffiche)}<br>
                    <span style="font-size:10px; opacity:0.8;">${escapeHtml(displayName.substring(0, 120))}${displayName.length > 120 ? '...' : ''}</span>
                </div>
            `;

            status.className = 'ad-gps-status show success';
            status.innerHTML = `<i class="fas fa-check-circle"></i> Adresse détectée${champsRemplis.length > 0 ? ' (' + champsRemplis.join(', ') + ')' : ''}`;

        } catch (err) {
            console.error('❌ Erreur reverse geocoding:', err);
            status.className = 'ad-gps-status show success';
            status.innerHTML = '<i class="fas fa-check-circle"></i> Position GPS enregistrée';

            detected.className = 'ad-gps-detected show';
            detected.innerHTML = `
                <i class="fas fa-info-circle"></i>
                <div>
                    <strong>📍 Position GPS enregistrée</strong>
                    Complétez manuellement l'adresse ci-dessous.
                </div>
            `;
        }
    }

    // ═══════════════════════════════════════════════════════════
    // TOGGLE
    // ═══════════════════════════════════════════════════════════
    window.toggleDefault = function () {
        isDefault = !isDefault;
        document.getElementById('toggleDefault').classList.toggle('active', isDefault);
    };

    // ═══════════════════════════════════════════════════════════
    // SAUVEGARDER
    // ═══════════════════════════════════════════════════════════

        // ═══════════════════════════════════════════════════════════
    // OVERLAY ERREUR
    // ═══════════════════════════════════════════════════════════
    function openErrorOverlay(title, text) {
        document.getElementById('errorTitle').textContent = title || 'Erreur';
        document.getElementById('errorText').textContent = text || 'Une erreur est survenue.';
        document.getElementById('errorOverlay').classList.add('active');
        document.body.style.overflow = 'hidden';
    }

    function closeErrorOverlay() {
        document.getElementById('errorOverlay').classList.remove('active');
        document.body.style.overflow = '';
    }

    // ═══════════════════════════════════════════════════════════
    // SAUVEGARDER
    // ═══════════════════════════════════════════════════════════
    window.saveAdresse = async function () {
        const nom = document.getElementById('fNom').value.trim();
        const tel = document.getElementById('fTel').value.trim();
        const ville = document.getElementById('fVille').value;
        const commune = document.getElementById('fCommune').value.trim();
        const quartier = document.getElementById('fQuartier').value.trim();
        const rue = document.getElementById('fRue').value.trim();
        const repere = document.getElementById('fRepere').value.trim();

        if (!nom) { openErrorOverlay('Champ manquant', 'Le nom complet est obligatoire'); return; }
        if (!tel) { openErrorOverlay('Champ manquant', 'Le téléphone est obligatoire'); return; }
        if (!commune) { openErrorOverlay('Champ manquant', 'La commune est obligatoire'); return; }
        if (!quartier) { openErrorOverlay('Champ manquant', 'Le quartier est obligatoire'); return; }
        if (!rue) { openErrorOverlay('Champ manquant', 'La rue / adresse est obligatoire'); return; }
        if (!repere) { openErrorOverlay('Champ manquant', 'Le repère visuel est obligatoire'); return; }

        const btn = document.getElementById('btnSave');
        btn.disabled = true;
        btn.classList.add('saving');
        btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Enregistrement...';

        try {
            const payload = {
                nom,
                telephone: tel,
                telephone_secondaire: document.getElementById('fTel2').value.trim() || null,
                ville,
                commune,
                quartier,
                adresse: rue,
                repere_visuel: repere,
                instructions_livraison: document.getElementById('fInstructions').value.trim() || null,
                latitude: gpsData.latitude ? String(gpsData.latitude) : null,
                longitude: gpsData.longitude ? String(gpsData.longitude) : null,
                position_precision: gpsData.precision ? String(gpsData.precision) : null,
                adresse_preferee: isDefault
            };

            const res = await fetch(`${VL.config.apiBase}/api/client/adresse`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
                body: JSON.stringify(payload)
            });

            const data = await res.json();
            if (!data.success) throw new Error(data.error);

            btn.disabled = false;
            btn.classList.remove('saving');
            btn.innerHTML = '<i class="fas fa-check"></i> Enregistrer mon adresse';

            document.getElementById('successOverlay').classList.add('active');
            document.body.style.overflow = 'hidden';

        } catch (err) {
            console.error('❌ Erreur saveAdresse:', err);
            openErrorOverlay('Erreur', err.message || 'Erreur serveur');
            btn.disabled = false;
            btn.classList.remove('saving');
            btn.innerHTML = '<i class="fas fa-check"></i> Enregistrer mon adresse';
        }
    };

    window.closeSuccessAndGoBack = function () {
        document.getElementById('successOverlay').classList.remove('active');
        document.body.style.overflow = '';

        if (document.referrer && document.referrer.includes(window.location.host)) {
            history.back();
        } else {
            window.location.href = '/market';
        }
    };

    // ═══════════════════════════════════════════════════════════
    // EXPORTS
    // ═══════════════════════════════════════════════════════════
       // ═══════════════════════════════════════════════════════════
    // EXPORTS
    // ═══════════════════════════════════════════════════════════
    window.goBack = goBack;
    window.escapeHtml = escapeHtml;
    window.closeErrorOverlay = closeErrorOverlay;
    // ═══════════════════════════════════════════════════════════
    // INIT
    // ═══════════════════════════════════════════════════════════
        document.addEventListener('DOMContentLoaded', () => {
        document.getElementById('successOverlay').addEventListener('click', (e) => {
            if (e.target.id === 'successOverlay') closeSuccessAndGoBack();
        });

        document.getElementById('errorOverlay').addEventListener('click', (e) => {
            if (e.target.id === 'errorOverlay') closeErrorOverlay();
        });

        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') closeErrorOverlay();
        });

        setTimeout(() => loadAdresse(), 400);
    });
})();
