// ================================================================
// FICHIER : VirtMarket/js/annonce.js
// DESCRIPTION : Page annonce côté client
//
//   - HEADER fixe : bouton retour
//   - CADRE BLEU boutique FIXE (même carte que boutique.html)
//   - CONTENUS défilants, cliquables → boutique du vendeur
//
// API : GET /api/client/market/annonce/:id
// VERSION : 1.0
// ================================================================

(function () {
    'use strict';

    let ANNONCE = null;
    let BOUTIQUE = null;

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

    function fcfa(n) {
        return Number(n || 0).toLocaleString('fr-FR');
    }

    function formatDate(d) {
        if (!d) return '';
        try {
            return new Date(d).toLocaleDateString('fr-FR', {
                day: 'numeric', month: 'long', year: 'numeric'
            });
        } catch (e) { return ''; }
    }

    /**
     * Lien WhatsApp — même logique que boutique.js
     */
    function lienWhatsApp(numero, nomBoutique) {
        const propre = String(numero || '').replace(/[^0-9]/g, '');
        if (!propre) return null;

        const message = encodeURIComponent(
            `Bonjour ${nomBoutique || ''} ! Je vous contacte depuis VirtMark.`
        );
        return `https://wa.me/${propre}?text=${message}`;
    }

    function fondCouleur(c) {
        const fonds = {
            blue:   'linear-gradient(135deg,#156FE6,#0F1B4D)',
            green:  'linear-gradient(135deg,#22c55e,#15803d)',
            purple: 'linear-gradient(135deg,#8b5cf6,#6d28d9)',
            orange: 'linear-gradient(135deg,#f59e0b,#b45309)',
            red:    'linear-gradient(135deg,#dc3545,#991b1b)',
            dark:   'linear-gradient(135deg,#1e293b,#0f172a)'
        };
        return fonds[c] || fonds.blue;
    }

    window.retour = function () {
        if (document.referrer && document.referrer.includes(window.location.host)) {
            history.back();
        } else {
            window.location.href = '/market';
        }
    };

    // ═══════════════════════════════════════════════════════════
    // ID DE L'ANNONCE
    //   /annonce/12   ou   /annonce.html?id=12
    // ═══════════════════════════════════════════════════════════
    function getId() {
        const params = new URLSearchParams(window.location.search);
        const parQuery = parseInt(params.get('id'));
        if (!isNaN(parQuery) && parQuery > 0) return parQuery;

        const m = window.location.pathname.match(/\/annonce\/(\d+)/);
        if (m) return parseInt(m[1]);

        return null;
    }

    // ═══════════════════════════════════════════════════════════
    // CHARGEMENT
    // ═══════════════════════════════════════════════════════════
    async function charger() {
        const id = getId();

        if (!id) {
            afficherErreur('Annonce introuvable', 'Aucun identifiant dans l\'adresse.');
            return;
        }

        try {
            const res = await fetch(
                `${VL.config.apiBase}/api/client/market/annonce/${id}`,
                { credentials: 'include' }
            );

            const data = await res.json();

            if (!res.ok || !data.success) {
                afficherErreur(
                    'Annonce indisponible',
                    data?.error || 'Cette annonce n\'existe plus ou a été désactivée.'
                );
                return;
            }

            ANNONCE = data.annonce;
            BOUTIQUE = data.boutique;

            rendre();

            // Compter la vue (non bloquant)
            fetch(`${VL.config.apiBase}/api/client/market/annonce/${id}/vue`, {
                method: 'POST',
                credentials: 'include'
            }).catch(() => {});

        } catch (err) {
            console.error('❌ Erreur annonce:', err);
            afficherErreur('Erreur de connexion', 'Vérifiez votre réseau puis réessayez.');
        }
    }

    // ═══════════════════════════════════════════════════════════
    // RENDU
    // ═══════════════════════════════════════════════════════════
    function rendre() {
        rendreBoutique();
        rendreContenu();
    }

    /**
     * ⭐ CADRE BLEU — exactement la même carte que boutique.html
     */
    function rendreBoutique() {
        const zone = $('anBoutiqueFixe');

        if (!BOUTIQUE) {
            zone.style.display = 'none';
            return;
        }

        const b = BOUTIQUE;
        const wa = lienWhatsApp(b.telephone, b.nom_boutique);

        zone.innerHTML = `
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
        `;

        zone.style.display = 'block';
    }

    /**
     * Contenu défilant : titre + couverture + contenus + CTA
     */
    function rendreContenu() {
        const a = ANNONCE;
        const contenus = a.contenus || [];

        $('anScroll').innerHTML = `

            <!-- Titre de l'annonce -->
            <div class="an-titre-bloc">
                <div class="an-titre">${escapeHtml(a.titre)}</div>
                ${a.message ? `<div class="an-message">${escapeHtml(a.message)}</div>` : ''}
                <div class="an-meta">
                    <span><i class="far fa-calendar"></i> ${formatDate(a.created_at)}</span>
                    <span><i class="far fa-eye"></i> ${a.nb_vues || 0} vue${(a.nb_vues || 0) > 1 ? 's' : ''}</span>
                </div>
            </div>

            <!-- Couverture -->
            ${renderCouverture(a)}

            <!-- Contenus -->
            ${contenus.length
                ? `<div class="an-contenus">${contenus.map(c => renderBloc(c)).join('')}</div>`
                : `<div class="an-aucun">
                       <i class="fas fa-inbox"></i>
                       Le vendeur n'a pas encore ajouté de détail à cette annonce.
                   </div>`}

            <!-- Appel à l'action -->
            ${BOUTIQUE ? `
                <div class="an-cta">
                    <button class="an-cta-btn" onclick="ouvrirBoutique()">
                        <i class="fas fa-store"></i>
                        Voir la boutique ${escapeHtml(BOUTIQUE.nom_boutique || '')}
                    </button>
                </div>
            ` : ''}
        `;
    }

    /**
     * Couverture : image / vidéo / texte
     */
    function renderCouverture(a) {
        const type = a.type_banniere || 'texte';
        let media = '';

        if (type === 'image' && a.image_url) {
            media = `<img src="${escapeHtml(a.image_url)}" alt="${escapeHtml(a.titre)}">`;
        } else if (type === 'video' && a.video_url) {
            media = `<video src="${escapeHtml(a.video_url)}" muted autoplay loop playsinline></video>`;
        } else {
            media = `
                <div class="an-couverture-texte" style="background:${fondCouleur(a.couleur_fond)};">
                    ${a.motif ? `<div class="an-couv-motif">${escapeHtml(a.motif)}</div>` : ''}
                    <div class="an-couv-titre">${escapeHtml(a.info_titre || a.titre || '')}</div>
                    ${a.info_texte ? `<div class="an-couv-sub">${escapeHtml(a.info_texte)}</div>` : ''}
                </div>`;
        }

        const btnSon = type === 'video' && a.video_url
            ? `<button class="an-son" id="anSon" onclick="toggleSon(event)" title="Activer le son">
                   <i class="fas fa-volume-xmark"></i>
               </button>`
            : '';

        return `
            <div class="an-couverture">
                ${media}
                <span class="an-badge-new"><i class="fas fa-bolt"></i> NEW</span>
                ${btnSon}
            </div>`;
    }

    /**
     * ⭐ Un contenu — cliquable pour aller à la boutique
     */
    function renderBloc(c) {
        if (c.type === 'image') {
            return `
                <div class="an-bloc" onclick="ouvrirBoutique()">
                    <div class="an-bloc-media">
                        ${c.media_url
                            ? `<img src="${escapeHtml(c.media_url)}" alt="" loading="lazy">`
                            : '<i class="fas fa-image"></i>'}
                    </div>
                    ${c.legende ? `<div class="an-bloc-legende">${escapeHtml(c.legende)}</div>` : ''}
                </div>`;
        }

        if (c.type === 'video') {
            return `
                <div class="an-bloc" onclick="ouvrirBoutique()">
                    <div class="an-bloc-media">
                        ${c.media_url
                            ? `<video src="${escapeHtml(c.media_url)}" muted loop playsinline></video>`
                            : '<i class="fas fa-video"></i>'}
                    </div>
                    ${c.legende ? `<div class="an-bloc-legende">${escapeHtml(c.legende)}</div>` : ''}
                </div>`;
        }

        // Texte
        return `
            <div class="an-bloc" onclick="ouvrirBoutique()">
                ${c.titre ? `<div class="an-bloc-titre">${escapeHtml(c.titre)}</div>` : ''}
                <div class="an-bloc-corps">${escapeHtml(c.corps || '')}</div>
            </div>`;
    }

    // ═══════════════════════════════════════════════════════════
    // ACTIONS
    // ═══════════════════════════════════════════════════════════

    /**
     * ⭐ Clic sur un contenu → boutique du vendeur
     */
    window.ouvrirBoutique = function () {
        if (!BOUTIQUE) return;

        if (BOUTIQUE.id_simple) {
            window.location.href = `/boutique/${BOUTIQUE.id_simple}`;
        } else {
            window.location.href = `/boutique/${BOUTIQUE.id}`;
        }
    };

    /**
     * Son de la couverture vidéo (muet par défaut)
     */
    window.toggleSon = function (event) {
        event.stopPropagation();

        const video = document.querySelector('.an-couverture video');
        const btn = $('anSon');
        if (!video || !btn) return;

        if (video.muted) {
            video.muted = false;
            video.volume = 1;
            video.play().catch(() => {});
            btn.classList.add('son-actif');
            btn.innerHTML = '<i class="fas fa-volume-high"></i>';
            btn.title = 'Couper le son';
        } else {
            video.muted = true;
            btn.classList.remove('son-actif');
            btn.innerHTML = '<i class="fas fa-volume-xmark"></i>';
            btn.title = 'Activer le son';
        }
    };

    // ═══════════════════════════════════════════════════════════
    // ERREUR
    // ═══════════════════════════════════════════════════════════
    function afficherErreur(titre, txt) {
        $('anBoutiqueFixe').style.display = 'none';

        $('anScroll').innerHTML = `
            <div class="an-vide">
                <div class="an-vide-ico"><i class="fas fa-bullhorn"></i></div>
                <div class="an-vide-titre">${escapeHtml(titre)}</div>
                <div class="an-vide-txt">${escapeHtml(txt)}</div>
                <button class="an-vide-btn" onclick="window.location.href='/market'">
                    <i class="fas fa-store"></i> Retour à l'accueil
                </button>
            </div>`;
    }

    // ═══════════════════════════════════════════════════════════
    // INIT
    // ═══════════════════════════════════════════════════════════
    document.addEventListener('DOMContentLoaded', charger);

})();
