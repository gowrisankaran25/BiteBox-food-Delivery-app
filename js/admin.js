/**
 * BiteBox — Admin Panel Control Script
 */

let currentAdminUser = null;
let revenueChartInstance = null;
let breakdownChartInstance = null;

// Global filter states
let ordersFilterStatus = '';
let ordersSearchQuery = '';
let usersActiveRole = 'customer';

// Start verifying auth on page load
document.addEventListener('DOMContentLoaded', () => {
    checkAuth();
});

/**
 * Verify Administrator Session & Access
 */
async function checkAuth() {
    try {
        const response = await api.session();
        if (response.data.role !== 'admin') {
            Toast.error('Access Denied', 'You do not have administrator permissions.');
            setTimeout(() => {
                window.location.href = '../index.html';
            }, 1500);
            return;
        }
        
        currentAdminUser = response.data;
        document.getElementById('admin-name').textContent = currentAdminUser.name;
        document.getElementById('user-initials').textContent = Utils.initials(currentAdminUser.name);
        
        // Initialise App Panel router & controllers
        initApp();
    } catch (error) {
        console.error('Session verification failed:', error);
        window.location.href = '../index.html';
    }
}

/**
 * Initialise Controllers, Routers and Listeners
 */
function initApp() {
    // Setup SPA router
    Utils.initRouter({
        dashboard: loadDashboard,
        orders: loadOrders,
        users: loadUsers,
        restaurants: loadRestaurants,
        riders: loadRiders,
        coupons: loadCoupons,
        categories: loadCategories,
        subscriptions: loadSubscriptions,
        support: loadSupport,
        settings: loadSettings
    }, 'dashboard');

    // Sidebar mobile toggle
    const sidebar = document.querySelector('.sidebar');
    const mobileToggle = document.getElementById('mobile-sidebar-toggle');
    if (mobileToggle) {
        mobileToggle.addEventListener('click', () => {
            sidebar.classList.toggle('active');
        });
    }

    // Close mobile drawer on route transition
    document.querySelectorAll('.nav-item, .bottom-nav-item').forEach(item => {
        item.addEventListener('click', () => {
            sidebar.classList.remove('active');
        });
    });

    // Logout handling
    const logoutBtn = document.getElementById('logout-btn-sidebar');
    if (logoutBtn) {
        logoutBtn.addEventListener('click', handleLogout);
    }

    // Bind event listeners for filters & buttons
    setupEventListeners();
}

/**
 * Setup input search, changes, click triggers and forms
 */
function setupEventListeners() {
    // Orders filters
    const statusFilter = document.getElementById('order-filter-status');
    const searchFilter = document.getElementById('order-search-input');
    
    if (statusFilter) {
        statusFilter.addEventListener('change', (e) => {
            ordersFilterStatus = e.target.value;
            loadOrders();
        });
    }

    if (searchFilter) {
        searchFilter.addEventListener('input', Utils.debounce((e) => {
            ordersSearchQuery = e.target.value;
            loadOrders();
        }, 300));
    }

    // Users role chips
    const roleFilters = document.getElementById('users-role-filters');
    if (roleFilters) {
        roleFilters.addEventListener('click', (e) => {
            const chip = e.target.closest('.filter-chip');
            if (chip) {
                roleFilters.querySelectorAll('.filter-chip').forEach(c => c.classList.remove('active'));
                chip.classList.add('active');
                usersActiveRole = chip.dataset.role;
                loadUsers();
            }
        });
    }

    // Modal Add Coupon trigger
    const addCouponBtn = document.getElementById('add-coupon-btn');
    if (addCouponBtn) {
        addCouponBtn.addEventListener('click', () => {
            openCouponModal(null);
        });
    }

    // Modal Add Category trigger
    const addCatBtn = document.getElementById('add-category-btn');
    if (addCatBtn) {
        addCatBtn.addEventListener('click', () => {
            openCategoryModal(null);
        });
    }

    // Modal general closes
    document.querySelectorAll('.modal-close, .modal-overlay .btn-secondary').forEach(btn => {
        btn.addEventListener('click', (e) => {
            const modal = e.currentTarget.closest('.modal-overlay');
            if (modal) modal.classList.remove('active');
        });
    });

    // Coupon Form submission
    document.getElementById('coupon-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const id = document.getElementById('coupon-id').value;
        const data = {
            code: document.getElementById('coup-code').value,
            type: document.getElementById('coup-type').value,
            value: parseFloat(document.getElementById('coup-value').value),
            min_order: parseFloat(document.getElementById('coup-min-order').value || 0),
            max_discount: document.getElementById('coup-max-discount').value ? parseFloat(document.getElementById('coup-max-discount').value) : null,
            valid_from: document.getElementById('coup-from').value || null,
            valid_till: document.getElementById('coup-till').value || null,
            max_uses: document.getElementById('coup-max-uses').value ? parseInt(document.getElementById('coup-max-uses').value) : null,
            is_active: document.getElementById('coup-active').checked ? 1 : 0
        };

        try {
            if (id) {
                await api.updateCoupon({ id, ...data });
                Toast.success('Success', 'Promo coupon updated successfully.');
            } else {
                await api.createCoupon(data);
                Toast.success('Success', 'New promo coupon created.');
            }
            document.getElementById('coupon-modal').classList.remove('active');
            loadCoupons();
        } catch (error) {
            Toast.error('Operation Failed', error.message);
        }
    });

    // Category Form submission
    document.getElementById('category-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const id = document.getElementById('category-id').value;
        const name = document.getElementById('cat-name').value;
        const icon = document.getElementById('cat-icon').value;
        const sort_order = parseInt(document.getElementById('cat-sort').value || 0);

        try {
            if (id) {
                await api.updateCategory({ id, name, icon, sort_order });
                Toast.success('Success', 'Food category updated.');
            } else {
                await api.createCategory({ name, icon, sort_order });
                Toast.success('Success', 'New food category added.');
            }
            document.getElementById('category-modal').classList.remove('active');
            loadCategories();
        } catch (error) {
            Toast.error('Operation Failed', error.message);
        }
    });

    // Support resolution form submission
    document.getElementById('support-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const id = document.getElementById('support-ticket-id').value;
        const reply = document.getElementById('support-reply-text').value;

        try {
            await api.replyTicket(id, reply);
            Toast.success('Resolved', 'Ticket resolved and client notified.');
            document.getElementById('support-modal').classList.remove('active');
            loadSupport();
        } catch (error) {
            Toast.error('Operation Failed', error.message);
        }
    });

    // Platform settings form submission
    document.getElementById('admin-settings-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const data = {
            platform_name: document.getElementById('set-platform-name').value,
            commission_rate: document.getElementById('set-commission-rate').value,
            tax_rate: document.getElementById('set-tax-rate').value,
            delivery_fee: document.getElementById('set-delivery-fee').value,
            support_email: document.getElementById('set-support-email').value
        };

        try {
            await API.post('settings.php', { action: 'update_bulk', settings: data });
            Toast.success('Success', 'Global settings config saved successfully.');
        } catch (error) {
            Toast.error('Save Failed', error.message);
        }
    });
}

