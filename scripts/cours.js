#!/usr/bin/env node
// --- scripts/cours.js ---
// Outil en ligne de commande pour créer et gérer les cours depuis le dépôt,
// sans passer par la page Admin.
//
//   node scripts/cours.js lister
//   node scripts/cours.js fichiers
//   node scripts/cours.js pousser data/cours/installer-dsh.html
//   node scripts/cours.js pousser-tout
//   node scripts/cours.js voir installer-dsh
//   node scripts/cours.js demo data/cours/installer-dsh.html
//   node scripts/cours.js supprimer installer-dsh --oui
//
// Un fichier de cours est du HTML avec un en-tête en commentaire :
//   <!--
//   slug: installer-dsh
//   titre: Installer DeepSeek Harness (DSH)
//   ordre: 100
//   visible: true
//   -->
// Le slug est facultatif : par défaut, c'est le nom du fichier.

const fs = require('fs');
const path = require('path');
const service = require('../services/coursService');
const { pool } = require('../database');

const DOSSIER = path.join(__dirname, '..', 'data', 'cours');

function lireEntete(texte) {
    const trou = texte.match(/^\s*<!--([\s\S]*?)-->/);

    if (!trou) return { entete: {}, contenu: texte.trim() };

    const entete = {};

    trou[1].split('\n').forEach(function (ligne) {
        const m = ligne.match(/^\s*([a-zA-Z]+)\s*:\s*(.*?)\s*$/);
        if (m) entete[m[1].toLowerCase()] = m[2];
    });

    return { entete: entete, contenu: texte.slice(trou[0].length).trim() };
}

function analyser(fichier) {
    const texte = fs.readFileSync(fichier, 'utf8');
    const { entete, contenu } = lireEntete(texte);

    const slug = (entete.slug || path.basename(fichier, path.extname(fichier))).trim();
    const titre = (entete.titre || '').trim();
    const ordre = entete.ordre !== undefined ? Number(entete.ordre) : 0;
    const visible = entete.visible === undefined ? true : !/^(false|non|0)$/i.test(entete.visible);

    if (!titre) throw new Error(fichier + " : il manque « titre: » dans l'en-tête.");
    if (!contenu) throw new Error(fichier + " : le contenu est vide.");

    return { fichier, slug, titre, ordre, visible, contenu };
}

function compterContenu(contenu) {
    return {
        taille: contenu.length,
        blocs: (contenu.match(/class="bloc-code"/g) || []).length,
        titres: (contenu.match(/<h[234]\b/g) || []).length,
        listes: (contenu.match(/<(ul|ol)\b/g) || []).length
    };
}

async function pousser(cours, options) {
    const visible = options.visible !== undefined ? options.visible : cours.visible;

    await service.creer({
        slug: cours.slug,
        titre: cours.titre,
        contenu: cours.contenu,
        ordre: cours.ordre
    });

    await service.modifier(cours.slug, { visible: visible });

    const stats = compterContenu(cours.contenu);

    console.log(
        `✓ ${cours.slug} — « ${cours.titre} »\n` +
        `  ordre ${cours.ordre} · ${visible ? 'visible' : 'masqué'} · ` +
        `${stats.taille} car. · ${stats.titres} titres · ${stats.listes} listes · ${stats.blocs} blocs de code`
    );
}

function listerFichiers() {
    if (!fs.existsSync(DOSSIER)) return [];

    return fs.readdirSync(DOSSIER)
        .filter(function (f) {
            // les fichiers qui commencent par _ sont des modèles : jamais publiés
            return /\.html?$/i.test(f) && f.charAt(0) !== '_';
        })
        .map(function (f) { return path.join(DOSSIER, f); })
        .sort();
}

async function commandeLister() {
    const cours = await service.listerTous();

    if (!cours.length) {
        console.log("Aucun cours en base.");
        return;
    }

    console.log(`${cours.length} cours en base :\n`);

    const vues = await pool.query('SELECT slug, vues, length(contenu) AS taille FROM cours');

    cours.forEach(function (c) {
        const info = vues.rows.find(function (v) { return v.slug === c.slug; }) || {};
        console.log(
            `  ${String(c.ordre).padStart(3)} | ${c.slug.padEnd(24)} | ${c.visible ? 'visible' : 'masqué '} | ` +
            `${String(info.vues || 0).padStart(4)} ouvertures | ${String(info.taille || 0).padStart(6)} car. | ${c.titre}`
        );
    });

    console.log(`\nFichiers dans data/cours : ${listerFichiers().length}`);
}

async function commandeVoir(slug) {
    const cours = await service.lire(slug);
    const stats = compterContenu(cours.contenu);

    console.log(`« ${cours.titre} » (${cours.slug}) — ordre ${cours.ordre}`);
    console.log(`${stats.taille} caractères · ${stats.titres} titres · ${stats.listes} listes · ${stats.blocs} blocs de code`);
}

