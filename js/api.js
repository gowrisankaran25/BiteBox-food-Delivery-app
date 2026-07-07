/**
 * Food Delivery App — API Client
 * Centralized fetch wrapper for all PHP API calls
 */

const API = {
    baseURL: (() => {
        if (typeof document !== 'undefined' && document.currentScript && document.currentScript.src) {
            const src = document.currentScript.src;
            const jsIndex = src.lastIndexOf('/js/');
            if (jsIndex !== -1) {
                return src.substring(0, jsIndex) + '/api';
            }
        }
        return '../api';
    })(),

    /**
     * GET request
     */
    async get(endpoint, params = {}) {
        const url = new URL(`${this.baseURL}/${endpoint}`);
        Object.entries(params).forEach(([key, val]) => {
            if (val !== null && val !== undefined && val !== '') {
                url.searchParams.append(key, val);
            }
        });
        try {
            const res = await fetch(url.toString(), {
                method: 'GET',
                credentials: 'include'
            });
            return await this._handleResponse(res);
        } catch (err) {
            this._handleError(err);
            throw err;
        }
    },

    /**
     * POST request (JSON body)
     */
    async post(endpoint, data = {}) {
        try {
            const res = await fetch(`${this.baseURL}/${endpoint}`, {
                method: 'POST',
                credentials: 'include',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(data)
            });
            return await this._handleResponse(res);
        } catch (err) {
            this._handleError(err);
            throw err;
        }
    },

    /**
     * POST request (FormData — for file uploads)
     */
    async postForm(endpoint, formData) {
        try {
            const res = await fetch(`${this.baseURL}/${endpoint}`, {
                method: 'POST',
                credentials: 'include',
                body: formData
            });
            return await this._handleResponse(res);
        } catch (err) {
            this._handleError(err);
            throw err;
        }
    },

    async _handleResponse(res) {
        let data = null;
        const contentType = res.headers.get('content-type') || '';
        if (contentType.includes('application/json')) {
            try {
                data = await res.json();
            } catch (e) {
                // Ignore parsing errors, check res.ok below
            }
        }

        if (!res.ok || !data || !data.success) {
            const msg = (data && data.message) || `Request failed (${res.status})`;
            if (res.status === 401) {
                // Redirect to landing if unauthorized and not already on landing page or any login page
                const path = window.location.pathname;
                const isSubfolder = path.includes('/admin/') || 
                                    path.includes('/customer/') || 
                                    path.includes('/restaurant/') || 
                                    path.includes('/rider/');
                const isLoginPage = path.includes('login.html');
                
                if (isSubfolder && !isLoginPage) {
                    window.location.href = '../index.html';
                }
            }
            throw new Error(msg);
        }
        return data;
    },

    _handleError(err) {
        console.error('API Error:', err.message);
    }
};

