// ================================================================
// FICHIER : VirtMarket/js/market.js
// DESCRIPTION : Logique page Market (home client) + menu contextuel
// VERSION : 9.0 - Retrait Firebase push + ajout badges
// ================================================================

'use strict';

(function () {

    // ═══════════════════════════════════════════════════════════
    // ÉTAT GLOBAL
    // ═══════════════════════════════════════════════════════════
    let marketData = null;
    let currentBanner = 0;
    let autoScrollInterval = null;
    let userInteracting = false;

    // ⭐ Durée d'affichage d'une bannière image/texte : 10 s
    //    (les vidéos attendent leur fin de lecture)
    const DUREE_BANNIERE = 10000;
    let currentCategorie = 'tous';
    let favorisIds = new Set();
    let isClientConnecte = false;
    let panierCount = 0;
    let clientData = null;             // infos client (username, email, photo)

    const CATEGORIE_EMOJIS = {
        'Vêtements': '👕', 'Chaussures': '👟', 'Accessoires': '🕶️',
        'Cosmétiques': '💄', 'Alimentaire': '🍔', 'Électronique': '📱',
        'Autres': '📦'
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

    function getCategorieEmoji(cat) {
        return CATEGORIE_EMOJIS[cat] || '📦';
    }

    // ⭐ Helper générique pour les badges
    function setBadge(elementId, count) {
        const badge = document.getElementById(elementId);
        if (!badge) return;

        if (count > 0) {
            badge.textContent = count > 99 ? '99+' : count;
            badge.style.display = 'flex';
        } else {
            badge.style.display = 'none';
        }
    }

    function updatePanierBadge(count) {
        panierCount = count;
        setBadge('cartBadge', count);
    }


    // ═══════════════════════════════════════════════════════════
    // MENU CONTEXTUEL LOGO
    // ═══════════════════════════════════════════════════════════

    window.toggleUserMenu = function (event) {
        if (event) event.stopPropagation();

        // 🔒 Accès réservé aux clients connectés
        if (!isClientConnecte) {
            window.location.href = '/login';
            return;
        }

        const menu = document.getElementById('userMenu');
        const overlay = document.getElementById('userMenuOverlay');
        if (!menu || !overlay) return;

        const isActive = menu.classList.contains('active');

        if (isActive) {
            closeUserMenu();
        } else {
            // Remplir les infos client
            fillUserMenuInfo();

            menu.classList.add('active');
            overlay.classList.add('active');
            document.body.style.overflow = 'hidden';
        }
    };

    window.closeUserMenu = function () {
        const menu = document.getElementById('userMenu');
        const overlay = document.getElementById('userMenuOverlay');
        if (menu) menu.classList.remove('active');
        if (overlay) overlay.classList.remove('active');
        document.body.style.overflow = '';
    };

    function fillUserMenuInfo() {
        const usernameEl = document.getElementById('umUsername');
        const emailEl = document.getElementById('umEmail');
        const avatarEl = document.getElementById('umAvatar');

        if (!usernameEl || !emailEl || !avatarEl) return;

        // Récupérer depuis clientData (chargé via API) ou localStorage
        let user = clientData;

        if (!user) {
            try {
                const raw = localStorage.getItem('virtmark_client_user');
                if (raw) user = JSON.parse(raw);
            } catch (e) {}
        }

        if (user) {
            usernameEl.textContent = user.username || 'Utilisateur';
            emailEl.textContent = user.email || '—';

            if (user.photo_profil || user.google_photo_url) {
                avatarEl.innerHTML = `<img src="${escapeHtml(user.photo_profil || user.google_photo_url)}" alt="">`;
            } else {
                const initiale = (user.username || '?').charAt(0).toUpperCase();
                avatarEl.innerHTML = initiale;
            }
        } else {
            usernameEl.textContent = 'Non connecté';
            emailEl.textContent = 'Connectez-vous';
            avatarEl.innerHTML = '<i class="fas fa-user"></i>';
        }
    }


    // ═══════════════════════════════════════════════════════════
    // DÉCONNEXION
    // ═══════════════════════════════════════════════════════════

    window.logoutFromMenu = async function () {
        try {
            await fetch(`${VL.config.apiBase}/api/client/auth/logout`, {
                method: 'POST',
                credentials: 'include'
            });
        } catch (err) {
            console.warn('⚠️ Erreur logout serveur:', err);
        }

        // Nettoyer localStorage
        try {
            localStorage.removeItem('virtmark_client_user');
        } catch (e) {}

        setTimeout(() => {
            window.location.href = '/login';
        }, 300);
    };


    // ═══════════════════════════════════════════════════════════
    // OVERLAY LOGIN
    // ═══════════════════════════════════════════════════════════
    function openLoginOverlay() {
        let overlay = document.getElementById('loginOverlay');
        if (overlay) {
            overlay.classList.add('active');
            document.body.style.overflow = 'hidden';
            return;
        }

        overlay = document.createElement('div');
        overlay.id = 'loginOverlay';
        overlay.className = 'vl-login-overlay';
        overlay.innerHTML = `
            <div class="vl-login-modal" onclick="event.stopPropagation()">
                <div class="vl-login-icon"><i class="fas fa-lock"></i></div>
                <div class="vl-login-title">Connexion requise</div>
                <div class="vl-login-text">
                    Vous devez être connecté pour utiliser le panier et enregistrer vos favoris.
                </div>
                <div class="vl-login-actions">
                    <button class="vl-login-btn secondary" onclick="closeLoginOverlay()">Annuler</button>
                    <button class="vl-login-btn primary" onclick="goToLogin()">
                        <i class="fas fa-sign-in-alt"></i> Se connecter
                    </button>
                </div>
            </div>
        `;
        overlay.addEventListener('click', closeLoginOverlay);
        document.body.appendChild(overlay);

        setTimeout(() => overlay.classList.add('active'), 10);
        document.body.style.overflow = 'hidden';
    }

    function closeLoginOverlay() {
        const overlay = document.getElementById('loginOverlay');
        if (overlay) {
            overlay.classList.remove('active');
            document.body.style.overflow = '';
        }
    }

    function goToLogin() {
        window.location.href = '/login';
    }


    // ═══════════════════════════════════════════════════════════
    // CHARGEMENT HOME
    // ═══════════════════════════════════════════════════════════
    async function loadMarketData() {
        try {
            const res = await fetch(`${VL.config.apiBase}/api/client/market/home`);
            const data = await res.json();

            if (!data.success) throw new Error(data.error || 'Erreur chargement');

            marketData = data.data;

            renderBannieres(marketData.bannieres);
            renderAnnonceSpeciale(marketData.annonce_speciale);

            // Doigt animé (si pas déjà cliqué une fois)
            initDoigtAnime();

            // ⭐ Les 4 sections TOP (20 produits chacune)
            chargerSectionsTop();

            // ⭐ Bannière « Voir plus » + flux infini
            const voirPlus = document.getElementById('voirPlusBanner');
            if (voirPlus) voirPlus.style.display = 'block';
            demarrerFlux();

            // Charger les infos client + compteurs
            await loadClientInfo();

            // ─── Badges : ne charger que si connecté ───
            if (isClientConnecte) {
                await Promise.all([
                    loadFavorisIds(),
                    loadPanierCount(),
                    loadNotifCount(),
                    loadFavCount(),
                    loadOrderCount()
                ]);
            } else {
                // Client non connecté → cacher tous les badges
                setBadge('notifBadge', 0);
                setBadge('favBadge', 0);
                setBadge('orderBadge', 0);
                setBadge('cartBadge', 0);
            }

            renderCategories(marketData.categories);

        } catch (err) {
            console.error('❌ Erreur loadMarketData:', err);
            showErrorState();
        }
    }

    // Charge les infos du client (username, email, etc.)
    async function loadClientInfo() {
        try {
            const res = await fetch(`${VL.config.apiBase}/api/client/auth/verify`, {
                credentials: 'include'
            });

            if (res.status === 401) {
                isClientConnecte = false;
                clientData = null;
                return;
            }

            const data = await res.json();
            if (data.success && data.client) {
                clientData = data.client;
                isClientConnecte = true;
                VL.session.save(data.client);
            }
        } catch (err) {
            console.warn('⚠️ Erreur loadClientInfo:', err);
            isClientConnecte = false;
            clientData = null;
        }
    }

    async function loadCategorie(categorie) {
        try {
            const res = await fetch(`${VL.config.apiBase}/api/client/market/categorie/${encodeURIComponent(categorie)}`);
            const data = await res.json();
            if (!data.success) throw new Error(data.error);
            return data.produits || [];
        } catch (err) {
            console.error('❌ Erreur loadCategorie:', err);
            return [];
        }
    }

    async function loadFavorisIds() {
        try {
            const res = await fetch(`${VL.config.apiBase}/api/client/market/favoris/ids`, {
                credentials: 'include'
            });

            if (res.status === 401) {
                isClientConnecte = false;
                favorisIds = new Set();
                return;
            }

            const data = await res.json();
            if (data.success) {
                isClientConnecte = true;
                favorisIds = new Set(data.ids || []);
            }
        } catch (err) {
            isClientConnecte = false;
            favorisIds = new Set();
        }
    }

    async function loadPanierCount() {
        try {
            const res = await fetch(`${VL.config.apiBase}/api/client/panier/count`, {
                credentials: 'include'
            });

            if (res.status === 401) {
                updatePanierBadge(0);
                return;
            }

            const data = await res.json();
            if (data.success) updatePanierBadge(data.count || 0);
        } catch (err) {
            console.warn('⚠️ Erreur loadPanierCount:', err);
        }
    }

    // ⭐ Charge le nombre de notifications non lues
    async function loadNotifCount() {
        try {
            const res = await fetch(`${VL.config.apiBase}/api/client/notifications/count`, {
                credentials: 'include'
            });

            if (res.status === 401) {
                setBadge('notifBadge', 0);
                return;
            }

            const data = await res.json();
            if (data.success) setBadge('notifBadge', data.non_lues || 0);
        } catch (err) {
            console.warn('⚠️ Erreur loadNotifCount:', err);
        }
    }

    // ⭐ Charge le nombre de favoris
    async function loadFavCount() {
        try {
            const res = await fetch(`${VL.config.apiBase}/api/client/market/favoris/ids`, {
                credentials: 'include'
            });

            if (res.status === 401) {
                setBadge('favBadge', 0);
                return;
            }

            const data = await res.json();
            if (data.success) {
                const count = (data.ids || []).length;
                setBadge('favBadge', count);
            }
        } catch (err) {
            console.warn('⚠️ Erreur loadFavCount:', err);
        }
    }

    // ⭐ Charge le nombre de commandes en cours
    async function loadOrderCount() {
        try {
            const res = await fetch(`${VL.config.apiBase}/api/client/commande/mode1/client/mes-commandes?limit=100`, {
                credentials: 'include'
            });

            if (res.status === 401) {
                setBadge('orderBadge', 0);
                return;
            }

            const data = await res.json();
            if (data.success) {
                // Compter les commandes "en cours" (pas livrées/refusées)
                const enCours = ['en_attente', 'accepte', 'en_cours_expedition', 'colis_arrive'];
                const count = (data.commandes || []).filter(c => enCours.includes(c.statut)).length;
                setBadge('orderBadge', count);
            }
        } catch (err) {
            console.warn('⚠️ Erreur loadOrderCount:', err);
        }
    }

    async function loadFavorisProduits() {
        try {
            const res = await fetch(`${VL.config.apiBase}/api/client/market/favoris`, {
                credentials: 'include'
            });
            const data = await res.json();
            if (!data.success) throw new Error(data.error);
            return data.produits || [];
        } catch (err) {
            console.error('❌ Erreur loadFavorisProduits:', err);
            return [];
        }
    }


    // ═══════════════════════════════════════════════════════════
    // RENDER : BANNIÈRES
    // ═══════════════════════════════════════════════════════════
    function renderBannieres(bannieres) {
        const carousel = document.getElementById('bannerCarousel');
        const indicator = document.getElementById('bannerIndicator');

        if (!carousel) return;

        if (!bannieres || bannieres.length === 0) {
            carousel.innerHTML = '';
            indicator.innerHTML = '';
            document.getElementById('bannerSection').style.display = 'none';
            return;
        }

        carousel.innerHTML = bannieres.map(b => renderBannerCard(b)).join('');

        indicator.innerHTML = bannieres.map((_, i) =>
            `<div class="banner-dot ${i === 0 ? 'active' : ''}" onclick="window.scrollToBanner(${i})"></div>`
        ).join('');

        initBannerCarousel();
    }

    function renderBannerCard(b) {
        const type = b.type_banniere || 'texte';

        // ⭐ Badge NEW : haut gauche, jaune, pulse en permanence
        const badges = `<div class="banner-badges">
            <span class="banner-badge-new"><i class="fas fa-bolt"></i> NEW</span>
        </div>`;

        // ⭐ Bouton son (uniquement pour les vidéos)
        const btnSon = type === 'video' && b.video_url
            ? `<button class="banner-son" onclick="toggleSonBanniere(event, this)" title="Activer le son">
                   <i class="fas fa-volume-xmark"></i>
               </button>`
            : '';

        if (type === 'image' && b.image_url) {
            return `<div class="banner-card type-image" onclick="clicAnnonce(${b.id})">
                <img src="${escapeHtml(b.image_url)}" alt="${escapeHtml(b.texte || '')}">
                ${badges}
            </div>`;
        }

        if (type === 'video' && b.video_url) {
            return `<div class="banner-card type-video" onclick="clicAnnonce(${b.id})">
                <video src="${escapeHtml(b.video_url)}" muted autoplay loop playsinline
                       onloadeddata="desactiverAutresSons(this)"
                       onended="banniereVideoFinie()"></video>
                ${badges}
                ${btnSon}
            </div>`;
        }

        const couleur = b.couleur_fond || 'blue';
        const couleurClass = ['blue', 'orange', 'green'].includes(couleur) ? couleur : 'blue';

        return `<div class="banner-card type-texte ${couleurClass}" onclick="clicAnnonce(${b.id})">
            ${badges}
            ${b.motif ? `<span class="banner-badge">${escapeHtml(b.motif)}</span>` : ''}
            <div class="banner-title">${escapeHtml(b.info_titre || b.texte || '')}</div>
            ${b.info_texte ? `<div class="banner-sub">${escapeHtml(b.info_texte)}</div>` : ''}
            ${b.encouragement ? `<div class="banner-encouragement"><i class="fas fa-bolt"></i> ${escapeHtml(b.encouragement)}</div>` : ''}
            <i class="fas fa-shopping-bag banner-icon-bg"></i>
        </div>`;
    }

    // ═══════════════════════════════════════════════════════════
    // ⭐ SON DES VIDÉOS — muet par défaut
    //
    //   Les navigateurs bloquent l'autoplay avec son. Le client
    //   active donc le son lui-même, et UNE SEULE vidéo à la fois
    //   peut être audible.
    // ═══════════════════════════════════════════════════════════
    window.toggleSonBanniere = function (event, btn) {
        event.stopPropagation();   // ne pas ouvrir l'annonce

        const card = btn.closest('.banner-card');
        const video = card ? card.querySelector('video') : null;
        if (!video) return;

        const actif = !video.muted;

        if (actif) {
            // Couper le son
            video.muted = true;
            btn.classList.remove('son-actif');
            btn.innerHTML = '<i class="fas fa-volume-xmark"></i>';
            btn.title = 'Activer le son';
        } else {
            // Activer — en coupant d'abord toutes les autres
            desactiverAutresSons(video);

            video.muted = false;
            video.volume = 1;
            video.play().catch(() => {});

            btn.classList.add('son-actif');
            btn.innerHTML = '<i class="fas fa-volume-high"></i>';
            btn.title = 'Couper le son';
        }
    };

    /**
     * Coupe le son de toutes les vidéos SAUF celle passée.
     * Évite que plusieurs bannières parlent en même temps.
     */
    function desactiverAutresSons(sauf) {
        document.querySelectorAll('.banner-card video').forEach(v => {
            if (v === sauf) return;
            if (!v.muted) {
                v.muted = true;
                const b = v.closest('.banner-card')?.querySelector('.banner-son');
                if (b) {
                    b.classList.remove('son-actif');
                    b.innerHTML = '<i class="fas fa-volume-xmark"></i>';
                }
            }
        });
    }
    window.desactiverAutresSons = desactiverAutresSons;

    function initBannerCarousel() {
        const carousel = document.getElementById('bannerCarousel');
        const dots = document.querySelectorAll('.banner-dot');
        if (!carousel || dots.length === 0) return;

        carousel.addEventListener('scroll', () => {
            const scrollLeft = carousel.scrollLeft;
            const width = carousel.offsetWidth;
            currentBanner = Math.round(scrollLeft / width);
            dots.forEach((d, i) => d.classList.toggle('active', i === currentBanner));
        });

        carousel.addEventListener('touchstart', () => {
            userInteracting = true;
            setTimeout(() => userInteracting = false, 6000);
        });

        carousel.addEventListener('mousedown', () => {
            userInteracting = true;
            setTimeout(() => userInteracting = false, 6000);
        });

        demarrerMinuterieBanniere();
    }

    /**
     * ⭐ Minuterie du carrousel.
     *
     *   - IMAGE / TEXTE  → 10 s puis bannière suivante
     *   - VIDÉO          → on attend la FIN de la vidéo
     *                      (déclenché par onended → banniereVideoFinie)
     *
     *   Sur une vidéo, aucune minuterie n'est posée : c'est la
     *   fin de lecture qui enchaîne.
     */
    function demarrerMinuterieBanniere() {
        if (autoScrollInterval) clearInterval(autoScrollInterval);

        const cartes = document.querySelectorAll('.banner-card');
        const carte = cartes[currentBanner];
        const video = carte ? carte.querySelector('video') : null;

        // ─── Vidéo : on laisse jouer, c'est onended qui enchaîne ───
        if (video) {
            // Si la vidéo est déjà finie (ou en pause), on relance puis on attend
            if (video.ended) video.currentTime = 0;

            video.play().catch(() => {});

            // Sécurité : si onended ne se déclenche pas (erreur réseau…),
            // on passe après la durée de la vidéo + 2 s, plafonnée à 60 s.
            const duree = isFinite(video.duration) && video.duration > 0
                ? Math.min(video.duration * 1000 + 2000, 60000)
                : DUREE_BANNIERE;

            autoScrollInterval = setTimeout(() => {
                banniereSuivante();
            }, duree);
            return;
        }

        // ─── Image / texte : durée fixe ───
        autoScrollInterval = setTimeout(() => {
            banniereSuivante();
        }, DUREE_BANNIERE);
    }

    /**
     * Passe à la bannière suivante.
     */
    function banniereSuivante() {
        const dots = document.querySelectorAll('.banner-dot');
        if (userInteracting || dots.length === 0) {
            demarrerMinuterieBanniere();
            return;
        }

        // ⭐ On coupe le son de la bannière qu'on quitte
        desactiverAutresSons(null);

        currentBanner = (currentBanner + 1) % dots.length;
        window.scrollToBanner(currentBanner);

        // Relancer la minuterie adaptée à la nouvelle bannière
        setTimeout(demarrerMinuterieBanniere, 500);
    }

    // ⭐ Appelé par onended : la vidéo est finie → bannière suivante
    window.banniereVideoFinie = function () {
        if (autoScrollInterval) {
            clearTimeout(autoScrollInterval);
            clearInterval(autoScrollInterval);
        }
        banniereSuivante();
    };


    // ═══════════════════════════════════════════════════════════
    // RENDER : CATÉGORIES
    // ═══════════════════════════════════════════════════════════
    function renderCategories(categories) {
        const container = document.getElementById('categoriesScroll');
        if (!container) return;

        if (!categories || categories.length === 0) {
            container.innerHTML = '<div class="products-empty"><p>Aucune catégorie</p></div>';
            return;
        }

        container.innerHTML = `
            <button class="category-chip" onclick="ouvrirRecherche()">
                <span class="emoji">🔍</span> Tous
            </button>
            ${categories.map(c => `
                <button class="category-chip" data-cat="${escapeHtml(c.categorie)}"
                        onclick="ouvrirCategorie('${escapeHtml(c.categorie).replace(/'/g, "\\'")}')">
                    <span class="emoji">${getCategorieEmoji(c.categorie)}</span> ${escapeHtml(c.categorie)}
                </button>
            `).join('')}
            <button class="category-chip" data-cat="favoris" onclick="filterCategory(this, 'favoris')">
                <span class="emoji">❤️</span> Favoris
            </button>
        `;
    }

    // ⭐ Une catégorie ouvre la PAGE RECHERCHE (au lieu de filtrer sur place)
    window.ouvrirCategorie = function (categorie) {
        window.location.href = `/recherche.html?cat=${encodeURIComponent(categorie)}`;
    };

    // « Tous » → page recherche vide
    window.ouvrirRecherche = function () {
        window.location.href = '/recherche.html';
    };


    // ═══════════════════════════════════════════════════════════
    // ⭐ IMAGES PRODUIT — une au hasard à chaque chargement
    //
    //   Un produit avec plusieurs images en montre une différente
    //   à chaque rechargement de page. Pas de minuterie, pas de
    //   rotation automatique : simple et vivant.
    // ═══════════════════════════════════════════════════════════

    /**
     * Construit la liste d'images d'un produit, sans doublon.
     *   1. image_principale
     *   2. images[] (les doublons de la principale sont retirés)
     */
    function imagesDe(p) {
        const liste = [];

        if (p.image_principale) liste.push(p.image_principale);

        const autres = Array.isArray(p.images) ? p.images : [];
        autres.forEach(u => {
            if (u && !liste.includes(u)) liste.push(u);
        });

        return liste;
    }

    /**
     * Renvoie l'image à afficher pour un produit.
     * S'il y en a plusieurs → tirage au hasard à chaque chargement.
     */
    function imageAuHasard(images) {
        if (!images || !images.length) return null;
        if (images.length === 1) return images[0];
        return images[Math.floor(Math.random() * images.length)];
    }

    // ═══════════════════════════════════════════════════════════
    // RENDER : PRODUITS
    // (les anciennes sections « Top ventes » et « Promos » ont été
    //  remplacées par les 4 SECTIONS TOP + le FLUX INFINI)
    // ═══════════════════════════════════════════════════════════
    function renderProductCard(p, context) {
        const isPromo = p.prix_promo && p.prix_promo < p.prix;
        const remise = isPromo ? Math.round(((p.prix - p.prix_promo) / p.prix) * 100) : 0;
        const isFav = favorisIds.has(p.id);

        const badges = [];
        if (isPromo) badges.push(`<span class="p-badge promo">-${remise}%</span>`);
        if (context === 'top') badges.push(`<span class="p-badge populaire">Top vente</span>`);

        const prixHtml = isPromo
            ? `<span class="product-price promo">${formatFCFA(p.prix_promo)} F</span>
               <span class="product-price-old">${formatFCFA(p.prix)} F</span>`
            : `<span class="product-price">${formatFCFA(p.prix)} F</span>`;

        // ⭐ Images du produit — une au hasard à chaque chargement
        const images = imagesDe(p);
        const affichee = imageAuHasard(images);

        return `
            <div class="product-card" onclick="window.location.href='/detail-produit.html?id=${p.id}'">
                <div class="product-img-wrap">
                    ${affichee
                        ? `<img src="${escapeHtml(affichee)}" alt="${escapeHtml(p.nom)}" loading="lazy">`
                        : '<div style="display:flex;align-items:center;justify-content:center;height:100%;color:#c7d9fb;font-size:32px;"><i class="fas fa-image"></i></div>'}
                    <div class="product-badges">${badges.join('')}</div>
                    ${images.length > 1 ? `<span class="p-images-count"><i class="fas fa-images"></i> ${images.length}</span>` : ''}
                    <button class="fav-btn ${isFav ? 'active' : ''}" onclick="toggleFav(event, ${p.id})">
                        <i class="${isFav ? 'fas' : 'far'} fa-heart"></i>
                    </button>
                </div>
                <div class="product-info">
                    <div class="product-name">${escapeHtml(p.nom)}</div>
                    <div class="product-vendeur">
                        <i class="fas fa-store"></i> ${escapeHtml(p.nom_boutique || '')}
                    </div>
                    <div class="product-price-row">${prixHtml}</div>
                    <button class="product-add-btn" onclick="addToCart(event, ${p.id})">
                        <i class="fas fa-cart-plus"></i> Ajouter
                    </button>
                </div>
            </div>
        `;
    }


    // ═══════════════════════════════════════════════════════════
    // ⭐ LES 4 SECTIONS « TOP » — 20 produits chacune
    //    Chaque section est indépendante et filtrée par catégorie.
    // ═══════════════════════════════════════════════════════════

    const SECTIONS_TOP = [
        { id: 'topVentesGrid',    type: 'ventes' },
        { id: 'topCommandesGrid', type: 'commandes' },
        { id: 'topPromosGrid',    type: 'promos' },
        { id: 'topToutGrid',      type: 'tout' }
    ];

    // ⭐ Registre des produits déjà affichés sur la page.
    //    Aucun produit ne doit apparaître 2 fois.
    let produitsVus = [];

    /**
     * Charge les 4 sections Top SANS DOUBLON.
     *
     * Séquentiel (pas Promise.all) : chaque section doit connaître
     * ce que les précédentes ont déjà pris.
     */
    async function chargerSectionsTop() {
        produitsVus = [];

        for (const s of SECTIONS_TOP) {
            const grid = document.getElementById(s.id);
            if (!grid) continue;

            const section = grid.closest('.products-section');

            try {
                const params = new URLSearchParams({ limit: 20 });
                if (categorieActive) params.set('cats', categorieActive);

                // ⭐ Exclure tout ce qui est déjà affiché
                if (produitsVus.length) {
                    params.set('exclure', produitsVus.join(','));
                }

                const res = await fetch(
                    `${VL.config.apiBase}/api/client/market/section/${s.type}?${params}`,
                    { credentials: 'include' }
                );
                const data = await res.json();

                if (!data.success || !data.produits || !data.produits.length) {
                    // Rien de nouveau → on masque la section
                    if (section) section.style.display = 'none';
                    continue;
                }

                // ⭐ Mémoriser les IDs pour les sections suivantes
                data.produits.forEach(p => produitsVus.push(p.id));

                if (section) section.style.display = '';
                grid.innerHTML = data.produits
                    .map(p => renderProductCard(p, s.type))
                    .join('');

            } catch (err) {
                console.warn(`⚠️ Section ${s.type}:`, err);
                if (section) section.style.display = 'none';
            }
        }
    }


    // ═══════════════════════════════════════════════════════════
    // ⭐ FLUX INFINI — commence après la bannière « Voir plus »
    //
    //   Rythme : 10 produits → 1 bannière → 10 produits → …
    //   Les lots sont DIFFÉRENTS (pagination par curseur).
    //   Mélange maximal : on ne laisse jamais l'utilisateur sans rien.
    // ═══════════════════════════════════════════════════════════

    const FLUX_CONFIG = {
        LIMIT: 10,                 // produits par lot
        BANNIERE_TOUS_LES: 10      // une bannière après chaque lot
    };

    // ─── État du flux ───
    let fluxCurseur = 0;
    let fluxEnCours = false;
    let fluxTermine = false;
    let fluxCycle = 0;             // nombre de cycles complets
    let fluxCompteur = 0;          // produits affichés dans le flux
    let derniereBanniereId = null;
    let observerFlux = null;
    let categorieActive = null;    // null = toutes
    let fluxVus = [];              // ⭐ IDs affichés dans le flux
    let fluxEchecsConsecutifs = 0; // ⭐ garde-fou anti-boucle infinie

    /**
     * Charge un lot de produits et les insère dans le flux.
     *
     * ⭐ EXCLUSION : chaque produit n'apparaît qu'une fois.
     * ⭐ RECYCLAGE : quand tout est vu, un nouveau cycle démarre
     *    avec un ordre différent — le flux ne s'arrête jamais.
     */
    async function chargerFlux(suite = false) {
        if (fluxEnCours || fluxTermine) return;
        fluxEnCours = true;

        const sentinel = document.getElementById('fluxSentinel');
        const wrap = document.getElementById('fluxWrap');
        if (!wrap) { fluxEnCours = false; return; }

        if (suite && sentinel) sentinel.style.display = 'flex';

        try {
            const params = new URLSearchParams({
                apres: fluxCurseur,
                limit: FLUX_CONFIG.LIMIT,
                cycle: fluxCycle
            });
            if (categorieActive) params.set('cats', categorieActive);

            // ⭐ Exclusions :
            //    - cycle 0 : on exclut les sections Top (pas de doublon en haut de page)
            //    - cycle 1+ : le client a scrollé loin, il a oublié le haut →
            //                 on réautorise les produits des sections Top,
            //                 mais dans un ordre DIFFÉRENT (nouveau mélange serveur)
            const aExclure = fluxCycle === 0
                ? [...produitsVus, ...fluxVus]
                : [...fluxVus];

            if (aExclure.length) {
                params.set('exclure', aExclure.join(','));
            }

            const res = await fetch(`${VL.config.apiBase}/api/client/market/flux?${params}`, {
                credentials: 'include'
            });
            const data = await res.json();

            if (!data.success) throw new Error(data.error || 'Erreur flux');

            // ═══════════════════════════════════════════════════
            // ⭐ PLUS RIEN DE NOUVEAU → on démarre un nouveau cycle
            //
            //    Deux cas :
            //      - le serveur le dit (epuise)
            //      - on demandait la suite et on n'a rien reçu
            // ═══════════════════════════════════════════════════
            const plusRien = (!data.produits || !data.produits.length);
            const catalogueVide = data.epuise && (data.total || 0) === 0;

            if ((plusRien || data.epuise) && !catalogueVide) {
                // ─── Garde-fou : éviter une boucle infinie ───
                fluxEchecsConsecutifs++;

                if (fluxEchecsConsecutifs > 3) {
                    console.warn('⚠️ Flux : trop de cycles vides, on arrête');
                    fluxTermine = true;
                    fluxEchecsConsecutifs = 0;
                    if (sentinel) sentinel.style.display = 'none';
                    return;
                }

                fluxCycle++;
                fluxCurseur = 0;
                fluxVus = [];

                console.log(`🔄 Flux : nouveau cycle ${fluxCycle}`);

                fluxEnCours = false;
                if (sentinel) sentinel.style.display = 'none';

                // Relancer immédiatement avec le nouvel ordre
                return chargerFlux(true);
            }

            // ─── On a bien reçu des produits : on repart à zéro ───
            fluxEchecsConsecutifs = 0;

            // ─── Vraiment aucun produit dans le catalogue ───
            if (plusRien) {
                if (!suite) {
                    wrap.innerHTML = `
                        <div class="flux-vide">
                            <i class="fas fa-box-open"></i>
                            <div>Aucun produit pour l'instant</div>
                            <span>Les boutiques préparent leur catalogue.</span>
                        </div>`;
                }
                fluxTermine = true;
                if (sentinel) sentinel.style.display = 'none';
                return;
            }

            // ─── Insérer les produits ───
            const html = data.produits.map(p => {
                fluxCompteur++;
                fluxVus.push(p.id);      // ⭐ mémoriser

                let bloc = renderProductCard(p, 'flux');

                // ⭐ Après chaque lot de 10 → une bannière
                if (fluxCompteur % FLUX_CONFIG.BANNIERE_TOUS_LES === 0) {
                    bloc += `<div class="flux-banniere" data-banniere-slot="${fluxCompteur}"></div>`;
                }

                return bloc;
            }).join('');

            wrap.insertAdjacentHTML('beforeend', html);

            // ─── Remplir les emplacements de bannière ───
            await remplirBannieres(wrap);

            // ─── Curseur ───
            fluxCurseur = data.curseur || 0;

            // ─── Fin de ce cycle ? → on enchaîne avec le suivant ───
            if (!data.suivant) {
                fluxCycle++;
                fluxCurseur = 0;
                fluxVus = [];
                console.log(`🔄 Flux : cycle ${fluxCycle} terminé → suite`);
            }

            if (sentinel) sentinel.style.display = 'none';

        } catch (err) {
            console.error('❌ Erreur chargerFlux:', err);
            if (sentinel) {
                sentinel.innerHTML = `
                    <div class="flux-erreur">
                        <i class="fas fa-exclamation-triangle"></i>
                        <span>Impossible de charger la suite</span>
                        <button onclick="reessayerFlux()">Réessayer</button>
                    </div>`;
            }
        } finally {
            fluxEnCours = false;
        }
    }

    /**
     * Remplit les emplacements de bannière (un par palier de 10).
     */
    async function remplirBannieres(wrap) {
        const slots = wrap.querySelectorAll('.flux-banniere:empty');
        for (const slot of slots) {
            try {
                const res = await fetch(
                    `${VL.config.apiBase}/api/client/market/section/banniere` +
                    (derniereBanniereId ? `?exclure=${derniereBanniereId}` : ''),
                    { credentials: 'include' }
                );
                const data = await res.json();

                if (data.success && data.banniere) {
                    derniereBanniereId = data.banniere.id;
                    slot.innerHTML = renderBanniereFlux(data.banniere);
                    slot.classList.add('remplie');
                } else {
                    slot.remove();
                }
            } catch (err) {
                console.warn('⚠️ Bannière flux:', err);
                slot.remove();
            }
        }
    }

    /**
     * Rendu d'une bannière dans le flux (solo, pleine largeur).
     */
    function renderBanniereFlux(b) {
        const image = b.image_url || b.video_url;
        if (!image) return '';

        const media = b.video_url
            ? `<video src="${escapeHtml(b.video_url)}" autoplay muted loop playsinline></video>`
            : `<img src="${escapeHtml(b.image_url)}" alt="" loading="lazy">`;

        const cible = b.produit_id
            ? `/detail-produit.html?id=${b.produit_id}`
            : (b.vendeur_id_simple ? `/boutique/${b.vendeur_id_simple}` : null);

        const inner = `
            <div class="flux-banniere-media">${media}</div>
            ${b.titre || b.motif ? `
                <div class="flux-banniere-overlay">
                    ${b.titre ? `<div class="flux-banniere-titre">${escapeHtml(b.titre)}</div>` : ''}
                    ${b.motif ? `<div class="flux-banniere-motif">${escapeHtml(b.motif)}</div>` : ''}
                </div>` : ''}
        `;

        return cible
            ? `<a class="flux-banniere-card" href="${cible}">${inner}</a>`
            : `<div class="flux-banniere-card">${inner}</div>`;
    }

    /**
     * Démarre le flux : premier chargement + observation du scroll.
     */
    function demarrerFlux() {
        const wrap = document.getElementById('fluxWrap');
        if (!wrap) return;

        // Réinitialiser
        wrap.innerHTML = '';
        fluxCurseur = 0;
        fluxTermine = false;
        fluxCompteur = 0;
        fluxCycle = 0;
        fluxVus = [];              // ⭐ repartir de zéro
        fluxEchecsConsecutifs = 0;
        derniereBanniereId = null;

        const fin = document.getElementById('fluxFin');
        if (fin) fin.style.display = 'none';

        chargerFlux(false);
        observerFluxScroll();
    }

    /**
     * Observe le bas de page pour charger la suite automatiquement.
     */
    function observerFluxScroll() {
        const sentinel = document.getElementById('fluxSentinel');
        if (!sentinel) return;

        if (observerFlux) observerFlux.disconnect();

        observerFlux = new IntersectionObserver(entries => {
            entries.forEach(entry => {
                if (entry.isIntersecting && !fluxEnCours && !fluxTermine) {
                    chargerFlux(true);
                }
            });
        }, {
            rootMargin: '400px'      // anticipe : charge avant d'atteindre le bas
        });

        observerFlux.observe(sentinel);
    }

    // ─── Relancer après une erreur ───
    window.reessayerFlux = function () {
        const sentinel = document.getElementById('fluxSentinel');
        if (sentinel) {
            sentinel.innerHTML = `
                <div class="flux-loader">
                    <i class="fas fa-spinner fa-spin"></i>
                    <span>Chargement…</span>
                </div>`;
        }
        fluxEnCours = false;
        chargerFlux(true);
    };


    // ═══════════════════════════════════════════════════════════
    // DOIGT ANIMÉ — incite à cliquer sur une bannière
    //
    // Il disparaît définitivement dès que le client a cliqué
    // une fois sur le carrousel (mémorisé en localStorage).
    // ═══════════════════════════════════════════════════════════

    const CLE_DOIGT_VU = 'virtmark_banniere_cliquee';

    function initDoigtAnime() {
        const doigt = document.getElementById('heroDoigt');
        if (!doigt) return;

        // Déjà cliqué une fois → on ne le montre plus
        if (localStorage.getItem(CLE_DOIGT_VU)) {
            doigt.remove();
        }
    }

    // Appelé au clic sur le carrousel
    window.marquerBanniereVue = function () {
        try {
            localStorage.setItem(CLE_DOIGT_VU, '1');
        } catch (e) { /* mode privé : on ignore */ }

        const doigt = document.getElementById('heroDoigt');
        if (doigt) {
            doigt.classList.add('cache');
            setTimeout(() => doigt.remove(), 450);
        }
    };


    // ═══════════════════════════════════════════════════════════
    // RENDER : ANNONCE SPÉCIALE
    // ═══════════════════════════════════════════════════════════
    function renderAnnonceSpeciale(annonce) {
        if (!annonce) return;

        const overlay = document.getElementById('specialOverlay');
        if (!overlay) return;

        const seen = sessionStorage.getItem(`special_${annonce.id}`);
        if (annonce.afficher_une_fois && seen) return;

        const imgEl = document.getElementById('specialImageEl');
        if (annonce.image_url) {
            imgEl.src = annonce.image_url;
            imgEl.style.display = 'block';
        }

        document.getElementById('specialTitle').textContent = annonce.titre || '';
        document.getElementById('specialDesc').textContent = annonce.description || '';

        overlay.dataset.annonceId = annonce.id;

        setTimeout(() => {
            overlay.classList.add('active');
            document.body.style.overflow = 'hidden';

            fetch(`${VL.config.apiBase}/api/client/market/annonce-speciale/${annonce.id}/affichage`, {
                method: 'POST',
                credentials: 'include'
            }).catch(err => console.warn('⚠️ Erreur incrément affichage:', err));

        }, 1500);
    }


    // ═══════════════════════════════════════════════════════════
    // ÉTAT D'ERREUR
    // ═══════════════════════════════════════════════════════════
    function showErrorState() {
        const wrap = document.getElementById('fluxWrap');
        if (wrap) {
            wrap.innerHTML = `
                <div class="flux-vide">
                    <i class="fas fa-exclamation-circle"></i>
                    <div>Erreur de chargement</div>
                    <span>Vérifiez votre connexion et rechargez la page.</span>
                </div>`;
        }
    }


    // ═══════════════════════════════════════════════════════════
    // VUES
    // ═══════════════════════════════════════════════════════════
    function afficherVueParDefaut() {
        const ancienFiltre = document.getElementById('filtreSection');
        if (ancienFiltre) ancienFiltre.remove();

        document.querySelectorAll('.products-section').forEach(s => s.style.display = '');

        // Relancer le flux complet
        categorieActive = null;
        demarrerFlux();
    }

    function afficherVueFiltree(titre, emoji, produits, messageVide) {
        const main = document.querySelector('.market-main');

        document.querySelectorAll('.products-section').forEach(s => s.style.display = 'none');

        const ancienFiltre = document.getElementById('filtreSection');
        if (ancienFiltre) ancienFiltre.remove();

        const filtreSection = document.createElement('section');
        filtreSection.className = 'products-section';
        filtreSection.id = 'filtreSection';
        filtreSection.innerHTML = `
            <div class="section-header">
                <div class="section-title">${emoji} ${escapeHtml(titre)} <span>${produits.length} produit(s)</span></div>
            </div>
            <div class="products-grid" id="filtreGrid">
                ${produits.length === 0
                    ? `<div class="products-empty"><i class="fas fa-box-open"></i><p>${escapeHtml(messageVide)}</p></div>`
                    : produits.map(p => renderProductCard(p, 'filtre')).join('')
                }
            </div>
        `;

        const bottomBanner = document.getElementById('bottomBanner');
        if (bottomBanner) {
            bottomBanner.parentNode.insertBefore(filtreSection, bottomBanner);
        } else {
            main.appendChild(filtreSection);
        }
    }


    // ═══════════════════════════════════════════════════════════
    // ACTIONS GLOBALES
    // ═══════════════════════════════════════════════════════════
    window.scrollToBanner = function (index) {
        const carousel = document.getElementById('bannerCarousel');
        if (!carousel) return;
        const width = carousel.offsetWidth;
        carousel.scrollTo({ left: index * width, behavior: 'smooth' });
    };

    window.clicAnnonce = async function (annonceId) {
        try {
            await fetch(`${VL.config.apiBase}/api/client/market/annonce/${annonceId}/vue`, {
                method: 'POST',
                credentials: 'include'
            });
        } catch (err) {
            console.warn('⚠️ Erreur incrément vue:', err);
        }

        window.location.href = `/annonce.html?id=${annonceId}`;
    };

    window.filterCategory = async function (el, categorie) {
        document.querySelectorAll('.category-chip').forEach(c => c.classList.remove('active'));
        el.classList.add('active');

        if (currentCategorie === categorie && categorie !== 'favoris') return;

        currentCategorie = categorie;

        // ─── Favoris → vue dédiée (seul cas restant) ───
        // Les catégories ouvrent désormais la page recherche
        // (voir ouvrirCategorie / ouvrirRecherche).
        if (categorie === 'favoris') {
            if (!isClientConnecte) {
                afficherVueFiltree('Favoris', '❤️', [], 'Connectez-vous pour voir vos favoris');
                return;
            }
            const produits = await loadFavorisProduits();
            afficherVueFiltree('Favoris', '❤️', produits, 'Vous n\'avez aucun favori pour l\'instant');
            return;
        }

        // ─── Tous → sections Top + flux complet ───
        categorieActive = null;
        chargerSectionsTop();
        demarrerFlux();
    };

    window.toggleFav = async function (event, produitId) {
        event.stopPropagation();

        if (!isClientConnecte) {
            openLoginOverlay();
            return;
        }

        const btn = event.currentTarget;

        try {
            const res = await fetch(`${VL.config.apiBase}/api/client/market/favoris/${produitId}`, {
                method: 'POST',
                credentials: 'include'
            });

            const data = await res.json();
            if (!data.success) throw new Error(data.error);

            const liked = data.liked;
            const icon = btn.querySelector('i');

            if (liked) {
                btn.classList.add('active');
                icon.classList.remove('far');
                icon.classList.add('fas');
                favorisIds.add(produitId);
            } else {
                btn.classList.remove('active');
                icon.classList.remove('fas');
                icon.classList.add('far');
                favorisIds.delete(produitId);
            }

            // ⭐ Mettre à jour le badge favoris
            setBadge('favBadge', favorisIds.size);

            if (currentCategorie === 'favoris' && !liked) {
                const card = btn.closest('.product-card');
                if (card) {
                    card.style.transition = 'opacity 0.3s, transform 0.3s';
                    card.style.opacity = '0';
                    card.style.transform = 'scale(0.9)';
                    setTimeout(() => {
                        card.remove();
                        const grid = document.getElementById('filtreGrid');
                        if (grid && grid.children.length === 0) {
                            grid.innerHTML = `<div class="products-empty"><i class="fas fa-heart"></i><p>Vous n'avez aucun favori pour l'instant</p></div>`;
                        }
                    }, 300);
                }
            }

        } catch (err) {
            console.error('❌ Erreur toggleFav:', err);
        }
    };

    // ═══════════════════════════════════════════════════════════
    // AJOUTER AU PANIER → REDIRECTION DÉTAIL
    // ═══════════════════════════════════════════════════════════
    window.addToCart = function (event, produitId) {
        event.stopPropagation();
        window.location.href = `/detail-produit.html?id=${produitId}`;
    };


    // ═══════════════════════════════════════════════════════════
    // OVERLAYS
    // ═══════════════════════════════════════════════════════════
    window.closeSpecial = function () {
        const overlay = document.getElementById('specialOverlay');
        const id = overlay.dataset.annonceId;
        if (id) sessionStorage.setItem(`special_${id}`, '1');
        overlay.classList.remove('active');
        document.body.style.overflow = '';
    };

    window.viewSpecial = function () {
        const overlay = document.getElementById('specialOverlay');
        const id = overlay.dataset.annonceId;
        if (id) sessionStorage.setItem(`special_${id}`, '1');
        closeSpecial();
    };

    window.closeLoginOverlay = closeLoginOverlay;
    window.goToLogin = goToLogin;


    // ═══════════════════════════════════════════════════════════
    // BANNIÈRE BAS
    // ═══════════════════════════════════════════════════════════
    function initBottomBanner() {
        const banner = document.getElementById('bottomBanner');
        if (!banner) return;

        window.addEventListener('scroll', () => {
            const scrollPercent = (window.scrollY + window.innerHeight) / document.body.scrollHeight;
            if (scrollPercent > 0.85) banner.classList.add('visible');
            else banner.classList.remove('visible');
        });
    }


    // ═══════════════════════════════════════════════════════════
    // INIT
    // ═══════════════════════════════════════════════════════════
    document.addEventListener('DOMContentLoaded', () => {
        loadMarketData();
        initBottomBanner();

        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
                closeLoginOverlay();
                closeUserMenu();
            }
        });
    });

})();
