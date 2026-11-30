// --- siteService.js ---
// Mise en ligne d'un projet : un lien par projet (virttech.site/l/<slug>/),
// rattaché au compte et activable / désactivable.
//
// Chaque publication enregistre aussi une version « mise en ligne » dans la
// table versions (voir routes/sites.js), pour retrouver ce qui était en ligne.

const { pool } = require('../database');
const { verifierFichiers } = require('./sauvegardeService');

const MOTIF_SLUG = /^[a-z0-9][a-z0-9-]{1,58}[a-z0-9]$/;

function erreur(status, message) {
    const err = new Error(message);
    err.status = status;
    return err;
}

function verifierSlug(slug) {
    const propre = String(slug || '').trim().toLowerCase();

    if (!MOTIF_SLUG.test(propre)) {
        throw erreur(400, "Nom du site invalide : 3 à 60 caractères, minuscules, chiffres et tirets.");
    }

    return propre;
}

function verifierProjet(projetId) {
    const propre = String(projetId || '').trim();

    if (!/^[A-Za-z0-9_-]{4,60}$/.test(propre)) {
        throw erreur(400, "Projet invalide.");
    }

    return propre;
}

async function siteDuProjet(userId, projetId) {
    const res = await pool.query(
        'SELECT * FROM sites WHERE user_id = $1 AND projet_id = $2',
        [userId, projetId]
    );

    return res.rows[0] || null;
}

// Publication (première fois) ou mise à jour du site du projet
async function publierProjet(userId, donnees) {
    const projetId = verifierProjet(donnees && donnees.projetId);
    const commit = String((donnees && donnees.commit) || '').trim();
    const nomProjet = String((donnees && donnees.nomProjet) || 'Projet').trim().slice(0, 120) || 'Projet';

    if (commit.length < 3) {
        throw erreur(400, "Le message de mise en ligne doit faire au moins 3 caractères.");
    }

    if (commit.length > 100) {
        throw erreur(400, "Le message de mise en ligne doit faire 100 caractères maximum.");
    }

    const fichiers = donnees && donnees.fichiers;
    const noms = verifierFichiers(fichiers);

    const entree = String((donnees && donnees.entree) || 'index.html').trim() || 'index.html';

    if (noms.indexOf(entree) === -1) {
        throw erreur(400, "La page d'accueil doit faire partie du projet.");
    }

    const existant = await siteDuProjet(userId, projetId);
    let slug;

    if (existant) {
        // Un seul lien par projet : le nom est figé après la première publication
        slug = existant.slug;

        await pool.query(
            `UPDATE sites
                SET entree = $2, fichiers = $3, nom = $4, commit_msg = $5,
                    actif = TRUE, maj_le = CURRENT_TIMESTAMP
              WHERE id = $1`,
            [existant.id, entree, fichiers, nomProjet, commit]
        );
    } else {
        slug = verifierSlug(donnees && donnees.slug);

        const pris = await pool.query('SELECT 1 FROM sites WHERE slug = $1', [slug]);

        if (pris.rows.length) {
            throw erreur(409, "Ce nom de site est déjà pris. Choisis-en un autre.");
        }

        await pool.query(
            `INSERT INTO sites (slug, user_id, projet_id, nom, commit_msg, entree, fichiers, actif)
             VALUES ($1, $2, $3, $4, $5, $6, $7, TRUE)`,
            [slug, userId, projetId, nomProjet, commit, entree, fichiers]
        );
    }

    const site = await siteDuProjet(userId, projetId);

    return {
        site: {
            slug: site.slug,
            nom: site.nom,
            entree: site.entree,
            actif: site.actif,
            commit: site.commit_msg,
            publie_le: site.publie_le,
            maj_le: site.maj_le,
            url: '/l/' + site.slug + '/',
            page: '/l/' + site.slug + '/' + site.entree,
            nombre_fichiers: Object.keys(site.fichiers || {}).length
        },
        commit: commit,
        premiere: !existant
    };
}

async function infosProjet(userId, projetId) {
    const propre = verifierProjet(projetId);
    const site = await siteDuProjet(userId, propre);

    if (!site) return { site: null };

    return {
        site: {
            slug: site.slug,
            nom: site.nom,
            entree: site.entree,
            actif: site.actif,
            commit: site.commit_msg,
            publie_le: site.publie_le,
            maj_le: site.maj_le,
            vues: site.vues,
            url: '/l/' + site.slug + '/',
            page: '/l/' + site.slug + '/' + site.entree,
            nombre_fichiers: Object.keys(site.fichiers || {}).length
        }
    };
}

// Activer / désactiver : désactivé = la page répond 404
async function basculerActif(userId, projetId, actif) {
    const propre = verifierProjet(projetId);

    const res = await pool.query(
        `UPDATE sites SET actif = $3, maj_le = CURRENT_TIMESTAMP
          WHERE user_id = $1 AND projet_id = $2
          RETURNING slug, actif`,
        [userId, propre, !!actif]
    );

    if (!res.rows.length) throw erreur(404, "Aucun site en ligne pour ce projet.");

    return { slug: res.rows[0].slug, actif: res.rows[0].actif };
}

async function supprimerProjet(userId, projetId) {
    const propre = verifierProjet(projetId);

    const res = await pool.query(
        'DELETE FROM sites WHERE user_id = $1 AND projet_id = $2 RETURNING slug',
        [userId, propre]
    );

    if (!res.rows.length) throw erreur(404, "Aucun site en ligne pour ce projet.");

    return { supprime: res.rows[0].slug };
}

// --- Service des fichiers publiés (/l/<slug>/...) ---
async function lireFichier(slug, chemin) {
    const res = await pool.query('SELECT entree, fichiers, actif FROM sites WHERE slug = $1', [String(slug)]);
    if (!res.rows.length) return null;

    const site = res.rows[0];

    // Site désactivé : la page répond 404
    if (site.actif === false) return null;

    let nom = String(chemin || '').replace(/^\/+/, '');
    if (!nom) nom = site.entree;

    const contenu = site.fichiers[nom];
    if (contenu === undefined) return null;

    return { nom, contenu, entree: site.entree };
}

async function compterVue(slug) {
    await pool.query('UPDATE sites SET vues = vues + 1 WHERE slug = $1 AND actif = TRUE', [String(slug)]);
}

module.exports = { publierProjet, infosProjet, basculerActif, supprimerProjet, lireFichier, compterVue };
