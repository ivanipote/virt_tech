// ================================================================
// FICHIER : VirtMarket/js/detailcom.js
// DESCRIPTION : Logique page détail commande (client)
// VERSION : 1.1 - Timeline finale verte + "Total payé"
// ================================================================

'use strict';

(function () {

    // ═══════════════════════════════════════════════════════════
    // ÉTAT GLOBAL
    // ═══════════════════════════════════════════════════════════
    let COMMANDE = null;
    let PRODUITS = [];

    // Labels + icônes par statut
    const STATUTS = {
        en_attente: {
            label: 'Commande en attente',
            sub: 'Le vendeur va bientôt accepter votre commande.',
            icon: 'fa-hourglass-half'
        },
        accepte: {
            label: 'Commande acceptée',
            sub: 'Le vendeur prépare votre colis.',
            icon: 'fa-check'
        },
        en_cours_expedition: {
            label: 'Votre colis est en route',
            sub: 'Le livreur se dirige vers vous.',
            icon: 'fa-truck-fast'
        },
        colis_arrive: {
            label: 'Votre colis est arrivé !',
            sub: 'Le livreur est devant chez vous. Préparez votre paiement.',
            icon: 'fa-bell'
        },
        colis_livre_recupere: {
            label: 'Commande livrée ✅',
            sub: 'Merci pour votre achat. Le livreur a bien été payé.',
            icon: 'fa-check-circle'
        },
        refuse: {
            label: 'Commande refusée',
            sub: 'Le vendeur a refusé cette commande.',
            icon: 'fa-times-circle'
        }
    };

    // Étapes de la timeline (ordre chronologique)
    const TIMELINE = [
        {
            key: 'creee',
            statut: 'en_attente',
            title: 'Commande créée',
            icon: 'fa-check',
            dateField: 'created_at',
            desc: null
        },
        {
            key: 'accepte',
            statut: 'accepte',
            title: 'Acceptée par le vendeur',
            icon: 'fa-check',
            dateField: 'date_acceptation',
            desc: null
        },
        {
            key: 'expedition',
            statut: 'en_cours_expedition',
            title: 'Colis en route',
            icon: 'fa-check',
            dateField: 'date_expedition',
            desc: null
        },
        {
            key: 'arrive',
            statut: 'colis_arrive',
            title: 'Colis arrivé',
            icon: 'fa-bell',
            dateField: 'date_arrivee_livreur',
            desc: 'Le livreur attend votre paiement.'
        },
        {
            key: 'livre',
            statut: 'colis_livre_recupere',
            title: 'Colis livré et payé',
            icon: 'fa-check',
            dateField: 'date_livraison',
            desc: null
        }
    ];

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
        if (!dateStr) return null;
        const d = new Date(dateStr);
        const dd = String(d.getDate()).padStart(2, '0');
        const mm = String(d.getMonth() + 1).padStart(2, '0');
        const hh = String(d.getHours()).padStart(2, '0');
        const mn = String(d.getMinutes()).padStart(2, '0');
        return `${dd}/${mm} à ${hh}:${mn}`;
    }

    function getCommandeIdFromUrl() {
        const params = new URLSearchParams(window.location.search);
        const id = parseInt(params.get('id'));
        return isNaN(id) ? null : id;
    }

    function goBack() {
        if (document.referrer && document.referrer.includes(window.location.host)) {
            history.back();
        } else {
            window.location.href = '/commandes.html';
        }
    }

    // ═══════════════════════════════════════════════════════════
    // CHARGEMENT
    // ═══════════════════════════════════════════════════════════
    async function loadCommande() {
        const id = getCommandeIdFromUrl();

        if (!id) {
            showError('Commande introuvable');
            return;
        }

        try {
            const res = await fetch(`${VL.config.apiBase}/api/client/commande/mode1/client/${id}`, {
                credentials: 'include'
            });

            if (res.status === 401) {
                window.location.href = '/login';
                return;
            }

            const data = await res.json();
            if (!data.success) throw new Error(data.error || 'Erreur');

            COMMANDE = data.commande;
            PRODUITS = data.produits || [];

            renderPage();

        } catch (err) {
            console.error('❌ Erreur loadCommande:', err);
            showError('Impossible de charger cette commande');
        }
    }

    // ═══════════════════════════════════════════════════════════
    // RENDER PAGE
    // ═══════════════════════════════════════════════════════════
    function renderPage() {
        const content = document.getElementById('dcContent');

        content.innerHTML = `
            ${renderHero()}
            ${renderTimeline()}
            ${renderLivreur()}
            ${renderProduits()}
            ${renderAdresse()}
            ${renderCode()}
            ${renderAction()}
        `;

        // Cacher skeleton
        const skel = document.getElementById('dcSkeleton');
        if (skel) {
            skel.style.transition = 'opacity 0.3s';
            skel.style.opacity = '0';
            setTimeout(() => skel.remove(), 300);
        }

        content.style.display = 'block';
    }

    // ═══════════════════════════════════════════════════════════
    // HERO STATUT
    // ═══════════════════════════════════════════════════════════
    function renderHero() {
        const info = STATUTS[COMMANDE.statut] || {
            label: COMMANDE.statut,
            sub: '',
            icon: 'fa-circle'
        };

        return `
            <div class="dc-status-hero">
                <div class="dc-status-icon ${COMMANDE.statut}">
                    <i class="fas ${info.icon}"></i>
                </div>
                <div class="dc-status-label">${escapeHtml(info.label)}</div>
                <div class="dc-status-sub">${escapeHtml(info.sub)}</div>
                <div class="dc-ref">
                    Référence : ${escapeHtml(COMMANDE.reference)}
                </div>
            </div>
        `;
    }

    // ═══════════════════════════════════════════════════════════
    // TIMELINE DYNAMIQUE
    // ═══════════════════════════════════════════════════════════
    function renderTimeline() {
        // Statut refusé → timeline spéciale
        if (COMMANDE.statut === 'refuse') {
            return `
                <div class="dc-card">
                    <div class="dc-card-title">
                        <i class="fas fa-stream"></i>
                        Suivi de la commande
                    </div>
                    <div class="dc-timeline">
                        <div class="dc-step done">
                            <div class="dc-step-dot"><i class="fas fa-check"></i></div>
                            <div class="dc-step-content">
                                <div class="dc-step-title">Commande créée</div>
                                <div class="dc-step-date">
                                    <i class="fas fa-clock"></i> ${formatDateTime(COMMANDE.created_at) || '—'}
                                </div>
                            </div>
                        </div>
                        <div class="dc-step refuse">
                            <div class="dc-step-dot"><i class="fas fa-times"></i></div>
                            <div class="dc-step-content">
                                <div class="dc-step-title">Commande refusée</div>
                                <div class="dc-step-date">
                                    <i class="fas fa-clock"></i> ${formatDateTime(COMMANDE.updated_at) || '—'}
                                </div>
                                ${COMMANDE.raison_refus ? `
                                    <div class="dc-step-desc">
                                        Motif : ${escapeHtml(COMMANDE.raison_refus)}
                                    </div>
                                ` : ''}
                            </div>
                        </div>
                    </div>
                </div>
            `;
        }

        // Déterminer l'index du statut actuel dans la timeline
        const indexActuel = TIMELINE.findIndex(t => t.statut === COMMANDE.statut);
        const statutIndex = indexActuel >= 0 ? indexActuel : 0;

        // ⭐ Statut final atteint → toutes les étapes en "done" + vertes
        const estStatutFinal = COMMANDE.statut === 'colis_livre_recupere';

        // Rendre chaque étape
        const steps = TIMELINE.map((step, i) => {
            let state = 'future';

            if (estStatutFinal) {
                state = 'done';                // ⭐ Toutes cochées (vertes)
            } else if (i < statutIndex) {
                state = 'done';
            } else if (i === statutIndex) {
                state = 'current';
            }

            // Date
           let dateVal = COMMANDE[step.dateField];

// ⭐ Fallback pour la dernière étape : utiliser date_paiement si date_livraison absente
if (!dateVal && step.key === 'livre') {
    dateVal = COMMANDE.date_paiement || COMMANDE.updated_at;
}

const dateStr = dateVal ? formatDateTime(dateVal) : null;

            // Description dynamique
            let desc = step.desc;
            if (step.key === 'expedition' && COMMANDE.livreur_nom) {
                desc = `Livreur : ${COMMANDE.livreur_prenom || ''} ${COMMANDE.livreur_nom}`.trim();
            }

            return `
                <div class="dc-step ${state}">
                    <div class="dc-step-dot">
                        <i class="fas ${state === 'done' ? 'fa-check' : step.icon}"></i>
                    </div>
                    <div class="dc-step-content">
                        <div class="dc-step-title">${escapeHtml(step.title)}</div>
                        <div class="dc-step-date">
                            ${dateStr
                                ? `<i class="fas fa-clock"></i> ${dateStr}`
                                : (state === 'current' ? '<i class="fas fa-spinner fa-spin"></i> En cours...' : 'En attente')
                            }
                        </div>
                        ${desc && state !== 'future' ? `
                            <div class="dc-step-desc">${escapeHtml(desc)}</div>
                        ` : ''}
                    </div>
                </div>
            `;
        }).join('');

        return `
            <div class="dc-card">
                <div class="dc-card-title">
                    <i class="fas fa-stream"></i>
                    Suivi de la commande
                </div>
                <div class="dc-timeline ${estStatutFinal ? 'timeline-done' : ''}">
                    ${steps}
                </div>
            </div>
        `;
    }

    // ═══════════════════════════════════════════════════════════
    // PRODUITS + TOTAUX
    // ═══════════════════════════════════════════════════════════
    function renderProduits() {
        if (!PRODUITS || PRODUITS.length === 0) {
            return `
                <div class="dc-card">
                    <div class="dc-card-title">
                        <i class="fas fa-shopping-bag"></i>
                        Articles commandés
                    </div>
                    <div class="dc-waiting">
                        <i class="fas fa-info-circle"></i> Aucun produit
                    </div>
                </div>
            `;
        }

        // ⭐ Label du total : "à payer" ou "payé"
        const totalLabel = COMMANDE.statut === 'colis_livre_recupere'
            ? 'Total payé'
            : 'Total à payer';

        const produitsHtml = PRODUITS.map(p => {
            const variants = [];
            if (p.taille) variants.push(`Taille : ${escapeHtml(p.taille)}`);
            if (p.couleur) variants.push(`Couleur : ${escapeHtml(p.couleur)}`);

            return `
                <div class="dc-product">
                    <div class="dc-product-img">
                        ${p.image_produit
                            ? `<img src="${escapeHtml(p.image_produit)}" alt="">`
                            : '<i class="fas fa-image"></i>'}
                    </div>
                    <div class="dc-product-info">
                        <div class="dc-product-name">${escapeHtml(p.nom_produit)}</div>
                        ${variants.length > 0 ? `
                            <div class="dc-product-variants">
                                ${variants.map(v => `<span>${v}</span>`).join('')}
                            </div>
                        ` : ''}
                        <div class="dc-product-price">${formatFCFA(p.prix_unitaire)} F</div>
                    </div>
                    <div class="dc-product-qty">× ${p.quantite}</div>
                </div>
            `;
        }).join('');

        return `
            <div class="dc-card">
                <div class="dc-card-title">
                    <i class="fas fa-shopping-bag"></i>
                    Articles commandés
                </div>

                ${produitsHtml}

                <div class="dc-totals">
                    <div class="dc-total-row">
                        <span class="lbl">Sous-total produits</span>
                        <span class="val">${formatFCFA(COMMANDE.montant_produits)} F</span>
                    </div>
                    <div class="dc-total-row">
                        <span class="lbl">Frais de livraison</span>
                        <span class="val">
                            ${COMMANDE.montant_livraison > 0
                                ? formatFCFA(COMMANDE.montant_livraison) + ' F'
                                : 'Gratuit'
                            }
                        </span>
                    </div>
                    <div class="dc-total-row main">
                        <span class="lbl">${totalLabel}</span>
                        <span class="val">${formatFCFA(COMMANDE.montant_total)} F</span>
                    </div>
                </div>
            </div>
        `;
    }

    // ═══════════════════════════════════════════════════════════
    // ADRESSE
    // ═══════════════════════════════════════════════════════════
    function renderAdresse() {
        if (!COMMANDE.adresse_livraison) return '';

        return `
            <div class="dc-card">
                <div class="dc-card-title">
                    <i class="fas fa-map-marker-alt"></i>
                    Adresse de livraison
                </div>

                <div class="dc-address">
                    <div class="dc-address-icon"><i class="fas fa-home"></i></div>
                    <div class="dc-address-info">
                        <div class="dc-address-name">${escapeHtml(COMMANDE.nom_client || 'Client')}</div>
                        <div class="dc-address-line">
                            ${escapeHtml(COMMANDE.adresse_livraison)}<br>
                            ${escapeHtml(COMMANDE.quartier_livraison || '')}${COMMANDE.quartier_livraison && COMMANDE.commune_livraison ? ' · ' : ''}${escapeHtml(COMMANDE.commune_livraison || '')}
                            ${COMMANDE.ville_livraison ? `<br>${escapeHtml(COMMANDE.ville_livraison)}` : ''}
                        </div>
                        ${COMMANDE.telephone_client ? `
                            <div class="dc-address-phone">${escapeHtml(COMMANDE.telephone_client)}</div>
                        ` : ''}
                    </div>
                </div>
            </div>
        `;
    }

    // ═══════════════════════════════════════════════════════════
    // CODE CLIENT (affiché après paiement)
    // ═══════════════════════════════════════════════════════════
    function renderCode() {
        // Afficher uniquement si statut = colis_livre_recupere ET code présent
        if (COMMANDE.statut !== 'colis_livre_recupere') return '';
        if (!COMMANDE.code_client) return '';

        // ⭐ Si livraison déjà confirmée par le livreur → cacher le code (plus utile)
        if (COMMANDE.livreur_confirme_le) return '';

        return `
            <div class="dc-card">
                <div class="dc-card-title">
                    <i class="fas fa-key"></i>
                    Votre code de commande
                </div>
                <div class="dc-code-box">
                    <div class="dc-code-label">🔐 Code à présenter au livreur</div>
                    <div class="dc-code-value">${escapeHtml(COMMANDE.code_client)}</div>
                    <div class="dc-code-hint">
                        Ce code vous sera demandé par le livreur pour confirmer la réception.
                    </div>
                </div>
            </div>
        `;
    }

    // ═══════════════════════════════════════════════════════════
    // ACTION (bouton Payer / message attente / refus)
    // ═══════════════════════════════════════════════════════════
    function renderAction() {
        // Refus
        if (COMMANDE.statut === 'refuse') {
            return `
                <div class="dc-card">
                    <div class="dc-refuse-box">
                        <i class="fas fa-times-circle"></i>
                        <div class="dc-refuse-title">Commande refusée</div>
                        ${COMMANDE.raison_refus ? `
                            <div class="dc-refuse-motif">
                                <strong>Motif :</strong><br>
                                ${escapeHtml(COMMANDE.raison_refus)}
                            </div>
                        ` : ''}
                    </div>
                </div>
            `;
        }

        // ⭐ Bouton PAYER — uniquement quand colis_arrive
        if (COMMANDE.statut === 'colis_arrive') {
            return `
                <button class="dc-action-btn" onclick="goToVirtPay()">
                    <i class="fas fa-credit-card"></i>
                    Payer maintenant — ${formatFCFA(COMMANDE.montant_total)} F
                </button>
            `;
        }

        // Livré → message de confirmation
        if (COMMANDE.statut === 'colis_livre_recupere') {
            return `
                <div class="dc-waiting" style="background:#e6f7ee; color:#0e7a49; border-color:#bfebd3;">
                    <i class="fas fa-check-circle" style="color:#22c55e;"></i>
                    Commande terminée — Merci pour votre achat !
                </div>
            `;
        }

        // Autres statuts → message attente
        const messages = {
            en_attente: 'En attente d\'acceptation par le vendeur',
            accepte: 'Le vendeur prépare votre colis',
            en_cours_expedition: 'Le livreur est en route vers vous'
        };

        return `
            <div class="dc-waiting">
                <i class="fas fa-hourglass-half"></i>
                ${messages[COMMANDE.statut] || 'En cours...'}
            </div>
        `;
    }

    // ═══════════════════════════════════════════════════════════
    // REDIRECTION VIRTPAY
    // ═══════════════════════════════════════════════════════════
    window.goToVirtPay = function () {
        if (!COMMANDE) return;
        window.location.href = `/virtpay.html?commande=${COMMANDE.id}`;
    };


        // ═══════════════════════════════════════════════════════════
    // CARTE LIVREUR (Style 4 — grille infos)
    // ═══════════════════════════════════════════════════════════
    function renderLivreur() {
        // Afficher uniquement si un livreur est assigné
        if (!COMMANDE.livreur_id || !COMMANDE.livreur_nom) return '';

        const fullName = `${COMMANDE.livreur_prenom || ''} ${COMMANDE.livreur_nom || ''}`.trim();
        const initiale = (COMMANDE.livreur_prenom || COMMANDE.livreur_nom || '?')
            .trim().charAt(0).toUpperCase();

        const telClean = normaliserPhone(COMMANDE.livreur_telephone);

        // Ne pas afficher sur les statuts terminés
        const statutActif = ['en_cours_expedition', 'colis_arrive'].includes(COMMANDE.statut);
        if (!statutActif) return '';

        return `
            <div class="dc-card">
                <div class="dc-card-title">
                    <i class="fas fa-motorcycle"></i>
                    Votre livreur
                </div>

                <div class="dc-livreur-head">
                    <div class="dc-livreur-avatar">${escapeHtml(initiale)}</div>
                    <div>
                        <div class="dc-livreur-name">${escapeHtml(fullName)}</div>
                        <div class="dc-livreur-sub">Livreur VirtDeli</div>
                    </div>
                </div>

                <div class="dc-livreur-grid">
                    <div class="dc-livreur-tile">
                        <div class="dc-livreur-tile-label">
                            <i class="fas fa-phone"></i> Téléphone
                        </div>
                        <div class="dc-livreur-tile-value">
                            ${escapeHtml(formatPhoneShort(COMMANDE.livreur_telephone))}
                        </div>
                    </div>
                    <div class="dc-livreur-tile">
                        <div class="dc-livreur-tile-label">
                            <i class="fas fa-id-card"></i> Plaque
                        </div>
                        <div class="dc-livreur-tile-value">
                            ${escapeHtml(COMMANDE.livreur_plaque || '—')}
                        </div>
                    </div>
                </div>

                ${telClean ? `
                    <a href="tel:${telClean}" class="dc-livreur-btn">
                        <i class="fas fa-phone"></i> Appeler le livreur
                    </a>
                ` : ''}
            </div>
        `;
    }

        // ═══════════════════════════════════════════════════════════
    // HELPERS LIVREUR
    // ═══════════════════════════════════════════════════════════
    function normaliserPhone(tel) {
        if (!tel) return '';
        const clean = String(tel).replace(/\D/g, '');
        const num10 = clean.startsWith('225') ? clean.slice(3) : clean;
        return num10.length === 10 ? `+225${num10}` : '';
    }

    function formatPhoneShort(tel) {
        if (!tel) return '—';
        const clean = String(tel).replace(/\D/g, '');
        const num10 = clean.startsWith('225') ? clean.slice(3) : clean;
        if (num10.length !== 10) return tel;
        return `+225 ${num10.slice(0,2)} ${num10.slice(2,4)} ${num10.slice(4,6)} ${num10.slice(6,8)} ${num10.slice(8,10)}`;
    }
    // ═══════════════════════════════════════════════════════════
    // ERREUR
    // ═══════════════════════════════════════════════════════════
    function showError(msg) {
        const content = document.getElementById('dcContent');
        const skel = document.getElementById('dcSkeleton');
        if (skel) skel.style.display = 'none';

        content.innerHTML = `
            <div class="dc-card" style="text-align:center; padding: 40px 20px;">
                <div style="font-size: 42px; color: #dc3545; margin-bottom: 14px;">
                    <i class="fas fa-exclamation-circle"></i>
                </div>
                <div style="font-size: 16px; font-weight: 800; color: #0F1B4D; margin-bottom: 8px;">
                    ${escapeHtml(msg)}
                </div>
                <button class="dc-action-btn" style="margin-top:20px;" onclick="window.location.href='/commandes.html'">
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
    });

    window.goBack = goBack;

})();
