/**
 * Food Delivery App — Shared Utilities
 */

const Utils = {
    /**
     * Format currency
     */
    currency(amount) {
        return '₹' + parseFloat(amount || 0).toFixed(2);
    },

    /**
     * Format short currency (no decimals)
     */
    currencyShort(amount) {
        const num = parseFloat(amount || 0);
        if (num >= 100000) return '₹' + (num / 100000).toFixed(1) + 'L';
        if (num >= 1000) return '₹' + (num / 1000).toFixed(1) + 'K';
        return '₹' + num.toFixed(0);
    },

    /**
     * Format date
     */
    formatDate(dateStr) {
        if (!dateStr) return '—';
        const d = new Date(dateStr);
        return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
    },

    /**
     * Format time
     */
    formatTime(dateStr) {
        if (!dateStr) return '—';
        const d = new Date(dateStr);
        return d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
    },

    /**
     * Format date + time
     */
    formatDateTime(dateStr) {
        if (!dateStr) return '—';
        return `${this.formatDate(dateStr)}, ${this.formatTime(dateStr)}`;
    },

    /**
     * Relative time (e.g., "5 min ago")
     */
    timeAgo(dateStr) {
        if (!dateStr) return '';
        const now = new Date();
        const date = new Date(dateStr);
        const seconds = Math.floor((now - date) / 1000);

        if (seconds < 60) return 'Just now';
        if (seconds < 3600) return `${Math.floor(seconds / 60)} min ago`;
        if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
        if (seconds < 604800) return `${Math.floor(seconds / 86400)}d ago`;
        return this.formatDate(dateStr);
    },

    /**
     * Generate star HTML
     */
    renderStars(rating, size = '') {
        const full = Math.floor(rating);
        const half = rating % 1 >= 0.5 ? 1 : 0;
        const empty = 5 - full - half;
        let html = `<span class="stars ${size}">`;
        for (let i = 0; i < full; i++) html += '<i class="fa-solid fa-star"></i>';
        if (half) html += '<i class="fa-solid fa-star-half-stroke"></i>';
        for (let i = 0; i < empty; i++) html += '<i class="fa-regular fa-star empty"></i>';
        html += '</span>';
        return html;
    },

    /**
     * Status badge HTML
     */
    statusBadge(status) {
        const map = {
            'placed': { class: 'badge-info', label: 'Placed', icon: 'fa-clock' },
            'confirmed': { class: 'badge-info', label: 'Confirmed', icon: 'fa-check' },
            'preparing': { class: 'badge-warning', label: 'Preparing', icon: 'fa-fire-burner' },
            'ready': { class: 'badge-primary', label: 'Ready', icon: 'fa-bell' },
            'picked_up': { class: 'badge-primary', label: 'Picked Up', icon: 'fa-motorcycle' },
            'on_the_way': { class: 'badge-primary', label: 'On the Way', icon: 'fa-route' },
            'delivered': { class: 'badge-success', label: 'Delivered', icon: 'fa-circle-check' },
            'cancelled': { class: 'badge-danger', label: 'Cancelled', icon: 'fa-circle-xmark' },
            'active': { class: 'badge-success', label: 'Active', icon: 'fa-circle-check' },
            'suspended': { class: 'badge-danger', label: 'Suspended', icon: 'fa-ban' },
            'pending': { class: 'badge-warning', label: 'Pending', icon: 'fa-clock' },
            'open': { class: 'badge-warning', label: 'Open', icon: 'fa-envelope-open' },
            'in_progress': { class: 'badge-info', label: 'In Progress', icon: 'fa-spinner' },
            'resolved': { class: 'badge-success', label: 'Resolved', icon: 'fa-check-double' },
            'closed': { class: 'badge-neutral', label: 'Closed', icon: 'fa-lock' },
            'paid': { class: 'badge-success', label: 'Paid', icon: 'fa-check' },
            'refunded': { class: 'badge-danger', label: 'Refunded', icon: 'fa-rotate-left' }
        };
        const s = map[status] || { class: 'badge-neutral', label: status, icon: 'fa-circle' };
        return `<span class="badge badge-dot ${s.class}">${s.label}</span>`;
    },

    /**
     * Veg/Non-veg badge
     */
    vegBadge(isVeg) {
        return `<span class="veg-badge ${isVeg ? '' : 'non-veg'}" title="${isVeg ? 'Vegetarian' : 'Non-Vegetarian'}"></span>`;
    },

    /**
     * Debounce function
     */
    debounce(fn, delay = 300) {
        let timer;
        return function (...args) {
            clearTimeout(timer);
            timer = setTimeout(() => fn.apply(this, args), delay);
        };
    },

    /**
     * Truncate text
     */
    truncate(str, len = 50) {
        if (!str) return '';
        return str.length > len ? str.substring(0, len) + '...' : str;
    },

    /**
     * Get initials from name
     */
    initials(name) {
        if (!name) return '?';
        return name.split(' ').map(w => w[0]).join('').substring(0, 2).toUpperCase();
    },

    /**
     * Avatar HTML
     */
    avatar(name, size = '') {
        return `<div class="avatar ${size}" title="${name || ''}">${this.initials(name)}</div>`;
    },

    /**
     * Escape HTML
     */
    escapeHtml(str) {
        if (!str) return '';
        const div = document.createElement('div');
        div.textContent = str;
        return div.innerHTML;
    },

    /**
     * Generate random food image placeholder via emoji
     */
    foodEmoji() {
        const emojis = ['🥘', '🍔', '🌮', '🍜', '🍱', '🥗', '🧁', '🍩', '🍝'];
        return emojis[Math.floor(Math.random() * emojis.length)];
    },

    /**
     * Simple hash-based SPA router
     */
    initRouter(routes, defaultRoute = 'home') {
        const navigate = () => {
            const hash = window.location.hash.slice(1) || defaultRoute;
            const [route, ...params] = hash.split('/');
            
            // Hide all views
            document.querySelectorAll('.view').forEach(v => v.classList.add('hidden'));
            
            // Show target view
            const target = document.getElementById(`view-${route}`);
            if (target) {
                target.classList.remove('hidden');
            }

            // Update nav active state
            document.querySelectorAll('.nav-item, .bottom-nav-item').forEach(item => {
                item.classList.toggle('active', item.dataset.view === route);
            });

            // Call route handler
            if (routes[route]) {
                routes[route](params.join('/'));
            }
        };

        window.addEventListener('hashchange', navigate);
        navigate();
    },

    /**
     * Set page hash
     */
    goTo(route) {
        window.location.hash = route;
    },

    /**
     * Confirm dialog
     */
    confirm(message) {
        return window.confirm(message);
    },

    /**
     * Payment method label
     */
    paymentLabel(method) {
        const map = { cod: 'Cash on Delivery', card: 'Card', upi: 'UPI', wallet: 'Wallet' };
        return map[method] || method;
    },

    /**
     * Number with commas
     */
    numberFormat(num) {
        return new Intl.NumberFormat('en-IN').format(num || 0);
    }
};
