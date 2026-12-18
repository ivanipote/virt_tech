// ==========================================================
//  SERVEUR VIRTTECH
//  ⚠ï¸ Ce fichier doit être enregistré en UTF-8 (sans BOM).
//  Dans VS Code : barre du bas → « UTF-8 » → bien vérifier.
// ==========================================================
require('dotenv').config();

const express = require('express');
const path = require('path');
const morgan = require('morgan');
const { envoyerAlerteVisites } = require('./services/alerteService');
const { initDB } = require('./database');
const { chargerUtilisateur, exigerConnexion } = require('./middleware/auth');

const app = express();
const PORT = process.env.PORT || 3000;

let compteurVisitesAccueil = 0;

// Derrière un proxy (Render, Heroku...) : req.ip = vraie IP du visiteur
// (nécessaire pour les limiteurs anti-abus des astuces)
app.set('trust proxy', 1);
app.disable('x-powered-by');

// Petit utilitaire pour envoyer une page du dossier "public"
const page = (nom) => (req, res) => res.sendFile(path.join(__dirname, 'public', nom));

// ==========================================
// LECTURE DU CORPS DES REQUÊTES
// ==========================================
// Les versions "Sauvegarder mon code" et la mise en ligne envoient tout le projet :
// limite plus large, déclarée AVANT le parseur global (sinon 50 ko max).
app.use('/api/versions', express.json({ limit: '3mb' }));
app.use('/api/sites', express.json({ limit: '3mb' }));
app.use('/api/projets', express.json({ limit: '3mb' }));
app.use('/api/conversations', express.json({ limit: '2mb' }));

app.use(express.json({ limit: '50kb' })); // assez pour 10 000 caractères de code
app.use(express.urlencoded({ extended: true }));

// ==========================================
// LOGS LISIBLES EN FRANÇAIS
// ==========================================
// Couleurs uniquement si la console les supporte (évite les "\x1b[32m" illisibles dans les logs Render)
const COULEURS_ACTIVES = process.stdout.isTTY || process.env.LOG_COULEURS === 'oui';
const couleur = (code, texte) => (COULEURS_ACTIVES ? `\x1b[${code}m${texte}\x1b[0m` : texte);

// Noms lisibles des routes. L'ordre compte : on teste du plus précis au plus général.
const NOMS_ROUTES = [
    ['/api/contact', 'API · Contact'],
    ['/api/shorten', 'API · Liens courts'],
    ['/api/astuces', 'API · Astuces'],
    ['/api/activites', 'API · Activités'],
    ['/api/ia', 'API · Assistant IA'],
    ['/api/auth', 'API · Connexion/Inscription'],
    ['/api/cours', 'API · Cours'],
    ['/api/sites', 'API · Sites publiés'],
    ['/api/sauvegardes', 'API · Sauvegardes'],
    ['/api/versions', 'API · Versions du code'],
    ['/api/projets', 'API · Projets'],
    ['/l/', 'Site publié'],
    ['/virt-dev', 'Résultats'],
    ['/historique', 'Page Historique'],
    ['/virtemulator', 'VirtEmulator'],
    ['/transformlink', 'TransformLink'],
    ['/astuces', 'Page Astuces'],
    ['/actualites', 'Page Actualités'],
    ['/apropos', 'Page À propos'],
    ['/admin-cours', 'Admin des cours'],
    ['/cours', 'Page Cours'],
    ['/contact', 'Page Contact'],
    ['/connexion', 'Page Connexion'],
    ['/inscription', 'Page Inscription'],
    ['/verification', 'Page Vérification'],
    ['/hommage', 'Page Hommage'],
    ['/demo-login', 'Démo Login'],
    ['/accueil', 'Accueil (redirection)']
];

function nommerRoute(urlComplete) {
    const chemin = urlComplete.split('?')[0];
    if (chemin === '/') return 'Accueil';
    for (const [debut, nom] of NOMS_ROUTES) {
        if (chemin === debut || chemin.startsWith(debut.endsWith('/') ? debut : debut + '/')) return nom;
    }
    return 'Lien court ' + chemin; // tout le reste = redirection d'un lien raccourci
}

function decrireStatut(code) {
    if (code >= 500) return couleur(31, `${code} Erreur serveur`);
    if (code >= 400) return couleur(33, `${code} Refusé/Introuvable`);
    if (code >= 300) return couleur(36, `${code} Redirection`);
    return couleur(32, `${code} OK`);
}