/**
 * ============================================================
 * VIEW LOADERS
 * ============================================================
 */

/**
 * VIEW: Dashboard Home
 */
async function loadDashboard() {
    try {
        // Fetch dashboard Metrics
        const statsRes = await api.getDashboard();
        const stats = statsRes.data;
        document.getElementById('kpi-orders').textContent = Utils.numberFormat(stats.total_orders);
        document.getElementById('kpi-revenue').textContent = Utils.currency(stats.total_revenue);
        document.getElementById('kpi-users').textContent = Utils.numberFormat(stats.total_users);
        document.getElementById('kpi-riders').textContent = Utils.numberFormat(stats.active_riders);

        // Fetch Chart Datasets
        const [revenueRes, breakdownRes] = await Promise.all([
            api.getRevenueChart(),
            API.get('dashboard.php', { action: 'order_status_breakdown' })
        ]);

        renderRevenueChart(revenueRes.data);
        renderBreakdownChart(breakdownRes.data);

        // Load Recent Activity Feed from platform orders
        await loadActivityFeed();

    } catch (error) {
        Toast.error('Load Error', 'Failed to fetch dashboard metrics: ' + error.message);
    }
}

/**
 * VIEW: All Orders logs
 */
async function loadOrders() {
    const rowsContainer = document.getElementById('admin-orders-rows');
    if (!rowsContainer) return;
    
    rowsContainer.innerHTML = `<tr><td colspan="7" style="text-align: center; color: var(--color-text-tertiary); padding: var(--space-6);"><i class="fa-solid fa-spinner fa-spin" style="margin-right: 8px;"></i>Loading system orders...</td></tr>`;

    try {
        const response = await api.getOrders({
            status: ordersFilterStatus,
            search: ordersSearchQuery
        });
        const orders = response.data;

        if (!orders || orders.length === 0) {
            rowsContainer.innerHTML = `<tr><td colspan="7" style="text-align: center; color: var(--color-text-tertiary); padding: var(--space-6);">No orders found.</td></tr>`;
            return;
        }

        let html = '';
        orders.forEach(order => {
            const statusOptions = ['placed', 'confirmed', 'preparing', 'ready', 'picked_up', 'on_the_way', 'delivered', 'cancelled'];
            let statusSelect = `<select class="form-control order-status-select" data-order-id="${order.id}" style="height: 32px; font-size: 12px; padding: 2px 8px; width: 130px; background-color: var(--color-bg-elevated); color: var(--color-text-primary); border-color: var(--color-border); border-radius: var(--radius-sm); cursor: pointer;">`;
            statusOptions.forEach(opt => {
                const selected = opt === order.status ? 'selected' : '';
                const displayOpt = opt.replace('_', ' ').replace(/\b\w/g, c => c.toUpperCase());
                statusSelect += `<option value="${opt}" ${selected}>${displayOpt}</option>`;
            });
            statusSelect += `</select>`;

            html += `
                <tr style="height: 55px;">
                    <td style="padding-left: var(--space-4); font-weight: var(--font-weight-bold); color: var(--color-primary);">${order.order_number}</td>
                    <td>
                        <div style="font-weight: var(--font-weight-semibold);">${Utils.escapeHtml(order.customer_name)}</div>
                        <div style="font-size: 11px; color: var(--color-text-tertiary);">${order.customer_phone}</div>
                    </td>
                    <td>${Utils.escapeHtml(order.restaurant_name)}</td>
                    <td style="font-weight: var(--font-weight-semibold);">${Utils.currency(order.total)}</td>
                    <td>${Utils.statusBadge(order.status)}</td>
                    <td>
                        <div style="font-size: var(--text-xs);">${Utils.formatDate(order.placed_at)}</div>
                        <div style="font-size: 10px; color: var(--color-text-tertiary); margin-top: 2px;">${Utils.formatTime(order.placed_at)}</div>
                    </td>
                    <td style="padding-right: var(--space-4); text-align: right;">
                        ${statusSelect}
                    </td>
                </tr>
            `;
        });
        rowsContainer.innerHTML = html;

        // Change handler on dropdown status override
        document.querySelectorAll('.order-status-select').forEach(select => {
            select.addEventListener('change', async (e) => {
                const orderId = e.target.dataset.orderId;
                const newStatus = e.target.value;
                try {
                    await api.updateOrderStatus(orderId, newStatus);
                    Toast.success('Success', `Order status set to ${newStatus}`);
                    loadOrders(); // reload log
                } catch (error) {
                    Toast.error('Operation Failed', error.message);
                    e.target.value = e.target.defaultValue; // Revert selection
                }
            });
            select.defaultValue = select.value;
        });

    } catch (error) {
        rowsContainer.innerHTML = `<tr><td colspan="7" style="text-align: center; color: var(--color-danger); padding: var(--space-6);">Error listing orders: ${error.message}</td></tr>`;
    }
}

