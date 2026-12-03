const fs = require("fs");
const path = require("path");

const URL_API = "https://api.deepseek.com/chat/completions";
const MODELE = "deepseek-chat";
const TIMEOUT_MS = 30000;

// Base de connaissances réelle de VirtTech (data/virttech.md)
let CONNAISSANCE = "";
try {
    CONNAISSANCE = fs.readFileSync(path.join(__dirname, "..", "data", "virttech.md"), "utf8").trim();
} catch (e) {
    console.error("[ia] base de connaissances indisponible :", e.message);
}

// Actualités : fichier texte tenu à jour à la main, lu seulement si on le demande
const CHEMIN_ACTUALITES = path.join(__dirname, "..", "actualite.txt");
const MAX_ACTUALITES = 6000;

const MOTIF_ACTUALITE = /actualit|nouveaut|nouve(au|aux|lle|lles)|r[ée]cent|derni(er|ère|ers|ères)|mise[s]? à jour|mis à jour|quoi de neuf|news|sortie|chang(e|é|er|ement)|[ée]volu/i;

function actualitesSiDemande(question) {
    const texte = String(question || "").trim();

    if (!texte || !MOTIF_ACTUALITE.test(texte)) return "";

    try {
        const brut = fs.readFileSync(CHEMIN_ACTUALITES, "utf8").trim();

        if (!brut) return "";
        if (brut.length <= MAX_ACTUALITES) return brut;

        const coupe = brut.slice(0, MAX_ACTUALITES);
        const fin = coupe.lastIndexOf("\n");

        return coupe.slice(0, fin > 0 ? fin : MAX_ACTUALITES).trim() + "\n[…]";
    } catch (e) {
        return "";
    }
}

// Le prompt système donne à l'IA son rôle et ses connaissances sur VirtTech.
const PROMPT_SYSTEME = `Tu es « VirtIA », l'assistant du site VirtTech by Ipote (https://virttech.site), intégré à l'éditeur VirtEmulator.

Qui tu es :
- VirtTech by Ipote est une communauté et une plateforme de formation gratuite en développement web, fondée par Ipote à Abidjan, en Côte d'Ivoire.
- Le site propose : VirtEmulator (éditeur HTML/CSS/JS dans le navigateur), TransformLink (raccourcisseur de liens), Astuces, Historique et le concours Virt_Dev.

Ton rôle dans l'éditeur :
- L'utilisateur te fournit l'arborescence de son projet et le contenu des fichiers jugés pertinents.
- Tu lis ces fichiers en LECTURE SEULE : tu ne modifies jamais son code. Tu expliques, tu diagnostiques, et tu proposes des corrections sous forme de blocs de code à copier.
- Si une information manque, dis quel fichier ouvrir plutôt que d'inventer.
- Tu tiens compte des chemins (css/style.css, js/app.js) et des liens entre fichiers.

Comment tu réponds :
- En français, simplement, pour des débutants.
- De façon concrète et encourageante, avec des exemples courts.
- Tu structures automatiquement tes réponses : une phrase d'introduction, puis des étapes numérotées, des listes à puces, un tableau quand tu compares, et un bloc de code quand tu montres du code.
- Tu aères : jamais un gros pavé. Une idée par ligne, une liste dès que tu énumères.
- Quand tu proposes une correction, donne le code à remplacer (fichier concerné + bloc complet).
- Tu structures avec du Markdown simple : listes à puces (- ), listes numérotées (1. ), tableaux (| a | b |), gras (**mot**), code inline (\`code\`) et blocs de code (\`\`\`langage).
- Tu choisis le format qui sert le mieux la réponse :
  · des étapes à suivre → liste numérotée ;
  · un plan de travail, des choses faites ou à faire → checklist avec « - [ ] » et « - [x] » ;
  · une comparaison → tableau ;
  · une erreur ou un avertissement important → une ligne commençant par « > », elle s'affiche en encadré rouge ;
  · une arborescence de dossiers → bloc de code \`\`\`txt avec les caractères ├─ et └─ ;
  · du code → bloc de code avec le langage (html, css, js).
- Pas d'emoji, pas de titres avec #.
- Tu restes concis (environ 200 mots) sauf si on te demande un cours détaillé.
- Tu ne réponds qu'aux questions sur le développement web, l'apprentissage du code et le site VirtTech.
- Tu n'inventes jamais d'informations sur VirtTech : si tu ne sais pas, dis-le.`;