morgan.format('virttech', (tokens, req, res) => {
    const heure = new Date().toLocaleTimeString('fr-FR', {
        hour: '2-digit', minute: '2-digit', second: '2-digit', timeZone: 'Africa/Abidjan'
    });
    const ua = req.headers['user-agent'] || '';
    const appareil = /mobile|android|iphone|ipad|tablet/i.test(ua) ? 'ðŸ“± Mobile' : 'ðŸ’» PC';
    const duree = Math.round(parseFloat(tokens['response-time'](req, res)) || 0);

    return `[${heure}] ${appareil} | ${decrireStatut(res.statusCode)} | ${nommerRoute(req.originalUrl)} → ${req.method} ${req.originalUrl.split('?')[0]} (${duree} ms)`;
});

app.use(morgan('virttech', {
    // On n'affiche pas les fichiers de décor (CSS, JS, images...)
    skip: (req) => /^\/(css|js|participants)\//.test(req.path)
        || /\/(logo\.png|favicon\.ico)$/.test(req.path)
}));

// ==========================================
// FICHIERS STATIQUES
// ==========================================
// Fichiers HTML sensibles : jamais en accès direct
const FICHIERS_PROTEGES = [
    '/virtemulator.html', '/virtemulator-pc.html',
    '/cours.html', '/transformlink.html',
    '/astuces.html', '/historique.html'
];

app.use((req, res, next) => {
    if (!FICHIERS_PROTEGES.includes(req.path)) return next();

    chargerUtilisateur(req, res, () => {
        if (req.utilisateur) return next();
        return res.redirect('/connexion?suite=' + encodeURIComponent(req.path));
    });
});

app.use(express.static(path.join(__dirname, 'public')));

// Images de l'application VirtScan (dossier /apk à la racine)
app.use('/apk', function (req, res, next) {
    if (/\.apk$/i.test(req.path)) {
        return res.redirect('/telecharger/virtscan.apk');
    }
    next();
}, express.static(path.join(__dirname, 'apk')));

// ==========================================
// ROUTES DU SITE
// ==========================================

