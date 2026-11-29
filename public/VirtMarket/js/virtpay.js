// ================================================================
// FICHIER : VirtMarket/js/virtpay.js
// DESCRIPTION : Logique page VirtPay (3 modes : initial / pending / expired)
// VERSION : 3.0
// ================================================================

'use strict';

(function () {

    // ═══════════════════════════════════════════════════════════
    // CONFIG
    // ═══════════════════════════════════════════════════════════
    const API_BASE = window.location.origin;

    const METHODES = {
        wave:   { label: 'Wave',         logo: '/logo/wave.png' },
        orange: { label: 'Orange Money', logo: '/logo/om.png' },
        mtn:    { label: 'MTN MoMo',     logo: '/logo/mtn.png' },
        moov:   { label: 'Moov Money',   logo: '/logo/moov.png' }
    };

    // ═══════════════════════════════════════════════════════════
    // ÉTAT
    // ═══════════════════════════════════════════════════════════
    let COMMANDE = null;
    let selectedMethod = 'wave';
    let mode = 'initial';       // 'initial' | 'pending' | 'expired'
    let existingPaymentUrl = null;

    // ═══════════════════════════════════════════════════════════
    // HELPERS
    // ═══════════════════════════════════════════════════════════
    function formatFCFA(n) {
        return (Math.round(Number(n) || 0)).toLocaleString('fr-FR').replace(/\s/g, ' ');
    }

    function escapeHtml(str) {
        if (str === null || str === undefined) return '';
        return String(str)
            .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;').replace(/'/g, '&#039;');
    }

    function formatDateTime(dateStr) {
        if (!dateStr) return '—';
        const d = new Date(dateStr);
        const dd = String(d.getDate()).padStart(2, '0');
        const mm = String(d.getMonth() + 1).padStart(2, '0');
        const yyyy = d.getFullYear();
        const hh = String(d.getHours()).padStart(2, '0');
        const mn = String(d.getMinutes()).padStart(2, '0');
        return `${dd}/${mm}/${yyyy} à ${hh}:${mn}`;
    }

    /**
     * Identifiant de la commande depuis l'URL.
     *
     * On accepte DEUX formats :
     *   /virtpay.html?commande=36   ← format historique
     *   /virtpay.html?id=36         ← format utilisé par detailcom3
     *
     * Sans ça, le Mode 3 arrivait ici avec ?id= et VirtPay
     * affichait « Commande introuvable ».
     */
    function getCommandeIdFromUrl() {
        const params = new URLSearchParams(window.location.search);

        const brut = params.get('commande') ?? params.get('id');
        const id = parseInt(brut);

        return isNaN(id) || id <= 0 ? null : id;
    }

    function goBack() {
        if (document.referrer && document.referrer.includes(window.location.host)) {
            history.back();
        } else if (COMMANDE) {
            // ⭐ Retour adapté au mode (1, 2 ou 3)
            const pages = {
                1: '/detailcom.html',
                2: '/detailcom2.html',
                3: '/detailcom3.html'
            };
            const page = pages[COMMANDE.mode_commande] || pages[1];
            window.location.href = `${page}?id=${COMMANDE.id}`;
        } else {
            window.location.href = '/commandes.html';
        }
    }

    function showLoader(text, sub) {
        document.getElementById('vlLoaderText').textContent = text || 'Chargement...';
        document.getElementById('vlLoaderSub').textContent = sub || '';
        document.getElementById('vlLoaderOverlay').classList.add('active');
    }

    function hideLoader() {
        document.getElementById('vlLoaderOverlay').classList.remove('active');
    }

    // ═══════════════════════════════════════════════════════════
    // CHARGEMENT — ⭐ ROUTE UNIFIÉE (Mode 1 + Mode 2)
    // ═══════════════════════════════════════════════════════════
    async function loadCommande() {
        const id = getCommandeIdFromUrl();

        if (!id) {
            showError('Commande introuvable');
            return;
        }

        try {
            const res = await fetch(`${API_BASE}/api/client/commande/paiement/${id}/contexte`, {
                credentials: 'include'
            });

            if (res.status === 401) {
                window.location.href = '/login';
                return;
            }

            const data = await res.json();
            if (!data.success) throw new Error(data.error || 'Erreur');

            COMMANDE = data.commande;

            // ─── Le paiement est-il possible pour cette commande ? ───
            if (!data.paiement_possible) {
                showError(data.raison_blocage || 'Le paiement n\'est pas disponible pour cette commande.');
                return;
            }

            // ═══════════════════════════════════════════════════
            // ⭐ DÉTERMINER LE MODE
            // ═══════════════════════════════════════════════════
            if (COMMANDE.payment_link_id) {
                // Un lien existe → vérifier son statut via Jèko
                const linkStatus = await checkPaymentLink(COMMANDE.payment_link_id);

                if (linkStatus && linkStatus.can_receive_payments === true) {
                    // ✅ Lien valide → mode pending
                    mode = 'pending';
                    existingPaymentUrl = linkStatus.link || COMMANDE.payment_url;
                    selectedMethod = COMMANDE.payment_method || 'wave';
                } else {
                    // ❌ Lien expiré ou invalide → mode expired
                    mode = 'expired';
                }
            } else {
                // Aucun lien en DB → mode initial
                mode = 'initial';
            }

            console.log(`🎯 Mode ${COMMANDE.mode_commande} — état paiement: ${mode}`);
            renderPage();

        } catch (err) {
            console.error('❌ Erreur loadCommande:', err);
            showError('Impossible de charger cette commande');
        }
    }

    // ═══════════════════════════════════════════════════════════
    // VÉRIFIER LE STATUT D'UN LIEN (route unifiée)
    // ═══════════════════════════════════════════════════════════
    async function checkPaymentLink(paymentLinkId) {
        try {
            const res = await fetch(`${API_BASE}/api/client/commande/paiement/check-link/${paymentLinkId}`, {
                credentials: 'include'
            });

            if (!res.ok) return null;

            const data = await res.json();
            if (!data.success) return null;

            return data.link || null;

        } catch (err) {
            console.error('❌ Erreur checkPaymentLink:', err);
            return null;
        }
    }

    // ═══════════════════════════════════════════════════════════
    // RENDER PAGE
    // ═══════════════════════════════════════════════════════════
    function renderPage() {
        const content = document.getElementById('vpContent');

        if (mode === 'pending') {
            content.innerHTML = renderPendingMode();
        } else if (mode === 'expired') {
            content.innerHTML = renderExpiredMode();
        } else {
            content.innerHTML = renderInitialMode();
        }

        // Cacher skeleton
        const skel = document.getElementById('vpSkeleton');
        if (skel) {
            skel.style.transition = 'opacity 0.3s';
            skel.style.opacity = '0';
            setTimeout(() => skel.remove(), 300);
        }

        content.style.display = 'block';

        // Afficher footer
        const footer = document.getElementById('vpFooter');
        footer.style.display = 'block';

        // Mettre à jour le bouton footer
        updateFooterButton();
    }

    // ═══════════════════════════════════════════════════════════
    // RENDER — CARTE BLEUE (commune)
    // ═══════════════════════════════════════════════════════════
    function renderHero() {
        return `
            <div class="vp-hero">
                <div class="vp-hero-label">
                    <i class="fas fa-credit-card"></i> Montant à payer
                </div>
                <div class="vp-hero-amount">
                    ${formatFCFA(COMMANDE.montant_total)}<span>F</span>
                </div>
                <div class="vp-hero-ref">
                    Commande ${escapeHtml(COMMANDE.reference || '')}
                </div>
            </div>
        `;
    }

    // ═══════════════════════════════════════════════════════════
    // RENDER — CARTE RÉCAP (commune)
    // ═══════════════════════════════════════════════════════════
    function renderRecap() {
        return `
            <div class="vp-card">
                <div class="vp-card-title">
                    <i class="fas fa-receipt"></i> Récapitulatif
                </div>

                <div class="recap-item">
                    <span class="label">Commande</span>
                    <span class="value">${escapeHtml(COMMANDE.reference || '')}</span>
                </div>
                <div class="recap-item">
                    <span class="label">Vendeur</span>
                    <span class="value">${escapeHtml(COMMANDE.vendeur_nom_boutique || 'Boutique')}</span>
                </div>
                <div class="recap-item">
                    <span class="label">Montant total</span>
                    <span class="value">${formatFCFA(COMMANDE.montant_total)} F</span>
                </div>
            </div>
        `;
    }

    // ═══════════════════════════════════════════════════════════
    // MODE INITIAL — CHOIX OPÉRATEUR
    // ═══════════════════════════════════════════════════════════
    function renderInitialMode() {
        return `
            ${renderHero()}

            <div class="vp-card">
                <div class="vp-card-title">
                    <i class="fas fa-mobile-alt"></i> Choisissez votre opérateur
                </div>

                <div class="methods-grid" id="methodsGrid">
                    ${renderMethodCard('wave', 'Wave')}
                    ${renderMethodCard('orange', 'Orange Money')}
                    ${renderMethodCard('mtn', 'MTN MoMo')}
                    ${renderMethodCard('moov', 'Moov Money')}
                </div>

                <div class="selected-method-display">
                    <span class="check">✅</span>
                    Méthode choisie :
                    <span class="method-name" id="selectedMethodName">Wave</span>
                </div>
            </div>

            ${renderRecap()}
        `;
    }

    function renderMethodCard(key, label) {
        const isSelected = selectedMethod === key;
        const logo = METHODES[key].logo;

        return `
            <div class="method-card ${key} ${isSelected ? 'selected' : ''}"
                 data-method="${key}"
                 onclick="selectMethod(this, '${key}')">
                <div class="toggle-wrapper">
                    <div class="toggle"><div class="toggle-knob"></div></div>
                </div>
                <img src="${logo}" alt="${escapeHtml(label)}" class="logo-img"
                     onerror="this.style.display='none'">
                <div class="method-name">${escapeHtml(label)}</div>
            </div>
        `;
    }

    // ═══════════════════════════════════════════════════════════
    // MODE PENDING — PAIEMENT EN ATTENTE
    // ═══════════════════════════════════════════════════════════
    function renderPendingMode() {
        const methode = METHODES[selectedMethod] || METHODES.wave;

        return `
            ${renderHero()}

            <div class="pending-card">
                <div class="pending-icon">
                    <i class="fas fa-hourglass-half"></i>
                </div>
                <div class="pending-title">Paiement en attente</div>
                <div class="pending-sub">
                    Un lien de paiement a déjà été initié pour cette commande.
                    Continuez votre paiement avec la méthode choisie.
                </div>

                <div class="pending-method">
                    <div class="pending-method-logo">
                        <img src="${methode.logo}" alt="${escapeHtml(methode.label)}"
                             onerror="this.style.display='none'">
                    </div>
                    <div class="pending-method-info">
                        <div class="pending-method-label">Méthode choisie</div>
                        <div class="pending-method-name">${escapeHtml(methode.label)}</div>
                    </div>
                    <i class="fas fa-lock pending-method-lock"></i>
                </div>
            </div>

            ${renderRecap()}
        `;
    }

    // ═══════════════════════════════════════════════════════════
    // MODE EXPIRED — LIEN EXPIRÉ
    // ═══════════════════════════════════════════════════════════
    function renderExpiredMode() {
        return `
            ${renderHero()}

            <div class="expired-card">
                <div class="expired-icon">
                    <i class="fas fa-clock"></i>
                </div>
                <div class="expired-title">Lien de paiement expiré</div>
                <div class="expired-sub">
                    Le lien de paiement précédent n'est plus valide.
                    Cliquez sur <strong>Réinitialiser</strong> pour en générer un nouveau.
                </div>

                <button class="btn-reset" id="btnReset" onclick="reinitialiser()">
                    <i class="fas fa-redo"></i>
                    Réinitialiser le paiement
                </button>
            </div>

            ${renderRecap()}
        `;
    }

    // ═══════════════════════════════════════════════════════════
    // SÉLECTION OPÉRATEUR (mode initial)
    // ═══════════════════════════════════════════════════════════
    window.selectMethod = function (card, method) {
        if (mode !== 'initial') return;

        document.querySelectorAll('.method-card').forEach(c => c.classList.remove('selected'));
        card.classList.add('selected');
        selectedMethod = method;

        const nameEl = document.getElementById('selectedMethodName');
        if (nameEl) nameEl.textContent = METHODES[method].label;

        console.log('✅ Méthode sélectionnée:', method);
    };

    // ═══════════════════════════════════════════════════════════
    // BOUTON FOOTER
    // ═══════════════════════════════════════════════════════════
    function updateFooterButton() {
        const btn = document.getElementById('btnPay');
        const amountEl = document.getElementById('btnAmount');

        amountEl.textContent = `${formatFCFA(COMMANDE.montant_total)} F`;

        if (mode === 'expired') {
            // Griser le bouton en mode expired
            btn.disabled = true;
        } else {
            btn.disabled = false;
        }
    }

    // ═══════════════════════════════════════════════════════════
    // CLIC BOUTON PAYER
    // ═══════════════════════════════════════════════════════════
    window.onClickPayer = function () {
        if (mode === 'pending') {
            ouvrirSlide();
        } else if (mode === 'initial') {
            creerEtRediriger();
        }
        // mode === 'expired' → bouton désactivé, rien
    };

    // ═══════════════════════════════════════════════════════════
    // MODE INITIAL : CRÉER UN NOUVEAU LIEN
    // ═══════════════════════════════════════════════════════════
    async function creerEtRediriger() {
        const btn = document.getElementById('btnPay');
        btn.disabled = true;

        showLoader('Préparation du paiement...', 'Redirection vers Jèko');

        try {
            const res = await fetch(`${API_BASE}/api/client/commande/paiement/${COMMANDE.id}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
                body: JSON.stringify({ methode: selectedMethod })
            });

            const data = await res.json();

            if (!data.success) {
                throw new Error(data.error || 'Erreur paiement');
            }

            if (!data.redirect_url) {
                throw new Error('URL de redirection manquante');
            }

            console.log('✅ Redirection vers Jèko:', data.redirect_url);

            setTimeout(() => {
                window.location.href = data.redirect_url;
            }, 800);

        } catch (err) {
            console.error('❌ Erreur creerEtRediriger:', err);
            hideLoader();
            btn.disabled = false;
            alert(`❌ Erreur : ${err.message}`);
        }
    }

    // ═══════════════════════════════════════════════════════════
    // MODE PENDING : SLIDE + CONTINUER
    // ═══════════════════════════════════════════════════════════
    function ouvrirSlide() {
        const methode = METHODES[selectedMethod] || METHODES.wave;
        const dateGeneration = COMMANDE.updated_at || COMMANDE.created_at;

        document.getElementById('slideBody').innerHTML = `
            <div class="vp-slide-row">
                <span class="lbl">Lien généré le</span>
                <span class="val">${formatDateTime(dateGeneration)}</span>
            </div>
            <div class="vp-slide-row">
                <span class="lbl">Méthode</span>
                <span class="val">${escapeHtml(methode.label)}</span>
            </div>
            <div class="vp-slide-row">
                <span class="lbl">Commande</span>
                <span class="val">${escapeHtml(COMMANDE.reference || '')}</span>
            </div>
            <div class="vp-slide-row">
                <span class="lbl">Montant</span>
                <span class="val">${formatFCFA(COMMANDE.montant_total)} F</span>
            </div>
        `;

        document.getElementById('slideOverlay').classList.add('active');
        document.getElementById('slidePanel').classList.add('active');
        document.body.style.overflow = 'hidden';
    }

    window.fermerSlide = function () {
        document.getElementById('slideOverlay').classList.remove('active');
        document.getElementById('slidePanel').classList.remove('active');
        document.body.style.overflow = '';
    };

    window.continuerPaiement = function () {
        fermerSlide();

        showLoader('Redirection vers le paiement...', 'Ne fermez pas cette page');

        setTimeout(() => {
            window.location.href = existingPaymentUrl;
        }, 800);
    };

    // ═══════════════════════════════════════════════════════════
    // MODE EXPIRED : RÉINITIALISER
    // ═══════════════════════════════════════════════════════════
    window.reinitialiser = async function () {
        const btn = document.getElementById('btnReset');
        if (!btn) return;

        btn.disabled = true;
        btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Réinitialisation...';

        try {
            const res = await fetch(`${API_BASE}/api/client/commande/paiement/${COMMANDE.id}/reset`, {
                method: 'POST',
                credentials: 'include'
            });

            const data = await res.json();

            if (!data.success) {
                throw new Error(data.error || 'Erreur réinitialisation');
            }

            console.log('✅ Paiement réinitialisé, rechargement...');

            // Recharge la page → mode initial s'affichera
            setTimeout(() => {
                window.location.reload();
            }, 500);

        } catch (err) {
            console.error('❌ Erreur reinitialiser:', err);
            btn.disabled = false;
            btn.innerHTML = '<i class="fas fa-redo"></i> Réinitialiser le paiement';
            alert(`❌ Erreur : ${err.message}`);
        }
    };

    // ═══════════════════════════════════════════════════════════
    // ÉTAT D'ERREUR
    // ═══════════════════════════════════════════════════════════
    function showError(msg) {
        const content = document.getElementById('vpContent');
        const skel = document.getElementById('vpSkeleton');
        if (skel) skel.style.display = 'none';

        content.innerHTML = `
            <div class="vp-error">
                <i class="fas fa-exclamation-circle"></i>
                <h3>${escapeHtml(msg)}</h3>
                <p>Vous allez être redirigé vers vos commandes.</p>
                <button onclick="window.location.href='/commandes.html'">
                    <i class="fas fa-arrow-left"></i> Retour aux commandes
                </button>
            </div>
        `;
        content.style.display = 'block';
    }

    // ═══════════════════════════════════════════════════════════
    // INIT
    // ═══════════════════════════════════════════════════════════
    document.addEventListener('DOMContentLoaded', () => {
        loadCommande();

        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') fermerSlide();
        });
    });

    // ═══════════════════════════════════════════════════════════
    // EXPORTS
    // ═══════════════════════════════════════════════════════════
    window.goBack = goBack;
    window.onClickPayer = window.onClickPayer;

})();
