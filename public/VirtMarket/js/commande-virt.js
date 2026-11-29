// ================================================================
// FICHIER : VirtMarket/js/commande-virt.js
// DESCRIPTION : Logique page passer commande (Mode 1 + Mode 2)
// VERSION : 2.0
// ================================================================

'use strict';

(function () {

    // ═══════════════════════════════════════════════════════════
    // ÉTAT GLOBAL
    // ═══════════════════════════════════════════════════════════
    let VENDEUR_ID = null;
    let VENDEUR = null;
    let PANIER = [];
    let TARIFS = [];
    let ADRESSE = null;

    let SOUS_TOTAL = 0;
    let FRAIS_LIVRAISON = 0;
    let TOTAL = 0;

    let selectedMode = null;
    let selectedCommune = null;
    let hasRead = false;

    // ⭐ Mode 3 — remise accordée au client (doit rester alignée
    //    avec services/mode3Config.js côté serveur)
    const REMISE_MODE3 = 5;

    // ⭐ Marqueur : la commande vient d'être passée.
    //    sessionStorage = se vide à la fermeture de l'onglet,
    //    et reste propre à chaque onglet.
    const CLE_COMMANDE_PASSEE = 'virtmark_commande_passee';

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

    function goBack() {
        if (document.referrer && document.referrer.includes(window.location.host)) {
            history.back();
        } else {
            window.location.href = '/panier-virt.html';
        }
    }

    function getVendeurIdFromUrl() {
        const params = new URLSearchParams(window.location.search);
        const id = parseInt(params.get('vendeur'));
        return isNaN(id) ? null : id;
    }

    // ═══════════════════════════════════════════════════════════
    // CHARGEMENT
    // ═══════════════════════════════════════════════════════════
    async function loadAll() {
        // ═══════════════════════════════════════════════════════
        // ⭐ COMMANDE DÉJÀ PASSÉE ?
        //
        //   Quand le client revient sur cette page juste après
        //   avoir validé une commande, on affiche un écran de
        //   confirmation au lieu de recharger le panier.
        //
        //   Le marqueur est effacé immédiatement : s'il ajoute
        //   de nouveaux produits, le flux redevient normal.
        // ═══════════════════════════════════════════════════════
        const commandePassee = sessionStorage.getItem(CLE_COMMANDE_PASSEE);

        if (commandePassee) {
            sessionStorage.removeItem(CLE_COMMANDE_PASSEE);

            let infos = null;
            try { infos = JSON.parse(commandePassee); } catch (e) { /* ignore */ }

            afficherCommandePassee(infos);
            return;
        }

        VENDEUR_ID = getVendeurIdFromUrl();
        if (!VENDEUR_ID) {
            showError('Aucun vendeur spécifié');
            return;
        }

        try {
            const [resPanier, resTarifs, resAdresse] = await Promise.all([
                fetch(`${VL.config.apiBase}/api/client/panier`, { credentials: 'include' }),
                fetch(`${VL.config.apiBase}/api/client/commande/mode1/client/tarifs/${VENDEUR_ID}`, { credentials: 'include' }),
                fetch(`${VL.config.apiBase}/api/client/adresse`, { credentials: 'include' })
            ]);

            if (resPanier.status === 401 || resTarifs.status === 401) {
                window.location.href = '/login';
                return;
            }

            const dataPanier = await resPanier.json();
            const dataTarifs = await resTarifs.json();
            const dataAdresse = await resAdresse.json();

            if (!dataPanier.success) throw new Error(dataPanier.error || 'Erreur panier');

            const vendeurGroupe = (dataPanier.par_vendeur || []).find(g => g.vendeur.id === VENDEUR_ID);
            if (!vendeurGroupe) {
                showError('Aucun produit de ce vendeur dans votre panier');
                return;
            }

            PANIER = vendeurGroupe.produits;
            VENDEUR = vendeurGroupe.vendeur;
            SOUS_TOTAL = vendeurGroupe.sous_total;

            TARIFS = (dataTarifs.success && dataTarifs.tarifs) ? dataTarifs.tarifs : [];
            ADRESSE = dataAdresse.success ? dataAdresse.adresse : null;

            renderPage();

        } catch (err) {
            console.error('❌ Erreur loadAll:', err);
            showError('Impossible de charger votre commande');
        }
    }

    // ═══════════════════════════════════════════════════════════
    // ÉCRAN « COMMANDE PASSÉE AVEC SUCCÈS »
    //
    //   Affiché quand le client revient sur cette page juste
    //   après avoir validé une commande.
    // ═══════════════════════════════════════════════════════════
    function afficherCommandePassee(infos) {
        const content = document.getElementById('cvContent');

        const skel = document.getElementById('cvSkeleton');
        if (skel) skel.remove();

        const reference = infos?.reference || null;
        const mode = infos?.mode || null;

        const libellesMode = {
            1: 'Paiement à la livraison',
            2: 'Récupération en boutique',
            3: 'Prépaiement'
        };

        content.innerHTML = `
            <div class="cv-succes">
                <div class="cv-succes-ico">
                    <i class="fas fa-circle-check"></i>
                </div>

                <div class="cv-succes-titre">Commande passée avec succès !</div>

                <div class="cv-succes-txt">
                    ${reference
                        ? `Votre commande <strong>${escapeHtml(reference)}</strong> a bien été envoyée au vendeur.`
                        : 'Votre commande a bien été envoyée au vendeur.'}
                    ${mode && libellesMode[mode]
                        ? `<br><span class="cv-succes-mode">${escapeHtml(libellesMode[mode])}</span>`
                        : ''}
                </div>

                <div class="cv-succes-note">
                    <i class="fas fa-info-circle"></i>
                    Vous serez notifié dès que le vendeur répond.
                </div>

                <div class="cv-succes-actions">
                    <a class="cv-succes-btn primary" href="/commandes.html">
                        <i class="fas fa-list"></i> Voir mes commandes
                    </a>
                    <a class="cv-succes-btn" href="/market">
                        <i class="fas fa-store"></i> Continuer mes achats
                    </a>
                </div>
            </div>
        `;

        content.style.display = 'block';
    }

    // ═══════════════════════════════════════════════════════════
    // RENDER PAGE
    // ═══════════════════════════════════════════════════════════
    function renderPage() {
        const content = document.getElementById('cvContent');

        content.innerHTML = `
            ${renderRecapCard()}
            ${renderModeCard()}
            ${renderCommuneCard()}
            ${renderReadCard()}
            ${renderAddressCard()}
        `;

        renderCommuneSlide();

        const skel = document.getElementById('cvSkeleton');
        if (skel) {
            skel.style.transition = 'opacity 0.3s';
            skel.style.opacity = '0';
            setTimeout(() => skel.remove(), 300);
        }

        content.style.display = 'block';
    }

    // ═══════════════════════════════════════════════════════════
    // CADRE 1 — RÉCAP PRODUITS
    // ═══════════════════════════════════════════════════════════
    function renderRecapCard() {
        return `
            <div class="cv-card">
                <div class="cv-card-title">
                    <i class="fas fa-shopping-bag"></i>
                    Récapitulatif de votre commande
                </div>

                ${PANIER.map(item => renderProductRow(item)).join('')}

                <div class="cv-totals">
                    <div class="cv-total-row">
                        <span class="lbl">Sous-total produits</span>
                        <span class="val" id="subtotal">${formatFCFA(SOUS_TOTAL)} F</span>
                    </div>
                    <div class="cv-total-row" id="rowFrais">
                        <span class="lbl">Frais de livraison <span id="communeLabel"></span></span>
                        <span class="val" id="fraisLivraison">— F</span>
                    </div>
                    <div class="cv-total-row main">
                        <span class="lbl">Total à payer</span>
                        <span class="val" id="totalGeneral">— F</span>
                    </div>
                </div>
            </div>
        `;
    }

    function renderProductRow(item) {
        const p = item.produit;
        const variants = [];
        if (item.taille) variants.push(`Taille : ${escapeHtml(item.taille)}`);
        if (item.couleur) variants.push(`Couleur : ${escapeHtml(item.couleur)}`);

        return `
            <div class="cv-product">
                <div class="cv-product-img">
                    ${p.image_principale
                        ? `<img src="${escapeHtml(p.image_principale)}" alt="">`
                        : '<i class="fas fa-image"></i>'}
                </div>
                <div class="cv-product-info">
                    <div class="cv-product-name">${escapeHtml(p.nom)}</div>
                    ${variants.length > 0 ? `<div class="cv-product-variants">${variants.map(v => `<span>${v}</span>`).join('')}</div>` : ''}
                    <div class="cv-product-price">${formatFCFA(p.prix_final)} F</div>
                </div>
                <div class="cv-product-qty">× ${item.quantite}</div>
            </div>
        `;
    }

    // ═══════════════════════════════════════════════════════════
    // CADRE 2 — CHOIX MODE
    // ═══════════════════════════════════════════════════════════
    function renderModeCard() {
        return `
            <div class="cv-card">
                <div class="cv-card-title">
                    <i class="fas fa-sliders-h"></i>
                    Choisissez votre mode de commande
                </div>

                <div class="cv-modes">
                    <div class="cv-mode mode1" id="mode1" onclick="selectMode(1)">
                        <div class="cv-mode-icon"><i class="fas fa-truck"></i></div>
                        <div class="cv-mode-body">
                            <div class="cv-mode-title">
                                Mode 1 — Paiement à la livraison
                                <span class="cv-mode-badge recommended">Recommandé</span>
                            </div>
                            <div class="cv-mode-desc">
                                Le livreur vous apporte le colis. Vous payez au moment de la réception.
                            </div>
                        </div>
                        <div class="cv-mode-check"><i class="fas fa-check"></i></div>
                    </div>

                    <div class="cv-mode mode2" id="mode2" onclick="selectMode(2)">
                        <div class="cv-mode-icon"><i class="fas fa-store"></i></div>
                        <div class="cv-mode-body">
                            <div class="cv-mode-title">
                                Mode 2 — Récupération boutique
                                <span class="cv-mode-badge" style="background:#e6f7ee; color:#0e7a49;">Disponible</span>
                            </div>
                            <div class="cv-mode-desc">
                                Vous allez chercher le colis à la boutique du vendeur. Payez cash ou en ligne.
                            </div>
                        </div>
                        <div class="cv-mode-check"><i class="fas fa-check"></i></div>
                    </div>

                    <div class="cv-mode mode3" id="mode3" onclick="selectMode(3)">
                        <div class="cv-mode-icon"><i class="fas fa-credit-card"></i></div>
                        <div class="cv-mode-body">
                            <div class="cv-mode-title">
                                Mode 3 — Paiement avant livraison
                                <span class="cv-mode-badge promo">−5%</span>
                            </div>
                            <div class="cv-mode-desc">
                                Vous payez maintenant <strong>5 % de moins</strong>. Le vendeur organise
                                sa propre livraison et vous recevez votre colis.
                            </div>
                        </div>
                        <div class="cv-mode-check"><i class="fas fa-check"></i></div>
                    </div>
                </div>
            </div>
        `;
    }

    // ═══════════════════════════════════════════════════════════
    // CADRE 2.5 — BOUTON COMMUNE (Mode 1 uniquement)
    // ═══════════════════════════════════════════════════════════
    function renderCommuneCard() {
        return `
            <div class="cv-commune-card" id="communeCard">
                <div class="cv-card-title">
                    <i class="fas fa-map-marked-alt"></i>
                    Où souhaitez-vous être livré ?
                </div>

                <button class="cv-commune-btn" id="communeBtn" onclick="openCommuneSlide()">
                    <div class="cv-commune-btn-left">
                        <i class="fas fa-map-marker-alt"></i>
                        <span class="placeholder" id="communeBtnText">Sélectionnez votre commune</span>
                    </div>
                    <i class="fas fa-chevron-right chevron"></i>
                </button>
            </div>
        `;
    }

    // ═══════════════════════════════════════════════════════════
    // CADRE 2.9 — "J'AI LU"
    // ═══════════════════════════════════════════════════════════
    function renderReadCard() {
        return `
            <div class="cv-commune-card" id="readCard">
                <div class="cv-doc-link">
                    <a href="/docmod.html" target="_blank">
                        <i class="fas fa-book-open"></i>
                        Veuillez lire la documentation sur les modes
                    </a>
                </div>

                <div class="cv-read-confirm" id="readConfirm" onclick="toggleReadConfirm()">
                    <div class="cv-checkbox"><i class="fas fa-check"></i></div>
                    <div class="cv-read-txt">
                        J'ai lu et compris la documentation sur les modes
                    </div>
                </div>
            </div>
        `;
    }

    // ═══════════════════════════════════════════════════════════
    // CADRE 3 — ADRESSE (Mode 1 uniquement)
    // ═══════════════════════════════════════════════════════════
    function renderAddressCard() {
        if (!ADRESSE || !ADRESSE.commune) {
            return `
                <div class="cv-card locked" id="addressCard">
                    <div class="cv-card-title">
                        <i class="fas fa-map-marker-alt"></i>
                        Adresse de livraison
                    </div>
                    <div class="cv-address-empty">
                        <i class="fas fa-map-marked-alt"></i>
                        <p>Vous n'avez pas encore renseigné d'adresse de livraison.</p>
                        <a href="/set-adresse.html">
                            <i class="fas fa-plus"></i>
                            Ajouter une adresse
                        </a>
                    </div>
                </div>
            `;
        }

        return `
            <div class="cv-card locked" id="addressCard">
                <div class="cv-card-title">
                    <i class="fas fa-map-marker-alt"></i>
                    Adresse de livraison
                </div>

                <div class="cv-address">
                    <div class="cv-address-icon"><i class="fas fa-home"></i></div>
                    <div class="cv-address-info">
                        <div class="cv-address-name">${escapeHtml(ADRESSE.nom || 'Client')}</div>
                        <div class="cv-address-line">
                            ${escapeHtml(ADRESSE.adresse || '')}<br>
                            ${escapeHtml(ADRESSE.quartier || '')}${ADRESSE.quartier && ADRESSE.commune ? ' · ' : ''}${escapeHtml(ADRESSE.commune || '')}<br>
                            ${ADRESSE.repere_visuel ? `Repère : ${escapeHtml(ADRESSE.repere_visuel)}` : ''}
                        </div>
                        <div class="cv-address-phone">${escapeHtml(ADRESSE.telephone || '')}</div>
                    </div>
                    <a href="/set-adresse.html" class="cv-address-edit">
                        <i class="fas fa-pen"></i>
                        Modifier
                    </a>
                </div>
            </div>
        `;
    }

    // ═══════════════════════════════════════════════════════════
    // SLIDE — RENDER COMMUNES (Mode 1)
    // ═══════════════════════════════════════════════════════════
    function renderCommuneSlide() {
        const body = document.getElementById('communeSlideBody');
        if (!body) return;

        if (TARIFS.length === 0) {
            body.innerHTML = `
                <div class="cv-slide-empty">
                    <i class="fas fa-map-marked-alt"></i>
                    <p>Aucune zone de livraison disponible</p>
                </div>
            `;
            return;
        }

        body.innerHTML = TARIFS.map(t => {
            const isSelected = selectedCommune && selectedCommune.id === t.id;
            const zoneLabel = t.zone.charAt(0).toUpperCase() + t.zone.slice(1);

            return `
                <div class="cv-slide-item ${t.gratuit ? 'gratuit' : ''} ${isSelected ? 'selected' : ''}"
                     data-commune-id="${t.id}"
                     onclick="selectCommune(${t.id})">
                    <div class="cv-slide-item-left">
                        <div class="cv-slide-item-radio">
                            <i class="fas fa-check"></i>
                        </div>
                        <div class="cv-slide-item-name">${escapeHtml(zoneLabel)}</div>
                    </div>
                    <div class="cv-slide-item-price">
                        ${t.gratuit ? 'Gratuit' : formatFCFA(t.montant) + ' F'}
                    </div>
                </div>
            `;
        }).join('');
    }

    // ═══════════════════════════════════════════════════════════
    // SLIDE — OUVRIR / FERMER
    // ═══════════════════════════════════════════════════════════
    window.openCommuneSlide = function () {
        document.getElementById('communeSlideOverlay').classList.add('active');
        document.getElementById('communeSlidePanel').classList.add('active');
        document.body.style.overflow = 'hidden';
    };

    window.closeCommuneSlide = function () {
        document.getElementById('communeSlideOverlay').classList.remove('active');
        document.getElementById('communeSlidePanel').classList.remove('active');
        document.body.style.overflow = '';
    };

    // ═══════════════════════════════════════════════════════════
    // SLIDE — SÉLECTION COMMUNE (Mode 1)
    // ═══════════════════════════════════════════════════════════
    window.selectCommune = function (communeId) {
        const commune = TARIFS.find(t => t.id === communeId);
        if (!commune) return;

        selectedCommune = commune;

        const btn = document.getElementById('communeBtn');
        const btnText = document.getElementById('communeBtnText');

        const zoneLabel = commune.zone.charAt(0).toUpperCase() + commune.zone.slice(1);
        btnText.innerHTML = `
            <strong>${escapeHtml(zoneLabel)}</strong>
            &nbsp;·&nbsp;
            <span style="font-family:'Courier New',monospace; color:${commune.gratuit ? '#22c55e' : '#156FE6'};">
                ${commune.gratuit ? 'Gratuit' : formatFCFA(commune.montant) + ' F'}
            </span>
        `;
        btnText.classList.remove('placeholder');
        btn.classList.add('has-value');

        renderCommuneSlide();
        closeCommuneSlide();

        // Afficher "J'ai lu"
        document.getElementById('readCard').classList.add('visible');

        // Reset
        document.getElementById('addressCard').classList.remove('unlocked');
        hasRead = false;
        document.getElementById('readConfirm').classList.remove('checked');

        updateTotals();
        checkCanOrder();
    };

    // ═══════════════════════════════════════════════════════════
    // SÉLECTION MODE
    // ═══════════════════════════════════════════════════════════
    window.selectMode = function (mode) {
        if (mode !== 1 && mode !== 2 && mode !== 3) return;

        selectedMode = mode;

        // Reset tous les modes
        document.querySelectorAll('.cv-mode').forEach(el => el.classList.remove('selected'));
        document.getElementById('mode' + mode).classList.add('selected');

        // Reset état
        selectedCommune = null;
        hasRead = false;
        document.getElementById('readConfirm').classList.remove('checked');

        // Reset commune btn
        const btnText = document.getElementById('communeBtnText');
        if (btnText) {
            btnText.innerHTML = 'Sélectionnez votre commune';
            btnText.classList.add('placeholder');
            document.getElementById('communeBtn').classList.remove('has-value');
        }

        if (mode === 1) {
            // Mode 1 : commune + adresse + livraison payante
            document.getElementById('communeCard').classList.add('visible');
            document.getElementById('readCard').classList.add('visible');
            document.getElementById('addressCard').classList.remove('unlocked');
            document.getElementById('rowFrais').style.display = 'flex';
            masquerRemiseMode3();

        } else if (mode === 2) {
            // Mode 2 : pas de commune, pas d'adresse, pas de frais
            document.getElementById('communeCard').classList.remove('visible');
            document.getElementById('readCard').classList.add('visible');
            document.getElementById('addressCard').classList.remove('unlocked');
            document.getElementById('rowFrais').style.display = 'none';
            masquerRemiseMode3();

        } else if (mode === 3) {
            // ⭐ Mode 3 : commune + adresse + livraison + remise 5 %
            document.getElementById('communeCard').classList.add('visible');
            document.getElementById('readCard').classList.add('visible');
            document.getElementById('addressCard').classList.remove('unlocked');
            document.getElementById('rowFrais').style.display = 'flex';
        }

        updateTotals();
        checkCanOrder();
    };

    // ═══════════════════════════════════════════════════════════
    // ⭐ MODE 3 — Ligne de remise dans le récapitulatif
    // ===============================================================
    function masquerRemiseMode3() {
        const row = document.getElementById('rowRemise3');
        if (row) row.style.display = 'none';
    }

    function afficherRemiseMode3(montantRemise) {
        let row = document.getElementById('rowRemise3');

        // Créer la ligne si elle n'existe pas encore
        if (!row) {
            const rowFrais = document.getElementById('rowFrais');
            if (!rowFrais || !rowFrais.parentNode) return;

            row = document.createElement('div');
            row.className = 'cv-total-row';
            row.id = 'rowRemise3';
            row.innerHTML = `
                <span class="cv-total-label">
                    <i class="fas fa-tag" style="color:#22c55e;"></i>
                    Remise Mode 3 (5 %)
                </span>
                <span class="cv-total-value" id="remise3Value" style="color:#22c55e; font-weight:800;">— F</span>
            `;
            rowFrais.parentNode.insertBefore(row, rowFrais.nextSibling);
        }

        row.style.display = 'flex';

        const val = document.getElementById('remise3Value');
        if (val) val.textContent = '− ' + formatFCFA(montantRemise) + ' F';
    }

    // ═══════════════════════════════════════════════════════════
    // "J'AI LU"
    // ═══════════════════════════════════════════════════════════
    window.toggleReadConfirm = function () {
        if (!selectedMode) return;
        if (selectedMode === 1 && !selectedCommune) return;

        hasRead = !hasRead;
        document.getElementById('readConfirm').classList.toggle('checked', hasRead);

        const addressCard = document.getElementById('addressCard');
        if (hasRead && selectedMode === 1) {
            addressCard.classList.add('unlocked');
        } else {
            addressCard.classList.remove('unlocked');
        }

        checkCanOrder();
    };

    // ═══════════════════════════════════════════════════════════
    // MISE À JOUR TOTAUX
    // ═══════════════════════════════════════════════════════════
    function updateTotals() {
        const elSubtotal = document.getElementById('subtotal');
        const elFrais = document.getElementById('fraisLivraison');
        const elTotal = document.getElementById('totalGeneral');
        const elCommuneLabel = document.getElementById('communeLabel');

        if (!elSubtotal) return;

        elSubtotal.textContent = formatFCFA(SOUS_TOTAL) + ' F';

        // ─── Mode 2 → pas de frais, total = sous-total ───
        if (selectedMode === 2) {
            FRAIS_LIVRAISON = 0;
            TOTAL = SOUS_TOTAL;
            elTotal.textContent = formatFCFA(TOTAL) + ' F';
            masquerRemiseMode3();
            return;
        }

        // ─── Mode 1 et 3 → frais selon commune ───
        if ((selectedMode === 1 || selectedMode === 3) && selectedCommune) {
            FRAIS_LIVRAISON = selectedCommune.gratuit ? 0 : selectedCommune.montant;
            TOTAL = SOUS_TOTAL + FRAIS_LIVRAISON;

            elFrais.textContent = selectedCommune.gratuit
                ? 'Gratuit'
                : formatFCFA(FRAIS_LIVRAISON) + ' F';

            if (elCommuneLabel) {
                const zoneLabel = selectedCommune.zone.charAt(0).toUpperCase() + selectedCommune.zone.slice(1);
                elCommuneLabel.innerHTML = `(${escapeHtml(zoneLabel)})`;
            }

            // ⭐ Mode 3 : appliquer la remise de 5 %
            if (selectedMode === 3) {
                const remise = Math.round(SOUS_TOTAL * REMISE_MODE3 / 100);
                TOTAL = (SOUS_TOTAL - remise) + FRAIS_LIVRAISON;

                afficherRemiseMode3(remise);
            } else {
                masquerRemiseMode3();
            }

            elTotal.textContent = formatFCFA(TOTAL) + ' F';

        } else {
            elFrais.textContent = '— F';
            elTotal.textContent = '— F';
            masquerRemiseMode3();
        }
    }

    // ═══════════════════════════════════════════════════════════
    // VÉRIFICATION FINALE
    // ═══════════════════════════════════════════════════════════
    function checkCanOrder() {
        const btn = document.getElementById('btnOrder');
        let canOrder = false;

        if (selectedMode === 1) {
            canOrder = selectedCommune && hasRead && ADRESSE && ADRESSE.commune;
        } else if (selectedMode === 2) {
            canOrder = hasRead;
        } else if (selectedMode === 3) {
            // Mode 3 : commune + adresse + « J'ai lu »
            canOrder = selectedCommune && hasRead && ADRESSE && ADRESSE.commune;
        }

        btn.disabled = !canOrder;
    }

    // ═══════════════════════════════════════════════════════════
    // OVERLAY CONFIRMATION
    // ═══════════════════════════════════════════════════════════
    window.openConfirm = function () {
        if (!selectedMode) return;

        let texte = '';

        if (selectedMode === 1) {
            if (!selectedCommune || !hasRead) return;
            texte = `
                Vous allez passer une commande de <strong>${formatFCFA(TOTAL)} F</strong>.<br>
                Frais de livraison : <strong>${selectedCommune.gratuit ? 'Gratuit' : formatFCFA(FRAIS_LIVRAISON) + ' F'}</strong>.<br>
                Vous paierez à la réception du colis.
            `;

        } else if (selectedMode === 3) {
            if (!selectedCommune || !hasRead) return;

            const remise = Math.round(SOUS_TOTAL * REMISE_MODE3 / 100);

            texte = `
                Vous allez passer une commande de <strong>${formatFCFA(TOTAL)} F</strong>.<br>
                Remise Mode 3 (${REMISE_MODE3} %) : <strong style="color:#22c55e;">− ${formatFCFA(remise)} F</strong><br>
                Frais de livraison : <strong>${selectedCommune.gratuit ? 'Gratuit' : formatFCFA(FRAIS_LIVRAISON) + ' F'}</strong>.<br><br>
                <strong>Vous paierez après acceptation du vendeur.</strong>
            `;

        } else {
            if (!hasRead) return;
            texte = `
                Vous allez passer une commande de <strong>${formatFCFA(TOTAL)} F</strong>.<br>
                Vous récupérerez votre colis à la boutique.
            `;
        }

        document.getElementById('confirmText').innerHTML = texte;
        document.getElementById('confirmOverlay').classList.add('active');
    };

    window.closeConfirm = function () {
        document.getElementById('confirmOverlay').classList.remove('active');
    };

    // ═══════════════════════════════════════════════════════════
    // CONFIRMER LA COMMANDE
    // ═══════════════════════════════════════════════════════════
    window.confirmOrder = async function () {
        closeConfirm();
        document.getElementById('cvLoader').classList.add('active');

        try {
            const produits = PANIER.map(item => ({
                produit_id: item.produit.id,
                quantite: item.quantite,
                taille: item.taille || null,
                couleur: item.couleur || null
            }));

            let url = '';
            let payload = {};

            if (selectedMode === 1) {
                url = `${VL.config.apiBase}/api/client/commande/mode1/client/creer`;
                payload = {
                    vendeur_id: VENDEUR_ID,
                    produits,
                    tarif_id: selectedCommune.id,
                    nom_client: ADRESSE.nom,
                    email_client: null,
                    telephone_client: ADRESSE.telephone,
                    adresse_livraison: ADRESSE.adresse,
                    commune_livraison: selectedCommune.zone,
                    ville_livraison: ADRESSE.ville || 'Abidjan',
                    quartier_livraison: ADRESSE.quartier,
                    latitude: ADRESSE.latitude,
                    longitude: ADRESSE.longitude,
                    position_precision: ADRESSE.position_precision,
                    notes: null
                };

            } else if (selectedMode === 3) {
                // ⭐ Mode 3 — la case « J'ai lu » est obligatoire côté serveur
                url = `${VL.config.apiBase}/api/client/commande/mode3/client/creer`;
                payload = {
                    vendeur_id: VENDEUR_ID,
                    produits,
                    tarif_id: selectedCommune.id,
                    nom_client: ADRESSE.nom,
                    email_client: null,
                    telephone_client: ADRESSE.telephone,
                    adresse_livraison: ADRESSE.adresse,
                    commune_livraison: selectedCommune.zone,
                    ville_livraison: ADRESSE.ville || 'Abidjan',
                    quartier_livraison: ADRESSE.quartier,
                    latitude: ADRESSE.latitude,
                    longitude: ADRESSE.longitude,
                    position_precision: ADRESSE.position_precision,
                    conditions_acceptees: true,
                    notes: null
                };

            } else {
                url = `${VL.config.apiBase}/api/client/commande/mode2/client/creer`;
                payload = {
                    vendeur_id: VENDEUR_ID,
                    produits,
                    nom_client: ADRESSE?.nom || null,
                    email_client: null,
                    telephone_client: ADRESSE?.telephone || null,
                    notes: null
                };
            }

            const res = await fetch(url, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
                body: JSON.stringify(payload)
            });

            const data = await res.json();

            if (!data.success) {
                throw new Error(data.error || 'Erreur lors de la commande');
            }

            // ⭐ Marqueur : la commande est passée.
            //    Si le client revient sur cette page, il verra
            //    l'écran de confirmation au lieu du formulaire.
            try {
                sessionStorage.setItem(CLE_COMMANDE_PASSEE, JSON.stringify({
                    id: data.commande?.id || null,
                    reference: data.commande?.reference || null,
                    mode: selectedMode,
                    date: Date.now()
                }));
            } catch (e) {
                console.warn('⚠️ sessionStorage indisponible:', e.message);
            }

            setTimeout(() => {
                // ⭐ Tous les modes reviennent à la liste des commandes.
                //    C'est là que le client retrouve ses commandes
                //    et peut ouvrir le détail de chacune.
                window.location.href = `/commandes.html?new=${data.commande.id}`;
            }, 1000);

        } catch (err) {
            console.error('❌ Erreur confirmOrder:', err);
            document.getElementById('cvLoader').classList.remove('active');
            alert(`❌ Erreur : ${err.message}`);
        }
    };

    // ═══════════════════════════════════════════════════════════
    // ERREUR
    // ═══════════════════════════════════════════════════════════
    function showError(message) {
        const content = document.getElementById('cvContent');

        content.innerHTML = `
            <div class="cv-error">
                <i class="fas fa-exclamation-circle"></i>
                <h3>Impossible de passer commande</h3>
                <p>${escapeHtml(message)}</p>
                <button onclick="window.location.href='/panier-virt.html'">
                    <i class="fas fa-arrow-left"></i> Retour au panier
                </button>
            </div>
        `;

        const skel = document.getElementById('cvSkeleton');
        if (skel) skel.style.display = 'none';

        content.style.display = 'block';
    }

    // ═══════════════════════════════════════════════════════════
    // INIT
    // ═══════════════════════════════════════════════════════════
    document.addEventListener('DOMContentLoaded', () => {
        loadAll();

        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
                closeConfirm();
                closeCommuneSlide();
            }
        });
    });

    window.goBack = goBack;

})();
