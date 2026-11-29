// ================================================================
// FICHIER : VirtMarket/js/notifications.js
// DESCRIPTION : Page notifications client
//
// API :
//   GET  /api/client/notifications          → liste
//   POST /api/client/notifications/:id/lire → marquer lue
//   POST /api/client/notifications/tout-lire
//
// ⭐ PRÉPARÉ POUR LE PUSH : chaque notification porte un type et un
//    lien. Le mapping type → icône/catégorie est centralisé ici et
//    servira aussi au service worker pour les push notifications.
// VERSION : 1.0
// ================================================================

(function () {
    'use strict';

    let NOTIFICATIONS = [];
    let filtreActif = 'tous';
    let chargementEnCours = false;

    const $ = id => document.getElementById(id);

    // ═══════════════════════════════════════════════════════════
    // ⭐ MAPPING DES TYPES — icône + couleur + catégorie
    //
    // Centralisé ici : la même table servira au push notification
    // (le service worker importera ce fichier ou le dupliquera).
    //
    // ⚠️ Le backend utilise parfois des variantes
    //    (commande_accepte / commande_acceptee / commande_accepté).
    //    On normalise AVANT de chercher dans la table.
    // ═══════════════════════════════════════════════════════════
    const TYPES = {
        // ─── Commandes ───
        commande_creee:       { ico: 'fa-receipt',            cat: 'commande' },
        commande_accepte:     { ico: 'fa-check',              cat: 'commande' },
        commande_acceptee:    { ico: 'fa-check',              cat: 'commande' },
        commande_refuse:      { ico: 'fa-ban',                cat: 'commande' },
        commande_refusee:     { ico: 'fa-ban',                cat: 'commande' },
        commande_en_cours_expedition: { ico: 'fa-truck-fast', cat: 'commande' },
        commande_colis_arrive:{ ico: 'fa-bell',               cat: 'commande' },
        commande_colis_livre_recupere: { ico: 'fa-box-open',  cat: 'commande' },
        commande_recuperee:   { ico: 'fa-flag-checkered',     cat: 'commande' },
        commande_livree:      { ico: 'fa-truck-fast',         cat: 'commande' },
        nouvelle_commande:    { ico: 'fa-shopping-cart',      cat: 'commande' },

        // ─── Paiement ───
        paiement_recu:        { ico: 'fa-money-bill-wave',    cat: 'commande' },
        commande_payee:       { ico: 'fa-money-check-dollar', cat: 'commande' },

        // ─── Récupération boutique ───
        rappel_recuperation:  { ico: 'fa-clock',              cat: 'commande' },
        client_arrive:        { ico: 'fa-person-walking',     cat: 'commande' },

        // ─── Retours / livraison ───
        retour_demande:       { ico: 'fa-rotate-left',        cat: 'commande' },
        echec_livraison:      { ico: 'fa-triangle-exclamation', cat: 'commande' },

        // ─── Annonces ───
        annonce:              { ico: 'fa-bullhorn',           cat: 'annonce' },
        nouvelle_annonce:     { ico: 'fa-bullhorn',           cat: 'annonce' },
        nouvelle_annonce_vendeur: { ico: 'fa-bullhorn',       cat: 'annonce' },
        annonce_speciale:     { ico: 'fa-star',               cat: 'annonce' },

        // ─── Divers ───
        message_admin:        { ico: 'fa-comment-dots',       cat: 'autre' },
        solde_credite:        { ico: 'fa-coins',              cat: 'autre' }
    };

    const ICONE_DEFAUT = 'fa-bell';

    /**
     * Trouve l'info d'un type, en tolérant les variantes.
     */
    function infoType(type) {
        if (!type) return { ico: ICONE_DEFAUT, cat: 'autre' };

        const t = String(type).toLowerCase().trim();

        // 1. Correspondance exacte
        if (TYPES[t]) return TYPES[t];

        // 2. Recherche par préfixe (commande_xxx)
        const trouve = Object.keys(TYPES).find(k => t.startsWith(k) || k.startsWith(t));
        if (trouve) return TYPES[trouve];

        // 3. Repli par mot-clé
        if (t.includes('annonce'))  return { ico: 'fa-bullhorn', cat: 'annonce' };
        if (t.includes('paiement')) return { ico: 'fa-money-bill-wave', cat: 'commande' };
        if (t.includes('commande')) return { ico: 'fa-shopping-cart', cat: 'commande' };
        if (t.includes('retrait'))  return { ico: 'fa-paper-plane', cat: 'autre' };
        if (t.includes('retour'))   return { ico: 'fa-rotate-left', cat: 'commande' };

        return { ico: ICONE_DEFAUT, cat: 'autre' };
    }

    // ─── Couleur selon la priorité ───
    function classePriorite(p) {
        if (p === 'haute') return 'haute';
        if (p === 'moyenne') return 'moyenne';
        return 'basse';
    }

    // ═══════════════════════════════════════════════════════════
    // OUTILS
    // ═══════════════════════════════════════════════════════════
    function escapeHtml(s) {
        if (s === null || s === undefined) return '';
        return String(s)
            .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;').replace(/'/g, '&#039;');
    }

    function tempsRelatif(dateStr) {
        if (!dateStr) return '';
        const date = new Date(dateStr);
        if (isNaN(date.getTime())) return '';

        const sec = Math.floor((Date.now() - date.getTime()) / 1000);
        if (sec < 60) return "À l'instant";

        const min = Math.floor(sec / 60);
        if (min < 60) return `Il y a ${min} min`;

        const h = Math.floor(min / 60);
        if (h < 24) return `Il y a ${h}h`;

        const j = Math.floor(h / 24);
        if (j === 1) return 'Hier';
        if (j < 7) return `Il y a ${j} jours`;
        if (j < 30) return `Il y a ${Math.floor(j / 7)} sem.`;

        return date.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' });
    }

    async function api(url, options = {}) {
        const res = await fetch(url, {
            credentials: 'include',
            headers: { 'Content-Type': 'application/json' },
            ...options
        });
        let data = null;
        try { data = await res.json(); } catch (e) { data = null; }
        return { ok: res.ok, status: res.status, data };
    }

    window.retour = function () {
        if (document.referrer && document.referrer.includes(window.location.host)) {
            history.back();
        } else {
            window.location.href = '/market';
        }
    };

    // ═══════════════════════════════════════════════════════════
    // CHARGEMENT
    // ═══════════════════════════════════════════════════════════
    async function charger() {
        if (chargementEnCours) return;
        chargementEnCours = true;

        try {
            const { ok, status, data } = await api(
                `${VL.config.apiBase}/api/client/notifications?limit=100`
            );

            if (status === 401) {
                window.location.href = '/login';
                return;
            }

            if (!ok || !data || !data.success) {
                afficherErreur('Impossible de charger vos notifications');
                return;
            }

            NOTIFICATIONS = data.notifications || [];
            rendre();

        } catch (err) {
            console.error('❌ Erreur charger notifications:', err);
            afficherErreur('Erreur de connexion');
        } finally {
            chargementEnCours = false;
        }
    }

    // ═══════════════════════════════════════════════════════════
    // RENDU
    // ═══════════════════════════════════════════════════════════
    function rendre() {
        // ─── Filtrer ───
        let liste = NOTIFICATIONS;

        if (filtreActif === 'non-lu') {
            liste = liste.filter(n => !n.lu);
        } else if (filtreActif === 'commande') {
            liste = liste.filter(n => infoType(n.type).cat === 'commande');
        } else if (filtreActif === 'annonce') {
            liste = liste.filter(n => infoType(n.type).cat === 'annonce');
        }

        // ─── Compteurs ───
        const nonLues = NOTIFICATIONS.filter(n => !n.lu).length;

        $('nfSousTitre').textContent = nonLues > 0
            ? `${nonLues} non lue${nonLues > 1 ? 's' : ''}`
            : 'Tout est à jour';

        $('nfToutLire').disabled = nonLues === 0;

        // ─── Liste ───
        const zone = $('nfListe');

        if (!NOTIFICATIONS.length) {
            zone.innerHTML = `
                <div class="nf-vide">
                    <i class="fas fa-bell-slash"></i>
                    <div>Aucune notification</div>
                    <span>Vous recevrez ici les nouvelles de vos commandes.</span>
                </div>`;
            return;
        }

        if (!liste.length) {
            const messages = {
                'non-lu':   ['Aucune notification non lue', 'Vous êtes à jour !'],
                'commande': ['Aucune notification de commande', 'Passez une commande pour en recevoir.'],
                'annonce':  ['Aucune annonce', 'Les boutiques n\'ont rien publié pour l\'instant.']
            };
            const m = messages[filtreActif] || ['Aucun résultat', ''];

            zone.innerHTML = `
                <div class="nf-vide">
                    <i class="fas fa-filter"></i>
                    <div>${m[0]}</div>
                    <span>${m[1]}</span>
                </div>`;
            return;
        }

        zone.innerHTML = liste.map(n => {
            const info = infoType(n.type);
            const coul = classePriorite(n.priorite);

            return `
                <div class="nf-item ${!n.lu ? 'non-lu' : ''}" onclick="ouvrirNotif(${n.id})">
                    <div class="nf-ico ${coul}"><i class="fas ${info.ico}"></i></div>
                    <div class="nf-corps">
                        <div class="nf-titre">${escapeHtml(n.titre || 'Notification')}</div>
                        ${n.message ? `<div class="nf-msg">${escapeHtml(n.message)}</div>` : ''}
                        <div class="nf-date">
                            <i class="far fa-clock"></i> ${tempsRelatif(n.created_at)}
                        </div>
                    </div>
                    ${!n.lu
                        ? '<div class="nf-pastille"></div>'
                        : '<i class="fas fa-chevron-right nf-chevron"></i>'}
                </div>
            `;
        }).join('');
    }

    // ═══════════════════════════════════════════════════════════
    // ACTIONS
    // ═══════════════════════════════════════════════════════════
    window.changerFiltre = function (filtre, el) {
        filtreActif = filtre;
        document.querySelectorAll('.nf-filtre').forEach(b => b.classList.remove('active'));
        el.classList.add('active');
        rendre();
    };

    window.ouvrirNotif = async function (id) {
        const n = NOTIFICATIONS.find(x => x.id === id);
        if (!n) return;

        // ─── Marquer comme lue (optimiste : on affiche tout de suite) ───
        if (!n.lu) {
            n.lu = true;
            rendre();

            // Envoi au serveur en arrière-plan
            api(`${VL.config.apiBase}/api/client/notifications/${id}/lire`, { method: 'POST' })
                .catch(err => console.warn('⚠️ Marquer lue:', err));
        }

        // ─── Rediriger vers la page concernée ───
        if (n.lien) {
            window.location.href = n.lien;
        }
    };

    window.toutMarquerLu = async function () {
        const btn = $('nfToutLire');
        if (btn.disabled) return;

        btn.disabled = true;
        btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> …';

        // Optimiste
        NOTIFICATIONS.forEach(n => { n.lu = true; });
        rendre();

        try {
            await api(`${VL.config.apiBase}/api/client/notifications/tout-lire`, { method: 'POST' });
        } catch (err) {
            console.warn('⚠️ Tout marquer lu:', err);
        }

        btn.innerHTML = '<i class="fas fa-check-double"></i> Tout lire';
    };

    // ═══════════════════════════════════════════════════════════
    // ERREUR
    // ═══════════════════════════════════════════════════════════
    function afficherErreur(msg) {
        $('nfListe').innerHTML = `
            <div class="nf-erreur">
                <i class="fas fa-exclamation-triangle"></i>
                <div>${escapeHtml(msg)}</div>
                <span>Vérifiez votre connexion et réessayez.</span>
                <button onclick="location.reload()">Réessayer</button>
            </div>
        `;
    }

    // ═══════════════════════════════════════════════════════════
    // EXPOSITION POUR LE FUTUR PUSH
    //
    // Le service worker pourra réutiliser cette table pour choisir
    // l'icône et la destination d'une notification push.
    // ═══════════════════════════════════════════════════════════
    window.VLNotifTypes = {
        types: TYPES,
        info: infoType,
        icone: type => infoType(type).ico,
        categorie: type => infoType(type).cat
    };

    // ═══════════════════════════════════════════════════════════
    // INIT
    // ═══════════════════════════════════════════════════════════
    document.addEventListener('DOMContentLoaded', charger);

})();
