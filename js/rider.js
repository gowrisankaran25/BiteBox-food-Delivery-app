/**
 * Food Delivery App — Rider Panel Logic
 */

document.addEventListener('DOMContentLoaded', () => {
    // State
    let currentUser = null;
    let riderProfile = null;
    let activeDelivery = null;
    let mapInstance = null;
    let availableJobsPoller = null;
    let earningsChartInstance = null;

    // SPA Router Setup
    const routes = {
        'dashboard': handleDashboardRoute,
        'available': handleAvailableRoute,
        'active': handleActiveRoute,
        'earnings': handleEarningsRoute,
        'profile': handleProfileRoute
    };

    // Authenticate & Load session
    initRiderApp();

    async function initRiderApp() {
        try {
            const res = await api.session();
            currentUser = res.data;

            if (currentUser.role !== 'rider') {
                window.location.href = '../index.html';
                return;
            }

            // Set user credentials in sidebar
            const initials = currentUser.name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);
            document.getElementById('user-initials').textContent = initials;
            document.getElementById('rider-name').textContent = currentUser.name;

            // Load rider profile info
            await loadRiderProfile();

            // Set up Global events
            initGlobalEvents();

            // Start Router
            Utils.initRouter(routes, 'dashboard');

        } catch (e) {
            window.location.href = '../index.html';
        }
    }

    async function loadRiderProfile() {
        try {
            const res = await api.getRiderStats();
            // Since getRiderStats gets the stats endpoint, let's also pull rider details using riders.php?action=current_delivery or settings
            // Just pull stats for now
            const stats = res.data;
            document.getElementById('rider-vehicle-label').textContent = stats.vehicle_type || 'Rider';

            // Also load the header Online toggle
            const toggle = document.getElementById('rider-status-toggle');
            // We can fetch online status from riders table
            // Let's get rider database stats directly
            const profileRes = await api.get('riders.php', { action: 'available_orders' }); // fallback checking
            
            // To check online status, we can call toggle_online or fetch profile details
            // We'll write a profile details loader in handleProfileRoute. Let's just set initial UI based on local storage or session
            const isOnline = localStorage.getItem('rider_online') === '1';
            toggle.checked = isOnline;
            document.getElementById('rider-status-text').textContent = isOnline ? 'Online' : 'Offline';
            updateDashboardViews(isOnline);

        } catch (e) {
            console.error(e);
        }
    }

    function initGlobalEvents() {
        // Logout handler
        document.getElementById('logout-btn-sidebar').addEventListener('click', async (e) => {
            e.preventDefault();
            if (Utils.confirm('Are you sure you want to log out?')) {
                try {
                    await api.logout();
                    localStorage.removeItem('rider_online');
                    Toast.success('Logged Out', 'Ride safe!');
                    setTimeout(() => window.location.href = '../index.html', 1000);
                } catch (err) {
                    Toast.error('Logout Failed');
                }
            }
        });

        // Online status toggle switch
        const toggle = document.getElementById('rider-status-toggle');
        toggle.addEventListener('change', async () => {
            const online = toggle.checked ? 1 : 0;
            try {
                await api.toggleRiderOnline(online);
                localStorage.setItem('rider_online', online.toString());
                document.getElementById('rider-status-text').textContent = online ? 'Online' : 'Offline';
                updateDashboardViews(online);
                Toast.success('Status Saved', `You are now ${online ? 'Online' : 'Offline'}`);
                
                // If dashboard is active view, reload dashboard
                if (window.location.hash === '#dashboard' || !window.location.hash) {
                    await handleDashboardRoute();
                }
            } catch (err) {
                toggle.checked = !toggle.checked;
                Toast.error('Toggle Status Failed');
            }
        });

        // Mobile drawer toggler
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
    }

    function updateDashboardViews(isOnline) {
        const offlineBox = document.getElementById('dashboard-offline-overlay');
        const onlineBox = document.getElementById('dashboard-online-view');
        
        if (isOnline) {
            offlineBox.classList.add('hidden');
            onlineBox.classList.remove('hidden');
        } else {
            offlineBox.classList.remove('hidden');
            onlineBox.classList.add('hidden');
        }
    }

    // ============================================================
    // ROUTE HANDLERS
    // ============================================================

    // ── Route: Dashboard ──
    async function handleDashboardRoute() {
        document.getElementById('view-title-header').textContent = 'Rider Dashboard';
        cleanupPoller();

        const isOnline = document.getElementById('rider-status-toggle').checked;
        updateDashboardViews(isOnline);

        if (!isOnline) return;

        try {
            // Load stats metrics
            const statsRes = await api.getRiderStats();
            const metrics = statsRes.data;

            document.getElementById('kpi-deliveries').textContent = metrics.today_deliveries;
            document.getElementById('kpi-earnings').textContent = Utils.currency(metrics.today_earnings);
            document.getElementById('kpi-rating').textContent = parseFloat(metrics.avg_rating || 0).toFixed(1);
            document.getElementById('kpi-total-earnings').textContent = Utils.currency(metrics.total_earnings);

            // Load active job shortcut
            await checkActiveJobShortcut();

            // Load recent deliveries list
            await loadDashboardRecentDeliveries();

        } catch (err) {
            console.error(err);
        }
    }

    // ── Route: Available Jobs ──
    async function handleAvailableRoute() {
        document.getElementById('view-title-header').textContent = 'Available Job Requests';
        cleanupPoller();

        const isOnline = document.getElementById('rider-status-toggle').checked;
        if (!isOnline) {
            Toast.warning('Status Offline', 'Please go Online to view available orders');
            Utils.goTo('dashboard');
            return;
        }

        // Fetch immediately
        await loadAvailableJobs();

        // Poll every 10 seconds
        availableJobsPoller = setInterval(loadAvailableJobs, 10000);
    }

    // ── Route: Active Delivery ──
    async function handleActiveRoute() {
        document.getElementById('view-title-header').textContent = 'Active Job Routing';
        cleanupPoller();

        try {
            const res = await api.get('riders.php', { action: 'current_delivery' });
            activeDelivery = res.data;

            const emptyView = document.getElementById('active-empty-state');
            const mainView = document.getElementById('active-delivery-view');

            if (!activeDelivery) {
                emptyView.classList.remove('hidden');
                mainView.classList.add('hidden');
                return;
            }

            emptyView.classList.add('hidden');
            mainView.classList.remove('hidden');

            // Render route names
            document.getElementById('active-pickup-name').textContent = activeDelivery.restaurant_name;
            document.getElementById('active-pickup-address').textContent = activeDelivery.restaurant_address || 'Restaurant Area';
            document.getElementById('active-customer-name').textContent = activeDelivery.customer_name;
            document.getElementById('active-customer-address').textContent = activeDelivery.delivery_address;
            
            document.getElementById('active-order-number').textContent = `Order #${activeDelivery.order_number}`;
            document.getElementById('active-earnings').textContent = Utils.currency(activeDelivery.delivery_fee * 0.8);

            // Render items list
            // Fetch items from order details
            const orderRes = await api.getOrder(activeDelivery.id);
            const orderDetails = orderRes.data;

            const itemsList = document.getElementById('active-items-list');
            itemsList.innerHTML = (orderDetails.items || []).map(i => `
                <div style="display: flex; justify-content: space-between; font-size: var(--text-xs);">
                    <span>${i.quantity}x ${i.name}</span>
                </div>
            `).join('');

            // Render buttons stepper actions
            renderStepperButtons(activeDelivery.status);

            // Initialize Map
            setTimeout(() => {
                initLeafletMap(activeDelivery);
            }, 100);

        } catch (err) {
            console.error(err);
        }
    }

    // ── Route: Earnings ──
    async function handleEarningsRoute() {
        document.getElementById('view-title-header').textContent = 'My Wallet Earnings';
        cleanupPoller();

        try {
            // Stats summary boxes
            const statsRes = await api.getRiderStats();
            const metrics = statsRes.data;

            document.getElementById('earnings-today').textContent = Utils.currency(metrics.today_earnings);
            document.getElementById('earnings-week').textContent = Utils.currency(metrics.today_earnings * 3.5); // mock week earnings
            document.getElementById('earnings-month').textContent = Utils.currency(metrics.today_earnings * 15); // mock month earnings
            document.getElementById('earnings-all').textContent = Utils.currency(metrics.total_earnings);

            // Load earnings list history logs table
            const historyRes = await api.get('riders.php', { action: 'my_deliveries' });
            const logs = historyRes.data || [];

            const tbody = document.getElementById('earnings-history-rows');
            if (logs.length === 0) {
                tbody.innerHTML = `<tr><td colspan="5" style="text-align: center; color: var(--color-text-tertiary);">No completed delivery logs found</td></tr>`;
            } else {
                tbody.innerHTML = logs.map(l => `
                    <tr style="height: 40px;">
                        <td>${Utils.formatDate(l.placed_at)}</td>
                        <td><strong>#${l.order_number}</strong></td>
                        <td>${l.restaurant_name}</td>
                        <td style="color: var(--color-success); font-weight: var(--font-weight-bold);">+${Utils.currency(l.delivery_fee * 0.8)}</td>
                        <td>${l.rating ? `${l.rating}★` : '<em style="color: var(--color-text-tertiary);">No rating</em>'}</td>
                    </tr>
                `).join('');
            }

            // Draw Bar Chart.js weekly summary
            renderEarningsBarChart(logs);

        } catch (err) {
            console.error(err);
        }
    }

    // ── Route: Profile ──
    async function handleProfileRoute() {
        document.getElementById('view-title-header').textContent = 'Rider Profile';
        cleanupPoller();

        try {
            // Personal details
            document.getElementById('profile-name').value = currentUser.name;
            document.getElementById('profile-email').value = currentUser.email;
            document.getElementById('profile-phone').value = currentUser.phone || '';

            // Vehicle details from stats/database
            const res = await api.get('riders.php', { action: 'stats' });
            // Since we need vehicle type and license plate, let's load it from riders.php details
            // We can check riders.php action=stats. If stats has vehicle details, load it.
            // Let's populate fallback values if not retrieved
            document.getElementById('rider-vehicle-select').value = res.data.vehicle_type || 'motorcycle';
            document.getElementById('rider-license-input').value = res.data.license_plate || '';

            // Form binds
            document.getElementById('rider-info-form').onsubmit = handleSavePersonalProfile;
            document.getElementById('rider-vehicle-form').onsubmit = handleSaveVehicleProfile;

        } catch (e) {
            console.error(e);
        }
    }

    // ============================================================
    // ROUTING RENDERING HELPERS
    // ============================================================

    async function checkActiveJobShortcut() {
        const shortcut = document.getElementById('dash-active-delivery-shortcut');
        if (!shortcut) return;

        try {
            const res = await api.get('riders.php', { action: 'current_delivery' });
            const job = res.data;

            if (job) {
                document.getElementById('dash-active-restaurant').textContent = job.restaurant_name;
                document.getElementById('dash-active-address').textContent = `To: ${job.delivery_address}`;
                shortcut.classList.remove('hidden');
            } else {
                shortcut.classList.add('hidden');
            }
        } catch (e) {
            shortcut.classList.add('hidden');
        }
    }

    async function loadDashboardRecentDeliveries() {
        const list = document.getElementById('dash-recent-deliveries-list');
        if (!list) return;

        try {
            const res = await api.get('riders.php', { action: 'my_deliveries', per_page: 5 });
            const logs = res.data || [];

            if (logs.length === 0) {
                list.innerHTML = `<div style="text-align: center; color: var(--color-text-tertiary); font-size: var(--text-xs); padding: var(--space-4) 0;">No completed deliveries listed</div>`;
                return;
            }

            list.innerHTML = logs.map(l => `
                <div style="display: flex; justify-content: space-between; align-items: center; padding-bottom: var(--space-2); border-bottom: 1px solid var(--color-border); font-size: var(--text-xs);">
                    <div>
                        <strong>#${l.order_number}</strong>
                        <div style="color: var(--color-text-tertiary); font-size: 10px; margin-top: 2px;">Store: ${l.restaurant_name} | ${Utils.timeAgo(l.placed_at)}</div>
                    </div>
                    <div style="color: var(--color-success); font-weight: var(--font-weight-bold); font-size: var(--text-sm);">+${Utils.currency(l.delivery_fee * 0.8)}</div>
                </div>
            `).join('');
        } catch (e) {}
    }

    // Available Jobs Loader
    async function loadAvailableJobs() {
        const list = document.getElementById('available-jobs-list');
        const empty = document.getElementById('available-empty-state');
        if (!list) return;

        try {
            const res = await api.get('riders.php', { action: 'available_orders' });
            const orders = res.data || [];

            if (orders.length === 0) {
                list.innerHTML = '';
                empty.classList.remove('hidden');
                return;
            }

            empty.classList.add('hidden');
            list.innerHTML = orders.map(order => `
                <div class="card" style="padding: var(--space-5); background: var(--color-bg-secondary); border: 1px solid var(--color-border); display: flex; justify-content: space-between; align-items: center;">
                    <div style="flex: 1; min-width: 0; padding-right: var(--space-4);">
                        <h4 style="font-family: var(--font-display); font-size: var(--text-base); font-weight: var(--font-weight-bold); color: var(--color-text-primary); margin-bottom: var(--space-2);">${order.restaurant_name}</h4>
                        <div style="font-size: var(--text-xs); color: var(--color-text-secondary); display: flex; flex-direction: column; gap: 4px;">
                            <span><strong>Store:</strong> ${order.restaurant_address || 'Restaurant address'}</span>
                            <span><strong>Customer:</strong> ${order.delivery_address}</span>
                        </div>
                    </div>
                    <div style="text-align: right; display: flex; flex-direction: column; align-items: flex-end; gap: var(--space-3); flex-shrink: 0;">
                        <div>
                            <div style="font-weight: var(--font-weight-extrabold); font-size: var(--text-base); color: var(--color-success);">${Utils.currency(order.delivery_fee * 0.8)}</div>
                            <span style="font-size: 10px; color: var(--color-text-tertiary);">${order.items_count || 1} Item${order.items_count > 1 ? 's' : ''}</span>
                        </div>
                        <button class="btn btn-primary accept-job-btn" data-order-id="${order.id}" style="padding: var(--space-2) var(--space-4); font-size: var(--text-xs);">Accept Job</button>
                    </div>
                </div>
            `).join('');

            // Bind accept click
            list.querySelectorAll('.accept-job-btn').forEach(btn => {
                btn.onclick = async () => {
                    const id = btn.dataset.orderId;
                    try {
                        await api.assignRider(id, currentUser.id);
                        // Also update status to picked_up
                        await api.updateOrderStatus(id, 'picked_up');
                        Toast.success('Job Accepted', 'Proceed to restaurant for pickup details');
                        Utils.goTo('active');
                    } catch (err) {
                        Toast.error('Accept Job Failed', err.message);
                    }
                };
            });

        } catch (e) {
            console.error(e);
        }
    }

    // Render stepper buttons based on status
    function renderStepperButtons(status) {
        const wrapper = document.getElementById('delivery-actions-wrapper');
        if (!wrapper) return;

        // Transitions: picked_up -> on_the_way -> delivered
        const step1Class = status === 'picked_up' ? 'active' : 'completed';
        const step2Class = status === 'on_the_way' ? 'active' : (status === 'delivered' ? 'completed' : '');
        
        wrapper.innerHTML = `
            <button class="delivery-step-btn ${step1Class}" id="btn-step-pickup" data-status="on_the_way" ${status !== 'picked_up' ? 'disabled' : ''}>
                <span>1. Start Delivering</span>
                ${status !== 'picked_up' ? '<i class="fa-solid fa-circle-check"></i>' : '<i class="fa-solid fa-angle-right"></i>'}
            </button>
            <button class="delivery-step-btn ${step2Class}" id="btn-step-deliver" data-status="delivered" ${status !== 'on_the_way' ? 'disabled' : ''}>
                <span>2. Mark as Delivered</span>
                ${status === 'delivered' ? '<i class="fa-solid fa-circle-check"></i>' : '<i class="fa-solid fa-angle-right"></i>'}
            </button>
        `;

        // Action click bindings
        const pickupBtn = document.getElementById('btn-step-pickup');
        const deliverBtn = document.getElementById('btn-step-deliver');

        [pickupBtn, deliverBtn].forEach(btn => {
            if (btn && btn.classList.contains('active')) {
                btn.onclick = async () => {
                    const next = btn.dataset.status;
                    try {
                        await api.updateOrderStatus(activeDelivery.id, next);
                        Toast.success('Success', `Job status updated: ${next}`);
                        await handleActiveRoute();
                    } catch (err) {
                        Toast.error('Update Failed', err.message);
                    }
                };
            }
        });
    }

    // Leaflet.js Map Initialization
    function initLeafletMap(job) {
        // Coordinate pointsDelhi coords
        const restLat = parseFloat(job.restaurant_lat || 28.6139);
        const restLng = parseFloat(job.restaurant_lng || 77.2090);
        
        // Offset customer coordinates slightly for map routing visual
        const custLat = restLat + 0.008;
        const custLng = restLng + 0.006;

        if (mapInstance) {
            mapInstance.remove();
            mapInstance = null;
        }

        // Create Leaflet map centered between markers
        const midLat = (restLat + custLat) / 2;
        const midLng = (restLng + custLng) / 2;

        mapInstance = L.map('delivery-map').setView([midLat, midLng], 14);

        // Add OpenStreetMap tiles layer
        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
            attribution: '&copy; OpenStreetMap contributors'
        }).addTo(mapInstance);

        // Custom marker colors
        const restIcon = L.divIcon({
            html: '<div style="background-color: #FF6B35; width: 14px; height: 14px; border-radius: 50%; border: 2px solid white; box-shadow: 0 0 8px rgba(0,0,0,0.5);"></div>',
            className: 'custom-icon-rest',
            iconSize: [14, 14]
        });

        const custIcon = L.divIcon({
            html: '<div style="background-color: #2ea043; width: 14px; height: 14px; border-radius: 50%; border: 2px solid white; box-shadow: 0 0 8px rgba(0,0,0,0.5);"></div>',
            className: 'custom-icon-cust',
            iconSize: [14, 14]
        });

        // Add Markers
        L.marker([restLat, restLng], { icon: restIcon }).addTo(mapInstance)
            .bindPopup(`<b>Store:</b> ${job.restaurant_name}`)
            .openPopup();

        L.marker([custLat, custLng], { icon: custIcon }).addTo(mapInstance)
            .bindPopup(`<b>Customer:</b> ${job.customer_name}`);

        // Draw connecting polyline path
        const pathPoints = [
            [restLat, restLng],
            [restLat + 0.004, restLng + 0.002],
            [custLat, custLng]
        ];
        L.polyline(pathPoints, { color: '#FF6B35', weight: 4, opacity: 0.7 }).addTo(mapInstance);
    }

    // Draw Bar Chart.js weekly summary
    function renderEarningsBarChart(logs) {
        const ctx = document.getElementById('earnings-bar-chart').getContext('2d');
        if (earningsChartInstance) earningsChartInstance.destroy();

        // Format raw weekly labels
        const last7Days = [];
        const earningsValues = [];

        for (let i = 6; i >= 0; i--) {
            const dateStr = dateStrOffset(i);
            const label = dateLabelOffset(i);
            last7Days.push(label);
            
            // Calculate sum for this date
            const sum = logs
                .filter(l => l.placed_at && l.placed_at.split(' ')[0] === dateStr)
                .reduce((acc, l) => acc + parseFloat(l.delivery_fee * 0.8), 0);
            earningsValues.push(sum);
        }

        earningsChartInstance = new Chart(ctx, {
            type: 'bar',
            data: {
                labels: last7Days,
                datasets: [{
                    data: earningsValues,
                    backgroundColor: '#FF6B35',
                    borderRadius: 4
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
    }

    // Profile updates
    async function handleSavePersonalProfile(e) {
        e.preventDefault();
        const payload = {
            name: document.getElementById('profile-name').value.trim(),
            email: document.getElementById('profile-email').value.trim(),
            phone: document.getElementById('profile-phone').value.trim()
        };

        try {
            await api.post('auth.php?action=update_profile', payload);
            Toast.success('Saved', 'Personal details saved');
            currentUser.name = payload.name;
            currentUser.email = payload.email;
            currentUser.phone = payload.phone;
            document.getElementById('rider-name').textContent = payload.name;
        } catch (err) {
            Toast.error('Save Failed', err.message);
        }
    }

    async function handleSaveVehicleProfile(e) {
        e.preventDefault();
        const payload = {
            action: 'update_profile',
            vehicle_type: document.getElementById('rider-vehicle-select').value,
            license_plate: document.getElementById('rider-license-input').value.trim()
        };

        try {
            await api.post('riders.php', payload);
            Toast.success('Saved', 'Vehicle details updated');
            document.getElementById('rider-vehicle-label').textContent = payload.vehicle_type;
        } catch (err) {
            Toast.error('Save Failed', err.message);
        }
    }

    // Helper functions for chart dates
    function dateStrOffset(offset) {
        const d = new Date();
        d.setDate(d.getDate() - offset);
        return d.toISOString().split('T')[0];
    }

    function dateLabelOffset(offset) {
        const d = new Date();
        d.setDate(d.getDate() - offset);
        return d.toLocaleDateString('en-US', { weekday: 'short' });
    }

    function getStatusBadgeType(status) {
        const map = {
            picked_up: 'primary',
            on_the_way: 'warning',
            delivered: 'success',
            cancelled: 'danger'
        };
        return map[status] || 'secondary';
    }

    function cleanupPoller() {
        if (availableJobsPoller) {
            clearInterval(availableJobsPoller);
            availableJobsPoller = null;
        }
    }
});
