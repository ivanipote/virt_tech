// ================================================================
// FICHIER : VirtMarket/js/boutique.js
// DESCRIPTION : Page boutique — infos vendeur + catalogue
//
// L'identifiant vient de l'URL : /boutique/DM-1360
//   → routé par server.js vers boutique.html
//   → le JS lit le dernier segment du chemin
//
// API : GET /api/client/market/boutique/:idSimple
// VERSION : 1.0
// ================================================================

(function () {
    'use strict';

    let BOUTIQUE = null;
    let PRODUITS = [];

    const $ = id => document.getElementById(id);

    // ═══════════════════════════════════════════════════════════
    // OUTILS
    // ═══════════════════════════════════════════════════════════
    function escapeHtml(s) {
        if (s === null || s === undefined) return '';
        return String(s)
            .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;').replace(/'/g, '&#039;');
    }

    const fcfa = n => Number(n || 0).toLocaleString('fr-FR');

    /**
     * Récupère l'identifiant de la boutique depuis l'URL.
     * Supporte :  /boutique/DM-1360   et   ?id=DM-1360
     */
    function getIdSimple() {
        // 1. Paramètre d'URL (prioritaire)
        const params = new URLSearchParams(window.location.search);
        const q = params.get('id');
        if (q) return q.trim();

        // 2. Dernier segment du chemin
        const segments = window.location.pathname.split('/').filter(Boolean);
        const dernier = segments[segments.length - 1];

        // Si c'est "boutique.html" ou "boutique", il n'y a pas d'id
        if (!dernier || dernier === 'boutique' || dernier === 'boutique.html') {
            return null;
        }

        return decodeURIComponent(dernier).trim();
    }

    window.retour = function () {
        if (document.referrer && document.referrer.includes(window.location.host)) {
            history.back();
        } else {
            window.location.href = '/market';
        }
    };

    // ═══════════════════════════════════════════════════════════
    // NUMÉRO WHATSAPP
    // On utilise le numéro PRINCIPAL du vendeur (telephone_principal)
    // ═══════════════════════════════════════════════════════════
    function lienWhatsApp(numero, nomBoutique) {
        const propre = String(numero || '').replace(/[^0-9]/g, '');
        if (!propre) return null;

        const message = encodeURIComponent(
            `Bonjour ${nomBoutique || ''} ! Je vous contacte depuis VirtMark.`
        );
        return `https://wa.me/${propre}?text=${message}`;
    }

    // ═══════════════════════════════════════════════════════════
    // CHARGEMENT
    // ═══════════════════════════════════════════════════════════
    async function charger() {
        const idSimple = getIdSimple();

        if (!idSimple) {
            afficherErreur('Boutique introuvable', 'Aucun identifiant de boutique dans l\'adresse.');
            return;
        }

        try {
            const res = await fetch(
                `${VL.config.apiBase}/api/client/market/boutique/${encodeURIComponent(idSimple)}`,
                { credentials: 'include' }
            );

            const data = await res.json();

            if (!res.ok || !data.success) {
                afficherErreur(
                    'Boutique introuvable',
                    data.error || 'Cette boutique n\'existe pas ou n\'est plus disponible.'
                );
                return;
            }

            BOUTIQUE = data.boutique;
            PRODUITS = data.produits || [];

            // Titre de l'onglet
            document.title = `${BOUTIQUE.nom_boutique || 'Boutique'} — VirtMark`;

            rendre();

        } catch (err) {
            console.error('❌ Erreur charger boutique:', err);
            afficherErreur('Erreur de chargement', 'Vérifiez votre connexion et réessayez.');
        }
    }

    // ═══════════════════════════════════════════════════════════
    // RENDU
    // ═══════════════════════════════════════════════════════════
    function rendre() {
        const b = BOUTIQUE;
        const wa = lienWhatsApp(b.telephone, b.nom_boutique);

        const cartes = PRODUITS.map(p => {
            const enPromo = p.prix_promo && p.prix_promo < p.prix;
            const rupture = (p.stock || 0) <= 0;
            const remise = p.remise || 0;

            return `
                <div class="bq-card" onclick="ouvrirProduit(${p.id})">
                    <div class="bq-card-img">
                        ${p.image_principale
                            ? `<img src="${escapeHtml(p.image_principale)}" alt="${escapeHtml(p.nom)}" loading="lazy">`
                            : '<i class="fas fa-image"></i>'}
                        ${enPromo && remise > 0 ? `<span class="bq-badge-promo">-${remise}%</span>` : ''}
                        ${rupture ? `<div class="bq-badge-rupture">Rupture</div>` : ''}
                    </div>
                    <div class="bq-card-info">
                        <div class="bq-card-nom">${escapeHtml(p.nom)}</div>
                        ${p.categorie ? `<div class="bq-card-cat">${escapeHtml(p.categorie)}</div>` : ''}
                        <div class="bq-card-prix-row">
                            ${enPromo
                                ? `<span class="bq-card-prix promo">${fcfa(p.prix_promo)} F</span>
                                   <span class="bq-card-prix-old">${fcfa(p.prix)} F</span>`
                                : `<span class="bq-card-prix">${fcfa(p.prix)} F</span>`}
                        </div>
                    </div>
                </div>
            `;
        }).join('');

        $('contenu').innerHTML = `
            <div class="bq-wrap">

                <!-- ═══ CARTE STORE ═══ -->
                <div class="bq-store">

                    <div class="bq-store-top">
                        <div class="bq-store-logo">
                            ${b.photo_boutique_url
                                ? `<img src="${escapeHtml(b.photo_boutique_url)}" alt="">`
                                : '<i class="fas fa-store"></i>'}
                        </div>
                        <div class="bq-store-infos">
                            <div class="bq-store-nom">${escapeHtml(b.nom_boutique || 'Boutique')}</div>
                            <div class="bq-store-id">
                                <i class="fas fa-hashtag"></i> ${escapeHtml(b.id_simple || '—')}
                                ${b.commune ? ` · ${escapeHtml(b.commune)}` : ''}
                            </div>
                        </div>
                    </div>

                    <div class="bq-stats">
                        <div class="bq-stat">
                            <div class="bq-stat-ico"><i class="fas fa-store"></i></div>
                            <div>
                                <div class="bq-stat-lbl">Numéro vendeur</div>
                                <div class="bq-stat-val" style="font-size:14px;">${escapeHtml(b.id_simple || '—')}</div>
                            </div>
                        </div>
                        <div class="bq-stat">
                            <div class="bq-stat-ico"><i class="fas fa-box"></i></div>
                            <div>
                                <div class="bq-stat-lbl">Produits</div>
                                <div class="bq-stat-val">${b.nb_produits || 0}<small>article${(b.nb_produits || 0) > 1 ? 's' : ''}</small></div>
                            </div>
                        </div>
                    </div>

                    ${wa ? `
                        <a class="bq-whatsapp" href="${wa}" target="_blank" rel="noopener">
                            <i class="fab fa-whatsapp"></i>
                            <span>Contacter sur WhatsApp</span>
                            <span class="bq-whatsapp-tel">${escapeHtml(b.telephone)}</span>
                        </a>
                    ` : `
                        <div class="bq-whatsapp" style="background:rgba(255,255,255,.15);cursor:default;box-shadow:none;">
                            <i class="fas fa-phone-slash"></i>
                            <span>Contact indisponible</span>
                        </div>
                    `}

                </div>

                <!-- ═══ PRODUITS ═══ -->
                <div class="bq-section-head">
                    <div class="bq-section-titre">Ses produits</div>
                    <div class="bq-section-nb">${PRODUITS.length} article${PRODUITS.length > 1 ? 's' : ''}</div>
                </div>

                ${PRODUITS.length
                    ? `<div class="bq-grid">${cartes}</div>`
                    : `<div class="bq-vide">
                           <i class="fas fa-box-open"></i>
                           <div>Aucun produit disponible</div>
                           <span>Cette boutique n'a rien publié pour l'instant.</span>
                       </div>`}

            </div>
        `;
    }

    // ═══════════════════════════════════════════════════════════
    // ERREUR
    // ═══════════════════════════════════════════════════════════
    function afficherErreur(titre, texte) {
        $('contenu').innerHTML = `
            <div class="bq-erreur">
                <i class="fas fa-store-slash"></i>
                <div>${escapeHtml(titre)}</div>
                <span>${escapeHtml(texte)}</span>
                <button onclick="window.location.href='/market'">Retour à l'accueil</button>
            </div>
        `;
    }

    // ═══════════════════════════════════════════════════════════
    // NAVIGATION
    // ═══════════════════════════════════════════════════════════
    window.ouvrirProduit = function (id) {
        window.location.href = `/detail-produit.html?id=${id}`;
    };

    // ═══════════════════════════════════════════════════════════
    // INIT
    // ═══════════════════════════════════════════════════════════
    document.addEventListener('DOMContentLoaded', charger);

})();
