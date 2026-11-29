// ================================================================
// FICHIER : VirtMarket/js/detailcom3.js
// DESCRIPTION : Suivi d'une commande Mode 3 (prépaiement)
//
//   Écrans selon le statut :
//     en_attente → « En attente du vendeur »
//     accepte    → « À payer » + bouton paiement
//     paye       → « En préparation » + message vendeur
//     expedie    → « En route » + 3 boutons
//     livre      → « Terminée »
//     litige     → « Problème signalé »
//
// API : GET  /api/client/commande/mode3/client/:id
//       POST /api/client/commande/mode3/client/:id/confirmer
//       POST /api/client/commande/mode3/client/:id/signaler
//       GET  /api/client/commande/mode3/client/:id/whatsapp
// VERSION : 1.0
// ================================================================

(function () {
    'use strict';

    let CMD = null;
    let VENDEUR = null;
    let ETAT = null;
    let LITIGE = null;
    let MOTIFS = [];
    let motifChoisi = null;
    let suivantAuto = null;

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
            return new Date(d).toLocaleString('fr-FR', {
                day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit'
            });
        } catch (e) { return ''; }
    }

    function getId() {
        const p = new URLSearchParams(window.location.search);
        const n = parseInt(p.get('id'));
        return isNaN(n) ? null : n;
    }

    async function api(url, options = {}) {
        const res = await fetch(url, {
            credentials: 'include',
            headers: { 'Content-Type': 'application/json' },
            ...options
        });

        if (res.status === 401) {
            window.location.href = '/login';
            return { ok: false, status: 401, data: null };
        }

        let data = null;
        try { data = await res.json(); } catch (e) { data = null; }

        return { ok: res.ok, status: res.status, data };
    }

    window.retour = function () {
        if (document.referrer && document.referrer.includes(window.location.host)) {
            history.back();
        } else {
            window.location.href = '/commandes.html';
        }
    };

    // ═══════════════════════════════════════════════════════════
    // CHARGEMENT
    // ═══════════════════════════════════════════════════════════
    async function charger() {
        const id = getId();

        if (!id) {
            afficherErreur('Commande introuvable', 'Aucun identifiant dans l\'adresse.');
            return;
        }

        const { ok, data } = await api(
            `${VL.config.apiBase}/api/client/commande/mode3/client/${id}`
        );

        if (!ok || !data || !data.success) {
            afficherErreur(
                'Commande indisponible',
                data?.error || 'Cette commande n\'existe pas ou ne vous appartient pas.'
            );
            return;
        }

        CMD = data.commande;
        VENDEUR = data.vendeur;
        ETAT = data.etat;
        LITIGE = data.litige;

        if ($('d3Ref')) $('d3Ref').textContent = CMD.reference || '';

        // Charger les motifs (une seule fois)
        if (!MOTIFS.length) await chargerMotifs();

        rendre();
        planifierRafraichissement();
    }

    async function chargerMotifs() {
        try {
            const res = await fetch(`${VL.config.apiBase}/api/client/commande/mode3/infos`);
            const data = await res.json();
            if (data.success && data.motifs) MOTIFS = data.motifs;
        } catch (e) {
            console.warn('⚠️ Motifs:', e);
        }
    }

    /**
     * Rafraîchit la page toutes les 45 s si la commande est active.
     * (utile quand le vendeur expédie pendant que le client regarde)
     */
    function planifierRafraichissement() {
        if (suivantAuto) clearTimeout(suivantAuto);

        const actifs = ['en_attente', 'accepte', 'paye', 'expedie'];
        if (!CMD || !actifs.includes(CMD.statut)) return;

        suivantAuto = setTimeout(() => {
            charger().catch(() => {});
        }, 45000);
    }

    // ═══════════════════════════════════════════════════════════
    // RENDU
    // ═══════════════════════════════════════════════════════════
    function rendre() {
        const s = CMD.statut;

        let html = '';

        // ⭐ 0. BLOC LITIGE — le détail du signalement (tous statuts)
        //    Affiché dès qu'un litige existe, même résolu, pour que
        //    le client voie le motif et l'issue.
        if (LITIGE) {
            html += renderLitige();
        }

        // ⭐ 1. TIMELINE DE STATUT — où en est la commande ?
        html += renderTimelineStatut(CMD);

        // ⭐ 2. TIMELINE D'ACTION — que dois-je faire ?
        html += renderTimelineAction(CMD);

        // Message du vendeur (après expédition)
        if (CMD.mode3_message_vendeur && ['expedie', 'livre', 'livre_auto'].includes(s)) {
            html += `
                <div class="d3-message">
                    <div class="d3-message-head">
                        <i class="fas fa-comment-dots"></i> Message du vendeur
                    </div>
                    <div class="d3-message-txt">${escapeHtml(CMD.mode3_message_vendeur)}</div>
                </div>`;
        }

        // Compte à rebours (24 h)
        if (s === 'expedie' && ETAT?.heures_restantes !== null && ETAT?.heures_restantes !== undefined) {
            html += `
                <div class="d3-chrono">
                    <div class="d3-chrono-ico"><i class="fas fa-clock"></i></div>
                    <div class="d3-chrono-txt">
                        <div class="d3-chrono-titre">Confirmation dans ${ETAT.heures_restantes} h</div>
                        <div class="d3-chrono-sub">
                            Sans action de votre part, la commande sera validée automatiquement.
                        </div>
                    </div>
                </div>`;
        }

        html += renderActions();
        html += renderMontants();
        html += renderLivraison();

        $('d3Main').innerHTML = html;
    }

    // ═══════════════════════════════════════════════════════════
    // ⭐ TIMELINE DE STATUT — 5 étapes
    //
    //   ⚠️ RÈGLE : une étape est FRANCHIE seulement quand son
    //      ACTION est FAITE. Il n'y a PAS d'étape « en cours ».
    //      Elle est soit franchie (fait), soit à venir (a_venir),
    //      soit en échec (echec).
    // ═══════════════════════════════════════════════════════════
    const ICONES_ETAPE = {
        recu: 'fa-paper-plane',
        accepte: 'fa-check',
        paiement: 'fa-money-bill-wave',
        expedie: 'fa-truck-fast',
        livre: 'fa-box-open',
        refuse: 'fa-times',
        litige: 'fa-triangle-exclamation',
        rembourse: 'fa-rotate-left'
    };

    function renderTimelineStatut(cmd) {
        const etapes = (cmd.detail && cmd.detail.etapes) || [];
        if (!etapes.length) return '';

        // ⭐ On se base sur les ÉTAPES, pas sur le statut de la commande :
        //    une commande « refuse » peut avoir une étape « Remboursé ».
        const enEchec = etapes.some(e => e.etat === 'echec');

        // ─── Remplissage : jusqu'à la dernière étape FRANCHIE ───
        const dernierFait = etapes.map(e => e.etat === 'fait').lastIndexOf(true);
        const indexFait = dernierFait >= 0 ? dernierFait : 0;

        // La barre s'arrête au milieu de l'étape franchie
        const fillPercent = enEchec
            ? 0
            : (etapes.length > 1
                ? (indexFait / (etapes.length - 1)) * 82
                : 0);

        const stepsHtml = etapes.map(e => {
            let state = 'avenir';
            let icon = ICONES_ETAPE[e.cle] || 'fa-circle';

            if (e.etat === 'fait') {
                state = 'done';
                icon = 'fa-check';
            } else if (e.etat === 'echec') {
                state = 'echec';
                icon = 'fa-times';
            }

            const date = e.date ? formatHeureCourte(e.date) : '';

            return `
                <div class="d3-step ${state}" ${e.note ? `title="${escapeHtml(e.note)}"` : ''}>
                    <div class="d3-step-dot"><i class="fas ${icon}"></i></div>
                    <div class="d3-step-label">${escapeHtml(e.label)}</div>
                    ${date ? `<div class="d3-step-date">${date}</div>` : ''}
                </div>
            `;
        }).join('');

        const estFini = etapes.every(e => e.etat === 'fait');
        const classe = enEchec ? 'echec' : (estFini ? 'done' : '');

        return `
            <div class="d3-tl-statut ${classe}">
                <div class="d3-tl-head">
                    <i class="fas fa-route"></i> Suivi de la commande
                </div>
                <div class="d3-tl-steps">
                    <div class="d3-tl-line"></div>
                    <div class="d3-tl-fill" style="width:${fillPercent}%"></div>
                    ${stepsHtml}
                </div>
            </div>
        `;
    }

    function formatHeureCourte(d) {
        if (!d) return '';
        const x = new Date(d);
        if (isNaN(x.getTime())) return '';
        const p = n => String(n).padStart(2, '0');
        return `${p(x.getDate())}/${p(x.getMonth() + 1)} ${p(x.getHours())}:${p(x.getMinutes())}`;
    }

    // ═══════════════════════════════════════════════════════════
    // ⭐ TIMELINE D'ACTION — TEXTE SEUL
    //
    //   Le serveur fournit le texte ET le responsable (qui agit).
    //   Le front ne l'invente jamais.
    // ═══════════════════════════════════════════════════════════
    function renderTimelineAction(cmd) {
        const a = cmd.detail && cmd.detail.action;
        if (!a) return '';

        // Petite étiquette indiquant QUI doit agir
        const quiLabel = {
            client:  'À vous d\'agir',
            vendeur: 'En attente du vendeur',
            systeme: 'VirtMark intervient',
            null:    null
        }[a.qui] || null;

        return `
            <div class="d3-tl-action ${escapeHtml(a.cls)}">
                <div class="d3-tl-action-ico"><i class="fas ${escapeHtml(a.ico)}"></i></div>
                <div class="d3-tl-action-corps">
                    ${quiLabel ? `<div class="d3-tl-action-qui">${escapeHtml(quiLabel)}</div>` : ''}
                    <div class="d3-tl-action-txt">${escapeHtml(a.txt)}</div>
                </div>
            </div>
        `;
    }

    // ─── Les boutons d'action ───
    function renderActions() {
        const s = CMD.statut;
        const boutons = [];

        // Payer
        if (s === 'accepte') {
            boutons.push(`
                <button class="d3-action d3-action-payer" onclick="allerPayer()">
                    <div class="d3-action-ico"><i class="fas fa-lock"></i></div>
                    <div class="d3-action-txt">
                        <div class="d3-action-titre">Payer ${fcfa(CMD.montant_total)} F</div>
                        <div class="d3-action-sub">Paiement sécurisé — remise incluse</div>
                    </div>
                    <i class="fas fa-chevron-right"></i>
                </button>`);
        }

        // J'ai reçu + WhatsApp (après expédition)
        if (s === 'expedie') {
            boutons.push(`
                <button class="d3-action d3-action-recu" onclick="demanderConfirmation()">
                    <div class="d3-action-ico"><i class="fas fa-circle-check"></i></div>
                    <div class="d3-action-txt">
                        <div class="d3-action-titre">J'ai reçu mon colis</div>
                        <div class="d3-action-sub">Confirmez pour clôturer la commande</div>
                    </div>
                    <i class="fas fa-chevron-right"></i>
                </button>`);

            boutons.push(`
                <button class="d3-action d3-action-wa" onclick="ouvrirWhatsApp()">
                    <div class="d3-action-ico"><i class="fab fa-whatsapp"></i></div>
                    <div class="d3-action-txt">
                        <div class="d3-action-titre">Contacter le vendeur</div>
                        <div class="d3-action-sub">Une question ? Échangez sur WhatsApp</div>
                    </div>
                    <i class="fas fa-chevron-right"></i>
                </button>`);
        }

        // Signaler (après délai)
        if (ETAT?.peut_signaler && !LITIGE && s !== 'litige') {
            boutons.push(`
                <button class="d3-action d3-action-signal" onclick="ouvrirSignal()">
                    <div class="d3-action-ico"><i class="fas fa-triangle-exclamation"></i></div>
                    <div class="d3-action-txt">
                        <div class="d3-action-titre">Signaler un problème</div>
                        <div class="d3-action-sub">VirtMark et le vendeur seront alertés</div>
                    </div>
                    <i class="fas fa-chevron-right"></i>
                </button>`);
        }

        if (!boutons.length) return '';

        return `<div class="d3-actions">${boutons.join('')}</div>`;
    }

    // ─── Litige en cours ───
    // ═══════════════════════════════════════════════════════════
    // BLOC LITIGE — le détail du signalement
    //
    //   Complète la timeline d'action : ici on montre le MOTIF
    //   et la description, avec la couleur du statut.
    //
    //   statut : ouvert | en_analyse | resolu
    //   decision : payer_vendeur | rembourser_client
    // ═══════════════════════════════════════════════════════════
    function renderLitige() {
        const l = LITIGE || {};
        const motif = MOTIFS.find(m => m.id === l.motif);

        const resolu = l.statut === 'resolu';
        const enAnalyse = l.statut === 'en_analyse';
        const clientGagne = l.decision === 'rembourser_client';

        // Titre + classe selon l'état
        let titre, classe, ico;

        if (!resolu) {
            titre = enAnalyse ? 'Litige en cours d\'analyse' : 'Signalement en cours';
            classe = enAnalyse ? 'analyse' : 'ouvert';
            ico = enAnalyse ? 'fa-magnifying-glass' : 'fa-triangle-exclamation';
        } else if (clientGagne) {
            titre = 'Litige clôturé — vous avez été remboursé';
            classe = 'gagne';
            ico = 'fa-rotate-left';
        } else {
            titre = 'Litige clôturé — signalement non retenu';
            classe = 'perdu';
            ico = 'fa-circle-xmark';
        }

        // Message de contexte
        let contexte = '';

        if (!resolu) {
            contexte = enAnalyse
                ? 'Notre équipe analyse votre dossier. Le virement au vendeur reste suspendu.'
                : 'Notre équipe va examiner votre dossier et vous tiendra informé. ' +
                  'Le virement au vendeur est suspendu.';
        } else if (clientGagne) {
            const net = l.remboursement_net || 0;
            const frais = l.remboursement_frais || 0;

            contexte = l.remboursement_effectue
                ? `Vous avez été remboursé de <strong>${fcfa(net)} F</strong>.` +
                  (frais > 0 ? ` (${fcfa(frais)} F de frais Jèko déduits)` : '') +
                  `<br><span class="d3-litige-note">Les frais de livraison sont non remboursables.</span>`
                : 'Votre remboursement est en cours de traitement.';
        } else {
            contexte = 'Après vérification, votre signalement n\'a pas été retenu. ' +
                       'Veuillez contacter le service client pour plus de détails.';
        }

        return `
            <div class="d3-litige ${classe}">
                <div class="d3-litige-head">
                    <i class="fas ${ico}"></i>
                    ${escapeHtml(titre)}
                </div>
                <div class="d3-litige-txt">
                    Motif : <strong>${escapeHtml(motif ? motif.label : l.motif || '—')}</strong>
                    ${l.description ? `<br>« ${escapeHtml(l.description)} »` : ''}
                    <br><br>
                    ${contexte}
                </div>
            </div>`;
    }

    // ─── Montants ───
    function renderMontants() {
        const remise = CMD.remise_client || 0;

        return `
            <div class="d3-card">
                <div class="d3-card-title"><i class="fas fa-receipt"></i> Détail du paiement</div>

                <div class="d3-row">
                    <span class="d3-row-label">Produits</span>
                    <span class="d3-row-value">${fcfa(CMD.montant_produits)} F</span>
                </div>

                ${remise > 0 ? `
                    <div class="d3-row">
                        <span class="d3-row-label">
                            <i class="fas fa-tag" style="color:#22c55e;"></i>
                            Remise Mode 3
                        </span>
                        <span class="d3-row-value remise">− ${fcfa(remise)} F</span>
                    </div>` : ''}

                <div class="d3-row">
                    <span class="d3-row-label">
                        <i class="fas fa-truck"></i> Livraison
                    </span>
                    <span class="d3-row-value ${CMD.montant_livraison === 0 ? 'gratuit' : ''}">
                        ${CMD.montant_livraison === 0 ? 'Gratuite' : fcfa(CMD.montant_livraison) + ' F'}
                    </span>
                </div>

                <div class="d3-row total">
                    <span class="d3-row-label">Total à payer</span>
                    <span class="d3-row-value">${fcfa(CMD.montant_total)} F</span>
                </div>
            </div>`;
    }

    // ─── Livraison ───
    function renderLivraison() {
        const morceaux = [CMD.adresse_livraison, CMD.commune_livraison]
            .map(x => (x || '').trim()).filter(Boolean);

        const adresse = [...new Set(morceaux)].join(', ');

        return `
            <div class="d3-card">
                <div class="d3-card-title"><i class="fas fa-location-dot"></i> Livraison</div>
                <div class="d3-livraison">
                    ${adresse
                        ? `<i class="fas fa-map-marker-alt"></i> ${escapeHtml(adresse)}<br>`
                        : ''}
                    <i class="fas fa-user"></i> ${escapeHtml(CMD.nom_client || '')}
                    ${VENDEUR ? `<br><i class="fas fa-store"></i> ${escapeHtml(VENDEUR.nom_boutique || '')}` : ''}
                </div>
            </div>`;
    }

    // ═══════════════════════════════════════════════════════════
    // ACTIONS
    // ═══════════════════════════════════════════════════════════

    // ─── Payer ───
    window.allerPayer = function () {
        window.location.href = `/virtpay.html?id=${CMD.id}`;
    };

    // ─── WhatsApp ───
    window.ouvrirWhatsApp = async function () {
        const { ok, data } = await api(
            `${VL.config.apiBase}/api/client/commande/mode3/client/${CMD.id}/whatsapp`
        );

        if (!ok || !data || !data.success) {
            alert(data?.error || 'Numéro du vendeur indisponible');
            return;
        }

        window.open(data.whatsapp, '_blank');
    };

    // ─── Confirmer la réception ───
    window.demanderConfirmation = function () {
        $('confTitre').textContent = 'Confirmer la réception ?';
        $('confTxt').innerHTML = `
            En confirmant, vous indiquez avoir bien reçu votre colis.<br>
            Le vendeur sera payé et la commande sera clôturée.
        `;

        const btn = $('confBtn');
        btn.onclick = confirmerReception;

        $('ovConfirm').classList.add('open');
    };

    async function confirmerReception() {
        const btn = $('confBtn');
        btn.disabled = true;
        btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> …';

        try {
            const { ok, data } = await api(
                `${VL.config.apiBase}/api/client/commande/mode3/client/${CMD.id}/confirmer`,
                { method: 'POST' }
            );

            if (!ok || !data || !data.success) {
                alert(data?.error || 'Confirmation impossible');
                return;
            }

            fermerOverlay('ovConfirm');
            await charger();

        } finally {
            btn.disabled = false;
            btn.innerHTML = 'Confirmer';
        }
    }

    // ═══════════════════════════════════════════════════════════
    // SIDEBAR SIGNALEMENT
    // ═══════════════════════════════════════════════════════════
    window.ouvrirSignal = function () {
        motifChoisi = null;
        rendreMotifs();
        $('ovSignal').classList.add('open');
    };

    window.fermerSignal = function () {
        $('ovSignal').classList.remove('open');
    };

    function rendreMotifs() {
        const corps = $('d3SideBody');

        corps.innerHTML = `
            ${MOTIFS.map(m => `
                <div class="d3-motif" data-motif="${escapeHtml(m.id)}" onclick="choisirMotif('${escapeHtml(m.id)}')">
                    <div class="d3-motif-ico"><i class="fas ${escapeHtml(m.icone || 'fa-flag')}"></i></div>
                    <div class="d3-motif-label">${escapeHtml(m.label)}</div>
                    <div class="d3-motif-check"><i class="fas fa-check"></i></div>
                </div>
            `).join('')}

            <div class="d3-champ" id="d3ChampDesc" style="display:none;">
                <label class="d3-label">Décrivez le problème</label>
                <textarea class="d3-textarea" id="d3Desc" maxlength="1000"
                          placeholder="Expliquez ce qui s'est passé…"></textarea>
            </div>

            <div class="d3-info">
                <i class="fas fa-info-circle"></i>
                Votre signalement sera envoyé au <strong>vendeur</strong> et à
                <strong>VirtMark</strong>. Le virement au vendeur sera suspendu
                le temps de l'examen.
            </div>
        `;

        majBoutonEnvoyer();
    }

    window.choisirMotif = function (id) {
        motifChoisi = id;

        document.querySelectorAll('.d3-motif').forEach(el => {
            el.classList.toggle('selected', el.dataset.motif === id);
        });

        // Le motif « autre » ouvre le champ texte
        const motif = MOTIFS.find(m => m.id === id);
        const champ = $('d3ChampDesc');
        if (champ) champ.style.display = motif?.libre ? 'block' : 'none';

        if (motif?.libre) {
            setTimeout(() => $('d3Desc')?.focus(), 120);
        }

        majBoutonEnvoyer();
    };

    function majBoutonEnvoyer() {
        const btn = $('d3BtnEnvoyer');
        if (!btn) return;

        const motif = MOTIFS.find(m => m.id === motifChoisi);
        let ok = !!motifChoisi;

        // Le motif libre exige une description
        if (ok && motif?.libre) {
            const desc = $('d3Desc')?.value.trim() || '';
            ok = desc.length >= 5;
        }

        btn.disabled = !ok;
    }

    // Écouter la saisie dans le champ description
    document.addEventListener('input', e => {
        if (e.target && e.target.id === 'd3Desc') majBoutonEnvoyer();
    });

    window.envoyerSignalement = async function () {
        if (!motifChoisi) return;

        const btn = $('d3BtnEnvoyer');
        const desc = $('d3Desc')?.value.trim() || '';

        btn.disabled = true;
        btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Envoi…';

        try {
            const { ok, data } = await api(
                `${VL.config.apiBase}/api/client/commande/mode3/client/${CMD.id}/signaler`,
                {
                    method: 'POST',
                    body: JSON.stringify({
                        motif: motifChoisi,
                        description: desc || null
                    })
                }
            );

            if (!ok || !data || !data.success) {
                alert(data?.error || 'Signalement impossible');
                btn.disabled = false;
                btn.innerHTML = '<i class="fas fa-paper-plane"></i> Envoyer';
                return;
            }

            fermerSignal();
            await charger();

        } catch (err) {
            console.error('❌ Signalement:', err);
            alert('Erreur de connexion');
            btn.disabled = false;
            btn.innerHTML = '<i class="fas fa-paper-plane"></i> Envoyer';
        }
    };

    // ═══════════════════════════════════════════════════════════
    // OVERLAYS
    // ═══════════════════════════════════════════════════════════
    window.fermerOverlay = function (id) {
        const el = $(id);
        if (el) el.classList.remove('open');
    };

    window.fermerSiFond = function (event, id) {
        if (event.target.id === id) fermerOverlay(id);
    };

    document.addEventListener('keydown', e => {
        if (e.key !== 'Escape') return;
        document.querySelectorAll('.d3-ov.open').forEach(o => o.classList.remove('open'));
    });

    // ═══════════════════════════════════════════════════════════
    // ERREUR
    // ═══════════════════════════════════════════════════════════
    function afficherErreur(titre, txt) {
        $('d3Main').innerHTML = `
            <div class="d3-vide">
                <div class="d3-vide-ico"><i class="fas fa-box-open"></i></div>
                <div class="d3-vide-titre">${escapeHtml(titre)}</div>
                <div class="d3-vide-txt">${escapeHtml(txt)}</div>
                <a class="d3-vide-btn" href="/commandes.html">
                    <i class="fas fa-list"></i> Mes commandes
                </a>
            </div>`;
    }

    // ═══════════════════════════════════════════════════════════
    // INIT
    // ═══════════════════════════════════════════════════════════
    document.addEventListener('DOMContentLoaded', charger);

})();
