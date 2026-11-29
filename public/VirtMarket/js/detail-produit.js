// ================================================================
// FICHIER : VirtMarket/js/detail-produit.js
// DESCRIPTION : Logique page détail produit (connectée au backend)
// VERSION : 1.1 - Ajout panier sans redirection
// ================================================================

'use strict';

(function () {

    // ═══════════════════════════════════════════════════════════
    // ÉTAT GLOBAL
    // ═══════════════════════════════════════════════════════════
    let PRODUIT = null;
    let VENDEUR = null;
    let IS_FAVORI = false;
    let IS_CONNECTE = false;

    let tailleSelectionnee = null;
    let couleurSelectionnee = null;
    let qty = 1;
    let maxQty = 1;
    let imageActive = null;

    const COULEURS_HEX = {
        'Rouge': '#dc3545', 'Bleu': '#156FE6', 'Vert': '#22c55e',
        'Jaune': '#fbbf24', 'Noir': '#000000', 'Blanc': '#ffffff',
        'Rose': '#ec4899', 'Orange': '#f97316', 'Violet': '#8b5cf6',
        'Marron': '#8b4513', 'Gris': '#6b7280', 'Beige': '#d4b896'
    };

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

    function getProduitIdFromUrl() {
        const params = new URLSearchParams(window.location.search);
        return parseInt(params.get('id'));
    }

    function goBack() {
        if (document.referrer && document.referrer.includes(window.location.host)) {
            history.back();
        } else {
            window.location.href = '/market';
        }
    }

    // ═══════════════════════════════════════════════════════════
    // CHARGEMENT
    // ═══════════════════════════════════════════════════════════
    async function loadProduit() {
        const id = getProduitIdFromUrl();

        if (!id || isNaN(id)) {
            showError('Produit invalide');
            return;
        }

        try {
            const res = await fetch(`${VL.config.apiBase}/api/client/market/produit/${id}`);
            const data = await res.json();

            if (!data.success) {
                throw new Error(data.error || 'Erreur chargement');
            }

            PRODUIT = data.produit;
            VENDEUR = data.vendeur;
            IS_FAVORI = data.is_favori || false;
            window.__suggestions = data.suggestions || [];

            await checkConnexion();

            maxQty = Math.max(1, PRODUIT.stock);
            qty = 1;
            imageActive = PRODUIT.image_principale;

            const aTailles = PRODUIT.taille && PRODUIT.taille.length > 0;
            const aCouleurs = PRODUIT.couleur && PRODUIT.couleur.length > 0;
            if (!aTailles) tailleSelectionnee = null;
            if (!aCouleurs) couleurSelectionnee = null;

            renderProduit();
            updateFooter();

        } catch (err) {
            console.error('❌ Erreur loadProduit:', err);
            showError('Produit introuvable');
        }
    }

    async function checkConnexion() {
        try {
            const res = await fetch(`${VL.config.apiBase}/api/client/market/favoris/ids`, {
                credentials: 'include'
            });
            IS_CONNECTE = res.status !== 401;
        } catch (err) {
            IS_CONNECTE = false;
        }
    }

    // ═══════════════════════════════════════════════════════════
    // RENDER
    // ═══════════════════════════════════════════════════════════
    function renderProduit() {
        const p = PRODUIT;
        const isPromo = p.prix_promo && p.prix_promo < p.prix;

        const toutesImages = [];
        if (p.image_principale) toutesImages.push(p.image_principale);
        if (p.images && p.images.length > 0) {
            p.images.forEach(img => { if (img && !toutesImages.includes(img)) toutesImages.push(img); });
        }

        let stockClass = 'ok', stockTexte = `En stock · ${p.stock} unités`;
        if (p.stock <= 0) { stockClass = 'zero'; stockTexte = 'Rupture de stock'; }
        else if (p.stock <= p.stock_alerte) { stockClass = 'low'; stockTexte = `Stock faible · ${p.stock} restants`; }

        document.getElementById('dtMain').innerHTML = `

            <!-- GALERIE -->
            <div class="dt-gallery">
                <div class="dt-gallery-main" onclick="openLightbox()">
                    <img src="${escapeHtml(imageActive)}" alt="${escapeHtml(p.nom)}" id="mainImage">
                    ${isPromo ? `<span class="dt-gallery-badge">-${p.remise}%</span>` : ''}
                    <span class="dt-gallery-zoom"><i class="fas fa-search-plus"></i> Agrandir</span>
                </div>
                ${toutesImages.length > 1 ? `
                    <div class="dt-gallery-thumbs">
                        ${toutesImages.map((img) => `
                            <div class="dt-thumb ${img === imageActive ? 'active' : ''}" onclick="switchImage(this, '${escapeHtml(img)}')">
                                <img src="${escapeHtml(img)}" alt="">
                            </div>
                        `).join('')}
                    </div>
                ` : ''}
            </div>

            <!-- INFOS -->
            <div class="dt-card">
                ${p.categorie ? `<span class="dt-cat"><i class="fas fa-tag"></i> ${escapeHtml(p.categorie)}</span>` : ''}
                <h1 class="dt-name">${escapeHtml(p.nom)}</h1>

                <div class="dt-price-row">
                    ${isPromo ? `
                        <span class="dt-price promo">${formatFCFA(p.prix_promo)} F</span>
                        <span class="dt-price-old">${formatFCFA(p.prix)} F</span>
                        <span class="dt-price-discount">-${p.remise}%</span>
                    ` : `
                        <span class="dt-price">${formatFCFA(p.prix)} F</span>
                    `}
                </div>

                <div class="dt-stock ${stockClass}">
                    <i class="fas ${p.stock > 0 ? 'fa-check-circle' : 'fa-times-circle'}"></i> ${escapeHtml(stockTexte)}
                </div>

                <div class="dt-vendeur" onclick="voirBoutique()">
                    <div class="dt-vendeur-icon">
                        ${VENDEUR.photo_boutique_url
                            ? `<img src="${escapeHtml(VENDEUR.photo_boutique_url)}" alt="">`
                            : '<i class="fas fa-store"></i>'}
                    </div>
                    <div class="dt-vendeur-info">
                        <div class="dt-vendeur-nom">
                            ${escapeHtml(VENDEUR.nom_boutique || '')} <i class="fas fa-check-circle"></i>
                        </div>
                        <div class="dt-vendeur-sub">
                            Vendeur vérifié${VENDEUR.commune ? ' · ' + escapeHtml(VENDEUR.commune) : ''}
                        </div>
                    </div>
                    <i class="fas fa-chevron-right" style="color:#9ca3af;"></i>
                </div>
            </div>

            <!-- DESCRIPTION -->
            ${p.description ? `
                <div class="dt-card">
                    <div class="dt-section-title"><i class="fas fa-align-left"></i> Description</div>
                    <p class="dt-desc">${escapeHtml(p.description)}</p>
                </div>
            ` : ''}

            <!-- VARIANTES -->
            ${(p.taille && p.taille.length > 0) || (p.couleur && p.couleur.length > 0) ? `
                <div class="dt-card">
                    <div class="dt-section-title"><i class="fas fa-sliders-h"></i> Choisir les options</div>

                    ${p.taille && p.taille.length > 0 ? `
                        <div class="dt-variantes-group">
                            <div class="dt-variantes-label">Taille <span class="required">* obligatoire</span></div>
                            <div class="dt-chips" id="taillesChips">
                                ${p.taille.map(t => `
                                    <div class="dt-chip" onclick="selectTaille(this, '${escapeHtml(t)}')">${escapeHtml(t)}</div>
                                `).join('')}
                            </div>
                        </div>
                    ` : ''}

                    ${p.couleur && p.couleur.length > 0 ? `
                        <div class="dt-variantes-group">
                            <div class="dt-variantes-label">Couleur <span class="required">* obligatoire</span></div>
                            <div class="dt-chips" id="couleursChips">
                                ${p.couleur.map(c => {
                                    const hex = COULEURS_HEX[c] || '#cccccc';
                                    return `
                                        <div class="dt-chip color-chip" onclick="selectCouleur(this, '${escapeHtml(c)}')">
                                            <span class="color-dot" style="background:${hex};"></span> ${escapeHtml(c)}
                                        </div>
                                    `;
                                }).join('')}
                            </div>
                        </div>
                    ` : ''}
                </div>
            ` : ''}

            ${renderFlexSection(p)}

            <!-- STATS -->
            <div class="dt-card">
                <div class="dt-section-title"><i class="fas fa-chart-simple"></i> Statistiques</div>
                <div class="dt-tiles">
                    <div class="dt-tile">
                        <div class="dt-tile-label"><i class="fas fa-shopping-bag"></i> Ventes</div>
                        <div class="dt-tile-value">${p.nb_ventes || 0}</div>
                    </div>
                    <div class="dt-tile">
                        <div class="dt-tile-label"><i class="fas fa-heart"></i> Likes</div>
                        <div class="dt-tile-value">${p.nb_likes || 0}</div>
                    </div>
                    <div class="dt-tile">
                        <div class="dt-tile-label"><i class="fas fa-eye"></i> Vues</div>
                        <div class="dt-tile-value">${p.nb_vues || 0}</div>
                    </div>
                    <div class="dt-tile">
                        <div class="dt-tile-label"><i class="fas fa-hashtag"></i> Réf.</div>
                        <div class="dt-tile-value" style="font-family: monospace; font-size: 11px;">${escapeHtml(p.id_public || '')}</div>
                    </div>
                </div>
            </div>

            ${renderSuggestions()}

        `;

        if (IS_FAVORI) {
            const btn = document.getElementById('favBtn');
            btn.classList.add('active');
            const icon = btn.querySelector('i');
            icon.classList.remove('far');
            icon.classList.add('fas');
        }
    }

    // ═══════════════════════════════════════════════════════════
    // RENDER : FLEX
    // ═══════════════════════════════════════════════════════════
    function renderFlexSection(p) {
        const flexs = [];
        for (let i = 1; i <= 8; i++) {
            const val = p['flex' + i];
            if (val) flexs.push(val);
        }
        if (flexs.length === 0) return '';

        return `
            <div class="dt-card">
                <div class="dt-section-title"><i class="fas fa-list-ul"></i> Informations complémentaires</div>
                ${flexs.map(f => {
                    const parts = String(f).split('::');
                    const name = parts[0] || 'Info';
                    const value = parts[1] || '';
                    return `
                        <div class="dt-flex-row">
                            <span class="dt-flex-name">${escapeHtml(name)}</span>
                            <span class="dt-flex-value">${escapeHtml(value)}</span>
                        </div>
                    `;
                }).join('')}
            </div>
        `;
    }

    // ═══════════════════════════════════════════════════════════
    // RENDER : SUGGESTIONS
    // ═══════════════════════════════════════════════════════════
    function renderSuggestions() {
        const suggestions = window.__suggestions || [];
        if (suggestions.length === 0) return '';

        return `
            <div class="dt-card">
                <div class="dt-section-title"><i class="fas fa-fire"></i> Vous aimerez aussi</div>
                <div class="dt-suggestions">
                    ${suggestions.map(s => `
                        <div class="dt-suggestion" onclick="voirProduit(${s.id})">
                            <div class="dt-suggestion-img">
                                ${s.image_principale
                                    ? `<img src="${escapeHtml(s.image_principale)}" alt="">`
                                    : '<i class="fas fa-image" style="color:#c7d9fb; font-size:32px;"></i>'}
                            </div>
                            <div class="dt-suggestion-info">
                                <div class="dt-suggestion-name">${escapeHtml(s.nom)}</div>
                                <div class="dt-suggestion-price">${formatFCFA(s.prix_promo || s.prix)} F</div>
                            </div>
                        </div>
                    `).join('')}
                </div>
            </div>
        `;
    }

    // ═══════════════════════════════════════════════════════════
    // SÉLECTION VARIANTES
    // ═══════════════════════════════════════════════════════════
    window.selectTaille = function (el, taille) {
        document.querySelectorAll('#taillesChips .dt-chip').forEach(c => c.classList.remove('active'));
        el.classList.add('active');
        tailleSelectionnee = taille;
    };

    window.selectCouleur = function (el, couleur) {
        document.querySelectorAll('#couleursChips .dt-chip').forEach(c => c.classList.remove('active'));
        el.classList.add('active');
        couleurSelectionnee = couleur;
    };

    // ═══════════════════════════════════════════════════════════
    // GALERIE
    // ═══════════════════════════════════════════════════════════
    window.switchImage = function (thumb, url) {
        document.querySelectorAll('.dt-thumb').forEach(t => t.classList.remove('active'));
        thumb.classList.add('active');
        document.getElementById('mainImage').src = url;
        imageActive = url;
    };

    window.openLightbox = function () {
        const src = document.getElementById('mainImage').src;
        document.getElementById('lightboxImg').src = src;
        document.getElementById('lightbox').classList.add('active');
        document.body.style.overflow = 'hidden';
    };

    window.closeLightbox = function () {
        document.getElementById('lightbox').classList.remove('active');
        document.body.style.overflow = '';
    };

    // ═══════════════════════════════════════════════════════════
    // FAVORI
    // ═══════════════════════════════════════════════════════════
    window.toggleFav = async function () {
        if (!IS_CONNECTE) {
            window.location.href = '/login';
            return;
        }

        if (!PRODUIT) return;

        try {
            const res = await fetch(`${VL.config.apiBase}/api/client/market/favoris/${PRODUIT.id}`, {
                method: 'POST',
                credentials: 'include'
            });

            const data = await res.json();
            if (!data.success) throw new Error(data.error);

            IS_FAVORI = data.liked;
            const btn = document.getElementById('favBtn');
            const icon = btn.querySelector('i');

            if (IS_FAVORI) {
                btn.classList.add('active');
                icon.classList.remove('far');
                icon.classList.add('fas');
            } else {
                btn.classList.remove('active');
                icon.classList.remove('fas');
                icon.classList.add('far');
            }

        } catch (err) {
            console.error('❌ Erreur toggleFav:', err);
        }
    };

    // ═══════════════════════════════════════════════════════════
    // PARTAGE WHATSAPP
    // ═══════════════════════════════════════════════════════════
    window.shareWhatsApp = function () {
        const url = window.location.href;
        const text = `Regarde ce produit sur VirtMark : ${PRODUIT.nom} — ${url}`;
        window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank');
    };

    // ═══════════════════════════════════════════════════════════
    // QUANTITÉ
    // ═══════════════════════════════════════════════════════════
    function updateFooter() {
        const footer = document.getElementById('dtFooter');
        if (footer) footer.style.display = 'block';

        const input = document.getElementById('qtyInput');
        if (input) input.value = qty;

        const btnMinus = document.getElementById('btnMinus');
        const btnPlus = document.getElementById('btnPlus');
        if (btnMinus) btnMinus.disabled = qty <= 1;
        if (btnPlus) btnPlus.disabled = qty >= maxQty;

        const btnCart = document.getElementById('btnCart');
        if (btnCart && PRODUIT) {
            if (PRODUIT.stock <= 0) {
                btnCart.disabled = true;
                btnCart.innerHTML = '<i class="fas fa-times-circle"></i> Rupture';
            }
        }
    }

    window.increaseQty = function () {
        if (qty < maxQty) { qty++; updateFooter(); }
    };

    window.decreaseQty = function () {
        if (qty > 1) { qty--; updateFooter(); }
    };

    // ═══════════════════════════════════════════════════════════
    // AJOUTER AU PANIER — RESTE SUR LA PAGE
    // ═══════════════════════════════════════════════════════════
    window.addToCart = async function () {
        if (!IS_CONNECTE) {
            window.location.href = '/login';
            return;
        }

        if (!PRODUIT) return;

        const aTailles = PRODUIT.taille && PRODUIT.taille.length > 0;
        const aCouleurs = PRODUIT.couleur && PRODUIT.couleur.length > 0;

        if (aTailles && !tailleSelectionnee) {
            alert('Veuillez choisir une taille');
            return;
        }

        if (aCouleurs && !couleurSelectionnee) {
            alert('Veuillez choisir une couleur');
            return;
        }

        const btn = document.getElementById('btnCart');
        const originalHtml = '<i class="fas fa-cart-plus"></i> Ajouter au panier';

        btn.disabled = true;
        btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Ajout...';

        try {
            const res = await fetch(`${VL.config.apiBase}/api/client/panier/ajouter`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
                body: JSON.stringify({
                    produit_id: PRODUIT.id,
                    quantite: qty,
                    taille: tailleSelectionnee,
                    couleur: couleurSelectionnee
                })
            });

            const data = await res.json();

            if (!data.success) {
                if (res.status === 401) {
                    window.location.href = '/login';
                    return;
                }
                throw new Error(data.error || 'Erreur ajout panier');
            }

            // ✅ Succès → bouton devient "Ajouté !" puis revient à l'état initial
            btn.innerHTML = `<i class="fas fa-check"></i> Ajouté !`;
            btn.style.background = 'linear-gradient(135deg, #22c55e, #16a34a)';

            // Rafraîchir le badge panier du header
            majBadgePanier();

            setTimeout(() => {
                btn.disabled = false;
                btn.innerHTML = originalHtml;
                btn.style.background = '';
            }, 1800);

        } catch (err) {
            console.error('❌ Erreur addToCart:', err);
            alert(err.message || 'Erreur');
            btn.disabled = false;
            btn.innerHTML = originalHtml;
        }
    };

    // ═══════════════════════════════════════════════════════════
    // NAVIGATION
    // ═══════════════════════════════════════════════════════════
    window.voirProduit = function (id) {
        window.location.href = `/detail-produit.html?id=${id}`;
    };

    window.voirBoutique = function () {
        if (VENDEUR && VENDEUR.id_simple) {
            window.location.href = `/boutique/${VENDEUR.id_simple}`;
        }
    };

    // ═══════════════════════════════════════════════════════════
    // BADGE PANIER (header)
    // ═══════════════════════════════════════════════════════════
    async function majBadgePanier() {
        const badge = document.getElementById('dtPanierBadge');
        if (!badge) return;

        try {
            const res = await fetch(`${VL.config.apiBase}/api/client/panier/count`, {
                credentials: 'include'
            });

            if (!res.ok) {
                badge.style.display = 'none';
                return;
            }

            const data = await res.json();
            const n = (data.success && data.count) ? parseInt(data.count) : 0;

            if (n > 0) {
                badge.textContent = n > 99 ? '99+' : n;
                badge.style.display = 'flex';
            } else {
                badge.style.display = 'none';
            }
        } catch (err) {
            badge.style.display = 'none';
        }
    }

    // ═══════════════════════════════════════════════════════════
    // ERREUR
    // ═══════════════════════════════════════════════════════════
    function showError(msg) {
        document.getElementById('dtMain').innerHTML = `
            <div class="dt-loading">
                <i class="fas fa-exclamation-circle" style="color:#dc3545;"></i>
                <p>${escapeHtml(msg)}</p>
                <button onclick="window.location.href='/market'" style="margin-top:20px; padding:12px 24px; background:#156FE6; color:white; border:none; border-radius:10px; font-weight:800; cursor:pointer;">
                    Retour à l'accueil
                </button>
            </div>
        `;
    }

    // ═══════════════════════════════════════════════════════════
    // INIT
    // ═══════════════════════════════════════════════════════════
    document.addEventListener('DOMContentLoaded', () => {
        loadProduit();
        majBadgePanier();

        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') closeLightbox();
        });
    });

    window.goBack = goBack;

})();
