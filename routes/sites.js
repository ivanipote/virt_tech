// --- routes/sites.js ---
// Mise en ligne d'un projet : API (/api/sites) + service des pages (/l/<slug>/...)

const path = require('path');
const express = require('express');
const router = express.Router();
const service = require('../services/siteService');
const versions = require('../services/versionService');

const TYPES = {
    '.html': 'text/html; charset=utf-8',
    '.htm': 'text/html; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.mjs': 'text/javascript; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.txt': 'text/plain; charset=utf-8',
    '.md': 'text/plain; charset=utf-8',
    '.csv': 'text/csv; charset=utf-8',
    '.yaml': 'text/plain; charset=utf-8',
    '.yml': 'text/plain; charset=utf-8',
    '.svg': 'image/svg+xml',
    '.xml': 'application/xml; charset=utf-8'
};

function gerer(fonction) {
    return async function (req, res) {
        try {
            const userId = req.utilisateur ? req.utilisateur.id : null;

            if (!userId) {
                return res.status(401).json({ succes: false, message: "Connexion requise." });
            }

            const resultat = await fonction(req, userId);
            res.json({ succes: true, ...resultat });
        } catch (e) {
            const status = e.status || 500;
            if (status >= 500) console.error("[sites]", e.message);
            res.status(status).json({ succes: false, message: e.message });
        }
    };
}

// Publier / mettre à jour le site du projet
router.post('/', gerer(async (req, userId) => {
    const corps = req.body || {};
    const resultat = await service.publierProjet(userId, corps);

    // « Sauvegarde de la dernière version mise en ligne » :
    // chaque publication laisse une version dans la table versions.
    let version = null;

    try {
        const enregistrement = await versions.enregistrer(userId, {
            projetId: corps.projetId,
            nomProjet: corps.nomProjet,
            entree: resultat.site.entree,
            commentaire: 'Mise en ligne : ' + resultat.commit,
            instantane: {
                files: corps.fichiers,
                dossiers: [],
                ouverts: [resultat.site.entree],
                actif: resultat.site.entree,
                dossiersFermes: []
            }
        });

        version = enregistrement.version;
    } catch (e) {
        // La mise en ligne reste valable même si la version n'a pas pu être rangée
        console.error('[sites] version de mise en ligne :', e.message);
    }

    return {
        site: resultat.site,
        premiere: resultat.premiere,
        version: version
    };
}));

// État du site d'un projet
router.get('/', gerer(async (req, userId) => {
    return await service.infosProjet(userId, req.query.projet);
}));

// Activer / désactiver (désactivé = 404)
router.post('/activer', gerer(async (req, userId) => {
    const corps = req.body || {};
    return await service.basculerActif(userId, corps.projetId, corps.actif);
}));

// Supprimer le site du projet (les versions, elles, restent)
router.delete('/projet/:projetId', gerer(async (req, userId) => {
    return await service.supprimerProjet(userId, req.params.projetId);
}));

// --- Service des fichiers publiés ---
async function servir(req, res) {
    const slug = req.params.slug;
    const chemin = (req.path || '/').replace(/^\/+/, '');

    try {
        // Toujours terminer par « / » pour que les chemins relatifs fonctionnent
        if (!chemin && req.originalUrl.slice(-1) !== '/') {
            return res.redirect('/l/' + slug + '/');
        }

        if (!chemin) await service.compterVue(slug);

        const fichier = await service.lireFichier(slug, chemin);

        if (!fichier) {
            return res.status(404).type('text/html; charset=utf-8').send(
                '<!DOCTYPE html><meta charset="utf-8"><title>Page introuvable</title>' +
                '<h1>Page introuvable</h1><p>Cette page n\'existe pas, ou ce site n\'est pas en ligne.</p>'
            );
        }

        const extension = path.extname(fichier.nom).toLowerCase();
        const type = TYPES[extension] || 'text/plain; charset=utf-8';

        res.setHeader('Content-Type', type);
        res.setHeader('Content-Security-Policy', "sandbox allow-scripts allow-forms allow-popups allow-modals");
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Cache-Control', 'no-cache');
        res.send(fichier.contenu);
    } catch (e) {
        console.error("[sites] service :", e.message);
        res.status(500).type('text/plain; charset=utf-8').send("Erreur du serveur.");
    }
}

module.exports = { router, servir };
