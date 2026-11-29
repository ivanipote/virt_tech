// ================================================================
// FICHIER : VirtMarket/js/login.js
// DESCRIPTION : Logique page login client (v6 - sans toasts)
// VERSION : 6.0
// ================================================================

'use strict';

(function () {

    // â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
    // DOM REFS
    // â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
    const form = document.getElementById('loginForm');
    const identifierInput = document.getElementById('identifier');
    const passwordInput = document.getElementById('password');
    const togglePwdBtn = document.getElementById('togglePassword');
    const submitBtn = document.getElementById('submitBtn');
    const guestBtn = document.getElementById('guestBtn');
    const googleBtn = document.getElementById('googleBtn');
    const forgotBtn = document.getElementById('forgotBtn');

    // â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
    // HELPERS
    // â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
    let errorTimeout = null;

    function showError(message) {
        let errorBox = document.getElementById('loginError');
        if (!errorBox) {
            errorBox = document.createElement('div');
            errorBox.id = 'loginError';
            errorBox.className = 'vl-inline-error';
            form.insertBefore(errorBox, form.firstChild);
        }

        errorBox.innerHTML = `<i class="fas fa-exclamation-circle"></i> <span>${message}</span>`;
        errorBox.classList.add('show');

        if (errorTimeout) clearTimeout(errorTimeout);
        errorTimeout = setTimeout(() => errorBox.classList.remove('show'), 5000);
    }

    function hideError() {
        const errorBox = document.getElementById('loginError');
        if (errorBox) errorBox.classList.remove('show');
    }

    function clearFieldErrors() {
        [identifierInput, passwordInput].forEach(i => i.classList.remove('error'));
    }

    function markError(input) {
        input.classList.add('error');
        input.focus();
    }

    // â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
    // TOGGLE MOT DE PASSE
    // â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
    function togglePassword() {
        if (!togglePwdBtn) return;

        const isPassword = passwordInput.type === 'password';
        passwordInput.type = isPassword ? 'text' : 'password';

        const icon = togglePwdBtn.querySelector('i');
        if (icon) {
            icon.classList.toggle('fa-eye', !isPassword);
            icon.classList.toggle('fa-eye-slash', isPassword);
        }

        togglePwdBtn.setAttribute('aria-label', isPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe');
    }

    if (togglePwdBtn) {
        togglePwdBtn.addEventListener('click', togglePassword);
    }

    // â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
    // SI DÃ‰JÃ€ CONNECTÃ‰ â†’ REDIRECTION
    // â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
    (async () => {
        try {
            const res = await fetch(VL.config.api.verify, { credentials: 'include' });
            if (res.ok) {
                const data = await res.json();
                if (data.success) {
                    window.location.href = '/';
                }
            }
        } catch (e) {}
    })();

    // â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
    // NETTOYAGE
    // â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
    identifierInput.addEventListener('input', function () {
        this.classList.remove('error');
        hideError();
    });

    passwordInput.addEventListener('input', function () {
        this.classList.remove('error');
        hideError();
    });

    // â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
    // SUBMIT LOGIN EMAIL
    // â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
    form.addEventListener('submit', async function (e) {
        e.preventDefault();
        clearFieldErrors();
        hideError();

        let identifier = identifierInput.value.trim().replace(/^@/, '');
        const password = passwordInput.value;

        if (!identifier) {
            markError(identifierInput);
            showError('Entrez votre email ou nom d\'utilisateur');
            return;
        }
        if (!password) {
            markError(passwordInput);
            showError('Entrez votre mot de passe');
            return;
        }

        submitBtn.disabled = true;
        submitBtn.innerHTML = '<span class="spinner"></span><span>Connexion...</span>';

        VL.loader.show('Connexion en cours...', 'VÃ©rification des identifiants');

        try {
            const { ok, data } = await VL.api(VL.config.api.login, {
                method: 'POST',
                body: { identifier, password }
            });

            VL.loader.hide();

            if (!ok || !data.success) {
                showError(data.error || 'Identifiants incorrects');

                if (data.next === '/verifyid') {
                    setTimeout(() => window.location.href = VL.config.routes.verifyid, 1200);
                    return;
                }

                submitBtn.disabled = false;
                submitBtn.innerHTML = '<i class="fas fa-sign-in-alt"></i><span>Se connecter</span>';
                return;
            }

            // SuccÃ¨s â†’ sauvegarder session
            VL.session.save(data.client);

            // Redirection
            setTimeout(() => {
                window.location.href = '/';
            }, 500);

        } catch (err) {
            console.error('âŒ Login:', err);
            VL.loader.hide();
            showError('Erreur rÃ©seau');

            submitBtn.disabled = false;
            submitBtn.innerHTML = '<i class="fas fa-sign-in-alt"></i><span>Se connecter</span>';
        }
    });

    // â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
    // GOOGLE SIGN-IN
    // â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
    if (googleBtn) googleBtn.addEventListener('click', async function () {
        hideError();

        googleBtn.disabled = true;
        const originalHtml = googleBtn.innerHTML;
        googleBtn.innerHTML = '<span class="spinner spinner-dark"></span> <span>Google...</span>';

        VL.loader.show('Connexion Google...', 'Choisissez votre compte');

        try {
            const result = await VL.googleSignIn();

            VL.loader.hide();

            if (!result.success) {
                if (result.error === 'cancelled') {
                    googleBtn.disabled = false;
                    googleBtn.innerHTML = originalHtml;
                    return;
                }

                showError(result.error || 'Erreur connexion Google');
                googleBtn.disabled = false;
                googleBtn.innerHTML = originalHtml;
                return;
            }

            setTimeout(() => {
                window.location.href = '/';
            }, 500);

        } catch (err) {
            console.error('âŒ Google login:', err);
            VL.loader.hide();
            showError('Erreur Google');
            googleBtn.disabled = false;
            googleBtn.innerHTML = originalHtml;
        }
    });

    // â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
    // SANS COMPTE
    // â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
    if (guestBtn) guestBtn.addEventListener('click', function () {
        window.location.href = '/';
    });

    // â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
    // MOT DE PASSE OUBLIÃ‰ (Ã  venir)
    // â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
    if (forgotBtn) forgotBtn.addEventListener('click', function (e) {
        e.preventDefault();
        showError('RÃ©initialisation bientÃ´t disponible');
    });

})();