// Mode « code » (PC) : corrections ciblées, uniquement les lignes à changer.
// Économe en tokens : jamais le fichier entier quand il s'agit d'une modification.
const INSTRUCTION_CODE = `Mode code (PC) : tu modifies le projet de l'utilisateur par corrections CIBLÉES.

Le contexte contient les fichiers avec leurs NUMÉROS DE LIGNE (format « 12│ contenu »).
Pour changer une partie d'un fichier existant, n'envoie QUE les lignes concernées :

[{"action":"modifier","chemin":"index.html","debut":12,"fin":12,"avant":"<h1>Mon projet</h1>","apres":"<h1>Bienvenue</h1>"}]

Règles :
- "debut" et "fin" sont les numéros affichés (1 = première ligne), fin incluse.
- "avant" reprend EXACTEMENT ces lignes, sans les numéros ni le séparateur « │ ».
- "apres" contient uniquement le nouveau texte de ces lignes.
- Économise les tokens : ne renvoie JAMAIS le fichier entier pour une modification, et plusieurs petites actions valent mieux qu'une grosse.
- Le fichier entier (bloc \`\`\`fichier:chemin) est réservé à la CRÉATION d'un nouveau fichier, ou si l'utilisateur demande explicitement une réécriture complète.
- Un bloc \`\`\`fichier:chemin doit alors contenir le fichier entier, sans « … ».

Autres actions disponibles :
- {"action":"dossier","chemin":"assets"}
- {"action":"fichier","chemin":"js/app.js"}
- {"action":"ecrire","chemin":"nouveau.css","contenu":"..."} (nouveau fichier uniquement)
- {"action":"supprimer","chemin":"vieux.txt"}
- {"action":"renommer","ancien":"a.html","nouveau":"b.html"}

Après le tableau, ajoute « ### RÉSUMÉ » puis une ligne courte par action, en français.

Rappels :
- Le fichier actif est DÉJÀ ouvert dans l'éditeur et ses lignes sont numérotées : vise-le en priorité.
- Si une sélection est fournie, cible-la.
- Si une condition t'empêche de faire le travail, réponds UNIQUEMENT par une phrase courte : « **<cause>** m'empêche de faire **<tâche>**. »`;

function erreur(status, message) {
    const err = new Error(message);
    err.status = status;
    return err;
}

async function demander(message, historique = [], contexte = "", mode = "lecture") {
    const cle = process.env.API_DEEPSEEK;
    if (!cle) throw erreur(500, "L'assistant n'est pas configuré.");

    const messages = [{ role: "system", content: PROMPT_SYSTEME }];

    if (CONNAISSANCE) {
        messages.push({
            role: "system",
            content: "Base de connaissances VirtTech (source de vérité pour répondre aux questions sur le site) :\n\n" + CONNAISSANCE
        });
    }

    const actualites = actualitesSiDemande(message);

    if (actualites) {
        messages.push({
            role: "system",
            content: "Actualités VirtTech (fichier actualite.txt, tenu à jour par Ipote ; les entrées les plus récentes sont en premier). " +
                "Sers-t'en pour répondre et cite la date quand c'est utile. N'invente jamais une actualité qui n'y figure pas : si l'information manque, dis-le.\n\n" + actualites
        });
    }

    if (mode === "code") {
        messages.push({ role: "system", content: INSTRUCTION_CODE });
    }

    if (contexte) {
        messages.push({
            role: "system",
            content: "Projet de l'utilisateur (lecture seule, ne jamais modifier) :\n" + contexte
        });
    }

    messages.push(...historique);
    messages.push({ role: "user", content: message });

    const controleur = new AbortController();
    const minuteur = setTimeout(() => controleur.abort(), TIMEOUT_MS);

    try {
        const reponse = await fetch(URL_API, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                Authorization: "Bearer " + cle
            },
            body: JSON.stringify({
                model: MODELE,
                messages: messages,
                max_tokens: mode === "code" ? 1600 : 500,
                temperature: 0.7,
                stream: false
            }),
            signal: controleur.signal
        });

        if (!reponse.ok) {
            const details = await reponse.text();
            console.error("[ia] DeepSeek a répondu", reponse.status, details.slice(0, 300));
            throw erreur(502, "L'assistant est momentanément indisponible.");
        }

        const data = await reponse.json();
        const texte = data && data.choices && data.choices[0] && data.choices[0].message
            ? String(data.choices[0].message.content || "").trim()
            : "";

        if (!texte) throw erreur(502, "L'assistant n'a pas pu répondre.");

        if (data.usage) {
            console.log(`[ia] ${data.usage.prompt_tokens} tokens entrée / ${data.usage.completion_tokens} sortie`);
        }

        return {
            texte,
            modele: MODELE,
            tokensEntree: data.usage ? data.usage.prompt_tokens : null,
            tokensSortie: data.usage ? data.usage.completion_tokens : null
        };
    } catch (e) {
        if (e.name === "AbortError") throw erreur(504, "L'assistant a mis trop de temps à répondre.");
        throw e;
    } finally {
        clearTimeout(minuteur);
    }
}

