/**
 * BiteBox — Shared Portal Auth Logic
 * Drives the per-role login / register pages (3D portals).
 * Reads configuration from <body data-*> attributes.
 */
document.addEventListener('DOMContentLoaded', () => {
    const body = document.body;
    const role        = body.dataset.role || 'customer';
    const homePath    = body.dataset.home || './index.html';
    const demoEmail   = body.dataset.demoEmail || '';
    const demoPass    = body.dataset.demoPass || 'password';
    const canRegister = body.dataset.register === 'true';

    const roleLabel = role.charAt(0).toUpperCase() + role.slice(1);

    // Core elements
    const form          = document.getElementById('auth-form');
    const emailInput    = document.getElementById('email');
    const passwordInput = document.getElementById('password');
    const toggleBtn     = document.getElementById('toggle-pw');
    const capsHint      = document.getElementById('caps-hint');
    const rememberBox   = document.getElementById('remember-me');
    const submitText    = document.getElementById('submit-text');
    const formTitle     = document.getElementById('portal-title');
    const formSubtitle  = document.getElementById('portal-subtitle');

    // Register-related (optional per page)
    const regBlocks     = document.querySelectorAll('.reg-only');
    const toggleMode    = document.getElementById('toggle-mode');
    const toggleModeText = document.getElementById('toggle-mode-text');
    const forgotLink    = document.getElementById('forgot-link');
    const demoBtn       = document.getElementById('demo-fill');

    let isRegister = false;

    // ── Redirect if already logged in for this role ──
    (async () => {
        try {
            const res = await api.session();
            if (res.data && res.data.role === role) {
                window.location.href = homePath;
            }
        } catch (e) { /* not logged in — stay */ }
    })();

    // ── Remember email ──
    const savedEmail = localStorage.getItem(`qb_email_${role}`);
    if (savedEmail && emailInput) {
        emailInput.value = savedEmail;
        if (rememberBox) rememberBox.checked = true;
    }

    // ── Password show / hide ──
    if (toggleBtn && passwordInput) {
        toggleBtn.addEventListener('click', () => {
            const show = passwordInput.type === 'password';
            passwordInput.type = show ? 'text' : 'password';
            const icon = toggleBtn.querySelector('i');
            if (icon) {
                icon.classList.toggle('fa-eye', !show);
                icon.classList.toggle('fa-eye-slash', show);
            }
        });
    }

    // ── Caps Lock warning ──
    if (passwordInput && capsHint) {
        const checkCaps = (e) => {
            const on = e.getModifierState && e.getModifierState('CapsLock');
            capsHint.classList.toggle('show', !!on);
        };
        passwordInput.addEventListener('keydown', checkCaps);
        passwordInput.addEventListener('keyup', checkCaps);
        passwordInput.addEventListener('blur', () => capsHint.classList.remove('show'));
    }

    // ── Demo credential quick-fill ──
    if (demoBtn) {
        demoBtn.addEventListener('click', () => {
            if (emailInput) emailInput.value = demoEmail;
            if (passwordInput) passwordInput.value = demoPass;
            Toast.info('Demo credentials filled', 'Press Sign In to continue.');
        });
    }

    // ── Forgot password (front-end stub) ──
    if (forgotLink) {
        forgotLink.addEventListener('click', (e) => {
            e.preventDefault();
            const email = (emailInput && emailInput.value.trim()) || '';
            Toast.info(
                'Password reset',
                email
                    ? `If an account exists for ${email}, a reset link has been sent.`
                    : 'Enter your email above, then click "Forgot password" again.'
            );
        });
    }

    // ── Toggle login / register ──
    function applyMode() {
        regBlocks.forEach(el => el.classList.toggle('hidden', !isRegister));
        if (submitText) submitText.textContent = isRegister ? 'Create Account' : 'Sign In';
        if (formTitle) formTitle.textContent = `${roleLabel} ${isRegister ? 'Registration' : 'Portal'}`;
        if (toggleMode) toggleMode.textContent = isRegister ? 'Sign in' : 'Create one';
        if (toggleModeText) toggleModeText.textContent = isRegister
            ? 'Already have an account?'
            : "Don't have an account?";
        // confirm/name fields become required only in register mode
        regBlocks.forEach(block => block.querySelectorAll('[data-req]').forEach(el => {
            el.required = isRegister;
        }));
    }

    if (canRegister && toggleMode) {
        toggleMode.addEventListener('click', (e) => {
            e.preventDefault();
            isRegister = !isRegister;
            applyMode();
        });
        applyMode();
    }

    // ── Submit ──
    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (isRegister) {
            await doRegister();
        } else {
            await doLogin();
        }
    });

    async function doLogin() {
        const email = emailInput.value.trim();
        const password = passwordInput.value;
        if (!email || !password) {
            Toast.error('Missing details', 'Please enter both email and password.');
            return;
        }

        try {
            const res = await api.login(email, password);
            const user = res.data;

            if (user.role !== role) {
                await api.logout();
                Toast.error('Wrong portal', `This account is a "${user.role}". Use the ${user.role} portal instead.`);
                return;
            }

            if (rememberBox && rememberBox.checked) {
                localStorage.setItem(`qb_email_${role}`, email);
            } else {
                localStorage.removeItem(`qb_email_${role}`);
            }

            Toast.success('Welcome back', `Signed in as ${user.name}.`);
            setTimeout(() => { window.location.href = homePath; }, 700);
        } catch (err) {
            Toast.error('Login failed', err.message || 'Invalid credentials.');
        }
    }

    async function doRegister() {
        const val = (id) => {
            const el = document.getElementById(id);
            return el ? el.value.trim() : '';
        };

        const name = val('reg-name');
        const email = emailInput.value.trim();
        const phone = val('reg-phone');
        const password = passwordInput.value;
        const confirm = val('reg-confirm');

        if (!name || !email || !password) {
            Toast.error('Missing details', 'Name, email and password are required.');
            return;
        }
        if (password.length < 6) {
            Toast.error('Weak password', 'Password must be at least 6 characters.');
            return;
        }
        if (password !== confirm) {
            Toast.error('Mismatch', 'Passwords do not match.');
            return;
        }

        const payload = { name, email, phone, password, role };

        if (role === 'restaurant') {
            payload.restaurant_name = val('reg-rest-name');
            payload.cuisine = val('reg-cuisine');
            payload.address = val('reg-address');
            if (!payload.restaurant_name || !payload.address) {
                Toast.error('Missing details', 'Restaurant name and address are required.');
                return;
            }
        } else if (role === 'rider') {
            payload.vehicle_type = val('reg-vehicle') || 'motorcycle';
            payload.license_plate = val('reg-license');
            if (!payload.license_plate) {
                Toast.error('Missing details', 'License plate is required.');
                return;
            }
        }

        try {
            const res = await api.register(payload);
            Toast.success('Account created', `Welcome aboard, ${res.data.name}!`);
            setTimeout(() => { window.location.href = homePath; }, 800);
        } catch (err) {
            Toast.error('Registration failed', err.message || 'Could not create account.');
        }
    }
});