/**
 * VIEW: User Accounts moderation
 */
async function loadUsers() {
    const rowsContainer = document.getElementById('admin-users-rows');
    if (!rowsContainer) return;

    rowsContainer.innerHTML = `<tr><td colspan="6" style="text-align: center; color: var(--color-text-tertiary); padding: var(--space-6);"><i class="fa-solid fa-spinner fa-spin" style="margin-right: 8px;"></i>Loading user registrations...</td></tr>`;

    try {
        const response = await api.getUsers({ role: usersActiveRole });
        const users = response.data;

        if (!users || users.length === 0) {
            rowsContainer.innerHTML = `<tr><td colspan="6" style="text-align: center; color: var(--color-text-tertiary); padding: var(--space-6);">No ${usersActiveRole} accounts found.</td></tr>`;
            return;
        }

        let html = '';
        users.forEach(user => {
            const isSuspended = user.status === 'suspended';
            const actionBtn = isSuspended ?
                `<button class="btn btn-sm btn-success toggle-user-status-btn" data-user-id="${user.id}" data-new-status="active"><i class="fa-solid fa-check"></i> Activate</button>` :
                `<button class="btn btn-sm btn-danger toggle-user-status-btn" data-user-id="${user.id}" data-new-status="suspended"><i class="fa-solid fa-ban"></i> Suspend</button>`;

            html += `
                <tr style="height: 55px;">
                    <td style="padding-left: var(--space-4); display: flex; align-items: center; gap: 10px; height: 55px;">
                        ${Utils.avatar(user.name, 'avatar-sm')}
                        <div style="font-weight: var(--font-weight-semibold);">${Utils.escapeHtml(user.name)}</div>
                    </td>
                    <td>${Utils.escapeHtml(user.email)}</td>
                    <td>${user.phone || '—'}</td>
                    <td>${Utils.statusBadge(user.status)}</td>
                    <td>${Utils.formatDate(user.created_at)}</td>
                    <td style="padding-right: var(--space-4); text-align: right;">
                        ${user.id == currentAdminUser.id ? '<span style="font-size: var(--text-xs); color: var(--color-text-tertiary);">Current Admin</span>' : actionBtn}
                    </td>
                </tr>
            `;
        });
        rowsContainer.innerHTML = html;

        // Suspend/Activate trigger handler
        document.querySelectorAll('.toggle-user-status-btn').forEach(btn => {
            btn.addEventListener('click', async (e) => {
                const button = e.currentTarget;
                const userId = button.dataset.userId;
                const newStatus = button.dataset.newStatus;
                const confirmMsg = newStatus === 'suspended' ? 
                    'Are you sure you want to suspend this user account? Access will be immediately revoked.' : 
                    'Are you sure you want to reactivate this user account?';
                
                if (Utils.confirm(confirmMsg)) {
                    try {
                        await api.updateUserStatus(userId, newStatus);
                        Toast.success('Success', `User account status set to ${newStatus}.`);
                        loadUsers();
                    } catch (error) {
                        Toast.error('Operation Failed', error.message);
                    }
                }
            });
        });

    } catch (error) {
        rowsContainer.innerHTML = `<tr><td colspan="6" style="text-align: center; color: var(--color-danger); padding: var(--space-6);">Error loading registrations: ${error.message}</td></tr>`;
    }
}

/**
 * VIEW: Restaurant management
 */
