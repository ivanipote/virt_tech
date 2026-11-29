// ================================================================
// FICHIER : VirtMarket/js/commandes.js
// DESCRIPTION : Logique page Mes commandes (client) — v3
// VERSION : 4.0 - Timeline Mode 2 avec marcheur
// ================================================================

'use strict';

(function () {

    // ═══════════════════════════════════════════════════════════
    // ÉTAT GLOBAL
    // ═══════════════════════════════════════════════════════════
    let COMMANDES = [];
    let currentFilter = 'all';
    let newCommandeId = null;

    const GROUPES_FILTRES = {
        en_cours: {
            label: 'En cours',
            icon: 'fa-clock',
            statuts: ['en_attente', 'accepte', 'paye_et_recupere_pret', 'en_cours_expedition', 'colis_arrive',
                      // ⭐ Mode 3
                      'paye', 'expedie', 'litige']
        },
        livre: {
            label: 'Terminées',
            icon: 'fa-check-circle',
            statuts: ['colis_livre_recupere', 'paye_et_recupere',
                      // ⭐ Mode 3
                      'livre', 'livre_auto']
        },
        refuse: {
            label: 'Refusées',
            icon: 'fa-times-circle',
            statuts: ['refuse']
        }
    };

    const STATUTS_LABELS = {
        en_attente:            { label: 'En attente',  class: 'en_attente', icon: 'fa-clock' },
        accepte:               { label: 'Acceptée',    class: 'accepte',    icon: 'fa-check' },
        paye_et_recupere_pret: { label: 'En chemin',   class: 'pret',       icon: 'fa-walking' },
        en_cours_expedition:   { label: 'En route',    class: 'expedition', icon: 'fa-truck-fast' },
        colis_arrive:          { label: 'Arrivé',      class: 'arrive',     icon: 'fa-bell' },
        colis_livre_recupere:  { label: 'Livrée',      class: 'livre',      icon: 'fa-check-circle' },
        paye_et_recupere:      { label: 'Récupérée',   class: 'livre',      icon: 'fa-check-circle' },
        refuse:                { label: 'Refusée',     class: 'refuse',     icon: 'fa-times-circle' },

        // ⭐ Mode 3 — prépaiement
        paye:                  { label: 'Payée',       class: 'accepte',    icon: 'fa-money-check-dollar' },
        expedie:               { label: 'En route',    class: 'expedition', icon: 'fa-truck-fast' },
        livre:                 { label: 'Livrée',      class: 'livre',      icon: 'fa-check-circle' },
        livre_auto:            { label: 'Livrée',      class: 'livre',      icon: 'fa-clock-rotate-left' },
        litige:                { label: '⚠️ Litige',   class: 'refuse',     icon: 'fa-triangle-exclamation' }
    };

    const MODES = {
        1: { icon: 'fa-truck',       label: 'Livraison',    class: '' },
        2: { icon: 'fa-store',       label: 'Boutique',     class: 'boutique' },
        3: { icon: 'fa-credit-card', label: 'Prépaiement',  class: 'prepaiement' }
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

    function formatDateCourt(dateStr) {
        if (!dateStr) return '—';
        const d = new Date(dateStr);
        const dd = String(d.getDate()).padStart(2, '0');
        const mm = String(d.getMonth() + 1).padStart(2, '0');
        const hh = String(d.getHours()).padStart(2, '0');
        const mn = String(d.getMinutes()).padStart(2, '0');
        return `${dd}/${mm} ${hh}:${mn}`;
    }

    function getStatutInfo(statut) {
        return STATUTS_LABELS[statut] || {
            label: statut,
            class: 'en_attente',
            icon: 'fa-circle'
        };
    }

    function getModeInfo(mode) {
        return MODES[mode] || { icon: 'fa-box', label: 'Commande', class: '' };
    }

    function getNewCommandeId() {
        const params = new URLSearchParams(window.location.search);
        const id = parseInt(params.get('new'));
        return isNaN(id) ? null : id;
    }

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

    window.goBack = function () {
        if (document.referrer && document.referrer.includes(window.location.host)) {
            history.back();
        } else {
            window.location.href = '/market';
        }
    };

    // ═══════════════════════════════════════════════════════════
    // CHARGEMENT
    // ═══════════════════════════════════════════════════════════
    async function loadCommandes() {
        try {
            const [resM1, resM2, resM3] = await Promise.all([
                fetch(`${VL.config.apiBase}/api/client/commande/mode1/client/mes-commandes?limit=100`, {
                    credentials: 'include'
                }),
                fetch(`${VL.config.apiBase}/api/client/commande/mode2/client/mes-commandes?limit=100`, {
                    credentials: 'include'
                }),
                // ⭐ Mode 3 — prépaiement
                fetch(`${VL.config.apiBase}/api/client/commande/mode3/client/mes-commandes?limit=100`, {
                    credentials: 'include'
                }).catch(() => null)
            ]);

            if (resM1.status === 401) {
                window.location.href = '/login';
                return;
            }

            const dataM1 = await resM1.json();
            const dataM2 = await resM2.json();

            // Le Mode 3 est optionnel : s'il échoue, on continue
            let dataM3 = { success: false, commandes: [] };
            try {
                if (resM3 && resM3.ok) dataM3 = await resM3.json();
            } catch (e) {
                console.warn('⚠️ Mode 3 mes-commandes:', e.message);
            }

            const commandesM1 = dataM1.success ? (dataM1.commandes || []) : [];
            const commandesM2 = dataM2.success ? (dataM2.commandes || []) : [];
            const commandesM3 = dataM3.success ? (dataM3.commandes || []) : [];

            COMMANDES = [...commandesM1, ...commandesM2, ...commandesM3].sort((a, b) => {
                return new Date(b.created_at) - new Date(a.created_at);
            });

            newCommandeId = getNewCommandeId();

            if (newCommandeId) {
                window.history.replaceState({}, '', '/commandes.html');
            }

            renderPage();
            loadBadges();

        } catch (err) {
            console.error('❌ Erreur loadCommandes:', err);
            showError();
        }
    }

    async function loadBadges() {
        const enCours = COMMANDES.filter(c =>
            GROUPES_FILTRES.en_cours.statuts.includes(c.statut)
        ).length;
        setBadge('orderBadge', enCours);

        try {
            const res = await fetch(`${VL.config.apiBase}/api/client/panier/count`, {
                credentials: 'include'
            });
            if (res.ok) {
                const data = await res.json();
                if (data.success) setBadge('cartBadge', data.count || 0);
            }
        } catch (err) {}

        try {
            const res = await fetch(`${VL.config.apiBase}/api/client/market/favoris/ids`, {
                credentials: 'include'
            });
            if (res.ok) {
                const data = await res.json();
                if (data.success) setBadge('favBadge', (data.ids || []).length);
            }
        } catch (err) {}

        try {
            const res = await fetch(`${VL.config.apiBase}/api/client/notifications/count`, {
                credentials: 'include'
            });
            if (res.ok) {
                const data = await res.json();
                if (data.success) setBadge('notifBadge', data.non_lues || 0);
            }
        } catch (err) {}
    }

    // ═══════════════════════════════════════════════════════════
    // RENDER PAGE
    // ═══════════════════════════════════════════════════════════
    function renderPage() {
        renderFiltres();
        renderListe();

        const skel = document.getElementById('cmSkeleton');
        if (skel) {
            skel.style.transition = 'opacity 0.3s';
            skel.style.opacity = '0';
            setTimeout(() => skel.remove(), 300);
        }

        document.getElementById('cmContent').style.display = 'block';
    }

    function renderFiltres() {
        const bar = document.getElementById('cmStatsBar');
        if (!bar) return;

        const total = COMMANDES.length;
        const filtresDisponibles = [];

        if (total > 0) {
            filtresDisponibles.push({ key: 'all', label: 'Toutes', icon: null, count: total });
        }

        Object.entries(GROUPES_FILTRES).forEach(([key, groupe]) => {
            const count = COMMANDES.filter(c => groupe.statuts.includes(c.statut)).length;
            if (count > 0) {
                filtresDisponibles.push({
                    key,
                    label: groupe.label,
                    icon: groupe.icon,
                    count
                });
            }
        });

        if (filtresDisponibles.length === 0) {
            bar.innerHTML = '';
            return;
        }

        if (currentFilter !== 'all' && !filtresDisponibles.find(f => f.key === currentFilter)) {
            currentFilter = 'all';
        }

        bar.innerHTML = filtresDisponibles.map(f => `
            <div class="cm-stat-pill ${currentFilter === f.key ? 'active' : ''}"
                 data-filter="${f.key}"
                 onclick="setFilter('${f.key}', this)">
                ${f.icon ? `<i class="fas ${f.icon}"></i> ` : ''}${f.label}
                <span class="count">${f.count}</span>
            </div>
        `).join('');
    }

    function applyFilter(liste) {
        if (currentFilter === 'all') return liste;
        const groupe = GROUPES_FILTRES[currentFilter];
        if (!groupe) return liste;
        return liste.filter(c => groupe.statuts.includes(c.statut));
    }

    function renderListe() {
        const content = document.getElementById('cmContent');
        const filtered = applyFilter(COMMANDES);

        if (filtered.length === 0) {
            content.innerHTML = renderEmpty();
        } else {
            content.innerHTML = filtered.map(c => renderCard(c)).join('');
        }
    }

    // ═══════════════════════════════════════════════════════════
    // ÉTAPES TIMELINE SELON MODE + STATUT
    // ═══════════════════════════════════════════════════════════
    // ═══════════════════════════════════════════════════════════
    // TIMELINE — alimentée par le SERVEUR (detail.etapes)
    // Le front n'invente plus les étapes : il affiche celles
    // calculées côté serveur (seule source de vérité).
    // états : fait | en_cours | a_venir | sans_objet | echec
    // ═══════════════════════════════════════════════════════════
    const ICONES_ETAPE = {
        recu: 'fa-check',
        accepte: 'fa-check',
        en_route: 'fa-truck',
        arrive: 'fa-bell',
        paiement: 'fa-money-bill-wave',
        livree: 'fa-flag-checkered',
        client_arrive: 'fa-person-walking',
        paiement_verifie: 'fa-shield-halved',
        termine: 'fa-flag-checkered',
        refuse: 'fa-times',
        refusee: 'fa-times',

        // ⭐ Mode 3 — prépaiement
        expedie: 'fa-truck-fast',
        livre: 'fa-circle-check',
        litige: 'fa-triangle-exclamation'
    };

    function renderTimeline(c) {
        const etapes = (c.detail && c.detail.etapes) || [];

        // Repli : si le serveur n'a rien fourni, on n'affiche rien
        if (!etapes.length) return '';

        const isRefuse = c.statut === 'refuse';
        const estFini = etapes.every(e => e.etat === 'fait' || e.etat === 'sans_objet');

        // ─── Remplissage de la barre de progression ───
        let currentIndex = etapes.findIndex(e => e.etat === 'en_cours');
        if (currentIndex === -1) {
            // Aucune étape en cours → dernière étape faite
            const dernierFait = etapes.map(e => e.etat === 'fait').lastIndexOf(true);
            currentIndex = dernierFait >= 0 ? dernierFait : 0;
        }

        const fillPercent = isRefuse ? 0
            : estFini ? 100
            : (currentIndex / Math.max(etapes.length - 1, 1)) * 100;

        const stepsHtml = etapes.map(e => {
            let state = '';
            let icon = ICONES_ETAPE[e.cle] || 'fa-circle';

            if (e.etat === 'fait') {
                state = 'done';
                icon = 'fa-check';
            } else if (e.etat === 'en_cours') {
                // Le marcheur reste sur l'étape « en route »
                state = (e.cle === 'en_route' || e.cle === 'client_arrive') ? 'walking' : 'current';
                icon = (e.cle === 'en_route' || e.cle === 'client_arrive') ? 'fa-walking' : icon;
            } else if (e.etat === 'echec') {
                state = 'refuse';
                icon = 'fa-times';
            } else if (e.etat === 'sans_objet') {
                state = 'sans-objet';
                icon = 'fa-minus';
            }

            const date = e.date ? formatHeureCourte(e.date) : '';

            return `
                <div class="cmd-step ${state}" ${e.note ? `title="${escapeHtml(e.note)}"` : ''}>
                    <div class="cmd-step-dot"><i class="fas ${icon}"></i></div>
                    <div class="cmd-step-label">${escapeHtml(e.label)}</div>
                    ${date ? `<div class="cmd-step-date">${date}</div>` : ''}
                </div>
            `;
        }).join('');

        return {
            stepsHtml,
            fillPercent,
            wrapperClass: estFini ? 'done' : (isRefuse ? 'refuse' : '')
        };
    }

    function formatHeureCourte(d) {
        if (!d) return '';
        const x = new Date(d);
        if (isNaN(x.getTime())) return '';
        const p = n => String(n).padStart(2, '0');
        return `${p(x.getDate())}/${p(x.getMonth() + 1)} ${p(x.getHours())}:${p(x.getMinutes())}`;
    }

    // ═══════════════════════════════════════════════════════════
    // RENDER CARTE
    // ═══════════════════════════════════════════════════════════
    function renderCard(c) {
        const statut = getStatutInfo(c.statut);
        const mode = getModeInfo(c.mode_commande);
        const isNew = newCommandeId === c.id;
        const isRefuse = c.statut === 'refuse';
        const isMode2 = c.mode_commande === 2;

        const nbProduits = parseInt(c.nb_produits) || 1;
        const totalUnites = parseInt(c.quantite) || 1;
        const image = c.premiere_image || c.produit_image;

        // ─── Timeline fournie par le serveur ───
        const tl = renderTimeline(c);
        const fillPercent = tl ? tl.fillPercent : 0;
        const stepsHtml = tl ? tl.stepsHtml : '';
        const wrapperClass = tl ? tl.wrapperClass : '';

        const isFinal = c.statut === 'colis_livre_recupere' || c.statut === 'paye_et_recupere';

        // Bandeau rendez-vous boutique (Mode 2 acceptée)
        const showRdv = isMode2 && (c.statut === 'accepte' || c.statut === 'paye_et_recupere_pret');
        const rdvHtml = showRdv ? `
            <div class="cmd-rdv">
                <i class="fas fa-walking"></i>
                <span>Rendez-vous à la boutique pour payer et récupérer votre colis</span>
            </div>
        ` : '';

        // Couleur montant selon statut
        const amountClass = isFinal ? 'cmd-amount green' : 'cmd-amount';

        return `
            <div class="cmd-card status-${statut.class}" onclick="openDetail(${c.id})">
                ${isNew ? `<div class="cm-new-badge"><i class="fas fa-star"></i> Nouveau</div>` : ''}

                <div class="cmd-head">
                    <div class="cmd-head-left">
                        <div class="cmd-shop-name">
                            ${escapeHtml(c.vendeur_nom_boutique || 'Boutique')}
                            <i class="fas fa-check-circle"></i>
                        </div>
                        <div class="cmd-ref">
                            ${escapeHtml(c.reference)}
                            <span class="mode-pill ${mode.class}">
                                <i class="fas ${mode.icon}"></i> ${mode.label}
                            </span>
                        </div>
                    </div>
                    <span class="cmd-badge ${statut.class}">
                        <i class="fas ${statut.icon}"></i> ${statut.label}
                    </span>
                </div>

                <div class="cmd-timeline-h ${wrapperClass}">
                    <div class="line-bg"></div>
                    <div class="line-fill" style="width: ${fillPercent}%;"></div>
                    ${stepsHtml}
                </div>

                ${rdvHtml}

                <div class="cmd-info-row" ${showRdv ? 'style="margin-top:12px;"' : ''}>
                    <div class="cmd-thumb">
                        ${image ? `<img src="${escapeHtml(image)}" alt="">` : '<i class="fas fa-image"></i>'}
                        <span class="cmd-thumb-count">${nbProduits}</span>
                    </div>
                    <div class="cmd-info">
                        <div class="cmd-info-lbl"><i class="fas fa-box"></i> Articles</div>
                        <div class="cmd-info-val">
                            ${nbProduits} article${nbProduits > 1 ? 's' : ''}
                            ${totalUnites !== nbProduits ? ` · ${totalUnites} unités` : ''}
                        </div>
                    </div>
                    <div class="cmd-info-right">
                        <div class="${amountClass}">${formatFCFA(c.montant_total)} F</div>
                        <div class="cmd-date">${formatDateCourt(c.created_at)}</div>
                    </div>
                </div>
            </div>
        `;
    }

    // ═══════════════════════════════════════════════════════════
    // EMPTY
    // ═══════════════════════════════════════════════════════════
    function renderEmpty() {
        if (COMMANDES.length === 0) {
            return `
                <div class="cm-empty">
                    <div class="cm-empty-icon"><i class="fas fa-receipt"></i></div>
                    <h3>Aucune commande</h3>
                    <p>Vous n'avez pas encore passé de commande sur VirtMark.</p>
                    <button class="cm-empty-btn" onclick="window.location.href='/market'">
                        <i class="fas fa-store"></i> Explorer le marché
                    </button>
                </div>
            `;
        }

        const labels = {
            en_cours: 'Aucune commande en cours',
            livre: 'Aucune commande terminée',
            refuse: 'Aucune commande refusée'
        };

        return `
            <div class="cm-empty">
                <div class="cm-empty-icon"><i class="fas fa-filter"></i></div>
                <h3>${labels[currentFilter] || 'Aucun résultat'}</h3>
                <p>Aucune commande ne correspond à ce filtre.</p>
            </div>
        `;
    }

    function showError() {
        const content = document.getElementById('cmContent');

        content.innerHTML = `
            <div class="cm-empty">
                <div class="cm-empty-icon" style="background:#fcebea; color:#dc3545;">
                    <i class="fas fa-exclamation-circle"></i>
                </div>
                <h3>Erreur de chargement</h3>
                <p>Impossible de charger vos commandes. Réessayez.</p>
                <button class="cm-empty-btn" onclick="location.reload()">
                    <i class="fas fa-sync-alt"></i> Recharger
                </button>
            </div>
        `;

        const skel = document.getElementById('cmSkeleton');
        if (skel) skel.style.display = 'none';

        content.style.display = 'block';
    }

    // ═══════════════════════════════════════════════════════════
    // ACTIONS
    // ═══════════════════════════════════════════════════════════
    window.setFilter = function (filter, el) {
        currentFilter = filter;
        document.querySelectorAll('.cm-stat-pill').forEach(p => p.classList.remove('active'));
        if (el) el.classList.add('active');
        renderListe();
        window.scrollTo({ top: 0, behavior: 'smooth' });
    };

    window.openDetail = function (id) {
        const commande = COMMANDES.find(c => c.id === id);
        if (!commande) return;

        if (commande.mode_commande === 2) {
            window.location.href = `/detailcom2.html?id=${id}`;
        } else if (commande.mode_commande === 3) {
            // ⭐ Mode 3 — prépaiement
            window.location.href = `/detailcom3.html?id=${id}`;
        } else {
            window.location.href = `/detailcom.html?id=${id}`;
        }
    };

    // ═══════════════════════════════════════════════════════════
    // INIT
    // ═══════════════════════════════════════════════════════════
    document.addEventListener('DOMContentLoaded', () => {
        loadCommandes();
    });

})();