// Page d'aperçu : montre le cours comme il s'affichera dans le slide, sans toucher à la base
function commandeDemo(fichier) {
    const cours = analyser(path.resolve(fichier));
    const stats = compterContenu(cours.contenu);
    const titre = cours.titre.replace(/&/g, '&amp;').replace(/</g, '&lt;');

    const page = `<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>Aperçu — ${titre}</title>
<meta name="robots" content="noindex, nofollow">

<link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css">
<link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/prism/1.29.0/themes/prism-tomorrow.min.css">
<link rel="stylesheet" href="/css/style.css">
<link rel="stylesheet" href="/css/header.css">
<link rel="stylesheet" href="/css/historique.css">
<link rel="stylesheet" href="/css/cours.css">

<style>
    .apercu-bandeau {
        max-width: 900px;
        margin: 24px auto 0;
        padding: 14px 18px;
        border: 1px solid #e5ebef;
        border-left: 4px solid #D4AF37;
        border-radius: 12px;
        background: #fff;
        font-size: .85rem;
        color: #3F4C55;
        line-height: 1.6;
    }
    .apercu-bandeau strong { color: #161F27; }
    .apercu-bandeau code { background: #f1f4f6; padding: 1px 5px; border-radius: 4px; }
    .slide-panel.ouvert { position: relative; transform: none; visibility: visible; margin: 18px auto 40px; max-width: 900px; height: auto; max-height: none; border-radius: 18px; box-shadow: 0 18px 50px rgba(16,24,32,.14); }
    .slide-header { border-radius: 18px 18px 0 0; }
</style>
</head>
<body>

<script src="/js/header.js"></script>

<div class="apercu-bandeau">
    <strong>Aperçu avant publication.</strong> Ceci est la page de relecture du cours « ${titre} »
    (${stats.taille} caractères, ${stats.titres} sections, ${stats.blocs} blocs de code).
    Le cours n'est pas encore en base : rien n'a été publié.
</div>

<div class="slide-panel ouvert" role="dialog" aria-labelledby="slide-title">
    <div class="slide-header">
        <h3 id="slide-title">${titre}</h3>
        <a class="btn-fermer-slide" href="/cours" aria-label="Retour aux cours">
            <i class="fa-solid fa-xmark"></i>
        </a>
    </div>
    <div class="slide-contenu" id="slide-contenu">
${cours.contenu}
    </div>
</div>

<script>window.Prism = window.Prism || {}; window.Prism.manual = true;</script>
<script src="https://cdnjs.cloudflare.com/ajax/libs/prism/1.29.0/prism.min.js"></script>
<script>
(function () {
    var zone = document.getElementById('slide-contenu');

    if (window.Prism && Prism.highlightAllUnder) {
        try { Prism.highlightAllUnder(zone); } catch (e) { /* texte brut */ }
    }

    zone.querySelectorAll('.bloc-code').forEach(function (bloc) {
        var bouton = document.createElement('button');
        bouton.type = 'button';
        bouton.className = 'btn-copier-code';
        bouton.innerHTML = '<i class="fa-regular fa-copy" aria-hidden="true"></i> Copier';

        bouton.addEventListener('click', function () {
            var code = bloc.querySelector('code');
            var texte = code ? code.textContent : bloc.textContent;

            function ok() {
                bouton.innerHTML = '<i class="fa-solid fa-check" aria-hidden="true"></i> Copié';
                setTimeout(function () {
                    bouton.innerHTML = '<i class="fa-regular fa-copy" aria-hidden="true"></i> Copier';
                }, 1600);
            }

            if (navigator.clipboard) navigator.clipboard.writeText(texte).then(ok).catch(ok);
            else ok();
        });

        bloc.appendChild(bouton);
    });
})();
</script>

</body>
</html>`;

    const cible = path.join(__dirname, '..', 'public', 'demo-cours-' + cours.slug + '.html');
    fs.writeFileSync(cible, page, 'utf8');

    console.log(`✓ aperçu écrit : public/demo-cours-${cours.slug}.html`);
    console.log(`  ${stats.taille} car. · ${stats.titres} sections · ${stats.blocs} blocs de code`);
    console.log(`  ouvre-le sur http://localhost:3000/demo-cours-${cours.slug}`);
}

async function main() {
    const args = process.argv.slice(2);
    const commande = args[0];
    const options = {};

    args.forEach(function (a) {
        const m = a.match(/^--visible=(true|false|oui|non)$/i);
        if (m) options.visible = !/^(false|non)$/i.test(m[1]);
    });

    if (!commande || commande === 'aide' || commande === '--help') {
        console.log(fs.readFileSync(__filename, 'utf8').split('\n').slice(2, 20).join('\n').replace(/^\/\/ ?/gm, ''));
        return;
    }

    if (commande === 'lister') {
        await commandeLister();
        return;
    }

    if (commande === 'voir') {
        await commandeVoir(args[1]);
        return;
    }

    if (commande === 'demo') {
        if (!args[1]) throw new Error("Indique le fichier du cours (ex. data/cours/installer-dsh.html).");
        commandeDemo(args[1]);
        return;
    }

    if (commande === 'fichiers') {
        const fichiers = listerFichiers();

        if (!fichiers.length) {
            console.log("Aucun cours dans data/cours.");
            return;
        }

        console.log(`${fichiers.length} fichier(s) de cours :`);
        fichiers.forEach(function (f) { console.log("  " + path.basename(f)); });
        return;
    }

    if (commande === 'pousser') {
        if (!args[1]) throw new Error("Indique le fichier à pousser.");
        await pousser(analyser(path.resolve(args[1])), options);
        return;
    }

    if (commande === 'pousser-tout') {
        const fichiers = listerFichiers();

        if (!fichiers.length) {
            console.log("Aucun fichier .html dans data/cours.");
            return;
        }

        for (const fichier of fichiers) {
            await pousser(analyser(fichier), options);
        }
        return;
    }

    if (commande === 'supprimer') {
        if (!args[1]) throw new Error("Indique le slug à supprimer.");
        if (!args.includes('--oui')) throw new Error("Ajoute --oui pour confirmer la suppression.");

        const r = await service.supprimer(args[1]);
        console.log("✓ supprimé : " + r.slug);
        return;
    }

    throw new Error("Commande inconnue : " + commande);
}

main()
    .then(function () { return pool.end(); })
    .catch(function (e) {
        console.error("✗ " + e.message);
        process.exit(1);
    });