async function loadRestaurants() {
    const rowsContainer = document.getElementById('admin-restaurants-rows');
    if (!rowsContainer) return;

    rowsContainer.innerHTML = `<tr><td colspan="6" style="text-align: center; color: var(--color-text-tertiary); padding: var(--space-6);"><i class="fa-solid fa-spinner fa-spin" style="margin-right: 8px;"></i>Loading restaurants...</td></tr>`;

    try {
        const response = await api.getRestaurants();
        const restaurants = response.data;

        if (!restaurants || restaurants.length === 0) {
            rowsContainer.innerHTML = `<tr><td colspan="6" style="text-align: center; color: var(--color-text-tertiary); padding: var(--space-6);">No restaurants registered yet.</td></tr>`;
            return;
        }

        let html = '';
        restaurants.forEach(rest => {
            const isActive = rest.is_active == 1;
            const actionBtn = isActive ?
                `<button class="btn btn-sm btn-secondary toggle-rest-status-btn" data-rest-id="${rest.id}" data-new-status="0">Deactivate</button>` :
                `<button class="btn btn-sm btn-primary toggle-rest-status-btn" data-rest-id="${rest.id}" data-new-status="1">Verify & Active</button>`;

            html += `
                <tr style="height: 55px;">
                    <td style="padding-left: var(--space-4);">
                        <div style="font-weight: var(--font-weight-semibold);">${Utils.escapeHtml(rest.name)}</div>
                        <div style="font-size: 11px; color: var(--color-text-tertiary);">Owner: ${Utils.escapeHtml(rest.owner_name)}</div>
                    </td>
                    <td>${Utils.escapeHtml(rest.cuisine)}</td>
                    <td>
                        <div style="display: flex; align-items: center; gap: 4px;">
                            <span style="font-weight: var(--font-weight-bold);">${parseFloat(rest.rating).toFixed(1)}</span>
                            <i class="fa-solid fa-star" style="color: var(--color-warning); font-size: var(--text-xs);"></i>
                            <span style="font-size: 11px; color: var(--color-text-tertiary);">(${rest.review_count || 0})</span>
                        </div>
                    </td>
                    <td style="max-width: 220px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">${Utils.escapeHtml(rest.address)}</td>
                    <td>${Utils.statusBadge(isActive ? 'active' : 'pending')}</td>
                    <td style="padding-right: var(--space-4); text-align: right;">
                        ${actionBtn}
                    </td>
                </tr>
            `;
        });
        rowsContainer.innerHTML = html;

        // Toggle verification / active status
        document.querySelectorAll('.toggle-rest-status-btn').forEach(btn => {
            btn.addEventListener('click', async (e) => {
                const restId = e.currentTarget.dataset.restId;
                const newStatus = parseInt(e.currentTarget.dataset.newStatus);
                const confirmMsg = newStatus === 0 ? 
                    'Are you sure you want to suspend this restaurant store front?' : 
                    'Are you sure you want to verify and activate this restaurant store front?';

                if (Utils.confirm(confirmMsg)) {
                    try {
                        await api.toggleRestaurant(restId, newStatus);
                        Toast.success('Success', `Restaurant store updated.`);
                        loadRestaurants();
                    } catch (error) {
                        Toast.error('Operation Failed', error.message);
                    }
                }
            });
        });

    } catch (error) {
        rowsContainer.innerHTML = `<tr><td colspan="6" style="text-align: center; color: var(--color-danger); padding: var(--space-6);">Error loading stores: ${error.message}</td></tr>`;
    }
}

/**
 * VIEW: Delivery Riders list
 */
async function loadRiders() {
    const rowsContainer = document.getElementById('admin-riders-rows');
    if (!rowsContainer) return;

    rowsContainer.innerHTML = `<tr><td colspan="6" style="text-align: center; color: var(--color-text-tertiary); padding: var(--space-6);"><i class="fa-solid fa-spinner fa-spin" style="margin-right: 8px;"></i>Loading delivery riders...</td></tr>`;

    try {
        const response = await api.getRiders();
        const riders = response.data;

        if (!riders || riders.length === 0) {
            rowsContainer.innerHTML = `<tr><td colspan="6" style="text-align: center; color: var(--color-text-tertiary); padding: var(--space-6);">No delivery riders registered.</td></tr>`;
            return;
        }

        let html = '';
        riders.forEach(rider => {
            const isVerified = rider.is_verified == 1;
            const actionBtn = isVerified ?
                `<button class="btn btn-sm btn-secondary toggle-rider-verify-btn" data-rider-id="${rider.user_id}" data-new-status="0">Revoke Verify</button>` :
                `<button class="btn btn-sm btn-primary toggle-rider-verify-btn" data-rider-id="${rider.user_id}" data-new-status="1">Verify Rider</button>`;

            html += `
                <tr style="height: 55px;">
                    <td style="padding-left: var(--space-4);">
                        <div style="font-weight: var(--font-weight-semibold);">${Utils.escapeHtml(rider.name)}</div>
                        <div style="font-size: 11px; color: var(--color-text-tertiary);">${rider.phone}</div>
                    </td>
                    <td style="text-transform: capitalize;">${rider.vehicle_type}</td>
                    <td><code style="background-color: var(--color-bg-elevated); padding: 2px 6px; border-radius: 4px; font-size: 11px;">${rider.license_plate || '—'}</code></td>
                    <td>${Utils.statusBadge(isVerified ? 'active' : 'pending')}</td>
                    <td>
                        <span style="display: inline-flex; align-items: center; gap: 6px;">
                            <span class="status-indicator" style="width: 8px; height: 8px; border-radius: 50%; background-color: ${rider.is_online == 1 ? 'var(--color-success)' : 'var(--color-text-tertiary)'};"></span>
                            ${rider.is_online == 1 ? 'Online' : 'Offline'}
                        </span>
                    </td>
                    <td style="padding-right: var(--space-4); text-align: right;">
                        ${actionBtn}
                    </td>
                </tr>
            `;
        });
        rowsContainer.innerHTML = html;

        // Verify/Unverify rider account triggers
        document.querySelectorAll('.toggle-rider-verify-btn').forEach(btn => {
            btn.addEventListener('click', async (e) => {
                const riderId = e.currentTarget.dataset.riderId;
                const newStatus = parseInt(e.currentTarget.dataset.newStatus);
                const confirmMsg = newStatus === 0 ? 
                    'Are you sure you want to revoke delivery verification status for this rider?' : 
                    'Are you sure you want to verify and authorise this rider to start deliveries?';

                if (Utils.confirm(confirmMsg)) {
                    try {
                        await API.post('riders.php', { action: 'verify', id: riderId, is_verified: newStatus });
                        Toast.success('Success', 'Rider verification updated successfully.');
                        loadRiders();
                    } catch (error) {
                        Toast.error('Operation Failed', error.message);
                    }
                }
            });
        });

    } catch (error) {
        rowsContainer.innerHTML = `<tr><td colspan="6" style="text-align: center; color: var(--color-danger); padding: var(--space-6);">Error loading riders: ${error.message}</td></tr>`;
    }
}

