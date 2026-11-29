// ================================================================
// FICHIER : VirtMarket/js/register.js
// DESCRIPTION : Logique page inscription client (v5 - sans toasts)
// VERSION : 5.0
// ================================================================

'use strict';

(function () {

    // â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
    // DOM REFS
    // â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
    const form = document.getElementById('registerForm');
    const usernameInput = document.getElementById('username');
    const emailInput = document.getElementById('email');
    const passwordInput = document.getElementById('password');
    const passwordConfirmInput = document.getElementById('passwordConfirm');
    const togglePwdBtn = document.getElementById('togglePassword');
    const togglePwdConfirmBtn = document.getElementById('togglePasswordConfirm');
    const submitBtn = document.getElementById('submitBtn');
    const guestBtn = document.getElementById('guestBtn');
    const googleBtn = document.getElementById('googleBtn');

    // â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
    // HELPERS
    // â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
    let errorTimeout = null;

    function showError(message) {
        let errorBox = document.getElementById('registerError');
        if (!errorBox) {
            errorBox = document.createElement('div');
            errorBox.id = 'registerError';
            errorBox.className = 'vl-inline-error';
            form.insertBefore(errorBox, form.firstChild);
        }

        errorBox.innerHTML = `<i class="fas fa-exclamation-circle"></i> <span>${message}</span>`;
        errorBox.classList.add('show');

        if (errorTimeout) clearTimeout(errorTimeout);
        errorTimeout = setTimeout(() => errorBox.classList.remove('show'), 5000);
    }

    function hideError() {
        const errorBox = document.getElementById('registerError');
        if (errorBox) errorBox.classList.remove('show');
    }

    function clearErrors() {
        [usernameInput, emailInput, passwordInput, passwordConfirmInput].forEach(i => {
            i.classList.remove('error');
        });
        hideError();
    }

    function markError(input) {
        input.classList.add('error');
        input.focus();
    }

    function validate() {
        clearErrors();

        const username = usernameInput.value.trim().replace(/^@/, '');
        const email = emailInput.value.trim();
        const password = passwordInput.value;
        const passwordConfirm = passwordConfirmInput.value;

        if (!VL.config.validation.usernameRegex.test(username)) {
            markError(usernameInput);
            showError('Nom d\'utilisateur invalide (3-20, commence par une lettre)');
            return null;
        }
        if (!VL.config.validation.emailRegex.test(email)) {
            markError(emailInput);
            showError('Email invalide');
            return null;
        }
        if (password.length < VL.config.validation.minPassword) {
            markError(passwordInput);
            showError(`Mot de passe : ${VL.config.validation.minPassword} caractÃ¨res minimum`);
            return null;
        }
        if (password !== passwordConfirm) {
            markError(passwordConfirmInput);
            showError('Les mots de passe ne correspondent pas');
            return null;
        }

        return { username, email, password, passwordConfirm };
    }

    // â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
    // TOGGLE MOT DE PASSE
    // â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
    function togglePasswordVisibility(input, btn) {
        if (!btn || !input) return;

        const isPassword = input.type === 'password';
        input.type = isPassword ? 'text' : 'password';

        const icon = btn.querySelector('i');
        if (icon) {
            icon.classList.toggle('fa-eye', !isPassword);
            icon.classList.toggle('fa-eye-slash', isPassword);
        }
    }

    if (togglePwdBtn) {
        togglePwdBtn.addEventListener('click', () => togglePasswordVisibility(passwordInput, togglePwdBtn));
    }

    if (togglePwdConfirmBtn) {
        togglePwdConfirmBtn.addEventListener('click', () => togglePasswordVisibility(passwordConfirmInput, togglePwdConfirmBtn));
    }

    // â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
    // NETTOYAGE USERNAME
    // â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
    usernameInput.addEventListener('input', function () {
        if (this.value.startsWith('@')) {
            this.value = this.value.slice(1);
        }
        this.value = this.value.toLowerCase().replace(/[^a-z0-9_]/g, '');
        this.classList.remove('error');
        hideError();
    });

    [emailInput, passwordInput, passwordConfirmInput].forEach(i => {
        i.addEventListener('input', () => {
            i.classList.remove('error');
            hideError();
        });
    });

    // â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
    // SUBMIT INSCRIPTION EMAIL
    // â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
    form.addEventListener('submit', async function (e) {
        e.preventDefault();

        const payload = validate();
        if (!payload) return;

        submitBtn.disabled = true;
        submitBtn.innerHTML = '<span class="spinner"></span><span>Inscription...</span>';

        VL.loader.show('CrÃ©ation du compte...', 'Enregistrement en cours');

        try {
            const { ok, data } = await VL.api(VL.config.api.register, {
                method: 'POST',
                body: payload
            });

            VL.loader.hide();

            if (!ok || !data.success) {
                showError(data.error || 'Erreur lors de l\'inscription');
                submitBtn.disabled = false;
                submitBtn.innerHTML = '<i class="fas fa-user-plus"></i><span>S\'inscrire</span>';
                return;
            }

            // SuccÃ¨s â†’ sauvegarder session
            if (data.client) {
                VL.session.save(data.client);
            }

            // Redirection vers /verifyid
            window.location.href = data.next || VL.config.routes.verifyid;

        } catch (err) {
            console.error('âŒ Register:', err);
            VL.loader.hide();
            showError('Erreur rÃ©seau');

            submitBtn.disabled = false;
            submitBtn.innerHTML = '<i class="fas fa-user-plus"></i><span>S\'inscrire</span>';
        }
    });

    // â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
    // GOOGLE SIGN-IN
    // â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
    if (googleBtn) googleBtn.addEventListener('click', async function () {
        hideError();

        googleBtn.disabled = true;
        const originalHtml = googleBtn.innerHTML;
        googleBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> <span>Google...</span>';

        VL.loader.show('Inscription Google...', 'Choisissez votre compte');

        try {
            const result = await VL.googleSignIn();

            VL.loader.hide();

            if (!result.success) {
                if (result.error === 'cancelled') {
                    googleBtn.disabled = false;
                    googleBtn.innerHTML = originalHtml;
                    return;
                }

                showError(result.error || 'Erreur inscription Google');
                googleBtn.disabled = false;
                googleBtn.innerHTML = originalHtml;
                return;
            }

            setTimeout(() => {
                window.location.href = '/market';
            }, 500);

        } catch (err) {
            console.error('âŒ Google register:', err);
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
        window.location.href = '/market';
    });

})();