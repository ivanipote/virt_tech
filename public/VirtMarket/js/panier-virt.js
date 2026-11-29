// ================================================================
// FICHIER : VirtMarket/js/panier-virt.js
// DESCRIPTION : Logique page panier (production - connectée au backend)
// VERSION : 1.0
// ================================================================

'use strict';

(function () {

    // ═══════════════════════════════════════════════════════════
    // ÉTAT GLOBAL
    // ═══════════════════════════════════════════════════════════
    let PANIER = [];          // Liste brute depuis l'API
    let totalActuel = 0;      // pour l'animation
    let pendingAction = null; // pour l'overlay
    let isFirstLoad = true;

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

    function getCouleurHex(couleur) {
        const map = {
            'Rouge': '#dc3545', 'Bleu': '#156FE6', 'Vert': '#22c55e',
            'Jaune': '#fbbf24', 'Noir': '#000000', 'Blanc': '#ffffff',
            'Rose': '#ec4899', 'Orange': '#f97316', 'Violet': '#8b5cf6',
            'Marron': '#8b4513', 'Gris': '#6b7280', 'Beige': '#d4b896'
        };
        return map[couleur] || '#cccccc';
    }

    function goBack() {
        if (document.referrer && document.referrer.includes(window.location.host)) {
            history.back();
        } else {
            window.location.href = '/market';
        }
    }

    // ═══════════════════════════════════════════════════════════
    // CHARGEMENT DU PANIER
    // ═══════════════════════════════════════════════════════════
    async function loadPanier() {
        try {
            const res = await fetch(`${VL.config.apiBase}/api/client/panier`, {
                credentials: 'include'
            });

            if (res.status === 401) {
                window.location.href = '/login';
                return;
            }

            const data = await res.json();
            if (!data.success) throw new Error(data.error);

            // Aplatir : le backend renvoie par_vendeur
            PANIER = [];
            (data.par_vendeur || []).forEach(groupe => {
                groupe.produits.forEach(item => {
                    PANIER.push(item);
                });
            });

            afficherPanier();

        } catch (err) {
            console.error('❌ Erreur loadPanier:', err);
            afficherErreur();
        }
    }

    // ═══════════════════════════════════════════════════════════
    // AFFICHAGE PANIER
    // ═══════════════════════════════════════════════════════════
    function afficherPanier() {
        // Grouper par vendeur
        const parVendeur = {};
        PANIER.forEach(item => {
            const vId = item.vendeur.id;
            if (!parVendeur[vId]) {
                parVendeur[vId] = {
                    vendeur: item.vendeur,
                    produits: [],
                    sous_total: 0
                };
            }
            parVendeur[vId].produits.push(item);
            parVendeur[vId].sous_total += item.produit.prix_final * item.quantite;
        });

        // Si panier vide
        if (Object.keys(parVendeur).length === 0) {
            afficherEmpty();
            return;
        }

        // Construire HTML
        const html = Object.entries(parVendeur).map(([vId, groupe]) => renderGroupe(groupe)).join('');

        // Fade out skeleton + afficher
        const skeleton = document.getElementById('pnSkeleton');
        if (skeleton) {
            skeleton.style.transition = 'opacity 0.3s';
            skeleton.style.opacity = '0';
        }

        setTimeout(() => {
            document.getElementById('pnMain').innerHTML = html;
            updateAffichage();

            setTimeout(() => {
                document.getElementById('pnResumeFooter').classList.add('visible');
                document.getElementById('headerCount').style.opacity = '1';
            }, 300);

            isFirstLoad = false;

        }, 300);
    }

    // ═══════════════════════════════════════════════════════════
    // RENDER GROUPE VENDEUR
    // ═══════════════════════════════════════════════════════════
    function renderGroupe(groupe) {
        const v = groupe.vendeur;
        const nb = groupe.produits.length;

        return `
            <div class="pn-group" data-vendeur="${v.id}">
                <div class="pn-group-header">
                    <div class="pn-group-icon"><i class="fas fa-store"></i></div>
                    <div class="pn-group-info">
                        <div class="pn-group-name">
                            ${escapeHtml(v.nom_boutique || 'Boutique')}
                            <i class="fas fa-check-circle"></i>
                        </div>
                        <div class="pn-group-sub">
                            ${nb} article${nb > 1 ? 's' : ''}
                        </div>
                    </div>
                </div>

                ${groupe.produits.map(item => renderItem(item)).join('')}

                <div class="pn-group-footer">
                    <div class="pn-group-subtotal">
                        Sous-total
                        <strong id="subtotal-${v.id}">—</strong>
                    </div>
                    <button class="pn-btn-order" onclick="commander(${v.id})">
                        <i class="fas fa-arrow-right"></i> Commander
                    </button>
                </div>
            </div>
        `;
    }

    // ═══════════════════════════════════════════════════════════
    // RENDER ITEM
    // ═══════════════════════════════════════════════════════════
    function renderItem(item) {
        const p = item.produit;
        const isPromo = p.prix_promo && p.prix_promo < p.prix;

        return `
            <div class="pn-item" data-panier-id="${item.panier_id}">
                <div class="pn-item-img" onclick="voirProduit(${p.id})">
                    ${p.image_principale
                        ? `<img src="${escapeHtml(p.image_principale)}" alt="">`
                        : '<i class="fas fa-image" style="color:#c7d9fb;font-size:32px;"></i>'}
                </div>
                <div class="pn-item-info">
                    <div class="pn-item-name" onclick="voirProduit(${p.id})">${escapeHtml(p.nom)}</div>
                    <div class="pn-item-variants">
                        ${item.taille ? `<span><i class="fas fa-ruler"></i> ${escapeHtml(item.taille)}</span>` : ''}
                        ${item.couleur ? `<span><span class="color-dot" style="background:${getCouleurHex(item.couleur)};"></span> ${escapeHtml(item.couleur)}</span>` : ''}
                    </div>
                    <div class="pn-item-bottom">
                        <div class="pn-item-price">
                            ${isPromo ? `<span class="pn-item-price-old">${formatFCFA(p.prix)} F</span>` : ''}
                            ${formatFCFA(p.prix_final)} F
                        </div>
                        <div class="pn-qty">
                            <button onclick="decreaseQty(${item.panier_id})">−</button>
                            <span id="qty-${item.panier_id}">${item.quantite}</span>
                            <button onclick="increaseQty(${item.panier_id})">+</button>
                        </div>
                        <button class="pn-item-delete" onclick="demanderSuppression(${item.panier_id})">
                            <i class="fas fa-trash"></i>
                        </button>
                    </div>
                </div>
            </div>
        `;
    }

    // ═══════════════════════════════════════════════════════════
    // QUANTITÉ (+ / -)
    // ═══════════════════════════════════════════════════════════
    window.increaseQty = async function (panierId) {
        const item = PANIER.find(x => x.panier_id === panierId);
        if (!item) return;

        const maxStock = item.produit.stock || 1;
        if (item.quantite >= maxStock) return;

        await updateQuantite(panierId, item.quantite + 1);
    };

    window.decreaseQty = async function (panierId) {
        const item = PANIER.find(x => x.panier_id === panierId);
        if (!item) return;

        if (item.quantite <= 1) return;

        await updateQuantite(panierId, item.quantite - 1);
    };

    async function updateQuantite(panierId, nouvelleQte) {
        const item = PANIER.find(x => x.panier_id === panierId);
        if (!item) return;

        const ancienneQte = item.quantite;
        item.quantite = nouvelleQte;
        updateAffichage();

        try {
            const res = await fetch(`${VL.config.apiBase}/api/client/panier/${panierId}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
                body: JSON.stringify({ quantite: nouvelleQte })
            });

            const data = await res.json();
            if (!data.success) throw new Error(data.error);

        } catch (err) {
            console.error('❌ Erreur updateQuantite:', err);
            // Rollback
            item.quantite = ancienneQte;
            updateAffichage();
        }
    }

    // ═══════════════════════════════════════════════════════════
    // SUPPRESSION D'UN ARTICLE
    // ═══════════════════════════════════════════════════════════
    window.demanderSuppression = function (panierId) {
        openOverlay({
            icon: 'fa-trash-alt',
            title: 'Supprimer cet article ?',
            text: 'Cet article sera retiré de votre panier.',
            confirmLabel: '<i class="fas fa-trash-alt"></i> Supprimer',
            onConfirm: () => supprimerArticle(panierId)
        });
    };

    async function supprimerArticle(panierId) {
        try {
            const res = await fetch(`${VL.config.apiBase}/api/client/panier/${panierId}`, {
                method: 'DELETE',
                credentials: 'include'
            });

            const data = await res.json();
            if (!data.success) throw new Error(data.error);

            // Retirer de la liste locale
            PANIER = PANIER.filter(x => x.panier_id !== panierId);

            // Animation de retrait
            const item = document.querySelector(`.pn-item[data-panier-id="${panierId}"]`);
            if (item) {
                item.style.opacity = '0';
                item.style.transform = 'translateX(-20px)';
                setTimeout(() => {
                    item.remove();
                    // Re-grouper
                    regrouperEtAfficher();
                }, 300);
            }

        } catch (err) {
            console.error('❌ Erreur supprimerArticle:', err);
        }
    }

    // ═══════════════════════════════════════════════════════════
    // VIDER LE PANIER
    // ═══════════════════════════════════════════════════════════
    window.demanderVidage = function () {
        openOverlay({
            icon: 'fa-trash-alt',
            title: 'Vider tout le panier ?',
            text: 'Tous les articles seront supprimés. Cette action est irréversible.',
            confirmLabel: '<i class="fas fa-trash-alt"></i> Tout vider',
            onConfirm: viderPanier
        });
    };

    async function viderPanier() {
        try {
            const res = await fetch(`${VL.config.apiBase}/api/client/panier`, {
                method: 'DELETE',
                credentials: 'include'
            });

            const data = await res.json();
            if (!data.success) throw new Error(data.error);

            PANIER = [];

            document.querySelectorAll('.pn-group').forEach(g => {
                g.style.transition = 'opacity 0.3s, transform 0.3s';
                g.style.opacity = '0';
                g.style.transform = 'translateX(-20px)';
            });

            setTimeout(() => {
                document.getElementById('pnResumeFooter').classList.remove('visible');
                setTimeout(() => afficherEmpty(), 500);
            }, 300);

        } catch (err) {
            console.error('❌ Erreur viderPanier:', err);
        }
    }

    // ═══════════════════════════════════════════════════════════
    // RE-GROUPER ET AFFICHER (après suppression)
    // ═══════════════════════════════════════════════════════════
    function regrouperEtAfficher() {
        if (PANIER.length === 0) {
            afficherEmpty();
            return;
        }

        // Vérifier si un groupe vendeur est vide
        const parVendeur = {};
        PANIER.forEach(item => {
            const vId = item.vendeur.id;
            if (!parVendeur[vId]) parVendeur[vId] = true;
        });

        // Supprimer les groupes vides
        document.querySelectorAll('.pn-group').forEach(g => {
            const vId = parseInt(g.dataset.vendeur);
            if (!parVendeur[vId]) {
                g.style.opacity = '0';
                g.style.transform = 'translateX(-20px)';
                setTimeout(() => g.remove(), 300);
            }
        });

        updateAffichage();
    }

    // ═══════════════════════════════════════════════════════════
    // MISE À JOUR AFFICHAGE
    // ═══════════════════════════════════════════════════════════
    function updateAffichage() {
        let totalGeneral = 0;
        let totalArticles = 0;
        const totauxVendeur = {};
        const nbVendeurs = new Set();

        PANIER.forEach(item => {
            const qtyEl = document.getElementById(`qty-${item.panier_id}`);
            if (qtyEl) qtyEl.textContent = item.quantite;

            const itemEl = document.querySelector(`.pn-item[data-panier-id="${item.panier_id}"]`);
            if (itemEl) {
                const btns = itemEl.querySelectorAll('.pn-qty button');
                if (btns[0]) btns[0].disabled = item.quantite <= 1;
                if (btns[1]) btns[1].disabled = item.quantite >= (item.produit.stock || 1);
            }

            const sousTotal = item.produit.prix_final * item.quantite;
            totauxVendeur[item.vendeur.id] = (totauxVendeur[item.vendeur.id] || 0) + sousTotal;
            totalGeneral += sousTotal;
            totalArticles += item.quantite;
            nbVendeurs.add(item.vendeur.id);
        });

        // Sous-totaux
        Object.entries(totauxVendeur).forEach(([vId, montant]) => {
            const el = document.getElementById(`subtotal-${vId}`);
            if (el) el.textContent = formatFCFA(montant) + ' F';
        });

        // Meta
        const metaEl = document.getElementById('resumeMeta');
        if (metaEl) {
            metaEl.textContent = `${nbVendeurs.size} vendeur${nbVendeurs.size > 1 ? 's' : ''} · ${totalArticles} article${totalArticles > 1 ? 's' : ''}`;
        }

        // Header count
        const headerCount = document.getElementById('headerCount');
        if (headerCount) headerCount.textContent = `${totalArticles} article${totalArticles > 1 ? 's' : ''}`;

        // Animation total
        animateTotal(totalActuel, totalGeneral);
        totalActuel = totalGeneral;

        // Mettre à jour le badge du market si besoin (sessionStorage)
        sessionStorage.setItem('panier_count', totalArticles);
    }

    // ═══════════════════════════════════════════════════════════
    // ANIMATION TOTAL
    // ═══════════════════════════════════════════════════════════
    function animateTotal(start, end, duration = 700) {
        const el = document.getElementById('resumeTotal');
        if (!el) return;

        if (start === end) {
            el.textContent = formatFCFA(end) + ' F';
            return;
        }

        const startTime = performance.now();

        function update(currentTime) {
            const elapsed = currentTime - startTime;
            const progress = Math.min(elapsed / duration, 1);
            const eased = 1 - Math.pow(1 - progress, 3);
            const current = Math.floor(start + (end - start) * eased);

            el.textContent = formatFCFA(current) + ' F';

            if (progress < 1) requestAnimationFrame(update);
            else el.textContent = formatFCFA(end) + ' F';
        }

        requestAnimationFrame(update);
    }

    // ═══════════════════════════════════════════════════════════
    // EMPTY STATE
    // ═══════════════════════════════════════════════════════════
    function afficherEmpty() {
        const footer = document.getElementById('pnResumeFooter');
        if (footer) footer.classList.remove('visible');

        document.getElementById('pnMain').innerHTML = `
            <div class="pn-empty">
                <div class="pn-empty-icon"><i class="fas fa-shopping-cart"></i></div>
                <h3>Votre panier est vide</h3>
                <p>Découvrez des milliers de produits proposés par nos vendeurs partenaires.</p>
                <button class="pn-empty-btn" onclick="window.location.href='/market'">
                    <i class="fas fa-store"></i> Explorer le marché
                </button>
            </div>
        `;
        document.getElementById('headerCount').textContent = '0 article';
        document.getElementById('headerCount').style.opacity = '1';
    }

    function afficherErreur() {
        document.getElementById('pnMain').innerHTML = `
            <div class="pn-empty">
                <div class="pn-empty-icon" style="background:#fcebea;color:#dc3545;">
                    <i class="fas fa-exclamation-circle"></i>
                </div>
                <h3>Erreur de chargement</h3>
                <p>Impossible de charger votre panier. Réessayez.</p>
                <button class="pn-empty-btn" onclick="location.reload()">
                    <i class="fas fa-sync-alt"></i> Recharger
                </button>
            </div>
        `;
    }

    // ═══════════════════════════════════════════════════════════
    // OVERLAY
    // ═══════════════════════════════════════════════════════════
    function openOverlay({ icon, iconClass, title, text, confirmLabel, onConfirm }) {
        document.getElementById('ovIcon').className = 'pn-overlay-icon ' + (iconClass || '');
        document.getElementById('ovIcon').innerHTML = `<i class="fas ${icon}"></i>`;
        document.getElementById('ovTitle').textContent = title;
        document.getElementById('ovText').textContent = text;
        document.getElementById('ovConfirmBtn').innerHTML = confirmLabel || 'Confirmer';

        pendingAction = onConfirm;
        document.getElementById('confirmOverlay').classList.add('active');
        document.body.style.overflow = 'hidden';
    }

    function closeOverlay() {
        document.getElementById('confirmOverlay').classList.remove('active');
        document.body.style.overflow = '';
        pendingAction = null;
    }

    function confirmAction() {
        if (typeof pendingAction === 'function') {
            const fn = pendingAction;
            closeOverlay();
            setTimeout(() => fn(), 100);
        } else {
            closeOverlay();
        }
    }

    // ═══════════════════════════════════════════════════════════
    // NAVIGATION
    // ═══════════════════════════════════════════════════════════
    window.voirProduit = function (produitId) {
        window.location.href = `/detail-produit.html?id=${produitId}`;
    };

    window.commander = function (vendeurId) {
        window.location.href = `/commande-virt.html?vendeur=${vendeurId}`;
    };

    window.changerAdresse = function () {
        window.location.href = '/set-adresse.html';
    };

    // ═══════════════════════════════════════════════════════════
    // EXPORTS
    // ═══════════════════════════════════════════════════════════
    window.closeOverlay = closeOverlay;
    window.confirmAction = confirmAction;
    window.goBack = goBack;

    // ═══════════════════════════════════════════════════════════
    // INIT
    // ═══════════════════════════════════════════════════════════
    document.addEventListener('DOMContentLoaded', () => {
        document.getElementById('resumeTotal').textContent = '0 F';

        document.getElementById('confirmOverlay').addEventListener('click', (e) => {
            if (e.target.id === 'confirmOverlay') closeOverlay();
        });

        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') closeOverlay();
        });

        // Délai pour laisser le skeleton s'afficher
        setTimeout(() => {
            loadPanier();
        }, 400);
    });

})();