/**
 * VIEW: Coupons promos management
 */
async function loadCoupons() {
    const rowsContainer = document.getElementById('admin-coupons-rows');
    if (!rowsContainer) return;

    rowsContainer.innerHTML = `<tr><td colspan="7" style="text-align: center; color: var(--color-text-tertiary); padding: var(--space-6);"><i class="fa-solid fa-spinner fa-spin" style="margin-right: 8px;"></i>Loading coupons...</td></tr>`;

    try {
        const response = await api.getCoupons();
        const coupons = response.data;

        if (!coupons || coupons.length === 0) {
            rowsContainer.innerHTML = `<tr><td colspan="7" style="text-align: center; color: var(--color-text-tertiary); padding: var(--space-6);">No coupon promos created yet.</td></tr>`;
            return;
        }

        let html = '';
        coupons.forEach(coup => {
            const isActive = coup.is_active == 1;
            const expDate = coup.valid_till ? Utils.formatDate(coup.valid_till) : 'Unlimited';

            html += `
                <tr style="height: 55px;">
                    <td style="padding-left: var(--space-4); font-weight: var(--font-weight-bold); color: var(--color-info);">${coup.code}</td>
                    <td style="text-transform: capitalize;">${coup.type}</td>
                    <td style="font-weight: var(--font-weight-semibold);">${coup.type === 'percentage' ? coup.value + '%' : Utils.currency(coup.value)}</td>
                    <td>${Utils.currency(coup.min_order)}</td>
                    <td>${expDate}</td>
                    <td>${Utils.statusBadge(isActive ? 'active' : 'suspended')}</td>
                    <td style="padding-right: var(--space-4); text-align: right;">
                        <div style="display: flex; gap: var(--space-2); justify-content: flex-end;">
                            <button class="btn btn-sm btn-secondary edit-coupon-btn" data-coupon='${JSON.stringify(coup)}'><i class="fa-solid fa-pen"></i> Edit</button>
                            <button class="btn btn-sm btn-danger delete-coupon-btn" data-coupon-id="${coup.id}"><i class="fa-solid fa-trash"></i> Delete</button>
                        </div>
                    </td>
                </tr>
            `;
        });
        rowsContainer.innerHTML = html;

        // Edit triggers
        document.querySelectorAll('.edit-coupon-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const coup = JSON.parse(e.currentTarget.dataset.coupon);
                openCouponModal(coup);
            });
        });

        // Delete triggers
        document.querySelectorAll('.delete-coupon-btn').forEach(btn => {
            btn.addEventListener('click', async (e) => {
                const couponId = e.currentTarget.dataset.couponId;
                if (Utils.confirm('Are you sure you want to permanently delete this coupon?')) {
                    try {
                        await api.deleteCoupon(couponId);
                        Toast.success('Success', 'Promo coupon deleted.');
                        loadCoupons();
                    } catch (error) {
                        Toast.error('Delete Failed', error.message);
                    }
                }
            });
        });

    } catch (error) {
        rowsContainer.innerHTML = `<tr><td colspan="7" style="text-align: center; color: var(--color-danger); padding: var(--space-6);">Error loading coupons: ${error.message}</td></tr>`;
    }
}

function openCouponModal(coup = null) {
    const modal = document.getElementById('coupon-modal');
    const form = document.getElementById('coupon-form');
    const title = document.getElementById('coupon-modal-title');
    
    form.reset();
    
    if (coup) {
        title.textContent = 'Edit Promo Coupon';
        document.getElementById('coupon-id').value = coup.id;
        document.getElementById('coup-code').value = coup.code;
        document.getElementById('coup-type').value = coup.type;
        document.getElementById('coup-value').value = coup.value;
        document.getElementById('coup-min-order').value = coup.min_order;
        document.getElementById('coup-max-discount').value = coup.max_discount || '';
        document.getElementById('coup-from').value = coup.valid_from || '';
        document.getElementById('coup-till').value = coup.valid_till || '';
        document.getElementById('coup-max-uses').value = coup.max_uses || '';
        document.getElementById('coup-active').checked = coup.is_active == 1;
    } else {
        title.textContent = 'Create Promo Coupon';
        document.getElementById('coupon-id').value = '';
        document.getElementById('coup-active').checked = true;
    }
    
    modal.classList.add('active');
}

/**
 * VIEW: Food Categories CRUD
 */
