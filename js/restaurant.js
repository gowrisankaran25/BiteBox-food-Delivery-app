/**
 * BiteBox — Restaurant Panel Logic
 */

document.addEventListener('DOMContentLoaded', () => {
    // State
    let currentUser = null;
    let myRestaurant = null;
    let categoriesList = [];
    let revenueChartInstance = null;
    let breakdownChartInstance = null;
    let activeOrdersPoller = null;

    // SPA Router Setup
    const routes = {
        'dashboard': handleDashboardRoute,
        'orders': handleOrdersRoute,
        'menu': handleMenuRoute,
        'reviews': handleReviewsRoute,
        'profile': handleProfileRoute
    };

    // Authenticate & Load session
    initRestaurantApp();

    async function initRestaurantApp() {
        try {
            const res = await api.session();
            currentUser = res.data;

            if (currentUser.role !== 'restaurant') {
                window.location.href = '../index.html';
                return;
            }

            // Get owner initials
            const initials = currentUser.name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);
            document.getElementById('user-initials').textContent = initials;
            document.getElementById('owner-name').textContent = currentUser.name;

            // Load restaurant record
            await loadRestaurantInfo();

            // Set up Global navigation triggers
            initGlobalEvents();

            // Start Router
            Utils.initRouter(routes, 'dashboard');

        } catch (e) {
            window.location.href = '../index.html';
        }
    }

    async function loadRestaurantInfo() {
        try {
            const res = await api.get('restaurants.php', { action: 'my_restaurant' });
            myRestaurant = res.data;
            if (myRestaurant) {
                document.getElementById('rest-cuisine-label').textContent = myRestaurant.cuisine || 'Kitchen';
                
                // Set Header Store Active checkbox status
                const toggle = document.getElementById('store-status-toggle');
                toggle.checked = parseInt(myRestaurant.is_active) === 1;
                document.getElementById('store-status-text').textContent = toggle.checked ? 'Online' : 'Offline';
            }
        } catch (e) {
            console.error(e);
            Toast.error('Load Error', 'Failed to retrieve restaurant profile');
        }
    }

    function initGlobalEvents() {
        // Logout handler
        document.getElementById('logout-btn-sidebar').addEventListener('click', async (e) => {
            e.preventDefault();
            if (Utils.confirm('Are you sure you want to log out?')) {
                try {
                    await api.logout();
                    Toast.success('Logged Out', 'Goodbye!');
                    setTimeout(() => window.location.href = '../index.html', 1000);
                } catch (err) {
                    Toast.error('Logout Failed');
                }
            }
        });

        // Online/Offline store status toggle
        const toggle = document.getElementById('store-status-toggle');
        toggle.addEventListener('change', async () => {
            const active = toggle.checked ? 1 : 0;
            try {
                await api.post('restaurants.php', {
                    action: 'update',
                    id: myRestaurant.id,
                    is_active: active
                });
                document.getElementById('store-status-text').textContent = active ? 'Online' : 'Offline';
                Toast.success('Status Updated', `Your store is now ${active ? 'Online' : 'Offline'}`);
            } catch (err) {
                toggle.checked = !toggle.checked;
                Toast.error('Toggle Failed');
            }
        });

        // Mobile Sidebar Drawer toggler
        const mobToggle = document.getElementById('mobile-sidebar-toggle');
        const sidebar = document.querySelector('.sidebar');
        
        mobToggle.addEventListener('click', (e) => {
            e.stopPropagation();
            sidebar.classList.toggle('open');
            sidebar.classList.remove('hide-mobile');
        });

        document.addEventListener('click', () => {
            sidebar.classList.add('hide-mobile');
            sidebar.classList.remove('open');
        });

        // Order details modal close
        document.getElementById('order-modal-close').addEventListener('click', () => toggleModal('order-modal', false));

        // Menu item modal controls
        document.getElementById('menu-modal-close').addEventListener('click', () => toggleModal('menu-modal', false));
        document.getElementById('menu-modal-cancel').addEventListener('click', () => toggleModal('menu-modal', false));
        document.getElementById('menu-item-form').addEventListener('submit', handleSaveMenuItem);
    }

    function toggleModal(id, show) {
        const modal = document.getElementById(id);
        if (show) {
            modal.classList.add('active');
        } else {
            modal.classList.remove('active');
        }
    }

    // ============================================================
    // ROUTE HANDLERS
    // ============================================================

    // ── Route: Dashboard ──
    async function handleDashboardRoute() {
        document.getElementById('view-title-header').textContent = 'Restaurant Dashboard';
        cleanupPoller();

        try {
            // Load KPI Metrics
            const kpiRes = await api.getDashboard();
            const metrics = kpiRes.data;
            document.getElementById('kpi-orders').textContent = metrics.today_orders;
            document.getElementById('kpi-earnings').textContent = Utils.currency(metrics.today_revenue);
            document.getElementById('kpi-rating').textContent = parseFloat(metrics.avg_rating || 0).toFixed(1);
            document.getElementById('kpi-rating-count').textContent = `Based on ${metrics.rating_count} reviews`;
            document.getElementById('kpi-pending').textContent = metrics.pending_orders;

            // Load charts
            await renderRevenueChart();
            await renderStatusBreakdownChart();

            // Load list summaries
            await loadDashboardRecentOrders();
            await loadDashboardPopularItems();

        } catch (err) {
            console.error(err);
        }
    }

    // ── Route: Orders ──
    async function handleOrdersRoute() {
        document.getElementById('view-title-header').textContent = 'Order Management';
        cleanupPoller();

        const filters = document.querySelectorAll('#orders-status-filters .filter-chip');
        let activeStatusFilter = 'new'; // default

        filters.forEach(btn => {
            btn.onclick = () => {
                filters.forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                activeStatusFilter = btn.dataset.status;
                loadOrdersList(activeStatusFilter);
            };
        });

        // Load initially
        await loadOrdersList(activeStatusFilter);

        // Auto refresh every 10 seconds
        activeOrdersPoller = setInterval(() => {
            loadOrdersList(activeStatusFilter, true);
        }, 10000);
    }

    // ── Route: Menu ──
    async function handleMenuRoute() {
        document.getElementById('view-title-header').textContent = 'Menu Management';
        cleanupPoller();

        // Load Categories
        try {
            const catRes = await api.getCategories();
            categoriesList = catRes.data || [];
            
            // Populate category select in Add modal
            const select = document.getElementById('menu-category');
            select.innerHTML = categoriesList.map(c => `<option value="${c.id}">${c.name}</option>`).join('');

            // Categories Filter Chips
            const filterRow = document.getElementById('menu-category-tabs');
            filterRow.innerHTML = `<button class="filter-chip active" data-category="all">All Items</button>` + categoriesList.map(c => `
                <button class="filter-chip" data-category="${c.id}">${c.name}</button>
            `).join('');

            // Bind filters
            const chips = filterRow.querySelectorAll('.filter-chip');
            chips.forEach(chip => {
                chip.onclick = () => {
                    chips.forEach(c => c.classList.remove('active'));
                    chip.classList.add('active');
                    loadMenuItems(chip.dataset.category);
                };
            });

            // Add item trigger button
            document.getElementById('add-menu-item-btn').onclick = () => {
                document.getElementById('menu-item-form').reset();
                document.getElementById('menu-item-id').value = '';
                document.getElementById('menu-modal-title').textContent = 'Add Menu Item';
                toggleModal('menu-modal', true);
            };

            // Load menu items
            await loadMenuItems('all');

        } catch (err) {
            console.error(err);
        }
    }

    // ── Route: Reviews ──
    async function handleReviewsRoute() {
        document.getElementById('view-title-header').textContent = 'Customer Reviews';
        cleanupPoller();

        try {
            // Load reviews list
            const res = await api.getReviews({ restaurant_id: myRestaurant.id });
            const reviews = res.data || [];

            // Calculate averages header
            const avg = reviews.length > 0 ? (reviews.reduce((sum, r) => sum + parseInt(r.food_rating), 0) / reviews.length) : 0.0;
            document.getElementById('reviews-avg-header').textContent = avg.toFixed(1);
            document.getElementById('reviews-count-header').textContent = `${reviews.length} Reviews`;
            
            // Stars html
            const fullStars = Math.floor(avg);
            let starsHtml = '';
            for (let i = 0; i < 5; i++) {
                if (i < fullStars) starsHtml += '<i class="fa-solid fa-star"></i>';
                else starsHtml += '<i class="fa-regular fa-star empty"></i>';
            }
            document.getElementById('reviews-stars-header').innerHTML = starsHtml;

            // Rating distribution bar chart simulation
            const dist = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
            reviews.forEach(r => dist[parseInt(r.food_rating)]++);
            const total = reviews.length || 1;

            const distContainer = document.getElementById('ratings-distribution');
            distContainer.innerHTML = [5, 4, 3, 2, 1].map(stars => {
                const count = dist[stars];
                const pct = ((count / total) * 100).toFixed(0);
                return `
                    <div class="rating-bar-container">
                        <span style="width: 25px;">${stars}★</span>
                        <div class="rating-bar"><div class="rating-bar-fill" style="width: ${pct}%"></div></div>
                        <span style="width: 30px; text-align: right;">${pct}%</span>
                    </div>
                `;
            }).join('');

            // Render Reviews list
            renderReviewsList(reviews);

        } catch (err) {
            console.error(err);
        }
    }

    // ── Route: Profile ──
    async function handleProfileRoute() {
        document.getElementById('view-title-header').textContent = 'Restaurant Settings';
        cleanupPoller();

        // Populate Form fields
        document.getElementById('rest-name').value = myRestaurant.name;
        document.getElementById('rest-cuisine').value = myRestaurant.cuisine || '';
        document.getElementById('rest-description').value = myRestaurant.description || '';
        document.getElementById('rest-address').value = myRestaurant.address || '';
        document.getElementById('rest-min-order').value = parseFloat(myRestaurant.min_order).toFixed(0);
        document.getElementById('rest-delivery-fee').value = parseFloat(myRestaurant.delivery_fee).toFixed(0);
        document.getElementById('rest-delivery-time').value = parseInt(myRestaurant.delivery_time || 30);

        document.getElementById('rest-logo-url').value = myRestaurant.logo || '';
        document.getElementById('rest-cover-url').value = myRestaurant.cover_image || '';

        // Bind submits
        document.getElementById('restaurant-info-form').onsubmit = handleSaveStoreInfo;
        document.getElementById('restaurant-media-form').onsubmit = handleSaveMediaInfo;
    }

    // ============================================================
    // DOM RENDERERS & BUSINESS METHODS
    // ============================================================

    // ── Weekly Revenue Line Chart ──
    async function renderRevenueChart() {
        try {
            const res = await api.getRevenueChart();
            const raw = res.data || [];
            
            const labels = raw.map(r => r.label);
            const revenues = raw.map(r => r.revenue);

            const ctx = document.getElementById('weekly-revenue-chart').getContext('2d');
            if (revenueChartInstance) revenueChartInstance.destroy();

            revenueChartInstance = new Chart(ctx, {
                type: 'line',
                data: {
                    labels,
                    datasets: [{
                        label: 'Earnings (₹)',
                        data: revenues,
                        borderColor: '#FF6B35',
                        backgroundColor: 'rgba(255, 107, 53, 0.08)',
                        borderWidth: 3,
                        fill: true,
                        tension: 0.4
                    }]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    plugins: { legend: { display: false } },
                    scales: {
                        y: {
                            grid: { color: 'rgba(255, 255, 255, 0.05)' },
                            ticks: { color: '#8B949E' }
                        },
                        x: {
                            grid: { display: false },
                            ticks: { color: '#8B949E' }
                        }
                    }
                }
            });
        } catch (e) {}
    }

    // ── Status breakdown Donut Chart ──
    async function renderStatusBreakdownChart() {
        try {
            const res = await api.get('dashboard.php', { action: 'order_status_breakdown' });
            const raw = res.data;

            const labels = Object.keys(raw).map(l => l.toUpperCase().replace('_', ' '));
            const counts = Object.values(raw);

            const ctx = document.getElementById('order-breakdown-chart').getContext('2d');
            if (breakdownChartInstance) breakdownChartInstance.destroy();

            breakdownChartInstance = new Chart(ctx, {
                type: 'doughnut',
                data: {
                    labels,
                    datasets: [{
                        data: counts,
                        backgroundColor: [
                            '#58A6FF', // placed
                            '#2ea043', // confirmed
                            '#F7931E', // preparing
                            '#FF6B35', // ready
                            '#38bdf8', // picked_up
                            '#818cf8', // on_the_way
                            '#00f07f', // delivered
                            '#F85149'  // cancelled
                        ],
                        borderWidth: 1,
                        borderColor: '#161B22'
                    }]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    plugins: {
                        legend: {
                            position: 'right',
                            labels: { color: '#8B949E', boxWidth: 12, font: { size: 10 } }
                        }
                    }
                }
            });
        } catch (e) {}
    }

    // ── Dashboard listings ──
    async function loadDashboardRecentOrders() {
        const list = document.getElementById('recent-orders-list');
        if (!list) return;

        try {
            const res = await api.getOrders({ limit: 5 });
            const orders = res.data || [];

            if (orders.length === 0) {
                list.innerHTML = `<div style="text-align: center; color: var(--color-text-tertiary); font-size: var(--text-xs); padding: var(--space-4) 0;">No orders received yet</div>`;
                return;
            }

            list.innerHTML = orders.map(o => `
                <div style="display: flex; justify-content: space-between; align-items: center; padding-bottom: var(--space-2); border-bottom: 1px solid var(--color-border); font-size: var(--text-xs);">
                    <div>
                        <strong>Order #${o.order_number}</strong>
                        <div style="color: var(--color-text-tertiary); font-size: 10px; margin-top: 2px;">${o.customer_name} | ${Utils.timeAgo(o.placed_at)}</div>
                    </div>
                    <div style="text-align: right;">
                        <div style="font-weight: var(--font-weight-bold);">${Utils.currency(o.total)}</div>
                        <span class="badge badge-${getStatusBadgeType(o.status)}" style="font-size: 8px; padding: 1px 4px; display: inline-block; margin-top: 2px;">${o.status.toUpperCase()}</span>
                    </div>
                </div>
            `).join('');
        } catch (e) {}
    }

    async function loadDashboardPopularItems() {
        const list = document.getElementById('top-items-list');
        if (!list) return;

        try {
            const res = await api.get('dashboard.php', { action: 'popular_items' });
            const items = res.data || [];

            if (items.length === 0) {
                list.innerHTML = `<div style="text-align: center; color: var(--color-text-tertiary); font-size: var(--text-xs); padding: var(--space-4) 0;">No sales logs found</div>`;
                return;
            }

            list.innerHTML = items.map((item, idx) => `
                <div style="display: flex; align-items: center; justify-content: space-between; padding-bottom: var(--space-2); border-bottom: 1px solid var(--color-border); font-size: var(--text-xs);">
                    <div style="display: flex; align-items: center; gap: 8px;">
                        <span style="font-weight: var(--font-weight-bold); color: var(--color-primary);">#${idx+1}</span>
                        <span>${item.name}</span>
                    </div>
                    <div style="color: var(--color-text-secondary);"><strong style="color: var(--color-text-primary);">${item.qty_sold}</strong> sold</div>
                </div>
            `).join('');
        } catch (e) {}
    }

    // ── Orders List ──
    async function loadOrdersList(statusFilter, isPolling = false) {
        const wrapper = document.getElementById('orders-list-wrapper');
        const empty = document.getElementById('orders-empty-state');
        if (!wrapper) return;

        try {
            const res = await api.getOrders();
            let orders = res.data || [];

            // Group status filter logic
            if (statusFilter === 'new') {
                orders = orders.filter(o => o.status === 'placed');
            } else if (statusFilter === 'active') {
                orders = orders.filter(o => ['confirmed', 'preparing', 'ready'].includes(o.status));
            } else if (statusFilter === 'completed') {
                orders = orders.filter(o => ['delivered'].includes(o.status));
            } else if (statusFilter === 'cancelled') {
                orders = orders.filter(o => o.status === 'cancelled');
            }

            // Update header order badge counts
            const pendingOrders = (res.data || []).filter(o => o.status === 'placed').length;
            const badgeSidebar = document.getElementById('orders-badge-sidebar');
            const badgeMobile = document.getElementById('orders-badge-mobile');
            
            [badgeSidebar, badgeMobile].forEach(b => {
                if (b) {
                    if (pendingOrders > 0) {
                        b.textContent = pendingOrders;
                        b.classList.remove('hidden');
                    } else {
                        b.classList.add('hidden');
                    }
                }
            });

            if (orders.length === 0) {
                wrapper.innerHTML = '';
                empty.classList.remove('hidden');
                return;
            }

            empty.classList.add('hidden');
            wrapper.innerHTML = orders.map(order => `
                <div class="order-card status-${order.status}" data-order-id="${order.id}">
                    <div>
                        <div style="display: flex; align-items: center; gap: 8px; margin-bottom: var(--space-2);">
                            <strong style="font-size: var(--text-sm);">Order #${order.order_number}</strong>
                            <span class="badge badge-${getStatusBadgeType(order.status)}" style="font-size: 9px; padding: 2px 6px;">${order.status.toUpperCase()}</span>
                        </div>
                        <div style="font-size: var(--text-xs); color: var(--color-text-secondary);">
                            Customer: <strong style="color: var(--color-text-primary);">${order.customer_name}</strong> | ${order.customer_phone || ''}
                        </div>
                        <div style="font-size: 11px; color: var(--color-text-tertiary); margin-top: 4px;">
                            Received: ${Utils.formatDateTime(order.placed_at)}
                        </div>
                    </div>

                    <div style="display: flex; align-items: center; gap: var(--space-5);">
                        <div style="text-align: right; min-width: 90px;">
                            <div style="font-weight: var(--font-weight-extrabold); font-size: var(--text-base); color: var(--color-text-primary);">${Utils.currency(order.subtotal - order.discount)}</div>
                            <span style="font-size: var(--text-xs); color: var(--color-text-tertiary);">${order.items_count || 1} Item${order.items_count > 1 ? 's' : ''}</span>
                        </div>
                        <button class="btn btn-secondary view-detail-btn" data-order-id="${order.id}" style="padding: var(--space-2) var(--space-4); font-size: var(--text-xs); border-radius: var(--radius-md);">
                            Manage <i class="fa-solid fa-angle-right" style="margin-left: 4px;"></i>
                        </button>
                    </div>
                </div>
            `).join('');

            // Click view details handler
            document.querySelectorAll('.order-card .view-detail-btn').forEach(btn => {
                btn.onclick = () => {
                    const id = btn.dataset.orderId;
                    showOrderDetails(id);
                };
            });

        } catch (err) {
            if (!isPolling) {
                Toast.error('Load Error', 'Failed to retrieve orders');
            }
        }
    }

    async function showOrderDetails(orderId) {
        try {
            const res = await api.getOrder(orderId);
            const order = res.data;

            document.getElementById('detail-order-number').textContent = `Order #${order.order_number}`;
            document.getElementById('detail-customer-name').textContent = order.customer_name;
            document.getElementById('detail-customer-phone').textContent = order.customer_phone || 'No phone listed';
            document.getElementById('detail-address').textContent = order.delivery_address;
            
            const statusBadge = document.getElementById('detail-status-badge');
            statusBadge.className = `badge badge-${getStatusBadgeType(order.status)}`;
            statusBadge.textContent = order.status.toUpperCase();

            // Instructions
            const instrContainer = document.getElementById('detail-instructions-container');
            if (order.special_instructions) {
                document.getElementById('detail-instructions').textContent = order.special_instructions;
                instrContainer.classList.remove('hidden');
            } else {
                instrContainer.classList.add('hidden');
            }

            // Render items
            const itemsList = document.getElementById('detail-items-list');
            itemsList.innerHTML = (order.items || []).map(item => `
                <div style="display: flex; justify-content: space-between; font-size: var(--text-xs); border-bottom: 1px dashed var(--color-border); padding-bottom: 4px;">
                    <div><span style="color: var(--color-text-secondary); font-weight: var(--font-weight-bold);">${item.quantity}x</span> ${item.name}</div>
                    <div style="font-weight: var(--font-weight-bold);">${Utils.currency(item.price * item.quantity)}</div>
                </div>
            `).join('');

            // Price Details
            document.getElementById('detail-subtotal').textContent = Utils.currency(order.subtotal);
            document.getElementById('detail-total').textContent = Utils.currency(order.subtotal - order.discount);

            // Action Buttons based on status
            const actionsWrapper = document.getElementById('detail-action-buttons');
            actionsWrapper.innerHTML = '';

            if (order.status === 'placed') {
                actionsWrapper.innerHTML = `
                    <button class="btn btn-danger order-cancel-action" style="padding: var(--space-2) var(--space-4); font-size: var(--text-xs);">Reject Order</button>
                    <button class="btn btn-primary order-status-action" data-next-status="confirmed" style="padding: var(--space-2) var(--space-4); font-size: var(--text-xs); margin-left: auto;">Accept & Confirm</button>
                `;
            } else if (order.status === 'confirmed') {
                actionsWrapper.innerHTML = `
                    <button class="btn btn-primary order-status-action" data-next-status="preparing" style="padding: var(--space-2) var(--space-4); font-size: var(--text-xs); margin-left: auto;">Start Preparing</button>
                `;
            } else if (order.status === 'preparing') {
                actionsWrapper.innerHTML = `
                    <button class="btn btn-primary order-status-action" data-next-status="ready" style="padding: var(--space-2) var(--space-4); font-size: var(--text-xs); margin-left: auto;">Mark Food Ready</button>
                `;
            }

            // Event bindings for modal buttons
            actionsWrapper.querySelectorAll('.order-status-action').forEach(btn => {
                btn.onclick = async () => {
                    const next = btn.dataset.nextStatus;
                    try {
                        await api.updateOrderStatus(orderId, next);
                        Toast.success('Success', `Order status updated to: ${next}`);
                        toggleModal('order-modal', false);
                        // Refresh Orders list matching current filter
                        const activeFilter = document.querySelector('#orders-status-filters .filter-chip.active').dataset.status;
                        await loadOrdersList(activeFilter);
                    } catch (err) {
                        Toast.error('Status Update Failed', err.message);
                    }
                };
            });

            const cancelBtn = actionsWrapper.querySelector('.order-cancel-action');
            if (cancelBtn) {
                cancelBtn.onclick = async () => {
                    const reason = prompt('Please enter rejection reason:');
                    if (reason !== null) {
                        try {
                            await api.cancelOrder(orderId, reason || 'Rejected by kitchen');
                            Toast.info('Order Rejected');
                            toggleModal('order-modal', false);
                            await loadOrdersList('new');
                        } catch (err) {
                            Toast.error('Rejection Failed', err.message);
                        }
                    }
                };
            }

            toggleModal('order-modal', true);

        } catch (err) {
            Toast.error('Error', 'Failed to retrieve order details');
        }
    }

    // ── Menu Items list ──
    async function loadMenuItems(categoryId) {
        const grid = document.getElementById('menu-items-grid');
        if (!grid) return;

        try {
            const params = { restaurant_id: myRestaurant.id };
            if (categoryId !== 'all') {
                params.category_id = categoryId;
            }

            const res = await api.getMenu(myRestaurant.id, params);
            const items = res.data || [];

            if (items.length === 0) {
                grid.innerHTML = `<div style="grid-column: 1/-1; text-align: center; color: var(--color-text-tertiary); padding: var(--space-6) 0;">No menu items listed in this category.</div>`;
                return;
            }

            grid.innerHTML = items.map(item => {
                const coverImage = item.image || 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=350&q=80';
                const isVeg = parseInt(item.is_veg) === 1;
                const isAvail = parseInt(item.is_available) === 1;

                return `
                    <div class="menu-item-card" data-item-id="${item.id}">
                        <div class="menu-item-cover" style="min-height: 140px; position: relative; overflow: hidden;">
                            <img src="${coverImage}" alt="${item.name}" style="width: 100%; height: 100%; object-fit: cover; position: absolute; top: 0; left: 0;" onerror="this.src='https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=350&q=80';">
                            <span style="position: absolute; top: 12px; left: 12px; background: rgba(13, 17, 23, 0.7); backdrop-filter: blur(4px); font-size: 9px; padding: 2px 6px; border-radius: var(--radius-sm); border: 1px solid rgba(255, 255, 255, 0.1); color: ${isVeg ? 'var(--color-success)' : 'var(--color-danger)'}; font-weight: var(--font-weight-bold);">
                                <i class="fa-solid fa-circle" style="margin-right: 4px;"></i>${isVeg ? 'VEG' : 'NON-VEG'}
                            </span>
                        </div>
                        <div class="menu-item-info">
                            <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 4px;">
                                <h4 style="font-family: var(--font-display); font-size: var(--text-sm); font-weight: var(--font-weight-bold);">${item.name}</h4>
                                ${item.is_bestseller == 1 ? '<span class="badge badge-warning" style="font-size: 8px; padding: 1px 4px;">BESTSELLER</span>' : ''}
                            </div>
                            <p style="font-size: var(--text-xs); color: var(--color-text-secondary); margin-bottom: var(--space-3); line-height: 1.4; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; height: 34px;">${item.description || 'No description provided.'}</p>
                            
                            <div style="display: flex; justify-content: space-between; align-items: center; margin-top: auto; border-top: 1px solid var(--color-border); padding-top: var(--space-3);">
                                <strong style="font-size: var(--text-sm); color: var(--color-text-primary);">${Utils.currency(item.price)}</strong>
                                <div style="display: flex; align-items: center; gap: var(--space-3);">
                                    <!-- Availability toggle -->
                                    <label style="display: flex; align-items: center; gap: 4px; cursor: pointer;" title="Toggle Availability">
                                        <input type="checkbox" class="menu-item-toggle" data-id="${item.id}" ${isAvail ? 'checked' : ''} style="accent-color: var(--color-primary); width: 14px; height: 14px;">
                                        <span style="font-size: 10px; color: var(--color-text-tertiary);">${isAvail ? 'Avail' : 'Out'}</span>
                                    </label>
                                    
                                    <button class="btn-edit" data-id="${item.id}" data-name="${item.name}" data-desc="${item.description}" data-price="${item.price}" data-category-id="${item.category_id}" data-veg="${item.is_veg}" data-bestseller="${item.is_bestseller}" data-image="${item.image}" style="background: none; border: none; color: var(--color-text-secondary); cursor: pointer;"><i class="fa-solid fa-pen"></i></button>
                                    <button class="btn-del" data-id="${item.id}" style="background: none; border: none; color: var(--color-danger); cursor: pointer;"><i class="fa-solid fa-trash-can"></i></button>
                                </div>
                            </div>
                        </div>
                    </div>
                `;
            }).join('');

            // Bind menu actions
            bindMenuActionListeners();

        } catch (e) {
            console.error(e);
        }
    }

    function bindMenuActionListeners() {
        // Toggle Availability
        document.querySelectorAll('#menu-items-grid .menu-item-toggle').forEach(chk => {
            chk.onchange = async () => {
                const id = chk.dataset.id;
                const active = chk.checked ? 1 : 0;
                try {
                    await api.toggleMenuItemAvailability(id, active);
                    chk.nextElementSibling.textContent = active ? 'Avail' : 'Out';
                    Toast.success('Menu Updated', `Item availability updated`);
                } catch (err) {
                    chk.checked = !chk.checked;
                    Toast.error('Toggle Failed');
                }
            };
        });

        // Edit Item Modal trigger
        document.querySelectorAll('#menu-items-grid .btn-edit').forEach(btn => {
            btn.onclick = () => {
                document.getElementById('menu-item-id').value = btn.dataset.id;
                document.getElementById('menu-name').value = btn.dataset.name;
                document.getElementById('menu-desc').value = btn.dataset.desc || '';
                document.getElementById('menu-price').value = btn.dataset.price;
                document.getElementById('menu-category').value = btn.dataset.categoryId;
                
                document.querySelector(`input[name="is_veg"][value="${btn.dataset.veg}"]`).checked = true;
                document.getElementById('menu-bestseller').checked = parseInt(btn.dataset.bestseller) === 1;
                
                document.getElementById('menu-image').value = btn.dataset.image || '';

                document.getElementById('menu-modal-title').textContent = 'Edit Menu Item';
                toggleModal('menu-modal', true);
            };
        });

        // Delete menu item
        document.querySelectorAll('#menu-items-grid .btn-del').forEach(btn => {
            btn.onclick = async () => {
                if (Utils.confirm('Are you sure you want to delete this menu item permanently?')) {
                    const id = btn.dataset.id;
                    try {
                        await api.deleteMenuItem(id);
                        Toast.success('Item Deleted', 'Menu item has been removed');
                        const activeCat = document.querySelector('#menu-category-tabs .filter-chip.active').dataset.category;
                        await loadMenuItems(activeCat);
                    } catch (err) {
                        Toast.error('Delete Failed', err.message);
                    }
                }
            };
        });
    }

    async function handleSaveMenuItem(e) {
        e.preventDefault();
        const id = document.getElementById('menu-item-id').value;

        const payload = {
            name: document.getElementById('menu-name').value.trim(),
            description: document.getElementById('menu-desc').value.trim(),
            price: document.getElementById('menu-price').value,
            category_id: document.getElementById('menu-category').value,
            is_veg: document.querySelector('input[name="is_veg"]:checked').value,
            is_bestseller: document.getElementById('menu-bestseller').checked ? 1 : 0,
            is_available: document.getElementById('menu-available').checked ? 1 : 0,
            image: document.getElementById('menu-image').value.trim()
        };

        try {
            if (id) {
                payload.id = id;
                await api.updateMenuItem(payload);
                Toast.success('Success', 'Menu item updated successfully');
            } else {
                await api.createMenuItem(payload);
                Toast.success('Success', 'Menu item created successfully');
            }
            toggleModal('menu-modal', false);
            const activeCat = document.querySelector('#menu-category-tabs .filter-chip.active').dataset.category;
            await loadMenuItems(activeCat);
        } catch (err) {
            Toast.error('Save Failed', err.message);
        }
    }

    // ── Reviews List Render ──
    function renderReviewsList(reviews) {
        const container = document.getElementById('reviews-list-container');
        if (!container) return;

        if (reviews.length === 0) {
            container.innerHTML = `<div class="card" style="padding: var(--space-6); text-align: center; color: var(--color-text-secondary);">No customer reviews received yet.</div>`;
            return;
        }

        container.innerHTML = reviews.map(r => {
            const customerName = r.customer_name || 'Customer';
            const customerAvatar = r.customer_avatar || '';
            const rating = parseInt(r.food_rating);
            
            // Stars html
            let starsHtml = '';
            for (let i = 0; i < 5; i++) {
                if (i < rating) starsHtml += '<i class="fa-solid fa-star" style="color: var(--color-warning);"></i>';
                else starsHtml += '<i class="fa-regular fa-star empty" style="color: var(--color-text-tertiary);"></i>';
            }

            return `
                <div class="review-comment-card" data-review-id="${r.id}">
                    <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: var(--space-2);">
                        <div style="display: flex; align-items: center; gap: var(--space-3);">
                            <div style="background: var(--color-primary-gradient); color: white; width: 36px; height: 36px; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-weight: var(--font-weight-bold); font-size: var(--text-xs);">
                                ${customerName[0]}
                            </div>
                            <div>
                                <h4 style="font-size: var(--text-xs); font-weight: var(--font-weight-bold);">${customerName}</h4>
                                <div class="stars">${starsHtml}</div>
                            </div>
                        </div>
                        <span style="font-size: 10px; color: var(--color-text-tertiary);">${Utils.formatDate(r.created_at)}</span>
                    </div>

                    <p style="font-size: var(--text-xs); color: var(--color-text-primary); margin-top: var(--space-2);">${r.comment || '<em style="color: var(--color-text-tertiary);">No written comments</em>'}</p>

                    <!-- Reply logic -->
                    <div id="reply-container-${r.id}">
                        ${r.reply ? `
                            <div class="review-reply-box">
                                <span style="font-weight: var(--font-weight-bold); color: var(--color-primary);">My Response:</span>
                                <p style="margin-top: 2px;">${r.reply}</p>
                            </div>
                        ` : `
                            <button class="btn btn-secondary reply-trigger-btn" data-review-id="${r.id}" style="padding: var(--space-1) var(--space-3); font-size: var(--text-xs); border-radius: var(--radius-sm); margin-top: var(--space-3);"><i class="fa-regular fa-comment-dots" style="margin-right: 4px;"></i> Reply</button>
                        `}
                    </div>
                </div>
            `;
        }).join('');

        // Bind reply comment buttons
        container.querySelectorAll('.reply-trigger-btn').forEach(btn => {
            btn.onclick = () => {
                const id = btn.dataset.reviewId;
                const parent = document.getElementById(`reply-container-${id}`);
                parent.innerHTML = `
                    <div style="margin-top: var(--space-3); display: flex; flex-direction: column; gap: var(--space-2);">
                        <textarea class="form-control" rows="2" placeholder="Write your response to the customer..." style="font-size: var(--text-xs);" id="reply-text-${id}"></textarea>
                        <div style="display: flex; gap: 8px; justify-content: flex-end;">
                            <button class="btn btn-secondary cancel-reply" data-review-id="${id}" style="padding: var(--space-1) var(--space-3); font-size: var(--text-xs);">Cancel</button>
                            <button class="btn btn-primary submit-reply" data-review-id="${id}" style="padding: var(--space-1) var(--space-3); font-size: var(--text-xs);">Send Reply</button>
                        </div>
                    </div>
                `;

                // Cancel reply
                parent.querySelector('.cancel-reply').onclick = () => {
                    // Reset to reply button
                    parent.innerHTML = `<button class="btn btn-secondary reply-trigger-btn" data-review-id="${id}" style="padding: var(--space-1) var(--space-3); font-size: var(--text-xs); border-radius: var(--radius-sm); margin-top: var(--space-3);"><i class="fa-regular fa-comment-dots" style="margin-right: 4px;"></i> Reply</button>`;
                    renderReviewsList(reviews); // rebinding
                };

                // Send reply
                parent.querySelector('.submit-reply').onclick = async () => {
                    const replyText = document.getElementById(`reply-text-${id}`).value.trim();
                    if (!replyText) {
                        Toast.warning('Reply cannot be empty');
                        return;
                    }
                    try {
                        await api.replyReview(id, replyText);
                        Toast.success('Success', 'Response submitted');
                        // Refresh route to reload review state
                        await handleReviewsRoute();
                    } catch (err) {
                        Toast.error('Submit Failed', err.message);
                    }
                };
            };
        });
    }

    // ── Save profile settings ──
    async function handleSaveStoreInfo(e) {
        e.preventDefault();
        const payload = {
            id: myRestaurant.id,
            action: 'update',
            name: document.getElementById('rest-name').value.trim(),
            cuisine: document.getElementById('rest-cuisine').value.trim(),
            description: document.getElementById('rest-description').value.trim(),
            address: document.getElementById('rest-address').value.trim(),
            min_order: document.getElementById('rest-min-order').value,
            delivery_fee: document.getElementById('rest-delivery-fee').value,
            delivery_time: document.getElementById('rest-delivery-time').value
        };

        try {
            await api.post('restaurants.php', payload);
            Toast.success('Settings Saved', 'Restaurant profile details saved');
            await loadRestaurantInfo();
        } catch (err) {
            Toast.error('Save Failed', err.message);
        }
    }

    async function handleSaveMediaInfo(e) {
        e.preventDefault();
        const payload = {
            id: myRestaurant.id,
            action: 'update',
            logo: document.getElementById('rest-logo-url').value.trim(),
            cover_image: document.getElementById('rest-cover-url').value.trim()
        };

        try {
            await api.post('restaurants.php', payload);
            Toast.success('Branding Saved', 'Logo and Banner images updated');
            await loadRestaurantInfo();
        } catch (err) {
            Toast.error('Save Failed', err.message);
        }
    }

    // ── Helper Badge status classes ──
    function getStatusBadgeType(status) {
        const map = {
            placed: 'danger', // Needs action immediately
            confirmed: 'info',
            preparing: 'warning',
            ready: 'primary',
            delivered: 'success',
            cancelled: 'secondary'
        };
        return map[status] || 'secondary';
    }

    function cleanupPoller() {
        if (activeOrdersPoller) {
            clearInterval(activeOrdersPoller);
            activeOrdersPoller = null;
        }
    }
});
