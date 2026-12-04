// header.js
document.addEventListener("DOMContentLoaded", function() {
    const path = window.location.pathname.replace(/\/+$/, '') || '/';

    // 1. Nom + icône de la page affichés dans le header et la sidebar
    const PAGES = {
        '/':                    { nom: 'Accueil',      icone: 'fa-house' },
        '/accueil':             { nom: 'Accueil',      icone: 'fa-house' },
        '/cours':               { nom: 'Cours De Base', icone: 'fa-graduation-cap' },
        '/virtemulator':        { nom: 'VirtEmulator', icone: 'fa-code' },
        '/transformlink':       { nom: 'TransformLink', icone: 'fa-link' },
        '/astuces':             { nom: 'Astuces',      icone: 'fa-lightbulb' },
        '/virt-dev':            { nom: 'Virt_Dev',     icone: 'fa-trophy' },
        '/virt-dev/resultat':   { nom: 'Virt_Dev',     icone: 'fa-trophy' },
        '/actualites':          { nom: 'Actualités',   icone: 'fa-newspaper' },
        '/apropos':             { nom: 'À propos',     icone: 'fa-circle-info' },
        '/contact':             { nom: 'Contact',      icone: 'fa-envelope' },
        '/demo.html':           { nom: 'Démo',         icone: 'fa-flask' },
        '/hommage/mrAttoubre':  { nom: 'Hommage',      icone: 'fa-dove' } // NOUVEAU
    };
    const page = PAGES[path] || { nom: 'VirtTech', icone: 'fa-code' };
    const entetePage = `<span class="page-courante"><i class="fa-solid ${page.icone}" aria-hidden="true"></i><span>${page.nom}</span></span>`;

    // Accueil : le header tape le slogan, lettre par lettre
    const TEXTE_ACCUEIL = "</> VirtTech · De la première ligne au projet en ligne · Formation, apprentissage et échanges de projets tech.";
    const estAccueil = path === "/" || path === "/index.html" || path === "/accueil";

    const enteteBarre = estAccueil
        ? `<div class="entete-typo">
             <span class="typo-texte"><span class="typo-cible" id="typoCible"></span><span class="typo-curseur" aria-hidden="true"></span></span>
             <button class="typo-stop" id="typoStop" type="button" aria-pressed="false" aria-label="Arrêter l'animation"><i class="fa-solid fa-pause" aria-hidden="true"></i></button>
           </div>
           <span class="page-courante typo-mobile"><i class="fa-solid ${page.icone}" aria-hidden="true"></i><span>${page.nom}</span></span>`
        : entetePage;

    // 2. Détermination de l'onglet actif
    let actifAccueil = "";
    let actifCours = "";
    let actifResultats = "";
    let actifVirtEmulator = "";
    let actifTransformLink = "";
    let actifAstuces = "";
    let actifHommage = "";

    if (path === "/" || path === "/accueil") { actifAccueil = "actif"; }
    else if (path === "/cours") { actifCours = "actif"; }
    else if (path.includes("/virt-dev")) { actifResultats = "actif"; }
    else if (path === "/virtemulator") { actifVirtEmulator = "actif"; }
    else if (path === "/transformlink") { actifTransformLink = "actif"; }
    else if (path === "/astuces") { actifAstuces = "actif"; }
    else if (path === "/hommage/mrAttoubre") { actifHommage = "actif"; }

    // Onglets secondaires (boutons du bas)
    const actifActualites = path === "/actualites" ? "actif" : "";
    const actifApropos = path === "/apropos" ? "actif" : "";
    const actifContact = path === "/contact" ? "actif" : "";

    // 3. Injection du header
    const headerHTML = `
    <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css">
    
    <header class="top">
      <button class="burger" id="burger" aria-label="Ouvrir le menu" aria-expanded="false" aria-controls="side"><i></i>Menu</button>
      ${enteteBarre}
    </header>

    <div class="voile" id="voile"></div>

    <aside class="side" id="side" aria-label="Menu principal">
      <div class="side-tete">
        <div class="side-id">
          <div class="mini"><img src="/logo.png" alt="Logo VirtTech"></div>
          ${entetePage}
        </div>
        <button class="fermer" id="fermer" aria-label="Fermer le menu"><i class="fa-solid fa-xmark"></i></button>
      </div>

      <div class="side-corps">

      <div class="side-user" id="sideUser">
        <div class="side-user-ligne">
          <span class="side-avatar" aria-hidden="true">…</span>
          <span class="side-user-texte">
            <span class="side-user-nom">Chargement…</span>
            <span class="side-user-suite">Compte VirtTech</span>
          </span>
        </div>
      </div>
      
      <nav aria-label="Navigation principale">
        <ul>
          <li>
            <a href="/" class="${actifAccueil}">
                <span>Accueil</span>
                <i class="fa-solid fa-house"></i>
            </a>
          </li>
          <li>
            <a href="/cours" class="${actifCours}">
                <span>Cours De Base</span>
                <i class="fa-solid fa-clock-rotate-left"></i>
            </a>
          </li>
          <li>
            <a href="/virtemulator" class="${actifVirtEmulator}">
                <span>VirtEmulator</span>
                <i class="fa-solid fa-code"></i>
            </a>
          </li>
          <li>
            <a href="/transformlink" class="${actifTransformLink}">
                <span>TransformLink</span>
                <i class="fa-solid fa-link"></i>
            </a>
          </li>
          <li>
            <a href="/astuces" class="${actifAstuces}">
                <span>Astuces</span>
                <i class="fa-solid fa-lightbulb"></i>
            </a>
          </li>
          <li>
            <a href="/virt-dev" class="${actifResultats}">
                <span>Résultats Virt_Dev</span>
                <i class="fa-solid fa-trophy"></i>
            </a>
          </li>
          
          <!-- NOUVEAU : LIEN HOMMAGE -->
          <li>
            <a href="/hommage/mrAttoubre" class="${actifHommage}">
                <span>Hommage M. Attoubre</span>
                <i class="fa-solid fa-dove"></i>
            </a>
          </li>
          
        </ul>
      </nav>
      
      <div class="side-footer">
          <nav class="side-raccourcis" aria-label="Pages secondaires">
            <a href="/actualites" class="${actifActualites}" aria-label="Actualités" title="Actualités"><i class="fa-solid fa-newspaper" aria-hidden="true"></i></a>
            <a href="/apropos" class="${actifApropos}" aria-label="À propos" title="À propos"><i class="fa-solid fa-circle-info" aria-hidden="true"></i></a>
            <a href="/contact" class="${actifContact}" aria-label="Contact" title="Contact"><i class="fa-solid fa-envelope" aria-hidden="true"></i></a>
          </nav>
          <small>En transition vers le domaine .com</small>
      </div>
      </div>
    </aside>
    `;

    document.body.insertAdjacentHTML('afterbegin', headerHTML);

    // ---------- Slogan tapé dans le header de l'accueil ----------
    if (estAccueil) {
        const cible = document.getElementById('typoCible');
        const bouton = document.getElementById('typoStop');
        const curseur = document.querySelector('.entete-typo .typo-curseur');

        if (cible) {
            const reduit = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

            if (reduit) {
                cible.textContent = TEXTE_ACCUEIL;
                if (curseur) curseur.remove();
                if (bouton) bouton.hidden = true;
            } else {
                let i = 0;
                let arrete = false;
                let minuteur = null;

                const planifier = (fn, delai) => { minuteur = setTimeout(fn, delai); };

                function frapper() {
                    if (arrete) return;

                    if (i < TEXTE_ACCUEIL.length) {
                        i++;
                        cible.textContent = TEXTE_ACCUEIL.slice(0, i);
                        planifier(frapper, 45);
                    } else {
                        planifier(effacer, 1800);
                    }
                }

                function effacer() {
                    if (arrete) return;

                    if (i > 0) {
                        i--;
                        cible.textContent = TEXTE_ACCUEIL.slice(0, i);
                        planifier(effacer, 22);
                    } else {
                        planifier(frapper, 450);
                    }
                }

                if (bouton) {
                    bouton.addEventListener('click', () => {
                        arrete = !arrete;

                        bouton.setAttribute('aria-pressed', String(arrete));
                        bouton.setAttribute('aria-label', arrete ? "Relancer l'animation" : "Arrêter l'animation");
                        bouton.innerHTML = arrete
                            ? '<i class="fa-solid fa-play" aria-hidden="true"></i>'
                            : '<i class="fa-solid fa-pause" aria-hidden="true"></i>';

                        if (curseur) curseur.classList.toggle('fige', arrete);

                        if (arrete) {
                            clearTimeout(minuteur);
                        } else if (i >= TEXTE_ACCUEIL.length) {
                            planifier(effacer, 1800);
                        } else {
                            planifier(frapper, 120);
                        }
                    });
                }

                planifier(frapper, 400);
            }
        }
    }

    // 4. Gestion de l'ouverture / fermeture du menu
    const b = document.getElementById('burger');
    const sd = document.getElementById('side');
    const v = document.getElementById('voile');
    const fermer = document.getElementById('fermer');

    // Page d'accueil : la sidebar reste ouverte et pousse la page.
    // L'état est posé sur <html> par index.html, avant l'affichage.
    function estDock() {
        return document.documentElement.classList.contains('side-dock');
    }

    function ouvrir(o, avecFocus) {
        sd.classList.toggle('ouvert', o);
        v.classList.toggle('ouvert', o && !estDock());
        b.setAttribute('aria-expanded', o);

        if (avecFocus === false) return;
        if (o) fermer.focus(); else b.focus();
    }

    if (estDock()) ouvrir(true, false);

    // Sur l'accueil, la sidebar ne se ferme pas : boutons et raccourcis inertes
    b.onclick = () => { if (estDock()) return; ouvrir(true); };

    fermer.onclick = () => { if (estDock()) return; ouvrir(false); };

    v.onclick = () => { if (!estDock()) ouvrir(false); };

    sd.onclick = (e) => {
        if (estDock()) return;
        if (e.target.tagName === 'A') ouvrir(false);
    };

    document.onkeydown = (e) => {
        if (e.key !== 'Escape' || estDock() || !sd.classList.contains('ouvert')) return;
        ouvrir(false);
    };

    // Si la fenêtre rétrécit, on revient au tiroir normal
    window.addEventListener('resize', () => {
        if (window.innerWidth < 1024 && estDock()) {
            document.documentElement.classList.remove('side-dock');
            ouvrir(false, false);
        }
    });

    // ---------- Utilisateur dans la sidebar ----------
    const sideUser = document.getElementById('sideUser');

    if (sideUser) {
        fetch('/api/auth/moi', { credentials: 'same-origin' })
            .then(function (r) { return r.json().catch(function () { return {}; }); })
            .then(function (d) {
                sideUser.innerHTML = '';

                if (d && d.succes && d.utilisateur) {
                    const u = d.utilisateur;

                    const ligne = document.createElement('div');
                    ligne.className = 'side-user-ligne';

                    const avatar = document.createElement('span');
                    avatar.className = 'side-avatar';
                    avatar.setAttribute('aria-hidden', 'true');
                    avatar.textContent = String(u.username || '?').charAt(0).toUpperCase();

                    const texte = document.createElement('span');
                    texte.className = 'side-user-texte';

                    const nom = document.createElement('span');
                    nom.className = 'side-user-nom';
                    nom.textContent = u.username;

                    const suite = document.createElement('span');
                    suite.className = 'side-user-suite';
                    suite.textContent = u.role === 'admin' ? 'Administrateur' : 'Mon espace';

                    texte.append(nom, suite);
                    ligne.append(avatar, texte);

                    const deco = document.createElement('button');
                    deco.type = 'button';
                    deco.className = 'side-user-deconnexion';
                    deco.textContent = 'Déconnexion';
                    deco.addEventListener('click', function () {
                        fetch('/api/auth/deconnexion', { method: 'POST', credentials: 'same-origin' })
                            .finally(function () { location.reload(); });
                    });

                    sideUser.append(ligne, deco);
                } else {
                    const lien = document.createElement('a');
                    lien.className = 'side-connect';
                    lien.href = /^\/(connexion|inscription|verification)/.test(location.pathname)
                        ? '/connexion'
                        : '/connexion?suite=' + encodeURIComponent(location.pathname + location.search);

                    const icone = document.createElement('i');
                    icone.className = 'fa-solid fa-right-to-bracket';
                    icone.setAttribute('aria-hidden', 'true');

                    const texte = document.createElement('span');
                    texte.className = 'side-user-texte';

                    const nom = document.createElement('span');
                    nom.className = 'side-user-nom';
                    nom.textContent = 'Connectez-vous';

                    const suite = document.createElement('span');
                    suite.className = 'side-user-suite';
                    suite.textContent = 'pour accéder aux cours et outils';

                    texte.append(nom, suite);
                    lien.append(icone, texte);
                    sideUser.appendChild(lien);
                }
            })
            .catch(function () { sideUser.hidden = true; });
    }
});