// Shorthand helpers
const api = {
    // Generic direct access wrappers
    get: (endpoint, params) => API.get(endpoint, params),
    post: (endpoint, data) => API.post(endpoint, data),
    postForm: (endpoint, formData) => API.postForm(endpoint, formData),

    // Auth
    login: (email, password) => API.post('auth.php', { action: 'login', email, password }),
    register: (data) => API.post('auth.php', { action: 'register', ...data }),
    logout: () => API.post('auth.php', { action: 'logout' }),
    session: () => API.get('auth.php', { action: 'session' }),
    updateProfile: (data) => API.post('auth.php', { action: 'update_profile', ...data }),
    changePassword: (data) => API.post('auth.php', { action: 'change_password', ...data }),

    // Restaurants
    getRestaurants: (params) => API.get('restaurants.php', { action: 'list', ...params }),
    getRestaurant: (id) => API.get('restaurants.php', { action: 'get', id }),
    searchRestaurants: (q, params) => API.get('restaurants.php', { action: 'search', q, ...params }),
    updateRestaurant: (data) => API.post('restaurants.php', { action: 'update', ...data }),
    createRestaurant: (data) => API.post('restaurants.php', { action: 'create', ...data }),
    toggleRestaurant: (id, status) => API.post('restaurants.php', { action: 'toggle_status', id, is_active: status }),
    myRestaurant: () => API.get('restaurants.php', { action: 'my_restaurant' }),

    // Menu
    getMenu: (restaurant_id) => API.get('menu.php', { action: 'list', restaurant_id }),
    createMenuItem: (data) => API.post('menu.php', { action: 'create', ...data }),
    updateMenuItem: (data) => API.post('menu.php', { action: 'update', ...data }),
    deleteMenuItem: (id) => API.post('menu.php', { action: 'delete', id }),
    toggleMenuItemAvailability: (id, available) => API.post('menu.php', { action: 'toggle_availability', id, is_available: available }),
    getCategories: () => API.get('menu.php', { action: 'categories' }),
    createCategory: (data) => API.post('menu.php', { action: 'create_category', ...data }),
    updateCategory: (data) => API.post('menu.php', { action: 'update_category', ...data }),
    deleteCategory: (id) => API.post('menu.php', { action: 'delete_category', id }),

    // Orders
    placeOrder: (data) => API.post('orders.php', { action: 'place', ...data }),
    getOrders: (params) => API.get('orders.php', { action: 'list', ...params }),
    getOrder: (id) => API.get('orders.php', { action: 'get', id }),
    updateOrderStatus: (id, status) => API.post('orders.php', { action: 'update_status', id, status }),
    cancelOrder: (id, reason) => API.post('orders.php', { action: 'cancel', id, cancel_reason: reason }),
    assignRider: (orderId, riderId) => API.post('orders.php', { action: 'assign_rider', order_id: orderId, rider_id: riderId }),

    // Cart
    getCart: () => API.get('orders.php', { action: 'get_cart' }),
    addToCart: (data) => API.post('orders.php', { action: 'add_to_cart', ...data }),
    updateCartItem: (id, qty) => API.post('orders.php', { action: 'update_cart', id, quantity: qty }),
    removeFromCart: (id) => API.post('orders.php', { action: 'remove_from_cart', id }),
    clearCart: () => API.post('orders.php', { action: 'clear_cart' }),

    // Reviews
    getReviews: (params) => API.get('reviews.php', { action: 'list', ...params }),
    addReview: (data) => API.post('reviews.php', { action: 'create', ...data }),
    replyReview: (id, reply) => API.post('reviews.php', { action: 'reply', id, reply }),

    // Addresses
    getAddresses: () => API.get('addresses.php', { action: 'list' }),
    addAddress: (data) => API.post('addresses.php', { action: 'create', ...data }),
    updateAddress: (data) => API.post('addresses.php', { action: 'update', ...data }),
    deleteAddress: (id) => API.post('addresses.php', { action: 'delete', id }),
    setDefaultAddress: (id) => API.post('addresses.php', { action: 'set_default', id }),

    // Favorites
    getFavorites: () => API.get('favorites.php', { action: 'list' }),
    toggleFavorite: (restaurant_id) => API.post('favorites.php', { action: 'toggle', restaurant_id }),

    // Coupons
    getCoupons: (params) => API.get('coupons.php', { action: 'list', ...params }),
    validateCoupon: (code, total) => API.get('coupons.php', { action: 'validate', code, total }),
    createCoupon: (data) => API.post('coupons.php', { action: 'create', ...data }),
    updateCoupon: (data) => API.post('coupons.php', { action: 'update', ...data }),
    deleteCoupon: (id) => API.post('coupons.php', { action: 'delete', id }),

    // Notifications
    getNotifications: () => API.get('notifications.php', { action: 'list' }),
    markNotifRead: (id) => API.post('notifications.php', { action: 'mark_read', id }),
    markAllNotifsRead: () => API.post('notifications.php', { action: 'mark_all_read' }),

    // Users (admin)
    getUsers: (params) => API.get('users.php', { action: 'list', ...params }),
    getUser: (id) => API.get('users.php', { action: 'get', id }),
    updateUserStatus: (id, status) => API.post('users.php', { action: 'update_status', id, status }),

    // Riders
    getRiders: (params) => API.get('riders.php', { action: 'list', ...params }),
    toggleRiderOnline: (is_online) => API.post('riders.php', { action: 'toggle_online', is_online }),
    updateRiderLocation: (lat, lng) => API.post('riders.php', { action: 'update_location', lat, lng }),
    getRiderStats: () => API.get('riders.php', { action: 'stats' }),
    availableOrders: () => API.get('riders.php', { action: 'available_orders' }),
    acceptDelivery: (order_id) => API.post('riders.php', { action: 'accept_delivery', order_id }),
    myDeliveries: (params) => API.get('riders.php', { action: 'my_deliveries', ...params }),
    currentDelivery: () => API.get('riders.php', { action: 'current_delivery' }),
    updateRiderProfile: (data) => API.post('riders.php', { action: 'update_profile', ...data }),
    verifyRider: (id, is_verified) => API.post('riders.php', { action: 'verify', id, is_verified }),

    // Dashboard
    getDashboard: (params) => API.get('dashboard.php', { action: 'stats', ...params }),
    getRevenueChart: (params) => API.get('dashboard.php', { action: 'revenue_chart', ...params }),
    getOrdersChart: (params) => API.get('dashboard.php', { action: 'orders_chart', ...params }),
    getOrderStatusBreakdown: (params) => API.get('dashboard.php', { action: 'order_status_breakdown', ...params }),
    getPopularItems: (params) => API.get('dashboard.php', { action: 'popular_items', ...params }),

    // Settings
    getSettings: () => API.get('settings.php', { action: 'list' }),
    updateSetting: (key, value) => API.post('settings.php', { action: 'update', key_name: key, value }),

    // Support
    getTickets: (params) => API.get('support.php', { action: 'list', ...params }),
    createTicket: (data) => API.post('support.php', { action: 'create', ...data }),
    replyTicket: (id, reply) => API.post('support.php', { action: 'reply', id, admin_reply: reply }),
    updateTicketStatus: (id, status) => API.post('support.php', { action: 'update_status', id, status }),

    // Subscriptions
    getSubscriptionPlans: () => API.get('subscriptions.php', { action: 'plans' }),
    getMySubscription: () => API.get('subscriptions.php', { action: 'my_subscription' }),
    purchaseSubscription: (data) => API.post('subscriptions.php', { action: 'purchase', ...data }),
    cancelSubscription: () => API.post('subscriptions.php', { action: 'cancel' }),
    getSubscriptionHistory: () => API.get('subscriptions.php', { action: 'history' }),
    // Admin subscription endpoints
    getSubscriptionStats: () => API.get('subscriptions.php', { action: 'admin_stats' }),
    getAllSubscriptions: () => API.get('subscriptions.php', { action: 'admin_list' }),
    cancelUserSubscription: (id) => API.post('subscriptions.php', { action: 'admin_cancel', subscription_id: id })
};
