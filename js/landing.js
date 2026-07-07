/**
 * BiteBox — Landing / Portal Hub Logic
 * The landing page now routes users to dedicated 3D portal login pages,
 * so this file only handles ambient effects + active-session redirect.
 */
document.addEventListener('DOMContentLoaded', () => {
    generateFloatingEmojis();
    initCounters();
    checkActiveSession();

    async function checkActiveSession() {
        try {
            const res = await api.session();
            if (res.data) {
                const redirects = {
                    customer: 'customer/index.html',
                    restaurant: 'restaurant/index.html',
                    rider: 'rider/index.html',
                    admin: 'admin/index.html'
                };
                window.location.href = redirects[res.data.role] || 'customer/index.html';
            }
        } catch (e) {
            // No active session — stay on the hub.
        }
    }

    function initCounters() {
        const counters = document.querySelectorAll('.counter');
        const speed = 100;

        counters.forEach(counter => {
            const updateCount = () => {
                const target = +counter.getAttribute('data-target');
                const count = +counter.innerText.replace(/[^0-9.]/g, '');
                const inc = target / speed;

                if (count < target) {
                    counter.innerText = Math.ceil(count + inc);
                    setTimeout(updateCount, 15);
                } else {
                    counter.innerText = target.toLocaleString('en-IN');
                }
            };
            updateCount();
        });
    }

    function generateFloatingEmojis() {
        const container = document.getElementById('floating-emojis');
        if (!container) return;
        const emojis = ['🥘', '🍔', '🍟', '🌭', '🥪', '🌮', '🌯', '🥗', '🥘', '🍣', '🍩', '🍰', '🍪', '🥤'];
        const emojiCount = 15;

        for (let i = 0; i < emojiCount; i++) {
            const span = document.createElement('span');
            span.className = 'floating-emoji';
            span.innerText = emojis[Math.floor(Math.random() * emojis.length)];
            span.style.left = `${Math.random() * 100}vw`;
            span.style.animationDelay = `${Math.random() * 10}s`;
            span.style.animationDuration = `${12 + Math.random() * 8}s`;
            span.style.fontSize = `${1.2 + Math.random() * 1.5}rem`;
            container.appendChild(span);
        }
    }
});
