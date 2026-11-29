// ================================================================
// FICHIER : VirtMarket/js/recherche.js
// DESCRIPTION : Page recherche — produits + filtres catégories
//
// API : GET /api/client/market/recherche?q=...&cats=...&limit=...
//
// Règles :
//   - Pas de recherche en direct : validation au clic ou Entrée
//   - Aucun produit affiché au départ (« Commencez par rechercher »)
//   - On ne mentionne JAMAIS le nombre de produits par catégorie
//   - Pas de toast
// VERSION : 1.0
// ================================================================

(function () {
    'use strict';

    const MAX_HIST = 5;
    const CLE_HIST = 'virtmark_recherches';

    // ─── Icônes par catégorie ───
    const ICONES_CAT = {
        'électronique':  'fa-mobile-alt',
        'electronique':  'fa-mobile-alt',
        'fournitures':   'fa-pen',
        'accessoires':   'fa-shopping-bag',
        'vêtements':     'fa-tshirt',
        'vetements':     'fa-tshirt',
        'hygiène':       'fa-spa',
        'hygiene':       'fa-spa',
        'alimentation':  'fa-utensils',
        'alimentaire':   'fa-utensils',
        'autres':        'fa-box'
    };

    const ICONE_DEFAUT = 'fa-tag';

    // ─── État ───
    let categoriesDispo = [];
    let catsActives = [];
    let recherche = '';
    let historique = [];
    let chargement = false;
    let premierChargement = true;
    let estConnecte = false;

    const $ = id => document.getElementById(id);

    // ═══════════════════════════════════════════════════════════
    // ⭐ TAG VERT — catégorie active affichée dans la barre
    // ═══════════════════════════════════════════════════════════
    function afficherTagVert(cat) {
        const tag = $('srTagVert');
        const box = $('srSearchBox');
        if (!tag || !box) return;

        if (!cat) {
            tag.style.display = 'none';
            box.classList.remove('has-tag');
            return;
        }

        $('srTagNom').textContent = cat;
        $('srTagIco').className = 'fas ' + iconeCat(cat);
        tag.style.display = 'flex';
        box.classList.add('has-tag');
    }

    window.retirerTagVert = function () {
        catsActives = [];
        afficherTagVert(null);
        rendreCategories();

        if (recherche) {
            appelerRecherche();
        } else {
            premierChargement = true;
            afficherEtatInitial();
        }
    };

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

    function iconeCat(cat) {
        if (!cat) return ICONE_DEFAUT;
        const cle = String(cat).toLowerCase().trim();
        return ICONES_CAT[cle] || ICONE_DEFAUT;
    }

    // ═══════════════════════════════════════════════════════════
    // HISTORIQUE (localStorage)
    // ═══════════════════════════════════════════════════════════
    function chargerHistorique() {
        try {
            historique = JSON.parse(localStorage.getItem(CLE_HIST) || '[]');
            if (!Array.isArray(historique)) historique = [];
        } catch (e) {
            historique = [];
        }
    }

    function sauverHistorique() {
        try { localStorage.setItem(CLE_HIST, JSON.stringify(historique)); } catch (e) {}
    }

    function ajouterHistorique(txt) {
        if (!txt || txt.length < 2) return;

        const idx = historique.indexOf(txt);
        if (idx > -1) historique.splice(idx, 1);

        historique.unshift(txt);
        if (historique.length > MAX_HIST) historique = historique.slice(0, MAX_HIST);

        sauverHistorique();
        rendreHistorique();
    }

    // ═══════════════════════════════════════════════════════════
    // RENDU — CATÉGORIES
    // ⚠️ On n'affiche JAMAIS le nombre de produits par catégorie
    // ═══════════════════════════════════════════════════════════
    function rendreCategories() {
        const list = $('srFilterList');

        if (!categoriesDispo.length) {
            list.innerHTML = '<div class="sr-hist-empty">Aucune catégorie disponible</div>';
            return;
        }

        list.innerHTML = categoriesDispo.map(cat => {
            const active = catsActives.includes(cat);
            return `
                <div class="sr-filter-cat ${active ? 'active' : ''}"
                     onclick="toggleCat('${escapeHtml(cat).replace(/'/g, "\\'")}')">
                    <div class="sr-filter-cat-ico"><i class="fas ${iconeCat(cat)}"></i></div>
                    <div class="sr-filter-cat-info">
                        <div class="sr-filter-cat-nom">${escapeHtml(cat)}</div>
                    </div>
                    <div class="sr-check"><i class="fas fa-check"></i></div>
                </div>
            `;
        }).join('');
    }

    function rendreHistorique() {
        const zone = $('srHistZone');
        const list = $('srHistList');

        if (!historique.length) {
            zone.style.display = 'none';
            return;
        }

        zone.style.display = 'block';
        list.innerHTML = historique.map(h => `
            <div class="sr-hist-item" onclick="relancerHist('${escapeHtml(h).replace(/'/g, "\\'")}')">
                <i class="fas fa-history"></i>
                <span>${escapeHtml(h)}</span>
            </div>
        `).join('');
    }

    // ═══════════════════════════════════════════════════════════
    // RENDU — ÉTATS
    // ═══════════════════════════════════════════════════════════
    function afficherEtatInitial() {
        $('srInfoZone').style.display = 'none';
        $('srGrid').style.display = 'none';

        retirerEtat();
        viderSections();

        const suggestions = categoriesDispo.slice(0, 4).map(c =>
            `<button class="sr-suggestion" onclick="rechercherCategorie('${escapeHtml(c).replace(/'/g, "\\'")}')">
                <i class="fas ${iconeCat(c)}"></i> ${escapeHtml(c)}
             </button>`
        ).join('');

        const html = `
            <div class="sr-empty" id="srEtat">
                <div class="sr-empty-ico"><i class="fas fa-search"></i></div>
                <div class="sr-empty-titre">Commencez par rechercher un produit</div>
                <div class="sr-empty-txt">
                    Tapez le nom d'un article, d'une boutique ou choisissez une catégorie
                    pour découvrir ce que proposent les commerçants VirtMark.
                </div>
                ${suggestions ? `<div class="sr-empty-suggestions">${suggestions}</div>` : ''}
            </div>
        `;

        $('srBody').insertAdjacentHTML('beforeend', html);
    }

    function afficherSkeleton() {
        $('srInfoZone').style.display = 'none';
        retirerEtat();
        viderSections();

        const grid = $('srGrid');
        grid.style.display = 'grid';
        grid.innerHTML = Array(6).fill(0).map(() => `
            <div class="sr-skel">
                <div class="sr-skel-img"></div>
                <div class="sr-skel-body">
                    <div class="sr-skel-line w80"></div>
                    <div class="sr-skel-line w60"></div>
                    <div class="sr-skel-line w40"></div>
                    <div class="sr-skel-btn"></div>
                </div>
            </div>
        `).join('');
    }

    function afficherAucunResultat() {
        $('srInfoZone').style.display = 'none';
        $('srGrid').style.display = 'none';

        retirerEtat();
        viderSections();

        const q = recherche ? `« ${escapeHtml(recherche)} »` : 'votre recherche';

        $('srBody').insertAdjacentHTML('beforeend', `
            <div class="sr-empty" id="srEtat">
                <div class="sr-empty-ico"><i class="fas fa-box-open"></i></div>
                <div class="sr-empty-titre">Aucun produit trouvé</div>
                <div class="sr-empty-txt">
                    Aucun résultat pour ${q}.
                    Essayez un autre mot-clé ou retirez les filtres.
                </div>
                <div class="sr-empty-suggestions">
                    <button class="sr-suggestion" onclick="resetTout()">
                        <i class="fas fa-rotate-left"></i> Réinitialiser
                    </button>
                </div>
            </div>
        `);
    }

    function retirerEtat() {
        const e = $('srEtat');
        if (e) e.remove();
    }

    // ═══════════════════════════════════════════════════════════
    // ⭐ BANNIÈRE PUB (après les résultats)
    // ═══════════════════════════════════════════════════════════
    async function chargerBanniere() {
        const zone = $('srBanniereZone');
        zone.innerHTML = '';

        try {
            const res = await fetch(
                `${VL.config.apiBase}/api/client/market/section/banniere`,
                { credentials: 'include' }
            );
            const data = await res.json();

            if (!data.success || !data.banniere) return;

            const b = data.banniere;
            const media = b.video_url
                ? `<video src="${escapeHtml(b.video_url)}" autoplay muted loop playsinline></video>`
                : (b.image_url
                    ? `<img src="${escapeHtml(b.image_url)}" alt="" loading="lazy">`
                    : null);

            if (!media) return;

            const cible = b.produit_id
                ? `/detail-produit.html?id=${b.produit_id}`
                : (b.vendeur_id_simple ? `/boutique/${b.vendeur_id_simple}` : null);

            const inner = `
                <div class="sr-banniere-media">${media}</div>
                ${(b.titre || b.motif) ? `
                    <div class="sr-banniere-overlay">
                        ${b.titre ? `<div class="sr-banniere-titre">${escapeHtml(b.titre)}</div>` : ''}
                        ${b.motif ? `<div class="sr-banniere-motif">${escapeHtml(b.motif)}</div>` : ''}
                    </div>` : ''}
            `;

            zone.innerHTML = `
                <div class="sr-banniere">
                    ${cible
                        ? `<a class="sr-banniere-card" href="${cible}">${inner}</a>`
                        : `<div class="sr-banniere-card">${inner}</div>`}
                </div>
            `;

        } catch (err) {
            console.warn('⚠️ Bannière:', err);
        }
    }

    // ═══════════════════════════════════════════════════════════
    // ⭐ TOP PRODUITS PAR CATÉGORIE (après la bannière)
    //
    // On prend la catégorie du 1er résultat (et du 2e si différente)
    // et on affiche les 5 meilleurs produits de chacune.
    // ═══════════════════════════════════════════════════════════
    async function chargerSuggestions(produits) {
        const zone = $('srSuggestionsZone');
        zone.innerHTML = '';

        if (!produits || !produits.length) return;

        // ─── Détecter les catégories des 2 premiers résultats ───
        const catsDetectees = [];
        for (let i = 0; i < Math.min(2, produits.length); i++) {
            const cat = produits[i].categorie;
            if (cat && !catsDetectees.includes(cat)) catsDetectees.push(cat);
        }

        if (!catsDetectees.length) return;

        // ⭐ Exclure les produits déjà affichés dans les résultats
        const dejaVus = produits.map(p => p.id);

        try {
            const res = await fetch(
                `${VL.config.apiBase}/api/client/market/suggestions` +
                `?cats=${encodeURIComponent(catsDetectees.join(','))}` +
                `&exclure=${dejaVus.join(',')}`,
                { credentials: 'include' }
            );
            const data = await res.json();

            if (!data.success || !data.sections || !data.sections.length) return;

            zone.innerHTML = `
                <div class="sr-suggestions">
                    ${data.sections.map(sec => {
                        const cartes = sec.produits.map(p => {
                            const enPromo = p.prix_promo && p.prix_promo < p.prix;
                            return `
                                <div class="sr-sugg-card" onclick="ouvrirProduit(${p.id})">
                                    <div class="sr-sugg-img">
                                        ${p.image_principale
                                            ? `<img src="${escapeHtml(p.image_principale)}" alt="${escapeHtml(p.nom)}" loading="lazy">`
                                            : '<i class="fas fa-image"></i>'}
                                        ${enPromo && p.remise > 0
                                            ? `<span class="sr-sugg-badge">-${p.remise}%</span>`
                                            : ''}
                                    </div>
                                    <div class="sr-sugg-body">
                                        <div class="sr-sugg-nom">${escapeHtml(p.nom)}</div>
                                        <div class="sr-sugg-prix">
                                            ${fcfa(enPromo ? p.prix_promo : p.prix)} F
                                            ${enPromo ? `<small>${fcfa(p.prix)} F</small>` : ''}
                                        </div>
                                    </div>
                                </div>
                            `;
                        }).join('');

                        return `
                            <div class="sr-sugg-bloc">
                                <div class="sr-sugg-head">
                                    <div class="sr-sugg-head-ico">
                                        <i class="fas ${iconeCat(sec.categorie)}"></i>
                                    </div>
                                    <div class="sr-sugg-head-txt">
                                        <div class="sr-sugg-titre">Top ${escapeHtml(sec.categorie)}</div>
                                        <div class="sr-sugg-sub">Les plus appréciés dans cette catégorie</div>
                                    </div>
                                    <a class="sr-sugg-lien" href="/market">
                                        Voir plus <i class="fas fa-chevron-right"></i>
                                    </a>
                                </div>
                                <div class="sr-sugg-grid">${cartes}</div>
                            </div>
                        `;
                    }).join('')}
                </div>
            `;

        } catch (err) {
            console.warn('⚠️ Suggestions:', err);
        }
    }

    // ═══════════════════════════════════════════════════════════
    // ⭐ REMERCIEMENT (fin de page)
    // ═══════════════════════════════════════════════════════════
    function afficherMerci() {
        $('srMerci').style.display = 'block';
    }

    function cacherMerci() {
        $('srMerci').style.display = 'none';
    }

    function viderSections() {
        $('srBanniereZone').innerHTML = '';
        $('srSuggestionsZone').innerHTML = '';
        cacherMerci();
    }

    // ═══════════════════════════════════════════════════════════
    // RENDU — RÉSULTATS
    // ═══════════════════════════════════════════════════════════
    function rendreResultats(produits) {
        retirerEtat();

        // ─── Bandeau info + chips ───
        $('srInfoZone').style.display = 'flex';
        $('srInfo').innerHTML = `<strong>${produits.length}</strong> produit${produits.length > 1 ? 's' : ''} trouvé${produits.length > 1 ? 's' : ''}`;

        const chips = [];
        if (recherche) {
            chips.push(`
                <div class="sr-chip">
                    <i class="fas fa-search"></i> ${escapeHtml(recherche)}
                    <button onclick="retirerRecherche()"><i class="fas fa-times"></i></button>
                </div>
            `);
        }
        catsActives.forEach(cat => {
            chips.push(`
                <div class="sr-chip">
                    <i class="fas ${iconeCat(cat)}"></i> ${escapeHtml(cat)}
                    <button onclick="toggleCat('${escapeHtml(cat).replace(/'/g, "\\'")}')"><i class="fas fa-times"></i></button>
                </div>
            `);
        });
        $('srChipZone').innerHTML = chips.join('');

        // ─── Grille ───
        const grid = $('srGrid');
        grid.style.display = 'grid';
        grid.innerHTML = produits.map(p => {
            const enPromo = p.prix_promo && p.prix_promo < p.prix;

            return `
                <div class="sr-card" onclick="ouvrirProduit(${p.id})">
                    <div class="sr-card-img">
                        ${p.image_principale
                            ? `<img src="${escapeHtml(p.image_principale)}" alt="${escapeHtml(p.nom)}" loading="lazy">`
                            : '<i class="fas fa-image"></i>'}
                        ${enPromo && p.remise > 0
                            ? `<span class="sr-card-badge">-${p.remise}%</span>`
                            : ''}
                    </div>
                    <div class="sr-card-body">
                        <div class="sr-card-nom">${escapeHtml(p.nom)}</div>
                        <div class="sr-card-cat">
                            ${escapeHtml(p.categorie || '')}
                            ${p.nom_boutique ? ` · ${escapeHtml(p.nom_boutique)}` : ''}
                        </div>
                        <div class="sr-card-prix">
                            ${fcfa(enPromo ? p.prix_promo : p.prix)} F
                            ${enPromo ? `<small>${fcfa(p.prix)} F</small>` : ''}
                        </div>
                        <button class="sr-card-add"
                                onclick="ajouterPanier(event, this, ${p.id})"
                                ${(p.stock || 0) <= 0 ? 'disabled' : ''}>
                            <i class="fas ${(p.stock || 0) <= 0 ? 'fa-ban' : 'fa-cart-plus'}"></i>
                            ${(p.stock || 0) <= 0 ? 'Rupture' : 'Ajouter au panier'}
                        </button>
                    </div>
                </div>
            `;
        }).join('');

        // ─── Badge du bouton filtre ───
        majBadgeFiltre();

        // ⭐ Bannière pub → Suggestions → Merci
        chargerBanniere();
        chargerSuggestions(produits);
        afficherMerci();
    }

    function majBadgeFiltre() {
        const badge = $('srBadge');
        const btn = $('srFilterBtn');

        if (catsActives.length > 0) {
            badge.textContent = catsActives.length;
            badge.classList.add('show');
            btn.classList.add('active');
        } else {
            badge.classList.remove('show');
            btn.classList.remove('active');
        }
    }

    // ═══════════════════════════════════════════════════════════
    // API
    // ═══════════════════════════════════════════════════════════
    async function appelerRecherche() {
        if (chargement) return;
        chargement = true;

        const btn = document.querySelector('.sr-go-btn');
        if (btn) btn.disabled = true;

        afficherSkeleton();

        try {
            const params = new URLSearchParams();
            if (recherche) params.set('q', recherche);
            if (catsActives.length) params.set('cats', catsActives.join(','));
            params.set('limit', '60');

            const res = await fetch(
                `${VL.config.apiBase}/api/client/market/recherche?${params}`,
                { credentials: 'include' }
            );
            const data = await res.json();

            if (!data.success) throw new Error(data.error || 'Erreur recherche');

            // ─── Mettre à jour la liste des catégories ───
            if (data.categories && data.categories.length) {
                categoriesDispo = data.categories;
                rendreCategories();
            }

            // ─── Aucun résultat ? ───
            if (!data.produits || !data.produits.length) {
                afficherAucunResultat();
                return;
            }

            rendreResultats(data.produits);

        } catch (err) {
            console.error('❌ Erreur recherche:', err);
            afficherAucunResultat();
        } finally {
            chargement = false;
            if (btn) btn.disabled = false;
        }
    }

    // ═══════════════════════════════════════════════════════════
    // ACTIONS
    // ═══════════════════════════════════════════════════════════
    window.retour = function () {
        if (document.referrer && document.referrer.includes(window.location.host)) {
            history.back();
        } else {
            window.location.href = '/market';
        }
    };

    window.toggleFilterMenu = function (e) {
        e.stopPropagation();
        $('srFilterMenu').classList.toggle('open');
    };

    window.toggleCat = function (cat) {
        const i = catsActives.indexOf(cat);
        if (i > -1) catsActives.splice(i, 1);
        else catsActives.push(cat);

        rendreCategories();

        // ⭐ Tag vert : on affiche la 1ʳᵉ catégorie active
        afficherTagVert(catsActives.length ? catsActives[0] : null);

        // Relance la recherche si on a déjà cherché
        if (recherche || !premierChargement) appelerRecherche();
    };

    window.resetFiltre = function () {
        catsActives = [];
        rendreCategories();
        afficherTagVert(null);

        if (recherche) {
            appelerRecherche();
        } else {
            premierChargement = true;
            afficherEtatInitial();
        }
    };

    window.resetTout = function () {
        recherche = '';
        catsActives = [];
        $('srInput').value = '';
        $('srClear').classList.remove('show');
        afficherTagVert(null);
        rendreCategories();
        premierChargement = true;
        afficherEtatInitial();
    };

    window.retirerRecherche = function () {
        recherche = '';
        $('srInput').value = '';
        $('srClear').classList.remove('show');

        if (catsActives.length) appelerRecherche();
        else {
            premierChargement = true;
            afficherEtatInitial();
        }
    };

    // ─── Lancer la recherche (clic ou Entrée) ───
    window.lancerRecherche = function () {
        const val = $('srInput').value.trim();

        // Rien à chercher et aucun filtre → état initial
        if (!val && !catsActives.length) {
            premierChargement = true;
            afficherEtatInitial();
            return;
        }

        if (val) ajouterHistorique(val);

        recherche = val;
        premierChargement = false;

        // Fermer le menu filtre
        $('srFilterMenu').classList.remove('open');

        appelerRecherche();
    };

    window.clearSearch = function () {
        $('srInput').value = '';
        $('srClear').classList.remove('show');
        $('srInput').focus();
    };

    window.relancerHist = function (txt) {
        $('srInput').value = txt;
        $('srClear').classList.add('show');
        $('srFilterMenu').classList.remove('open');
        lancerRecherche();
    };

    window.viderHistorique = function () {
        historique = [];
        sauverHistorique();
        rendreHistorique();
    };

    window.rechercherCategorie = function (cat) {
        catsActives = [cat];
        rendreCategories();
        premierChargement = false;
        appelerRecherche();
    };

    // ═══════════════════════════════════════════════════════════
    // NAVIGATION PRODUIT
    // ═══════════════════════════════════════════════════════════
    window.ouvrirProduit = function (id) {
        window.location.href = `/detail-produit.html?id=${id}`;
    };

    // ═══════════════════════════════════════════════════════════
    // AJOUT AU PANIER
    // ═══════════════════════════════════════════════════════════
    window.ajouterPanier = async function (event, btn, produitId) {
        event.stopPropagation();

        // Non connecté → overlay login
        if (!estConnecte) {
            ouvrirOverlayLogin();
            return;
        }

        if (btn.classList.contains('added') || btn.disabled) return;

        const htmlOriginal = btn.innerHTML;
        btn.disabled = true;
        btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Ajout…';

        try {
            const res = await fetch(`${VL.config.apiBase}/api/client/panier/ajouter`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
                body: JSON.stringify({ produit_id: produitId, quantite: 1 })
            });

            const data = await res.json();

            if (res.status === 401) {
                btn.disabled = false;
                btn.innerHTML = htmlOriginal;
                ouvrirOverlayLogin();
                return;
            }

            if (!data.success) throw new Error(data.error || 'Erreur');

            // Succès : bouton vert, sans toast
            btn.classList.add('added');
            btn.innerHTML = '<i class="fas fa-check"></i> Ajouté !';

            setTimeout(() => {
                btn.classList.remove('added');
                btn.disabled = false;
                btn.innerHTML = htmlOriginal;
            }, 2000);

        } catch (err) {
            console.error('❌ Ajout panier:', err);
            btn.disabled = false;
            btn.innerHTML = '<i class="fas fa-exclamation-triangle"></i> Erreur';

            setTimeout(() => {
                btn.innerHTML = htmlOriginal;
            }, 2000);
        }
    };

    // ─── Overlay login (repris du market) ───
    function ouvrirOverlayLogin() {
        const overlay = $('vlLoginOverlay');
        if (overlay) {
            overlay.classList.add('active');
            return;
        }
        window.location.href = '/login';
    }

    // ═══════════════════════════════════════════════════════════
    // VÉRIFIER LA CONNEXION
    // ═══════════════════════════════════════════════════════════
    async function verifierConnexion() {
        try {
            const res = await fetch(`${VL.config.apiBase}/api/client/auth/verify`, {
                credentials: 'include'
            });
            estConnecte = res.ok;
        } catch (e) {
            estConnecte = false;
        }
    }

    // ═══════════════════════════════════════════════════════════
    // INIT
    // ═══════════════════════════════════════════════════════════
    document.addEventListener('DOMContentLoaded', async () => {
        chargerHistorique();
        rendreHistorique();
        await verifierConnexion();

        // ─── Charger les catégories (sans recherche) ───
        try {
            const res = await fetch(`${VL.config.apiBase}/api/client/market/recherche?limit=1`, {
                credentials: 'include'
            });
            const data = await res.json();
            if (data.success && data.categories) {
                categoriesDispo = data.categories;
            }
        } catch (e) {
            console.warn('⚠️ Catégories:', e);
        }

        rendreCategories();

        // ═══════════════════════════════════════════════════════
        // ⭐ Catégorie ou recherche passée dans l'URL
        //    /recherche.html?cat=Vêtements   (depuis l'accueil)
        //    /recherche.html?q=sac
        // ═══════════════════════════════════════════════════════
        const params = new URLSearchParams(window.location.search);
        const catUrl = params.get('cat');
        const qUrl = params.get('q');

        if (catUrl) {
            catsActives = [catUrl];
            rendreCategories();
            afficherTagVert(catUrl);
            premierChargement = false;
            appelerRecherche();
            return;
        }

        if (qUrl) {
            $('srInput').value = qUrl;
            $('srClear').classList.add('show');
            recherche = qUrl;
            premierChargement = false;
            appelerRecherche();
            return;
        }

        // ─── État normal : rien de recherché ───
        afficherEtatInitial();

        // ⭐ La barre de recherche est active par défaut
        //    (sauf sur mobile : ouvrir le clavier serait intrusif)
        setTimeout(() => {
            const input = $('srInput');
            if (input && window.innerWidth > 620) input.focus();
        }, 250);
    });

    // ─── Effacer le bouton × au clic (pas de recherche live) ───
    document.addEventListener('input', e => {
        if (e.target && e.target.id === 'srInput') {
            $('srClear').classList.toggle('show', e.target.value.length > 0);
        }
    });

    // ─── Fermer le menu au clic extérieur ───
    document.addEventListener('click', e => {
        const menu = $('srFilterMenu');
        const btn = $('srFilterBtn');
        if (menu && btn && !menu.contains(e.target) && !btn.contains(e.target)) {
            menu.classList.remove('open');
        }
    });

    document.addEventListener('keydown', e => {
        if (e.key === 'Escape') $('srFilterMenu').classList.remove('open');
    });

})();