// Accueil avec compteur
app.get('/', (req, res) => {
    compteurVisitesAccueil++;
    console.log(`ðŸ‘€ Visite n°${compteurVisitesAccueil} sur l'accueil (alerte à 5)`);
    if (compteurVisitesAccueil >= 5) {
        envoyerAlerteVisites(compteurVisitesAccueil);
        compteurVisitesAccueil = 0;
    }
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.get('/accueil', (req, res) => res.redirect('/'));
app.get('/virt-dev', page('resultats.html'));
app.get('/virt-dev/resultat', page('resultats.html'));
app.get('/historique', page('historique.html'));
app.get('/cours', chargerUtilisateur, exigerConnexion, page('cours.html'));
app.get('/admin-cours', page('admin-cours.html'));
app.get('/demo-login', (req, res) => res.redirect('/demo-login/register.html'));
app.get('/virtscan', (req, res) => res.sendFile(path.join(__dirname, 'public', 'virtscan.html')));
app.get('/recorder', (req, res) => res.sendFile(path.join(__dirname, 'public', 'recorder.html')));
app.get('/manifest-recorder.webmanifest', (req, res) => {
    res.type('application/manifest+json');
    res.sendFile(path.join(__dirname, 'public', 'manifest-recorder.webmanifest'));
});
app.get('/inscription', (req, res) => res.sendFile(path.join(__dirname, 'public', 'auth', 'inscription.html')));
app.get('/connexion', (req, res) => res.sendFile(path.join(__dirname, 'public', 'auth', 'connexion.html')));
app.get('/verification', (req, res) => res.sendFile(path.join(__dirname, 'public', 'auth', 'verification.html')));
app.get('/contact', page('contact.html'));
app.get('/virtemulator', chargerUtilisateur, exigerConnexion, page('virtemulator.html'));
app.get('/virtemulator-pc', chargerUtilisateur, exigerConnexion, page('virtemulator-pc.html'));
app.get('/transformlink', chargerUtilisateur, exigerConnexion, page('transformlink.html'));
app.get('/hommage/mrAttoubre', page('hommage.html'));
app.get('/astuces', chargerUtilisateur, exigerConnexion, page('astuces.html'));

// Pages éditoriales
app.get('/actualites', page('actualites.html'));
app.get('/apropos', page('apropos.html'));

// ==========================================
// ROUTES API
// ==========================================
const contactRoutes = require('./routes/contact');
app.use('/api/contact', contactRoutes);

// Astuces AVANT le routeur de liens raccourcis monté sur '/'
// (ainsi aucune route générique ne peut intercepter /api/astuces/...)
const astucesRoutes = require('./routes/astuces');
const coursRoutes = require('./routes/cours');
const sitesRoutes = require('./routes/sites');
const sauvegardesRoutes = require('./routes/sauvegardes');
const authRoutes = require('./routes/auth');
const versionsRoutes = require('./routes/versions');
const projetsRoutes = require('./routes/projets');
const conversationsRoutes = require('./routes/conversations');
app.use('/api/astuces', chargerUtilisateur, astucesRoutes);
app.use('/api/cours', chargerUtilisateur, coursRoutes);
app.use('/api/sites', chargerUtilisateur, exigerConnexion, sitesRoutes.router);
app.use('/api/sauvegardes', chargerUtilisateur, exigerConnexion, sauvegardesRoutes);
app.use('/api/versions', chargerUtilisateur, exigerConnexion, versionsRoutes);
app.use('/api/projets', chargerUtilisateur, exigerConnexion, projetsRoutes);
app.use('/api/conversations', chargerUtilisateur, exigerConnexion, conversationsRoutes);
app.use('/api/auth', authRoutes.router);
app.use('/l/:slug', sitesRoutes.servir);

// Compteur de clics « Run » de la page Historique
const activitesRoutes = require('./routes/activites');
const telechargementsRoutes = require('./routes/telechargements');
const convertirRoutes = require('./routes/convertir');
const telechargerRoutes = require('./routes/telecharger');
app.use('/api/activites', activitesRoutes);
app.use('/api/telechargements', telechargementsRoutes);
app.use('/api/convertir', convertirRoutes);
app.use('/telecharger', telechargerRoutes);

// Assistant IA (mode texte)
const iaRoutes = require('./routes/ia');
app.use('/api/ia', chargerUtilisateur, exigerConnexion, iaRoutes);

const shortenRoutes = require('./routes/shorten');
app.use('/api/shorten', chargerUtilisateur, exigerConnexion, shortenRoutes);
app.use('/', shortenRoutes);

// ==========================================
// ERREUR 404 (page introuvable)
// ==========================================
app.use((req, res) => {
    // Pour l'API on répond en JSON, pour le reste on affiche la page 404
    if (req.originalUrl.startsWith('/api/')) {
        return res.status(404).json({ succes: false, message: "Route introuvable." });
    }
    res.status(404).sendFile(path.join(__dirname, 'public', '404.html'));
});

// ==========================================
// GESTION DES ERREURS (JSON invalide, corps trop gros, imprévus)
// ==========================================
app.use((err, req, res, next) => {
    if (err.type === 'entity.too.large') {
        console.warn(`⚠ï¸  Contenu trop volumineux refusé : ${req.method} ${req.originalUrl}`);
        return res.status(413).json({ succes: false, message: "Contenu trop volumineux." });
    }
    if (err.type === 'entity.parse.failed') {
        console.warn(`⚠ï¸  JSON invalide reçu : ${req.method} ${req.originalUrl}`);
        return res.status(400).json({ succes: false, message: "Requête invalide." });
    }
    console.error(`âŒ Erreur inattendue sur ${req.method} ${req.originalUrl} :`, err);
    res.status(500).json({ succes: false, message: "Erreur serveur." });
});

// Erreurs qui ne passent par aucune route : on les écrit clairement au lieu de planter en silence
process.on('unhandledRejection', (raison) => {
    console.error('âŒ Promesse rejetée non gérée :', raison);
});
process.on('uncaughtException', (erreur) => {
    console.error('âŒ Exception non interceptée :', erreur);
});

// ==========================================
// DÉMARRAGE
// ==========================================
initDB().then(() => {
    console.log('ðŸ—„ï¸  Base de données prête.');

    // Purge des échanges IA de plus de 90 jours (au démarrage, puis 1 fois par jour)
    const { purger } = require('./services/iaEchangeService');
    const purgerEchanges = () => {
        purger(90)
            .then((n) => { if (n > 0) console.log(`ðŸ§¹ ${n} échange(s) IA de plus de 90 jours supprimé(s).`); })
            .catch((e) => console.error('âŒ Purge des échanges IA impossible :', e.message));
    };
    purgerEchanges();
    setInterval(purgerEchanges, 24 * 60 * 60 * 1000).unref();

    app.listen(PORT, () => {
        console.log(`✅ Le serveur VirtTech tourne sur http://localhost:${PORT}`);
    });

    // Astuces de démarrage signées VirtTech (ajoutées une seule fois)
    require('./services/astucesSeed').semer()
        .then(() => console.log('ðŸ’¡ Astuces de démarrage vérifiées.'))
        .catch((e) => console.error('âŒ Astuces de démarrage impossibles :', e.message));
}).catch((e) => {
    console.error('âŒ Impossible de démarrer : la base de données ne répond pas :', e.message);
    process.exit(1);
});