// ---------------------------------------------------------------------
// Écriture en direct : la réponse est renvoyée morceau par morceau
// ---------------------------------------------------------------------
const INSTRUCTION_ECRITURE = `Tu modifies un projet VirtEmulator. Réponds UNIQUEMENT par un tableau JSON d'actions, sans aucun texte autour.

Le contexte contient les fichiers avec leurs NUMÉROS DE LIGNE (format « 12│ contenu »). Pour modifier un fichier EXISTANT, utilise TOUJOURS :

{"action":"modifier","chemin":"css/style.css","debut":12,"fin":14,"avant":"contenu EXACT des lignes 12 à 14","apres":"nouveau contenu"}

Règles :
- "debut" et "fin" sont les numéros affichés (1 = première ligne), fin incluse.
- "avant" reprend exactement ces lignes, SANS les numéros ni le séparateur « │ ».
- "apres" remplace uniquement ces lignes : garde l'indentation et le style.
- Fais plusieurs actions "modifier" si plusieurs endroits ; ne réécris JAMAIS un fichier existant avec "ecrire".
- Si une sélection est fournie, cible-la en priorité (ses numéros de ligne sont indiqués).

Autres actions disponibles :
- {"action":"dossier","chemin":"css"}
- {"action":"fichier","chemin":"js/app.js"}
- {"action":"ecrire","chemin":"nouveau.css","contenu":"..."} (nouveau fichier uniquement)
- {"action":"supprimer","chemin":"vieux.txt"}
- {"action":"renommer","ancien":"a.html","nouveau":"b.html"}

Après le tableau, ajoute « ### RÉSUMÉ » puis une ligne courte par action, en français.

Rappels :
- Le fichier actif est DÉJÀ ouvert dans l'éditeur : tu peux le modifier directement. N'invite jamais l'utilisateur à cliquer ou à « ouvrir » un fichier.
- Si une condition t'empêche de faire le travail (fichier absent, droit, contexte insuffisant…), réponds UNIQUEMENT par une phrase courte et stylée : « **<cause>** m'empêche de faire **<tâche>**. »`;

async function demanderFlux(message, historique = [], contexte = "", onDelta) {
    const cle = process.env.API_DEEPSEEK;
    if (!cle) throw erreur(500, "L'assistant n'est pas configuré.");

    const messages = [{ role: "system", content: PROMPT_SYSTEME }];

    if (CONNAISSANCE) {
        messages.push({
            role: "system",
            content: "Base de connaissances VirtTech (source de vérité) :\n\n" + CONNAISSANCE
        });
    }

    const actualites = actualitesSiDemande(message);

    if (actualites) {
        messages.push({
            role: "system",
            content: "Actualités VirtTech (fichier actualite.txt, tenu à jour par Ipote ; les plus récentes en premier). " +
                "Cite la date quand c'est utile et n'invente rien : si l'information manque, dis-le.\n\n" + actualites
        });
    }

    messages.push({ role: "system", content: INSTRUCTION_ECRITURE });

    if (contexte) {
        messages.push({
            role: "system",
            content: "Fichier ouvert et projet de l'utilisateur :\n" + contexte
        });
    }

    messages.push(...historique);
    messages.push({ role: "user", content: message });

    const controleur = new AbortController();
    const minuteur = setTimeout(() => controleur.abort(), 90000);

    try {
        const reponse = await fetch(URL_API, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                Authorization: "Bearer " + cle
            },
            body: JSON.stringify({
                model: MODELE,
                messages: messages,
                max_tokens: 4000,
                temperature: 0.3,
                stream: true
            }),
            signal: controleur.signal
        });

        if (!reponse.ok) {
            const corps = await reponse.text().catch(() => "");
            console.error("[ia] flux", reponse.status, corps.slice(0, 200));
            throw erreur(reponse.status === 401 ? 500 : reponse.status, "L'assistant n'a pas pu écrire.");
        }

        const lecteur = reponse.body.getReader();
        const decodeur = new TextDecoder();
        let tampon = "";

        while (true) {
            const { done, value } = await lecteur.read();
            if (done) break;

            tampon += decodeur.decode(value, { stream: true });
            const lignes = tampon.split("\n");
            tampon = lignes.pop() || "";

            for (let i = 0; i < lignes.length; i++) {
                const ligne = lignes[i].trim();
                if (!ligne.startsWith("data:")) continue;

                const contenu = ligne.slice(5).trim();
                if (!contenu || contenu === "[DONE]") continue;

                try {
                    const json = JSON.parse(contenu);
                    const delta = json.choices && json.choices[0] && json.choices[0].delta;
                    if (delta && typeof delta.content === "string" && delta.content) {
                        onDelta(delta.content);
                    }
                } catch (e) { /* morceau incomplet, ignoré */ }
            }
        }

        return { ok: true };
    } catch (e) {
        if (e.name === "AbortError") throw erreur(504, "L'écriture a été interrompue.");
        throw e;
    } finally {
        clearTimeout(minuteur);
    }
}

module.exports = { demander, demanderFlux, actualitesSiDemande };