async function loadCategories() {
    const rowsContainer = document.getElementById('admin-categories-rows');
    if (!rowsContainer) return;

    rowsContainer.innerHTML = `<tr><td colspan="4" style="text-align: center; color: var(--color-text-tertiary); padding: var(--space-6);"><i class="fa-solid fa-spinner fa-spin" style="margin-right: 8px;"></i>Loading food categories...</td></tr>`;

    try {
        const response = await api.getCategories();
        const categories = response.data;

        if (!categories || categories.length === 0) {
            rowsContainer.innerHTML = `<tr><td colspan="4" style="text-align: center; color: var(--color-text-tertiary); padding: var(--space-6);">No food categories found.</td></tr>`;
            return;
        }

        let html = '';
        categories.forEach(cat => {
            html += `
                <tr style="height: 55px;">
                    <td style="padding-left: var(--space-4); font-size: var(--text-lg);">${cat.icon || '🥘'}</td>
                    <td style="font-weight: var(--font-weight-semibold);">${Utils.escapeHtml(cat.name)}</td>
                    <td>${cat.sort_order}</td>
                    <td style="padding-right: var(--space-4); text-align: right;">
                        <div style="display: flex; gap: var(--space-2); justify-content: flex-end;">
                            <button class="btn btn-sm btn-secondary edit-cat-btn" data-category='${JSON.stringify(cat)}'><i class="fa-solid fa-pen"></i> Edit</button>
                            <button class="btn btn-sm btn-danger delete-cat-btn" data-category-id="${cat.id}"><i class="fa-solid fa-trash"></i> Delete</button>
                        </div>
                    </td>
                </tr>
            `;
        });
        rowsContainer.innerHTML = html;

        // Edit button listeners
        document.querySelectorAll('.edit-cat-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const cat = JSON.parse(e.currentTarget.dataset.category);
                openCategoryModal(cat);
            });
        });

        // Delete button listeners
        document.querySelectorAll('.delete-cat-btn').forEach(btn => {
            btn.addEventListener('click', async (e) => {
                const catId = e.currentTarget.dataset.categoryId;
                if (Utils.confirm('Are you sure you want to delete this food category? Menu items in this category will be uncategorized.')) {
                    try {
                        await API.post('menu.php', { action: 'delete_category', id: catId });
                        Toast.success('Success', 'Category deleted successfully.');
                        loadCategories();
                    } catch (error) {
                        Toast.error('Delete Failed', error.message);
                    }
                }
            });
        });

    } catch (error) {
        rowsContainer.innerHTML = `<tr><td colspan="4" style="text-align: center; color: var(--color-danger); padding: var(--space-6);">Error loading categories: ${error.message}</td></tr>`;
    }
}

function openCategoryModal(cat = null) {
    const modal = document.getElementById('category-modal');
    const form = document.getElementById('category-form');
    const title = document.getElementById('category-modal-title');
    
    form.reset();
    
    if (cat) {
        title.textContent = 'Edit Category';
        document.getElementById('category-id').value = cat.id;
        document.getElementById('cat-name').value = cat.name;
        document.getElementById('cat-icon').value = cat.icon;
        document.getElementById('cat-sort').value = cat.sort_order;
    } else {
        title.textContent = 'Add Category';
        document.getElementById('category-id').value = '';
        document.getElementById('cat-sort').value = '0';
    }
    
    modal.classList.add('active');
}

/**
 * VIEW: Support tickets resolver
 */
async function loadSupport() {
    const rowsContainer = document.getElementById('admin-support-rows');
    if (!rowsContainer) return;

    rowsContainer.innerHTML = `<tr><td colspan="7" style="text-align: center; color: var(--color-text-tertiary); padding: var(--space-6);"><i class="fa-solid fa-spinner fa-spin" style="margin-right: 8px;"></i>Loading help tickets...</td></tr>`;

    try {
        const response = await api.getTickets();
        const tickets = response.data;

        if (!tickets || tickets.length === 0) {
            rowsContainer.innerHTML = `<tr><td colspan="7" style="text-align: center; color: var(--color-text-tertiary); padding: var(--space-6);">No support tickets opened.</td></tr>`;
            return;
        }

        let html = '';
        tickets.forEach(ticket => {
            const isOpen = ticket.status === 'open';
            const actionBtn = isOpen ? 
                `<button class="btn btn-sm btn-primary resolve-ticket-btn" data-ticket='${JSON.stringify(ticket)}'><i class="fa-solid fa-reply"></i> Reply</button>` :
                `<span style="font-size: var(--text-xs); color: var(--color-text-tertiary);">Resolved</span>`;

            html += `
                <tr style="height: 55px;">
                    <td style="padding-left: var(--space-4); font-weight: var(--font-weight-bold);">#T${ticket.id}</td>
                    <td>
                        <div style="font-weight: var(--font-weight-semibold);">${Utils.escapeHtml(ticket.user_name)}</div>
                        <div style="font-size: 11px; color: var(--color-text-tertiary); text-transform: capitalize;">Role: ${ticket.user_role}</div>
                    </td>
                    <td>
                        <div style="font-weight: var(--font-weight-semibold);">${Utils.escapeHtml(ticket.subject)}</div>
                        ${ticket.order_number ? `<div style="font-size: 10px; color: var(--color-primary); margin-top: 2px;">Order Ref: ${ticket.order_number}</div>` : ''}
                    </td>
                    <td>
                        <span class="badge ${ticket.priority === 'high' ? 'badge-danger' : (ticket.priority === 'medium' ? 'badge-warning' : 'badge-info')}">
                            ${ticket.priority}
                        </span>
                    </td>
                    <td>${Utils.statusBadge(ticket.status)}</td>
                    <td>${Utils.formatDateTime(ticket.created_at)}</td>
                    <td style="padding-right: var(--space-4); text-align: right;">
                        ${actionBtn}
                    </td>
                </tr>
            `;
        });
        rowsContainer.innerHTML = html;

        // Resolve ticket trigger listener
        document.querySelectorAll('.resolve-ticket-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const ticket = JSON.parse(e.currentTarget.dataset.ticket);
                openSupportModal(ticket);
            });
        });

    } catch (error) {
        rowsContainer.innerHTML = `<tr><td colspan="7" style="text-align: center; color: var(--color-danger); padding: var(--space-6);">Error loading support: ${error.message}</td></tr>`;
    }
}

function openSupportModal(ticket) {
    const modal = document.getElementById('support-modal');
    document.getElementById('support-ticket-id').value = ticket.id;
    document.getElementById('support-subject-lbl').textContent = ticket.subject;
    document.getElementById('support-message-lbl').textContent = ticket.message;
    document.getElementById('support-reply-text').value = '';
    modal.classList.add('active');
}

