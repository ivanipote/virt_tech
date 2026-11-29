// ================================================================
// FICHIER : VirtMarket/js/verifyid.js
// DESCRIPTION : Logique page vérification email (v2 - sans toast)
// VERSION : 2.0
// ================================================================

'use strict';

(function () {

    // ═══════════════════════════════════════════════════════════
    // DOM REFS
    // ═══════════════════════════════════════════════════════════
    const form = document.getElementById('verifyForm');
    const inputs = document.querySelectorAll('#codeInputs input');
    const submitBtn = document.getElementById('submitBtn');
    const emailDisplay = document.getElementById('emailDisplay');
    const resendBtn = document.getElementById('resendBtn');
    const timerText = document.getElementById('timerText');
    const timerBox = document.getElementById('timer');

    let expiresAt = null;
    let timerInterval = null;
    let isSubmitting = false;

    // ═══════════════════════════════════════════════════════════
    // HELPERS
    // ═══════════════════════════════════════════════════════════
    let errorTimeout = null;

    function showError(message) {
        let errorBox = document.getElementById('verifyError');
        if (!errorBox) {
            errorBox = document.createElement('div');
            errorBox.id = 'verifyError';
            errorBox.className = 'vl-inline-error';
            form.insertBefore(errorBox, form.firstChild);
        }

        errorBox.innerHTML = `<i class="fas fa-exclamation-circle"></i> <span>${message}</span>`;
        errorBox.classList.add('show');

        if (errorTimeout) clearTimeout(errorTimeout);
        errorTimeout = setTimeout(() => errorBox.classList.remove('show'), 5000);
    }

    function hideError() {
        const errorBox = document.getElementById('verifyError');
        if (errorBox) errorBox.classList.remove('show');
    }

    // ═══════════════════════════════════════════════════════════
    // CHARGEMENT DES INFOS
    // ═══════════════════════════════════════════════════════════
    async function loadInfo() {
        const { ok, data } = await VL.api(VL.config.api.verifyInfo);

        if (!ok || !data.success) {
            emailDisplay.textContent = '--';
            setTimeout(() => window.location.href = VL.config.routes.register, 1500);
            return;
        }

        emailDisplay.textContent = data.email;

        if (data.expiresAt) {
            expiresAt = new Date(data.expiresAt).getTime();
        } else {
            expiresAt = Date.now() + 10 * 60 * 1000;
        }

        startTimer();
    }

    // ═══════════════════════════════════════════════════════════
    // TIMER
    // ═══════════════════════════════════════════════════════════
    function startTimer() {
        if (timerInterval) clearInterval(timerInterval);
        updateTimer();
        timerInterval = setInterval(updateTimer, 1000);
    }

    function updateTimer() {
        if (!expiresAt) return;

        const remaining = Math.max(0, Math.floor((expiresAt - Date.now()) / 1000));
        const min = String(Math.floor(remaining / 60)).padStart(2, '0');
        const sec = String(remaining % 60).padStart(2, '0');

        timerText.textContent = `${min}:${sec}`;

        if (remaining <= 60) timerBox.classList.add('warning');

        if (remaining <= 0) {
            clearInterval(timerInterval);
            timerText.textContent = '00:00';
            showError('Code expiré, veuillez en demander un nouveau');
        }
    }

    // ═══════════════════════════════════════════════════════════
    // GESTION INPUTS
    // ═══════════════════════════════════════════════════════════
    inputs.forEach((input, index) => {
        input.addEventListener('input', (e) => {
            input.value = input.value.replace(/\D/g, '').slice(0, 1);
            input.classList.remove('error');
            hideError();

            if (input.value.length === 1 && index < inputs.length - 1) {
                inputs[index + 1].focus();
            }

            if (getCode().length === 4) {
                setTimeout(() => form.dispatchEvent(new Event('submit')), 100);
            }
        });

        input.addEventListener('keydown', (e) => {
            if (e.key === 'Backspace' && input.value === '' && index > 0) {
                inputs[index - 1].focus();
            }
        });

        input.addEventListener('paste', (e) => {
            e.preventDefault();
            const pasted = (e.clipboardData || window.clipboardData).getData('text');
            const digits = pasted.replace(/\D/g, '').slice(0, 4);

            digits.split('').forEach((digit, i) => {
                if (inputs[i]) {
                    inputs[i].value = digit;
                    inputs[i].classList.remove('error');
                }
            });

            const lastFilled = Math.min(digits.length, 4) - 1;
            if (lastFilled >= 0 && inputs[lastFilled]) {
                inputs[lastFilled].focus();
            }

            if (digits.length === 4) {
                setTimeout(() => form.dispatchEvent(new Event('submit')), 100);
            }
        });
    });

    inputs[0].focus();

    function getCode() {
        return Array.from(inputs).map(i => i.value).join('');
    }

    function clearCode() {
        inputs.forEach(i => {
            i.value = '';
            i.classList.remove('error');
        });
        inputs[0].focus();
    }

    function markError() {
        inputs.forEach(i => i.classList.add('error'));
    }

    // ═══════════════════════════════════════════════════════════
    // SUBMIT
    // ═══════════════════════════════════════════════════════════
    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (isSubmitting) return;

        const code = getCode();
        if (code.length !== 4) {
            showError('Entrez les 4 chiffres');
            return;
        }

        isSubmitting = true;
        submitBtn.disabled = true;
        submitBtn.innerHTML = '<span class="spinner"></span><span>Vérification...</span>';

        VL.loader.show('Vérification du code...', 'Patientez quelques secondes');

        try {
            const { ok, data } = await VL.api(VL.config.api.verifyCheck, {
                method: 'POST',
                body: { code }
            });

            VL.loader.hide();

            if (!ok || !data.success) {
                showError(data.error || 'Code invalide');
                markError();
                clearCode();

                if (data.blocked) {
                    setTimeout(() => window.location.href = VL.config.routes.login, 2000);
                    return;
                }

                submitBtn.disabled = false;
                submitBtn.innerHTML = '<i class="fas fa-check-circle"></i><span>Vérifier le code</span>';
                isSubmitting = false;
                return;
            }

            // Succès → update session + redirect
            if (VL.session.user) {
                VL.session.user.email_verified = true;
                VL.session.save(VL.session.user);
            }

            window.location.href = '/market';

        } catch (err) {
            console.error('❌ Verify:', err);
            VL.loader.hide();
            showError('Erreur réseau');

            submitBtn.disabled = false;
            submitBtn.innerHTML = '<i class="fas fa-check-circle"></i><span>Vérifier le code</span>';
            isSubmitting = false;
        }
    });

    // ═══════════════════════════════════════════════════════════
    // RENVOYER LE CODE
    // ═══════════════════════════════════════════════════════════
    let resendCooldown = 0;
    let resendInterval = null;

    resendBtn.addEventListener('click', async (e) => {
        e.preventDefault();
        if (resendCooldown > 0) return;

        resendBtn.textContent = 'Envoi...';
        resendBtn.classList.add('disabled');

        try {
            const { ok, data } = await VL.api(VL.config.api.verifyResend, { method: 'POST' });

            if (!ok || !data.success) {
                showError(data.error || 'Erreur');
                resendBtn.textContent = 'Renvoyer';
                resendBtn.classList.remove('disabled');
                return;
            }

            expiresAt = Date.now() + 10 * 60 * 1000;
            timerBox.classList.remove('warning');
            startTimer();
            clearCode();

            // Cooldown 60s
            resendCooldown = 60;
            if (resendInterval) clearInterval(resendInterval);
            resendInterval = setInterval(() => {
                resendCooldown--;
                if (resendCooldown <= 0) {
                    clearInterval(resendInterval);
                    resendBtn.textContent = 'Renvoyer';
                    resendBtn.classList.remove('disabled');
                } else {
                    resendBtn.textContent = `Renvoyer (${resendCooldown}s)`;
                }
            }, 1000);

        } catch (err) {
            console.error('❌ Resend:', err);
            showError('Erreur réseau');
            resendBtn.textContent = 'Renvoyer';
            resendBtn.classList.remove('disabled');
        }
    });

    // ═══════════════════════════════════════════════════════════
    // INIT
    // ═══════════════════════════════════════════════════════════
    loadInfo();

})();
