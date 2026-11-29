// --- routes/sites.js ---
// API de publication + service des sites à /l/<slug>/...

const path = require('path');
const express = require('express');
const router = express.Router();
const service = require('../services/siteService');

const TYPES = {
    '.html': 'text/html; charset=utf-8',
    '.htm': 'text/html; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.txt': 'text/plain; charset=utf-8',
    '.md': 'text/plain; charset=utf-8',
    '.svg': 'image/svg+xml',
    '.xml': 'application/xml; charset=utf-8'
};

function gerer(fonction) {
    return async function (req, res) {
        try {
            const resultat = await fonction(req);
            res.json({ succes: true, ...resultat });
        } catch (e) {
            const status = e.status || 500;
            if (status >= 500) console.error("[sites]", e.message);
            res.status(status).json({ succes: false, message: e.message });
        }
    };
}

router.post('/', gerer(async (req) => {
    return await service.publier(req.body || {});
}));

router.get('/:slug', gerer(async (req) => {
    const site = await service.infos(req.params.slug);
    if (!site) throw Object.assign(new Error("Site introuvable."), { status: 404 });
    return { site };
}));

router.post('/:slug/recuperer', gerer(async (req) => {
    return await service.recuperer(req.params.slug, String((req.body || {}).code || ""));
}));

router.delete('/:slug', gerer(async (req) => {
    return await service.supprimer(req.params.slug, String((req.body || {}).code || ""));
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
                '<h1>Page introuvable</h1><p>Cette page n\'existe pas dans ce site.</p>'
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