/**
 * VIEW: Platform configs
 */
async function loadSettings() {
    try {
        const response = await api.getSettings();
        const settings = response.data;

        document.getElementById('set-platform-name').value = settings.platform_name || 'QuickBite';
        document.getElementById('set-commission-rate').value = settings.commission_rate || '15';
        document.getElementById('set-tax-rate').value = settings.tax_rate || '5';
        document.getElementById('set-delivery-fee').value = settings.delivery_fee || '30';
        document.getElementById('set-support-email').value = settings.support_email || 'support@quickbite.com';

    } catch (error) {
        Toast.error('Load Failed', 'Failed to retrieve setting configurations: ' + error.message);
    }
}

/**
 * ============================================================
 * HELPER FUNCTIONS
 * ============================================================
 */

/**
 * Weekly Platform Revenue Line Chart
 */
function renderRevenueChart(chartData) {
    const ctx = document.getElementById('admin-revenue-chart');
    if (!ctx) return;

    if (revenueChartInstance) {
        revenueChartInstance.destroy();
    }

    const labels = chartData.map(item => item.label);
    const revenues = chartData.map(item => item.revenue);

    revenueChartInstance = new Chart(ctx, {
        type: 'line',
        data: {
            labels: labels,
            datasets: [{
                label: 'Gross Revenue (₹)',
                data: revenues,
                borderColor: '#FF6B35',
                borderWidth: 3,
                backgroundColor: 'rgba(255, 107, 53, 0.15)',
                fill: true,
                tension: 0.4,
                pointBackgroundColor: '#FF6B35',
                pointBorderColor: '#0D1117',
                pointBorderWidth: 2,
                pointRadius: 5,
                pointHoverRadius: 7
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { display: false },
                tooltip: {
                    backgroundColor: '#1C2128',
                    titleColor: '#E6EDF3',
                    bodyColor: '#E6EDF3',
                    borderColor: 'rgba(255, 255, 255, 0.1)',
                    borderWidth: 1,
                    displayColors: false,
                    callbacks: {
                        label: function(context) {
                            return 'Revenue: ₹' + context.parsed.y.toFixed(2);
                        }
                    }
                }
            },
            scales: {
                y: {
                    grid: { color: 'rgba(255, 255, 255, 0.05)' },
                    ticks: {
                        color: '#8B949E',
                        font: { family: 'Inter', size: 11 },
                        callback: function(value) {
                            return '₹' + value;
                        }
                    }
                },
                x: {
                    grid: { display: false },
                    ticks: { color: '#8B949E', font: { family: 'Inter', size: 11 } }
                }
            }
        }
    });
}

/**
 * System Status Breakdown Donut Chart
 */
function renderBreakdownChart(breakdownData) {
    const ctx = document.getElementById('admin-breakdown-chart');
    if (!ctx) return;

    if (breakdownChartInstance) {
        breakdownChartInstance.destroy();
    }

    const labels = Object.keys(breakdownData).map(st => st.replace('_', ' ').replace(/\b\w/g, c => c.toUpperCase()));
    const counts = Object.values(breakdownData);

    const colors = [
        '#58A6FF', // placed
        '#388BFD', // confirmed
        '#D29922', // preparing
        '#F7931E', // ready
        '#FF6B35', // picked_up
        '#FF8C5A', // on_the_way
        '#2EA043', // delivered
        '#F85149'  // cancelled
    ];

    breakdownChartInstance = new Chart(ctx, {
        type: 'doughnut',
        data: {
            labels: labels,
            datasets: [{
                data: counts,
                backgroundColor: colors.slice(0, labels.length),
                borderColor: '#161B22',
                borderWidth: 2
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    position: 'right',
                    labels: {
                        color: '#E6EDF3',
                        font: { family: 'Inter', size: 11 },
                        padding: 15,
                        boxWidth: 12
                    }
                },
                tooltip: {
                    backgroundColor: '#1C2128',
                    titleColor: '#E6EDF3',
                    bodyColor: '#E6EDF3',
                    borderColor: 'rgba(255, 255, 255, 0.1)',
                    borderWidth: 1
                }
            },
            cutout: '65%'
        }
    });
}

/**
 * Recent platform activity feed generator
 */
async function loadActivityFeed() {
    const listContainer = document.getElementById('activity-feed-list');
    if (!listContainer) return;
    
    try {
        const response = await api.getOrders({ per_page: 5 });
        const orders = response.data;
        
        if (!orders || orders.length === 0) {
            listContainer.innerHTML = `<div style="text-align: center; color: var(--color-text-tertiary); padding: var(--space-4);">No recent activity logs.</div>`;
            return;
        }
        
        let html = '';
        orders.forEach(order => {
            let iconClass = 'fa-receipt';
            let colorClass = 'order-icon';
            if (order.status === 'delivered') {
                iconClass = 'fa-circle-check';
            } else if (order.status === 'cancelled') {
                iconClass = 'fa-circle-xmark';
                colorClass = 'system-icon';
            }
            
            html += `
                <div class="activity-item">
                    <div class="activity-icon ${colorClass}">
                        <i class="fa-solid ${iconClass}"></i>
                    </div>
                    <div style="flex: 1; min-width: 0;">
                        <div style="font-size: var(--text-sm); font-weight: var(--font-weight-semibold); color: var(--color-text-primary);">
                            Order <span style="color: var(--color-primary);">${order.order_number}</span> placed
                        </div>
                        <div style="font-size: 11px; color: var(--color-text-secondary); margin-top: 2px;">
                            Customer <strong>${Utils.escapeHtml(order.customer_name)}</strong> ordered from <strong>${Utils.escapeHtml(order.restaurant_name)}</strong> — Total: ${Utils.currency(order.total)}
                        </div>
                    </div>
                    <div style="font-size: 11px; color: var(--color-text-tertiary); white-space: nowrap; margin-left: var(--space-3);">
                        ${Utils.timeAgo(order.placed_at)}
                    </div>
                </div>
            `;
        });
        listContainer.innerHTML = html;
    } catch (error) {
        listContainer.innerHTML = `<div style="text-align: center; color: var(--color-danger); padding: var(--space-4);">Error loading activity logs.</div>`;
    }
}

/**
 * Load Subscriptions Management View
 */
async function loadSubscriptions() {
    document.getElementById('view-title-header').textContent = 'Premium Subscriptions';
    
    try {
        // Load subscription statistics
        const statsRes = await api.getSubscriptionStats();
        const stats = statsRes.data;
        
        document.getElementById('sub-active-count').textContent = stats.active_subscribers;
        document.getElementById('sub-total-count').textContent = stats.total_subscribers;
        document.getElementById('sub-monthly-revenue').textContent = Utils.currency(stats.monthly_revenue);
        
        // Plan distribution
        const planDist = document.getElementById('sub-plan-distribution');
        planDist.innerHTML = stats.by_plan.map(plan => `
            <div style="display: flex; justify-content: space-between; margin-bottom: 2px;">
                <span>${plan.name}</span>
                <span style="font-weight: var(--font-weight-bold);">${plan.count}</span>
            </div>
        `).join('');
        
        // Load subscriptions list
        await loadSubscriptionsList();
        
        // Setup refresh button
        document.getElementById('refresh-subscriptions-btn').addEventListener('click', () => {
            loadSubscriptions();
        });
        
    } catch (error) {
        console.error('Failed to load subscriptions:', error);
        Toast.error('Error', 'Failed to load subscription data');
    }
}

/**
 * Load Subscriptions List
 */
async function loadSubscriptionsList() {
    try {
        const res = await api.getAllSubscriptions();
        const subscriptions = res.data || [];
        
        const tbody = document.getElementById('subscriptions-list-rows');
        const emptyState = document.getElementById('subscriptions-empty-state');
        
        if (subscriptions.length === 0) {
            tbody.innerHTML = '';
            emptyState.classList.remove('hidden');
            return;
        }
        
        emptyState.classList.add('hidden');
        
        tbody.innerHTML = subscriptions.map(sub => {
            const statusClass = sub.status === 'active' ? 'badge-success' : (sub.status === 'trialing' ? 'badge-warning' : (sub.status === 'cancelled' ? 'badge-danger' : 'badge-secondary'));
            
            return `
                <tr style="border-bottom: 1px solid var(--color-border);">
                    <td style="padding: var(--space-3);">
                        <div style="font-weight: var(--font-weight-semibold); font-size: var(--text-sm);">${Utils.escapeHtml(sub.user_name)}</div>
                        <div style="font-size: 11px; color: var(--color-text-secondary);">${Utils.escapeHtml(sub.user_email)}</div>
                    </td>
                    <td style="padding: var(--space-3); font-size: var(--text-sm);">${Utils.escapeHtml(sub.plan_name)}</td>
                    <td style="padding: var(--space-3); font-size: var(--text-sm); font-weight: var(--font-weight-medium);">${Utils.currency(sub.amount)}</td>
                    <td style="padding: var(--space-3); font-size: var(--text-sm); color: var(--color-text-secondary);">${Utils.formatDate(sub.start_date)}</td>
                    <td style="padding: var(--space-3); font-size: var(--text-sm); color: var(--color-text-secondary);">${Utils.formatDate(sub.end_date)}</td>
                    <td style="padding: var(--space-3);">
                        <span class="badge ${statusClass}" style="font-size: 10px;">${sub.status.toUpperCase()}</span>
                    </td>
                    <td style="padding: var(--space-3); text-align: right;">
                        ${(sub.status === 'active' || sub.status === 'trialing') ? `
                            <button class="btn-cancel-subscription btn-danger" data-id="${sub.id}" style="background: none; border: none; color: var(--color-danger); cursor: pointer; font-size: var(--text-xs); padding: var(--space-2);">
                                <i class="fa-solid fa-ban"></i> Cancel
                            </button>
                        ` : `
                            <span style="font-size: 11px; color: var(--color-text-tertiary);">No actions</span>
                        `}
                    </td>
                </tr>
            `;
        }).join('');
        
        // Bind cancel buttons
        document.querySelectorAll('.btn-cancel-subscription').forEach(btn => {
            btn.addEventListener('click', async () => {
                const subId = btn.dataset.id;
                if (Utils.confirm('Are you sure you want to cancel this subscription?')) {
                    try {
                        await api.cancelUserSubscription(subId);
                        Toast.success('Cancelled', 'Subscription cancelled successfully');
                        await loadSubscriptions();
                    } catch (error) {
                        Toast.error('Error', 'Failed to cancel subscription');
                    }
                }
            });
        });
        
    } catch (error) {
        console.error('Failed to load subscriptions list:', error);
        Toast.error('Error', 'Failed to load subscriptions list');
    }
}

/**
 * Handle Platform Sign out session end
 */
async function handleLogout() {
    if (Utils.confirm('Are you sure you want to logout from QuickBite console?')) {
        try {
            await api.logout();
            window.location.href = '../index.html';
        } catch (error) {
            Toast.error('Logout Failed', error.message);
        }
    }
}
