/**
 * BiteBox — Customer Panel Logic
 */

document.addEventListener('DOMContentLoaded', () => {
    // Current state variables
    let currentUser = null;
    let currentCart = [];
    let currentRestaurant = null;
    let activeRoutes = {};
    let trackingInterval = null;
    let activeOrderTab = 'active'; // 'active' or 'past'
    let selectedAddressId = '';
    let appliedCoupon = null;

    // Map Tracking variables
    let trackingMap = null;
    let restaurantMarker = null;
    let customerMarker = null;
    let riderMarker = null;

    // Initialize SPA Router
    const routes = {
        'home': handleHomeRoute,
        'search': handleSearchRoute,
        'restaurant': handleRestaurantRoute,
        'cart': handleCartRoute,
        'tracking': handleTrackingRoute,
        'orders': handleOrdersRoute,
        'profile': handleProfileRoute,
        'favorites': handleFavoritesRoute
    };

    // Authenticate & Load session
    initCustomerApp();

    async function initCustomerApp() {
        try {
            const res = await api.session();
            currentUser = res.data;
            if (currentUser.role !== 'customer') {
                window.location.href = '../index.html';
                return;
            }

            // Set user initials avatar
            const initials = currentUser.name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);
            document.getElementById('user-avatar-initials').textContent = initials;
            document.getElementById('username-display').textContent = currentUser.name;

            // Load Cart badge count initially
            await updateCartBadge();

            // Set up Global notifications and events
            initGlobalEvents();
            initNotificationsPoller();

            // Initialize Router
            Utils.initRouter(routes, 'home');

        } catch (e) {
            // Not logged in
            window.location.href = '../index.html';
        }
    }

    function initGlobalEvents() {
        // Logout handler (dropdown)
        const logoutBtn = document.getElementById('logout-btn');
        if (logoutBtn) {
            logoutBtn.addEventListener('click', async (e) => {
                e.preventDefault();
                if (Utils.confirm('Are you sure you want to log out?')) {
                    try {
                        await api.logout();
                        Toast.success('Logged Out', 'See you again soon!');
                        setTimeout(() => window.location.href = '../index.html', 1000);
                    } catch (err) {
                        Toast.error('Logout Failed');
                    }
                }
            });
        }

        // Logout handler (header button)
        const logoutBtnHeader = document.getElementById('logout-btn-header');
        if (logoutBtnHeader) {
            logoutBtnHeader.addEventListener('click', async (e) => {
                e.preventDefault();
                if (Utils.confirm('Are you sure you want to log out?')) {
                    try {
                        await api.logout();
                        Toast.success('Logged Out', 'See you again soon!');
                        setTimeout(() => window.location.href = '../index.html', 1000);
                    } catch (err) {
                        Toast.error('Logout Failed');
                    }
                }
            });
        }

        // Notifications bell dropdown toggle
        const bellBtn = document.getElementById('notif-bell-btn');
        const notifMenu = document.getElementById('notif-dropdown-menu');
        
        bellBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            notifMenu.classList.toggle('active');
        });

        document.addEventListener('click', () => {
            notifMenu.classList.remove('active');
        });

        // Profile dropdown toggle (removed - avatar now directly links to profile)

        document.getElementById('mark-all-read-btn').addEventListener('click', async (e) => {
            e.preventDefault();
            try {
                await api.markAllNotifsRead();
                await loadNotifications();
                Toast.success('Success', 'All notifications marked as read');
            } catch (err) {
                console.error(err);
            }
        });

        // Address modal controls
        document.getElementById('address-modal-close').addEventListener('click', () => toggleModal('address-modal', false));
        document.getElementById('address-modal-cancel').addEventListener('click', () => toggleModal('address-modal', false));
        document.getElementById('address-form').addEventListener('submit', handleSaveAddress);

        // Review modal controls
        document.getElementById('rate-modal-close').addEventListener('click', () => toggleModal('rate-modal', false));
        document.getElementById('rate-modal-cancel').addEventListener('click', () => toggleModal('rate-modal', false));
        document.getElementById('rate-form').addEventListener('submit', handleSubmitReview);

        // Ticket modal controls
        document.getElementById('create-ticket-btn').addEventListener('click', () => openTicketModal());
        document.getElementById('ticket-modal-close').addEventListener('click', () => toggleModal('ticket-modal', false));
        document.getElementById('ticket-modal-cancel').addEventListener('click', () => toggleModal('ticket-modal', false));
        document.getElementById('ticket-form').addEventListener('submit', handleSubmitTicket);

        // Subscription payment modal controls
        document.getElementById('subscription-payment-modal-close').addEventListener('click', () => toggleModal('subscription-payment-modal', false));
        document.getElementById('subscription-payment-modal-cancel').addEventListener('click', () => toggleModal('subscription-payment-modal', false));
        document.getElementById('subscription-payment-form').addEventListener('submit', handleSubscriptionPayment);

        // Subscription success modal controls
        document.getElementById('subscription-success-modal-close').addEventListener('click', () => toggleModal('subscription-success-modal', false));
        document.getElementById('subscription-success-modal-ok').addEventListener('click', () => toggleModal('subscription-success-modal', false));

        // Address modal controls
        document.getElementById('address-modal-close').addEventListener('click', () => toggleModal('address-modal', false));
        document.getElementById('address-modal-cancel').addEventListener('click', () => toggleModal('address-modal', false));
        document.getElementById('address-form').addEventListener('submit', handleSaveAddress);

        // Use current location button
        document.getElementById('use-current-location-btn').addEventListener('click', handleUseCurrentLocation);

        // Add address button (profile section)
        const addAddressBtn = document.getElementById('add-address-btn');
        if (addAddressBtn) {
            addAddressBtn.addEventListener('click', () => {
                document.getElementById('address-form').reset();
                document.getElementById('address-id').value = '';
                document.getElementById('address-modal-title').textContent = 'Add Saved Address';
                toggleModal('address-modal', true);
            });
        }

        // Cart address shortcut button
        const cartAddAddressBtn = document.getElementById('cart-add-address-btn');
        if (cartAddAddressBtn) {
            cartAddAddressBtn.addEventListener('click', () => {
                document.getElementById('address-form').reset();
                document.getElementById('address-id').value = '';
                document.getElementById('address-modal-title').textContent = 'Add Saved Address';
                toggleModal('address-modal', true);
            });
        }
        
        // Location bar click -> redirects to Profile
        document.querySelector('.header-location').addEventListener('click', () => {
            Utils.goTo('profile');
        });

        // Setup filter listeners
        setupFilterListeners();

        // Setup location detection
        setupLocationDetection();

        // Setup profile tabs
        setupProfileTabs();
    }

    // ── Profile Tabs ──
    function setupProfileTabs() {
        const tabs = document.querySelectorAll('.profile-tab');
        const tabContents = document.querySelectorAll('.tab-content');

        tabs.forEach(tab => {
            tab.addEventListener('click', () => {
                const targetTab = tab.dataset.tab;

                // Update tab styles
                tabs.forEach(t => {
                    t.classList.remove('active');
                    t.style.borderBottomColor = 'transparent';
                    t.style.color = 'var(--color-text-secondary)';
                    t.style.fontWeight = 'var(--font-weight-medium)';
                });
                tab.classList.add('active');
                tab.style.borderBottomColor = 'var(--color-primary)';
                tab.style.color = 'var(--color-primary)';
                tab.style.fontWeight = 'var(--font-weight-semibold)';

                // Show/hide content
                tabContents.forEach(content => {
                    content.classList.add('hidden');
                });
                document.getElementById(`tab-${targetTab}`).classList.remove('hidden');

                // Load tab-specific data
                if (targetTab === 'reviews') {
                    loadUserReviews();
                }
            });
        });

        // Settings handlers
        document.getElementById('save-notif-settings')?.addEventListener('click', () => {
            Toast.success('Settings Saved', 'Notification preferences updated');
        });

        document.getElementById('save-app-settings')?.addEventListener('click', () => {
            Toast.success('Settings Saved', 'App preferences updated');
        });

        document.getElementById('download-data-btn')?.addEventListener('click', () => {
            Toast.info('Download Started', 'Your data will be sent to your email');
        });

        document.getElementById('delete-account-btn')?.addEventListener('click', () => {
            if (Utils.confirm('Are you sure you want to delete your account? This action cannot be undone.')) {
                Toast.error('Account Deletion', 'This feature is not yet implemented');
            }
        });
    }

    async function loadUserReviews() {
        const reviewsList = document.getElementById('user-reviews-list');
        const emptyState = document.getElementById('reviews-empty-state');
        const avgRating = document.getElementById('profile-average-rating');

        try {
            // Mock reviews data (in real app, this would come from API)
            const reviews = [
                {
                    restaurant_name: 'Pizza Roma',
                    rating: 4.5,
                    comment: 'Amazing pizza! Fast delivery and great taste.',
                    date: '2024-01-15'
                },
                {
                    restaurant_name: 'Dragon Wok',
                    rating: 4.0,
                    comment: 'Good Chinese food, portions could be bigger.',
                    date: '2024-01-10'
                }
            ];

            if (reviews.length === 0) {
                reviewsList.innerHTML = '';
                emptyState.classList.remove('hidden');
                avgRating.textContent = '0.0';
                return;
            }

            emptyState.classList.add('hidden');

            const average = reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length;
            avgRating.textContent = average.toFixed(1);

            reviewsList.innerHTML = reviews.map(review => {
                const stars = Array(5).fill(0).map((_, i) => 
                    i < Math.floor(review.rating) 
                        ? '<i class="fa-solid fa-star" style="color: #e3b341;"></i>' 
                        : '<i class="fa-regular fa-star" style="color: #e3b341;"></i>'
                ).join('');

                return `
                    <div style="padding: var(--space-4); background: var(--color-bg-primary); border-radius: var(--radius-md); border: 1px solid var(--color-border);">
                        <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: var(--space-2);">
                            <div>
                                <h4 style="font-size: var(--text-sm); font-weight: var(--font-weight-bold); margin: 0;">${review.restaurant_name}</h4>
                                <div style="display: flex; gap: 4px; margin-top: 4px;">${stars}</div>
                            </div>
                            <span style="font-size: var(--text-xs); color: var(--color-text-tertiary);">${review.date}</span>
                        </div>
                        <p style="font-size: var(--text-sm); color: var(--color-text-secondary); margin: var(--space-2) 0 0;">${review.comment}</p>
                    </div>
                `;
            }).join('');

        } catch (err) {
            console.error('Error loading reviews:', err);
        }
    }

    // ── Restaurant Reviews ──
    async function loadRestaurantReviews(restaurantId) {
        const reviewsList = document.getElementById('restaurant-reviews-list');
        
        try {
            // Mock reviews data (in real app, this would come from API)
            const reviews = [
                {
                    user_name: 'Rahul Sharma',
                    rating: 5,
                    comment: 'Excellent food and quick delivery! The pizza was hot and fresh. Will definitely order again.',
                    date: '2024-01-20',
                    is_verified: true
                },
                {
                    user_name: 'Priya Patel',
                    rating: 4,
                    comment: 'Good quality food, reasonable prices. The biryani was authentic and flavorful.',
                    date: '2024-01-18',
                    is_verified: true
                },
                {
                    user_name: 'Amit Kumar',
                    rating: 4,
                    comment: 'Nice variety of dishes. Delivery was on time. Recommended for family orders.',
                    date: '2024-01-15',
                    is_verified: false
                }
            ];

            reviewsList.innerHTML = reviews.map(review => {
                const stars = Array(5).fill(0).map((_, i) => 
                    i < Math.floor(review.rating) 
                        ? '<i class="fa-solid fa-star" style="color: #e3b341;"></i>' 
                        : '<i class="fa-regular fa-star" style="color: #e3b341;"></i>'
                ).join('');

                return `
                    <div style="padding: var(--space-4); background: var(--color-bg-secondary); border-radius: var(--radius-md); border: 1px solid var(--color-border);">
                        <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: var(--space-2);">
                            <div style="display: flex; align-items: center; gap: var(--space-3);">
                                <div style="width: 40px; height: 40px; border-radius: 50%; background: var(--color-primary-gradient); display: flex; align-items: center; justify-content: center; color: white; font-weight: var(--font-weight-bold); font-size: var(--text-sm);">
                                    ${review.user_name.charAt(0)}
                                </div>
                                <div>
                                    <h4 style="font-size: var(--text-sm); font-weight: var(--font-weight-bold); margin: 0;">${review.user_name}</h4>
                                    <div style="display: flex; gap: 4px; margin-top: 2px;">${stars}</div>
                                </div>
                            </div>
                            <div style="text-align: right;">
                                <span style="font-size: var(--text-xs); color: var(--color-text-tertiary);">${review.date}</span>
                                ${review.is_verified ? '<div style="display: flex; align-items: center; gap: 4px; margin-top: 4px; color: #2ea043; font-size: 10px; font-weight: var(--font-weight-semibold);"><i class="fa-solid fa-circle-check"></i> Verified</div>' : ''}
                            </div>
                        </div>
                        <p style="font-size: var(--text-sm); color: var(--color-text-secondary); margin: var(--space-2) 0 0;">${review.comment}</p>
                    </div>
                `;
            }).join('');

        } catch (err) {
            console.error('Error loading restaurant reviews:', err);
        }
    }

    // ── Location Detection ──
    function setupLocationDetection() {
        const locationBar = document.querySelector('.header-location');
        const addressLabel = document.getElementById('current-address-label');

        if (locationBar && addressLabel) {
            locationBar.addEventListener('click', async () => {
                if (navigator.geolocation) {
                    try {
                        Toast.info('Detecting Location', 'Please allow location access...');
                        const position = await new Promise((resolve, reject) => {
                            navigator.geolocation.getCurrentPosition(resolve, reject, {
                                enableHighAccuracy: true,
                                timeout: 10000,
                                maximumAge: 0
                            });
                        });

                        const { latitude, longitude } = position.coords;
                        
                        // Reverse geocoding to get address (using OpenStreetMap Nominatim API)
                        const response = await fetch(
                            `https://nominatim.openstreetmap.org/reverse?format=json&lat=${latitude}&lon=${longitude}`
                        );
                        const data = await response.json();
                        
                        const address = data.display_name || `${latitude.toFixed(4)}, ${longitude.toFixed(4)}`;
                        addressLabel.textContent = address;
                        
                        Toast.success('Location Detected', 'Your location has been updated');
                        
                        // Store location in localStorage
                        localStorage.setItem('userLocation', JSON.stringify({
                            latitude,
                            longitude,
                            address
                        }));

                    } catch (error) {
                        console.error('Location error:', error);
                        if (error.code === 1) {
                            Toast.error('Location Denied', 'Please enable location access in your browser settings');
                        } else {
                            Toast.error('Location Error', 'Failed to detect your location');
                        }
                    }
                } else {
                    Toast.error('Not Supported', 'Geolocation is not supported by your browser');
                }
            });

            // Load saved location on page load
            const savedLocation = localStorage.getItem('userLocation');
            if (savedLocation) {
                const location = JSON.parse(savedLocation);
                addressLabel.textContent = location.address || 'Select delivery address...';
            }
        }
    }

    // ── Use Current Location for Address Form ──
    async function handleUseCurrentLocation() {
        if (navigator.geolocation) {
            const btn = document.getElementById('use-current-location-btn');
            const originalText = btn.innerHTML;
            btn.disabled = true;
            btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Detecting...';

            try {
                Toast.info('Detecting Location', 'Please allow location access...');
                const position = await new Promise((resolve, reject) => {
                    navigator.geolocation.getCurrentPosition(resolve, reject, {
                        enableHighAccuracy: true,
                        timeout: 10000,
                        maximumAge: 0
                    });
                });

                const { latitude, longitude } = position.coords;
                
                // Reverse geocoding to get address (using OpenStreetMap Nominatim API)
                const response = await fetch(
                    `https://nominatim.openstreetmap.org/reverse?format=json&lat=${latitude}&lon=${longitude}`
                );
                const data = await response.json();
                
                if (data.address) {
                    // Parse the address components
                    const addr = data.address;
                    const addressLine = [
                        addr.house_number || '',
                        addr.road || '',
                        addr.suburb || '',
                        addr.city_district || ''
                    ].filter(Boolean).join(', ') || data.display_name.split(',')[0];
                    
                    const city = addr.city || addr.town || addr.village || addr.county || '';
                    const zip = addr.postcode || '';

                    // Fill form fields
                    document.getElementById('address-line').value = addressLine;
                    document.getElementById('address-city').value = city;
                    document.getElementById('address-zip').value = zip;
                    
                    // Set default label if empty
                    if (!document.getElementById('address-label').value) {
                        document.getElementById('address-label').value = 'Current Location';
                    }

                    Toast.success('Location Detected', 'Address filled automatically');
                } else {
                    Toast.error('Location Error', 'Could not determine address from coordinates');
                }

            } catch (error) {
                console.error('Location error:', error);
                if (error.code === 1) {
                    Toast.error('Location Denied', 'Please enable location access in your browser settings');
                } else {
                    Toast.error('Location Error', 'Failed to detect your location');
                }
            } finally {
                btn.disabled = false;
                btn.innerHTML = originalText;
            }
        } else {
            Toast.error('Not Supported', 'Geolocation is not supported by your browser');
        }
    }

    // Modal Helper
    function toggleModal(id, show) {
        const modal = document.getElementById(id);
        if (show) {
            modal.classList.remove('hidden');
            modal.classList.add('active');
        } else {
            modal.classList.remove('active');
            modal.classList.add('hidden');
        }
    }

    // ============================================================
    // ROUTE HANDLERS
    // ============================================================

    // ── Route: Home ──
    async function handleHomeRoute() {
        cleanupTrackingInterval();
        try {
            // Load Address
            await loadSavedAddressesHeader();

            // Load Categories
            const catRes = await api.getCategories();
            renderHomeCategories(catRes.data);

            // Load Restaurants
            const restRes = await api.getRestaurants({ is_active: 1 });
            renderRestaurantsGrid(restRes.data, 'restaurant-grid-home');

            // Load Trending Items (we can mock trending items or grab a few menu items)
            // Just grab menu items from restaurant #1 or settings
            try {
                const trendingRes = await api.getMenu(1);
                renderTrendingItems(trendingRes.data || []);
            } catch (err) {
                // If rest #1 doesn't exist, show generic or empty
                renderTrendingItems([]);
            }

        } catch (err) {
            Toast.error('Load Error', 'Failed to load dashboard content');
        }
    }

    // ── Route: Search ──
    async function handleSearchRoute() {
        cleanupTrackingInterval();
        const searchInput = document.getElementById('search-input');
        const filterChips = document.querySelectorAll('#filter-chips .filter-chip');
        let currentFilter = 'all';

        // Clear search inputs
        searchInput.value = '';
        triggerSearch('', currentFilter);

        // Debounce search input
        let debounceTimer;
        searchInput.addEventListener('input', () => {
            clearTimeout(debounceTimer);
            debounceTimer = setTimeout(() => {
                triggerSearch(searchInput.value, currentFilter);
            }, 300);
        });

        // Filter chips clicking
        filterChips.forEach(chip => {
            chip.addEventListener('click', () => {
                filterChips.forEach(c => c.classList.remove('active'));
                chip.classList.add('active');
                currentFilter = chip.dataset.filter;
                triggerSearch(searchInput.value, currentFilter);
            });
        });
    }

    async function triggerSearch(query, filter) {
        try {
            const res = await api.searchRestaurants(query);
            let results = res.data || [];

            // Apply client side filters
            if (filter === 'veg') {
                results = results.filter(r => r.cuisine && r.cuisine.toLowerCase().includes('veg') && !r.cuisine.toLowerCase().includes('non-veg'));
            } else if (filter === 'non-veg') {
                results = results.filter(r => r.cuisine && r.cuisine.toLowerCase().includes('non-veg'));
            } else if (filter === 'rating') {
                results = results.filter(r => parseFloat(r.rating || 0) >= 4.0);
            } else if (filter === 'fast') {
                results = results.filter(r => parseInt(r.delivery_time || 0) <= 30);
            } else if (filter === 'budget') {
                results = results.filter(r => parseFloat(r.min_order || 0) <= 200);
            }

            renderRestaurantsGrid(results, 'search-results-grid');

            const emptyState = document.getElementById('search-empty-state');
            if (results.length === 0) {
                emptyState.classList.remove('hidden');
            } else {
                emptyState.classList.add('hidden');
            }

        } catch (err) {
            console.error(err);
        }
    }

    // ── Enhanced Filter System ──
    let activeFilters = {
        cuisine: null,
        rating: null,
        cost: null,
        quick: null
    };

    function applyFilters(restaurants) {
        let filtered = [...restaurants];

        // Apply cuisine filter
        if (activeFilters.cuisine) {
            filtered = filtered.filter(r => 
                r.cuisine && r.cuisine.toLowerCase().includes(activeFilters.cuisine.toLowerCase())
            );
        }

        // Apply rating filter
        if (activeFilters.rating) {
            filtered = filtered.filter(r => parseFloat(r.rating || 0) >= parseFloat(activeFilters.rating));
        }

        // Apply cost filter
        if (activeFilters.cost) {
            const costForTwo = r => r.cost_for_two || r.min_order * 2 || 300;
            if (activeFilters.cost === '0-300') {
                filtered = filtered.filter(r => costForTwo(r) <= 300);
            } else if (activeFilters.cost === '300-500') {
                filtered = filtered.filter(r => costForTwo(r) >= 300 && costForTwo(r) <= 500);
            } else if (activeFilters.cost === '500-1000') {
                filtered = filtered.filter(r => costForTwo(r) >= 500 && costForTwo(r) <= 1000);
            } else if (activeFilters.cost === '1000+') {
                filtered = filtered.filter(r => costForTwo(r) >= 1000);
            }
        }

        // Apply quick filters
        if (activeFilters.quick === 'veg') {
            filtered = filtered.filter(r => r.is_pure_veg === 1 || r.is_pure_veg === true);
        } else if (activeFilters.quick === 'non-veg') {
            filtered = filtered.filter(r => !(r.is_pure_veg === 1 || r.is_pure_veg === true));
        } else if (activeFilters.quick === 'rating-4') {
            filtered = filtered.filter(r => parseFloat(r.rating || 0) >= 4.0);
        } else if (activeFilters.quick === 'rating-3.5') {
            filtered = filtered.filter(r => parseFloat(r.rating || 0) >= 3.5);
        } else if (activeFilters.quick === 'fast') {
            filtered = filtered.filter(r => (r.delivery_time || 30) <= 30);
        } else if (activeFilters.quick === 'budget-300') {
            filtered = filtered.filter(r => (r.cost_for_two || r.min_order * 2 || 300) <= 300);
        } else if (activeFilters.quick === 'budget-500') {
            filtered = filtered.filter(r => (r.cost_for_two || r.min_order * 2 || 300) <= 500);
        } else if (activeFilters.quick === 'pure-veg') {
            filtered = filtered.filter(r => r.is_pure_veg === 1 || r.is_pure_veg === true);
        } else if (activeFilters.quick === 'offers') {
            filtered = filtered.filter(r => r.offers && r.offers.length > 0);
        }

        return filtered;
    }

    function setupFilterListeners() {
        // Quick filter chips
        document.querySelectorAll('#filter-chips .filter-chip').forEach(chip => {
            chip.addEventListener('click', () => {
                const filter = chip.dataset.filter;
                
                // Toggle active state
                document.querySelectorAll('#filter-chips .filter-chip').forEach(c => c.classList.remove('active'));
                if (filter !== 'all') {
                    chip.classList.add('active');
                    activeFilters.quick = filter;
                } else {
                    activeFilters.quick = null;
                }

                // Re-apply search with filters
                handleSearchWithFilters();
            });
        });

        // Cuisine filters
        document.querySelectorAll('#cuisine-filters .filter-chip-sm').forEach(chip => {
            chip.addEventListener('click', () => {
                const cuisine = chip.dataset.cuisine;
                
                document.querySelectorAll('#cuisine-filters .filter-chip-sm').forEach(c => c.classList.remove('active'));
                if (activeFilters.cuisine === cuisine) {
                    activeFilters.cuisine = null;
                } else {
                    chip.classList.add('active');
                    activeFilters.cuisine = cuisine;
                }

                handleSearchWithFilters();
            });
        });

        // Cost filters
        document.querySelectorAll('#cost-filters .filter-chip-sm').forEach(chip => {
            chip.addEventListener('click', () => {
                const cost = chip.dataset.cost;
                
                document.querySelectorAll('#cost-filters .filter-chip-sm').forEach(c => c.classList.remove('active'));
                if (activeFilters.cost === cost) {
                    activeFilters.cost = null;
                } else {
                    chip.classList.add('active');
                    activeFilters.cost = cost;
                }

                handleSearchWithFilters();
            });
        });

        // Rating filters
        document.querySelectorAll('#rating-filters .filter-chip-sm').forEach(chip => {
            chip.addEventListener('click', () => {
                const rating = chip.dataset.rating;
                
                document.querySelectorAll('#rating-filters .filter-chip-sm').forEach(c => c.classList.remove('active'));
                if (activeFilters.rating === rating) {
                    activeFilters.rating = null;
                } else {
                    chip.classList.add('active');
                    activeFilters.rating = rating;
                }

                handleSearchWithFilters();
            });
        });

        // Clear all filters
        document.getElementById('clear-filters-btn').addEventListener('click', () => {
            activeFilters = { cuisine: null, rating: null, cost: null, quick: null };
            document.querySelectorAll('.filter-chip, .filter-chip-sm').forEach(c => c.classList.remove('active'));
            document.querySelector('#filter-chips .filter-chip[data-filter="all"]').classList.add('active');
            handleSearchWithFilters();
        });

        // Search input
        document.getElementById('search-input').addEventListener('input', debounce(handleSearchWithFilters, 300));
    }

    async function handleSearchWithFilters() {
        try {
            const res = await api.getRestaurants();
            let results = res.data || [];

            // Apply search query
            const query = document.getElementById('search-input').value.trim().toLowerCase();
            if (query) {
                results = results.filter(r => 
                    r.name.toLowerCase().includes(query) || 
                    (r.cuisine && r.cuisine.toLowerCase().includes(query))
                );
            }

            // Apply filters
            results = applyFilters(results);

            renderRestaurantsGrid(results, 'search-results-grid');

            const emptyState = document.getElementById('search-empty-state');
            if (results.length === 0) {
                emptyState.classList.remove('hidden');
            } else {
                emptyState.classList.add('hidden');
            }

        } catch (err) {
            console.error(err);
        }
    }

    function debounce(func, wait) {
        let timeout;
        return function executedFunction(...args) {
            const later = () => {
                clearTimeout(timeout);
                func(...args);
            };
            clearTimeout(timeout);
            timeout = setTimeout(later, wait);
        };
    }

    // ── Route: Restaurant Detail ──
    async function handleRestaurantRoute(id) {
        cleanupTrackingInterval();
        if (!id) {
            Utils.goTo('home');
            return;
        }

        try {
            // Load restaurant info
            const restRes = await api.getRestaurant(id);
            const rest = restRes.data;
            currentRestaurant = rest;

            // Load menu
            const menuRes = await api.getMenu(id);
            const menuItems = menuRes.data || [];

            renderRestaurantBanner(rest);
            renderRestaurantMenu(menuItems, rest);
            await updateFloatingCartBar(rest.id);
            loadRestaurantReviews(rest.id);

        } catch (err) {
            Toast.error('Load Error', 'Failed to load restaurant details');
            Utils.goTo('home');
        }
    }

    // ── Route: Cart ──
    async function handleCartRoute() {
        cleanupTrackingInterval();
        appliedCoupon = null;
        document.getElementById('coupon-input').value = '';
        document.getElementById('coupon-message').textContent = '';
        document.getElementById('bill-discount-row').classList.add('hidden');

        await loadCartDetails();
    }

    // ── Route: Tracking ──
    async function handleTrackingRoute(orderId) {
        cleanupTrackingInterval();
        if (!orderId) {
            Utils.goTo('orders');
            return;
        }

        // Initialize Map once
        if (!trackingMap) {
            const mapContainer = document.getElementById('tracking-map');
            mapContainer.innerHTML = ''; // Clear placeholder
            trackingMap = L.map('tracking-map').setView([28.6139, 77.2090], 13);
            L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
                attribution: '&copy; OpenStreetMap contributors'
            }).addTo(trackingMap);
        }

        // Fetch initially
        await loadTrackingDetails(orderId);

        // Set up Poller (every 5 seconds)
        trackingInterval = setInterval(() => {
            loadTrackingDetails(orderId, true);
        }, 5000);
    }

    // ── Route: Orders ──
    async function handleOrdersRoute() {
        cleanupTrackingInterval();
        
        const activeTab = document.getElementById('orders-active-tab');
        const pastTab = document.getElementById('orders-past-tab');

        activeTab.addEventListener('click', () => {
            activeTab.classList.add('active');
            activeTab.style.color = 'var(--color-primary)';
            activeTab.style.borderBottom = '2px solid var(--color-primary)';
            pastTab.classList.remove('active');
            pastTab.style.color = 'var(--color-text-secondary)';
            pastTab.style.borderBottom = 'none';
            activeOrderTab = 'active';
            loadOrdersList();
        });

        pastTab.addEventListener('click', () => {
            pastTab.classList.add('active');
            pastTab.style.color = 'var(--color-primary)';
            pastTab.style.borderBottom = '2px solid var(--color-primary)';
            activeTab.classList.remove('active');
            activeTab.style.color = 'var(--color-text-secondary)';
            activeTab.style.borderBottom = 'none';
            activeOrderTab = 'past';
            loadOrdersList();
        });

        await loadOrdersList();
    }

    // ── Route: Profile ──
    async function handleProfileRoute() {
        cleanupTrackingInterval();
        
        // Fill profile form
        document.getElementById('profile-name').value = currentUser.name;
        document.getElementById('profile-email').value = currentUser.email;
        document.getElementById('profile-phone').value = currentUser.phone || '';

        // Form handlers
        document.getElementById('profile-form').onsubmit = handleProfileUpdate;
        document.getElementById('password-form').onsubmit = handlePasswordUpdate;

        // Load addresses list
        await loadAddressesList();
        // Load support tickets
        await loadSupportTickets();
        // Load subscription status
        await loadSubscriptionStatus();
        
        // Setup subscription tab listeners
        document.getElementById('view-plans-btn').addEventListener('click', async () => {
            document.getElementById('subscription-plans-container').classList.remove('hidden');
            document.getElementById('current-subscription-info').classList.add('hidden');
            await loadSubscriptionPlans();
        });
        
        document.getElementById('cancel-subscription-btn').addEventListener('click', handleCancelSubscription);
    }

    // ── Route: Favorites ──
    async function handleFavoritesRoute() {
        cleanupTrackingInterval();
        try {
            const res = await api.getFavorites();
            renderRestaurantsGrid(res.data || [], 'favorites-grid');
            
            const emptyState = document.getElementById('favorites-empty-state');
            if (!res.data || res.data.length === 0) {
                emptyState.classList.remove('hidden');
            } else {
                emptyState.classList.add('hidden');
            }
        } catch (err) {
            Toast.error('Error', 'Failed to load favorites list');
        }
    }

    // ============================================================
    // DOM RENDERING & LOGIC SUB-FUNCTIONS
    // ============================================================

    // ── Categories Render (Home) ──
    function renderHomeCategories(categories) {
        const container = document.getElementById('category-scroll');
        if (!container) return;
        
        if (categories.length === 0) {
            container.innerHTML = `<div style="color: var(--color-text-tertiary); font-size: var(--text-sm);">No categories available</div>`;
            return;
        }

        container.innerHTML = categories.map(cat => `
            <div class="category-card" data-category-id="${cat.id}">
                <i class="fa-solid ${cat.icon || 'fa-utensils'}" style="font-size: 24px; color: var(--color-primary); margin-bottom: 4px;"></i>
                <span style="font-size: var(--text-xs); font-weight: var(--font-weight-semibold); color: var(--color-text-secondary); text-align: center;">${cat.name}</span>
            </div>
        `).join('');

        // Add filter handlers
        document.querySelectorAll('#category-scroll .category-card').forEach(card => {
            card.addEventListener('click', async () => {
                const isActive = card.classList.contains('active');
                document.querySelectorAll('#category-scroll .category-card').forEach(c => c.classList.remove('active'));
                
                let restParams = { is_active: 1 };
                if (!isActive) {
                    card.classList.add('active');
                    const catName = card.querySelector('span').textContent.trim();
                    restParams.cuisine = catName;
                }
                const res = await api.getRestaurants(restParams);
                renderRestaurantsGrid(res.data, 'restaurant-grid-home');
            });
        });
    }

    // ── Restaurants Grid Render ──
    async function renderRestaurantsGrid(restaurants, containerId) {
        const container = document.getElementById(containerId);
        if (!container) return;

        if (restaurants.length === 0) {
            container.innerHTML = `<div style="grid-column: 1/-1; text-align: center; color: var(--color-text-tertiary); padding: var(--space-6) 0;">No restaurants found in this area.</div>`;
            return;
        }

        // Get favorites to show filled/empty hearts
        let favoriteIds = [];
        try {
            const favRes = await api.getFavorites();
            favoriteIds = (favRes.data || []).map(f => parseInt(f.id));
        } catch (e) {}

        container.innerHTML = restaurants.map(rest => {
            const isFav = favoriteIds.includes(parseInt(rest.id));
            
            // Get restaurant image based on name/cuisine
            const restaurantImages = {
                'Spice Garden': 'https://images.unsplash.com/photo-1585937421612-70a008356fbe?auto=format&fit=crop&w=500&q=80',
                'Pizza Roma': 'https://images.unsplash.com/photo-1574071318508-1cdbab80d002?auto=format&fit=crop&w=500&q=80',
                'Tandoori Nights': 'https://images.unsplash.com/photo-1599487488170-d11ec9c172f0?auto=format&fit=crop&w=500&q=80',
                'Biryani House': 'https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?auto=format&fit=crop&w=500&q=80',
                'Burger Junction': 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?auto=format&fit=crop&w=500&q=80',
                'Dragon Wok': 'https://images.unsplash.com/photo-1585032226651-759b368d7246?auto=format&fit=crop&w=500&q=80',
                'Green Bowl': 'https://images.unsplash.com/photo-1512621776951-a57141f2eefd?auto=format&fit=crop&w=500&q=80',
                'Sweet Cravings': 'https://images.unsplash.com/photo-1563729784474-d77dbb933a9e?auto=format&fit=crop&w=500&q=80'
            };
            
            const coverImage = rest.cover_image || restaurantImages[rest.name] || 'https://images.unsplash.com/photo-1504674900247-0877df9cc836?auto=format&fit=crop&w=500&q=80';
            const rating = parseFloat(rest.rating || 0).toFixed(1);
            const ratingColor = rating >= 4.0 ? '#2ea043' : rating >= 3.5 ? '#e3b341' : '#f85149';
            const deliveryTime = rest.delivery_time || 30;
            const costForTwo = rest.cost_for_two || rest.min_order * 2 || 300;
            
            return `
                <div class="restaurant-card" data-id="${rest.id}" style="cursor: pointer;">
                    <div class="restaurant-cover" style="background-image: url('${coverImage}'); position: relative; min-height: 180px;">
                        <button class="restaurant-favorite-btn ${isFav ? 'active' : ''}" data-restaurant-id="${rest.id}" style="position: absolute; top: 12px; right: 12px; background: white; border: none; border-radius: 50%; width: 36px; height: 36px; display: flex; align-items: center; justify-content: center; cursor: pointer; box-shadow: 0 2px 8px rgba(0,0,0,0.15); z-index: 2;">
                            <i class="${isFav ? 'fa-solid' : 'fa-regular'} fa-heart" style="color: ${isFav ? '#ef4f5f' : '#696969'}; font-size: 1.1rem;"></i>
                        </button>
                        ${rest.is_promoted ? '<div style="position: absolute; bottom: 12px; left: 12px; background: linear-gradient(135deg, #2ea043, #1f7a31); color: white; padding: 4px 10px; border-radius: 4px; font-size: 11px; font-weight: 600; box-shadow: 0 2px 6px rgba(0,0,0,0.2);">Promoted</div>' : ''}
                    </div>
                    <div class="restaurant-info" style="padding: var(--space-4);">
                        <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 4px;">
                            <h4 style="font-family: var(--font-display); font-size: var(--text-base); font-weight: var(--font-weight-bold); margin: 0; color: var(--color-text-primary);">${rest.name}</h4>
                            <span style="background: ${ratingColor}; color: white; padding: 2px 8px; border-radius: 6px; font-size: 12px; font-weight: 600; display: flex; align-items: center; gap: 2px;">
                                ${rating} <i class="fa-solid fa-star" style="font-size: 9px;"></i>
                            </span>
                        </div>
                        <div class="restaurant-cuisine" style="color: var(--color-text-secondary); font-size: var(--text-sm); margin-bottom: 6px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">${rest.cuisine || 'Multi-cuisine'}</div>
                        <div class="restaurant-meta" style="display: flex; align-items: center; gap: 12px; font-size: var(--text-xs); color: var(--color-text-secondary);">
                            <span style="display: flex; align-items: center; gap: 4px;">
                                <i class="fa-regular fa-clock"></i> ${deliveryTime} mins
                            </span>
                            <span style="display: flex; align-items: center; gap: 4px;">
                                <i class="fa-solid fa-indian-rupee-sign"></i> ${costForTwo} for two
                            </span>
                        </div>
                        <div style="margin-top: 8px; padding-top: 8px; border-top: 1px solid var(--color-border); display: flex; gap: 8px; flex-wrap: wrap;">
                            ${rest.offers ? `<span style="background: #e8f5e9; color: #2ea043; padding: 3px 8px; border-radius: 4px; font-size: 10px; font-weight: 500;">${rest.offers}</span>` : ''}
                            ${rest.is_open === false ? '<span style="background: #ffebee; color: #f85149; padding: 3px 8px; border-radius: 4px; font-size: 10px; font-weight: 500;">Closed</span>' : ''}
                        </div>
                    </div>
                </div>
            `;
        }).join('');

        // Card Click redirect to details
        document.querySelectorAll(`#${containerId} .restaurant-card`).forEach(card => {
            card.addEventListener('click', (e) => {
                // Ignore heart clicks
                if (e.target.closest('.restaurant-favorite-btn')) return;
                const id = card.dataset.id;
                Utils.goTo(`restaurant/${id}`);
            });
        });

        // Favorite Toggle handler
        document.querySelectorAll(`#${containerId} .restaurant-favorite-btn`).forEach(btn => {
            btn.addEventListener('click', async (e) => {
                e.stopPropagation();
                const id = btn.dataset.restaurantId;
                try {
                    const res = await api.toggleFavorite(id);
                    btn.classList.toggle('active');
                    const icon = btn.querySelector('i');
                    if (btn.classList.contains('active')) {
                        icon.className = 'fa-solid fa-heart';
                        Toast.success('Favorites', 'Added to favorites');
                    } else {
                        icon.className = 'fa-regular fa-heart';
                        Toast.success('Favorites', 'Removed from favorites');
                    }
                } catch (err) {
                    Toast.error('Error', 'Failed to toggle favorite');
                }
            });
        });
    }

    // ── Trending Items Render ──
    function renderTrendingItems(items) {
        const container = document.getElementById('trending-items-scroll');
        if (!container) return;

        if (items.length === 0) {
            container.innerHTML = `<div style="color: var(--color-text-tertiary); font-size: var(--text-sm);">No trending items today</div>`;
            return;
        }

        container.innerHTML = items.slice(0, 8).map(item => `
            <div class="trending-card" data-restaurant-id="${item.restaurant_id}">
                <div style="font-size: 1.5rem; margin-bottom: var(--space-2); text-align: center;">🍔</div>
                <div style="font-weight: var(--font-weight-bold); font-size: var(--text-sm); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; margin-bottom: 2px;">${item.name}</div>
                <div style="font-size: var(--text-xs); color: var(--color-primary); font-weight: var(--font-weight-bold);">${Utils.currency(item.price)}</div>
            </div>
        `).join('');

        // Card clicks direct to restaurant
        document.querySelectorAll('#trending-items-scroll .trending-card').forEach(card => {
            card.addEventListener('click', () => {
                const restId = card.dataset.restaurantId;
                Utils.goTo(`restaurant/${restId}`);
            });
        });
    }

    // ── Restaurant details render ──
    function renderRestaurantBanner(rest) {
        const container = document.getElementById('rest-detail-banner');
        if (!container) return;

        // Get restaurant image based on name/cuisine
        const restaurantImages = {
            'Spice Garden': 'https://images.unsplash.com/photo-1585937421612-70a008356fbe?auto=format&fit=crop&w=1200&q=80',
            'Pizza Roma': 'https://images.unsplash.com/photo-1574071318508-1cdbab80d002?auto=format&fit=crop&w=1200&q=80',
            'Tandoori Nights': 'https://images.unsplash.com/photo-1599487488170-d11ec9c172f0?auto=format&fit=crop&w=1200&q=80',
            'Biryani House': 'https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?auto=format&fit=crop&w=1200&q=80',
            'Burger Junction': 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?auto=format&fit=crop&w=1200&q=80',
            'Dragon Wok': 'https://images.unsplash.com/photo-1585032226651-759b368d7246?auto=format&fit=crop&w=1200&q=80',
            'Green Bowl': 'https://images.unsplash.com/photo-1512621776951-a57141f2eefd?auto=format&fit=crop&w=1200&q=80',
            'Sweet Cravings': 'https://images.unsplash.com/photo-1563729784474-d77dbb933a9e?auto=format&fit=crop&w=1200&q=80'
        };

        const coverImage = rest.cover_image || restaurantImages[rest.name] || 'https://images.unsplash.com/photo-1504674900247-0877df9cc836?auto=format&fit=crop&w=1200&q=80';
        const logoImage = rest.logo || '../pizza.png';
        const rating = parseFloat(rest.rating || 0).toFixed(1);

        container.style.backgroundImage = `url('${coverImage}')`;
        container.innerHTML = `
            <div class="restaurant-banner-overlay"></div>
            <div class="restaurant-banner-content">
                <div class="restaurant-detail-logo" style="background-image: url('${logoImage}');"></div>
                <div>
                    <h2 style="font-family: var(--font-display); font-size: var(--text-2xl); font-weight: var(--font-weight-extrabold); color: white; margin-bottom: 4px;">${rest.name}</h2>
                    <p style="color: var(--color-text-secondary); font-size: var(--text-sm); margin-bottom: var(--space-3);">${rest.description || 'Quality food prepared with fresh ingredients.'}</p>
                    <div style="display: flex; gap: var(--space-4); align-items: center; flex-wrap: wrap;">
                        <span class="badge badge-warning" style="display: inline-flex; align-items: center; gap: 4px; font-weight: var(--font-weight-bold);">
                            <i class="fa-solid fa-star"></i> ${rating}
                        </span>
                        <span style="color: white; font-size: var(--text-xs); font-weight: var(--font-weight-medium);"><i class="fa-regular fa-clock" style="margin-right: 4px; color: var(--color-primary);"></i> ${rest.delivery_time || 30} mins</span>
                        <span style="color: white; font-size: var(--text-xs); font-weight: var(--font-weight-medium);"><i class="fa-solid fa-truck" style="margin-right: 4px; color: var(--color-success);"></i> Fee: ${Utils.currency(rest.delivery_fee)}</span>
                        <span style="color: white; font-size: var(--text-xs); font-weight: var(--font-weight-medium);"><i class="fa-solid fa-basket-shopping" style="margin-right: 4px; color: var(--color-info);"></i> Min order: ${Utils.currency(rest.min_order)}</span>
                    </div>
                </div>
            </div>
        `;
    }

    function renderRestaurantMenu(menuItems, rest) {
        const sidebar = document.getElementById('rest-menu-categories-list');
        const mobileScroll = document.getElementById('rest-menu-categories-scroll-mobile');
        const itemsContainer = document.getElementById('menu-items-sections');

        if (menuItems.length === 0) {
            sidebar.innerHTML = '';
            mobileScroll.innerHTML = '';
            itemsContainer.innerHTML = `<div class="card" style="padding: var(--space-6); text-align: center; color: var(--color-text-secondary);">No menu items found. Check back later!</div>`;
            return;
        }

        // Group items by category (if category_name exists, or group dynamically)
        const categoriesMap = {};
        menuItems.forEach(item => {
            const catName = item.category_name || 'General';
            if (!categoriesMap[catName]) {
                categoriesMap[catName] = [];
            }
            categoriesMap[catName].push(item);
        });

        // Generate Sidebar Tabs
        const categoriesList = Object.keys(categoriesMap);
        sidebar.innerHTML = categoriesList.map((cat, idx) => `
            <button class="menu-tab-btn ${idx === 0 ? 'active' : ''}" data-target="cat-${idx}">
                <span>${cat}</span>
                <span class="menu-tab-count">${categoriesMap[cat].length}</span>
            </button>
        `).join('');

        // Generate Mobile Horizontal Tabs
        mobileScroll.innerHTML = categoriesList.map((cat, idx) => `
            <div class="category-card ${idx === 0 ? 'active' : ''}" data-target="cat-${idx}" style="width: auto; height: auto; padding: var(--space-2) var(--space-4);">
                <span style="font-size: var(--text-xs); font-weight: var(--font-weight-semibold);">${cat}</span>
            </div>
        `).join('');

        // Render Menu Items list grouped under headers
        itemsContainer.innerHTML = categoriesList.map((cat, idx) => `
            <div class="menu-category-section" id="section-cat-${idx}" style="margin-bottom: var(--space-6);">
                <h3 style="font-family: var(--font-display); font-size: var(--text-lg); font-weight: var(--font-weight-bold); margin-bottom: var(--space-4); border-bottom: 1px solid var(--color-border); padding-bottom: 6px;">
                    ${cat}
                </h3>
                <div style="display: flex; flex-direction: column; gap: var(--space-3);">
                    ${categoriesMap[cat].map(item => {
                        const isVeg = parseInt(item.is_veg) === 1;
                        const itemImage = item.image || 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=350&q=80';
                        return `
                            <div class="food-item-card" data-item-id="${item.id}" style="display: flex; gap: var(--space-4);">
                                <div style="width: 100px; height: 100px; flex-shrink: 0; border-radius: var(--radius-md); overflow: hidden; background: var(--color-bg-elevated);">
                                    <img src="${itemImage}" alt="${item.name}" style="width: 100%; height: 100%; object-fit: cover;" onerror="this.src='https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=350&q=80';">
                                </div>
                                <div style="flex: 1; display: flex; flex-direction: column; justify-content: space-between;">
                                    <div>
                                        <div style="display: flex; align-items: center; gap: var(--space-2); margin-bottom: 4px;">
                                            <span class="food-type-badge ${isVeg ? 'veg' : 'non-veg'}" style="font-size: 8px; padding: 2px 6px;">
                                                <i class="fa-solid fa-circle" style="font-size: 6px;"></i> ${isVeg ? 'VEG' : 'NON-VEG'}
                                            </span>
                                            <h4 style="font-family: var(--font-display); font-size: var(--text-base); font-weight: var(--font-weight-bold);">${item.name}</h4>
                                        </div>
                                        <p style="color: var(--color-text-secondary); font-size: var(--text-xs); margin-bottom: var(--space-2); max-width: 500px;">${item.description || 'Deliciously prepared food using fresh seasonal ingredients.'}</p>
                                    </div>
                                    <div style="display: flex; justify-content: space-between; align-items: center;">
                                        <div style="font-weight: var(--font-weight-extrabold); color: var(--color-text-primary); font-size: var(--text-sm);">${Utils.currency(item.price)}</div>
                                        <div class="add-to-cart-container" id="cart-actions-${item.id}">
                                            <button class="btn btn-secondary add-btn" data-item-id="${item.id}" style="border-color: var(--color-primary); color: var(--color-primary); padding: var(--space-2) var(--space-5); font-size: var(--text-xs); border-radius: var(--radius-md);">
                                                ADD
                                            </button>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        `;
                    }).join('')}
                </div>
            </div>
        `).join('');

        // Sidebar Scroll Actions
        const tabs = document.querySelectorAll('.menu-tab-btn, #rest-menu-categories-scroll-mobile .category-card');
        tabs.forEach(tab => {
            tab.addEventListener('click', () => {
                const target = tab.dataset.target;
                
                // Highlight active
                tabs.forEach(t => t.classList.toggle('active', t.dataset.target === target));

                // Scroll to target section
                const section = document.getElementById(`section-${target}`);
                if (section) {
                    const top = section.getBoundingClientRect().top + window.pageYOffset - 90;
                    window.scrollTo({ top, behavior: 'smooth' });
                }
            });
        });

        // Initialize Cart Controls for items
        updateCartControls(menuItems);
    }

    async function updateCartControls(menuItems) {
        try {
            const res = await api.getCart();
            currentCart = res.data || [];

            menuItems.forEach(item => {
                const cartItem = currentCart.find(c => parseInt(c.menu_item_id) === parseInt(item.id));
                const wrapper = document.getElementById(`cart-actions-${item.id}`);
                if (!wrapper) return;

                if (cartItem) {
                    wrapper.innerHTML = `
                        <div class="qty-control">
                            <button class="qty-btn dec-btn" data-cart-id="${cartItem.id}" data-item-id="${item.id}" style="background: none; border: none; color: var(--color-primary); width: 30px; height: 32px; cursor: pointer;"><i class="fa-solid fa-minus"></i></button>
                            <span class="qty-value">${cartItem.quantity}</span>
                            <button class="qty-btn inc-btn" data-cart-id="${cartItem.id}" data-item-id="${item.id}" style="background: none; border: none; color: var(--color-primary); width: 30px; height: 32px; cursor: pointer;"><i class="fa-solid fa-plus"></i></button>
                        </div>
                    `;
                } else {
                    wrapper.innerHTML = `
                        <button class="btn btn-secondary add-btn" data-item-id="${item.id}" style="border-color: var(--color-primary); color: var(--color-primary); padding: var(--space-2) var(--space-5); font-size: var(--text-xs); border-radius: var(--radius-md);">
                            ADD
                        </button>
                    `;
                }
            });

            // Set up listeners for added buttons
            setupCartActionListeners(menuItems);
            await updateCartBadge();

        } catch (e) {
            console.error(e);
        }
    }

    function setupCartActionListeners(menuItems) {
        // ADD click
        document.querySelectorAll('.add-to-cart-container .add-btn').forEach(btn => {
            btn.addEventListener('click', async () => {
                const itemId = btn.dataset.itemId;
                try {
                    await api.addToCart({ menu_item_id: itemId, quantity: 1 });
                    Toast.success('Cart Updated', 'Item added to your basket');
                    await updateCartControls(menuItems);
                    if (currentRestaurant) {
                        await updateFloatingCartBar(currentRestaurant.id);
                    }
                } catch (err) {
                    Toast.error('Cart Error', err.message || 'Failed to add item');
                }
            });
        });

        // Quantity controls increment/decrement
        document.querySelectorAll('.add-to-cart-container .inc-btn').forEach(btn => {
            btn.addEventListener('click', async () => {
                const cartId = btn.dataset.cartId;
                const qtyVal = parseInt(btn.previousElementSibling.textContent);
                try {
                    await api.updateCartItem(cartId, qtyVal + 1);
                    await updateCartControls(menuItems);
                    if (currentRestaurant) {
                        await updateFloatingCartBar(currentRestaurant.id);
                    }
                } catch (err) {
                    Toast.error('Error updating quantity');
                }
            });
        });

        document.querySelectorAll('.add-to-cart-container .dec-btn').forEach(btn => {
            btn.addEventListener('click', async () => {
                const cartId = btn.dataset.cartId;
                const qtyVal = parseInt(btn.nextElementSibling.textContent);
                try {
                    if (qtyVal <= 1) {
                        await api.removeFromCart(cartId);
                        Toast.info('Cart', 'Item removed from basket');
                    } else {
                        await api.updateCartItem(cartId, qtyVal - 1);
                    }
                    await updateCartControls(menuItems);
                    if (currentRestaurant) {
                        await updateFloatingCartBar(currentRestaurant.id);
                    }
                } catch (err) {
                    Toast.error('Error updating quantity');
                }
            });
        });
    }

    async function updateCartBadge() {
        try {
            const res = await api.getCart();
            const cartItems = res.data || [];
            const totalCount = cartItems.reduce((acc, item) => acc + parseInt(item.quantity), 0);

            const badge = document.getElementById('cart-badge-bottom');
            if (badge) {
                if (totalCount > 0) {
                    badge.textContent = totalCount;
                    badge.classList.remove('hidden');
                } else {
                    badge.classList.add('hidden');
                }
            }
        } catch (e) {
            console.error(e);
        }
    }

    async function updateFloatingCartBar(restaurantId) {
        const bar = document.getElementById('floating-cart-bar');
        const countLabel = document.getElementById('floating-cart-count');
        const totalLabel = document.getElementById('floating-cart-total');

        if (!bar) return;

        try {
            const res = await api.getCart();
            const items = res.data || [];
            
            // Only show if cart is not empty and has items from this restaurant
            const activeItems = items.filter(c => parseInt(c.restaurant_id) === parseInt(restaurantId));
            
            if (activeItems.length > 0) {
                const totalQty = activeItems.reduce((sum, i) => sum + parseInt(i.quantity), 0);
                const totalPrice = activeItems.reduce((sum, i) => sum + (parseFloat(i.price) * parseInt(i.quantity)), 0);

                countLabel.textContent = `${totalQty} Item${totalQty > 1 ? 's' : ''}`;
                totalLabel.textContent = Utils.currency(totalPrice);
                bar.classList.remove('hidden');
            } else {
                bar.classList.add('hidden');
            }
        } catch (e) {
            bar.classList.add('hidden');
        }
    }

    // ── Cart Checkout Details Render ──
    async function loadCartDetails() {
        const mainView = document.getElementById('cart-container-main');
        const emptyState = document.getElementById('cart-empty-state');
        const itemsList = document.getElementById('cart-items-list');

        try {
            const res = await api.getCart();
            currentCart = res.data || [];

            if (currentCart.length === 0) {
                mainView.classList.add('hidden');
                emptyState.classList.remove('hidden');
                return;
            }

            mainView.classList.remove('hidden');
            emptyState.classList.add('hidden');

            const firstItem = currentCart[0];
            document.getElementById('cart-restaurant-name').textContent = firstItem.restaurant_name;

            // Render items
            itemsList.innerHTML = currentCart.map(item => {
                const isVeg = parseInt(item.is_veg) === 1;
                return `
                    <div style="display: flex; justify-content: space-between; align-items: center; padding-bottom: var(--space-3); border-bottom: 1px solid var(--color-border);">
                        <div style="flex: 1; min-width: 0;">
                            <span style="color: ${isVeg ? 'var(--color-success)' : 'var(--color-danger)'}; font-size: 10px; margin-right: 4px;"><i class="fa-solid fa-circle"></i></span>
                            <span style="font-weight: var(--font-weight-semibold); font-size: var(--text-sm); color: var(--color-text-primary);">${item.name}</span>
                            <div style="font-size: var(--text-xs); color: var(--color-text-tertiary); margin-top: 2px;">${Utils.currency(item.price)} each</div>
                        </div>
                        <div style="display: flex; align-items: center; gap: var(--space-4);">
                            <div class="qty-control" style="border-radius: var(--radius-sm);">
                                <button class="qty-btn dec-cart" data-cart-id="${item.id}" data-qty="${item.quantity}" style="width: 26px; height: 26px; border: none; background: none; color: var(--color-primary); cursor: pointer;"><i class="fa-solid fa-minus" style="font-size: 10px;"></i></button>
                                <span style="font-size: var(--text-xs); font-weight: var(--font-weight-bold); width: 22px; text-align: center; color: var(--color-primary);">${item.quantity}</span>
                                <button class="qty-btn inc-cart" data-cart-id="${item.id}" data-qty="${item.quantity}" style="width: 26px; height: 26px; border: none; background: none; color: var(--color-primary); cursor: pointer;"><i class="fa-solid fa-plus" style="font-size: 10px;"></i></button>
                            </div>
                            <div style="font-weight: var(--font-weight-bold); font-size: var(--text-sm); min-width: 70px; text-align: right;">${Utils.currency(item.price * item.quantity)}</div>
                            <button class="btn-remove" data-cart-id="${item.id}" style="background: none; border: none; color: var(--color-text-tertiary); cursor: pointer;"><i class="fa-solid fa-trash-can"></i></button>
                        </div>
                    </div>
                `;
            }).join('');

            // Set up Cart Quantity Listeners
            setupCartCheckoutListeners();

            // Load Addresses Dropdown
            await loadCartAddressesDropdown();

            // Calculate & Render Bill Summary
            calculateBill();

        } catch (err) {
            Toast.error('Error', 'Failed to load checkout details');
        }
    }

    function setupCartCheckoutListeners() {
        // Increment
        document.querySelectorAll('.qty-btn.inc-cart').forEach(btn => {
            btn.addEventListener('click', async () => {
                const id = btn.dataset.cartId;
                const qty = parseInt(btn.dataset.qty);
                await api.updateCartItem(id, qty + 1);
                await loadCartDetails();
            });
        });

        // Decrement
        document.querySelectorAll('.qty-btn.dec-cart').forEach(btn => {
            btn.addEventListener('click', async () => {
                const id = btn.dataset.cartId;
                const qty = parseInt(btn.dataset.qty);
                if (qty <= 1) {
                    await api.removeFromCart(id);
                } else {
                    await api.updateCartItem(id, qty - 1);
                }
                await loadCartDetails();
            });
        });

        // Remove trash
        document.querySelectorAll('.btn-remove').forEach(btn => {
            btn.addEventListener('click', async () => {
                const id = btn.dataset.cartId;
                await api.removeFromCart(id);
                await loadCartDetails();
            });
        });

        // Apply Coupon button
        document.getElementById('apply-coupon-btn').onclick = handleApplyCoupon;

        // Place Order button
        document.getElementById('place-order-btn').onclick = handlePlaceOrder;
    }

    async function loadCartAddressesDropdown() {
        const select = document.getElementById('cart-address-select');
        try {
            const res = await api.getAddresses();
            const addresses = res.data || [];
            
            select.innerHTML = `<option value="">-- Choose an Address --</option>` + addresses.map(addr => `
                <option value="${addr.id}" ${addr.is_default ? 'selected' : ''}>${addr.label}: ${addr.address_line}, ${addr.city}</option>
            `).join('');

            const selected = select.querySelector('option[selected]');
            selectedAddressId = selected ? selected.value : '';

            select.addEventListener('change', () => {
                selectedAddressId = select.value;
            });
        } catch (e) {
            console.error(e);
        }
    }

    function calculateBill() {
        const subtotal = currentCart.reduce((sum, item) => sum + (parseFloat(item.price) * parseInt(item.quantity)), 0);
        const delivery = parseFloat(currentCart[0].delivery_fee || 30.00);
        const tax = parseFloat((subtotal * 0.05).toFixed(2));
        
        let discount = 0;
        if (appliedCoupon) {
            if (appliedCoupon.type === 'percentage') {
                discount = subtotal * (parseFloat(appliedCoupon.value) / 100);
                if (appliedCoupon.max_discount) {
                    discount = Math.min(discount, parseFloat(appliedCoupon.max_discount));
                }
            } else {
                discount = parseFloat(appliedCoupon.value);
            }
        }
        discount = parseFloat(discount.toFixed(2));

        const grandTotal = Math.max(0, (subtotal + delivery + tax - discount)).toFixed(2);

        document.getElementById('bill-subtotal').textContent = Utils.currency(subtotal);
        document.getElementById('bill-delivery').textContent = Utils.currency(delivery);
        document.getElementById('bill-tax').textContent = Utils.currency(tax);
        
        if (discount > 0) {
            document.getElementById('bill-discount').textContent = `-₹${discount.toFixed(2)}`;
            document.getElementById('bill-discount-row').classList.remove('hidden');
        } else {
            document.getElementById('bill-discount-row').classList.add('hidden');
        }

        document.getElementById('bill-total').textContent = Utils.currency(grandTotal);
    }

    async function handleApplyCoupon(e) {
        e.preventDefault();
        const code = document.getElementById('coupon-input').value.trim().toUpperCase();
        const msg = document.getElementById('coupon-message');
        
        if (!code) {
            Toast.warning('Promo code is empty');
            return;
        }

        const subtotal = currentCart.reduce((sum, item) => sum + (parseFloat(item.price) * parseInt(item.quantity)), 0);

        try {
            const res = await api.validateCoupon(code, subtotal);
            appliedCoupon = res.data;
            msg.className = 'text-success';
            msg.textContent = `Coupon '${code}' applied successfully!`;
            Toast.success('Promo Code Applied');
            calculateBill();
        } catch (err) {
            appliedCoupon = null;
            msg.className = 'text-danger';
            msg.textContent = err.message || 'Invalid coupon code';
            calculateBill();
        }
    }

    async function handlePlaceOrder(e) {
        e.preventDefault();
        
        if (!selectedAddressId) {
            Toast.error('Checkout Error', 'Please select a delivery address');
            return;
        }

        const paymentMethod = document.querySelector('input[name="payment-method"]:checked').value;
        const instructions = document.getElementById('cart-instructions').value.trim();

        const payload = {
            address_id: selectedAddressId,
            payment_method: paymentMethod,
            special_instructions: instructions
        };

        if (appliedCoupon) {
            payload.coupon_code = appliedCoupon.code;
        }

        try {
            document.getElementById('place-order-btn').disabled = true;
            const res = await api.placeOrder(payload);
            Toast.success('Order Placed', 'Your order has been sent to the restaurant!');
            
            // Clean local cart state
            await updateCartBadge();

            // Redirect to tracking page
            setTimeout(() => {
                Utils.goTo(`tracking/${res.data.order_id}`);
            }, 1200);

        } catch (err) {
            document.getElementById('place-order-btn').disabled = false;
            Toast.error('Checkout Failed', err.message || 'Failed to place order');
        }
    }

    // ── Live Order Tracking Details ──
    async function loadTrackingDetails(orderId, isPolling = false) {
        try {
            const res = await api.getOrder(orderId);
            const order = res.data;

            document.getElementById('track-order-number').textContent = `Order #${order.order_number}`;
            document.getElementById('track-order-date').textContent = Utils.formatDateTime(order.placed_at);

            // Render status label badge
            const badge = document.getElementById('track-status-badge');
            badge.className = `badge badge-${getStatusBadgeType(order.status)}`;
            badge.textContent = order.status.toUpperCase().replace('_', ' ');

            // Stepper Highlight
            updateStepperUI(order.status);

            // Order Summary Bill
            document.getElementById('track-subtotal').textContent = Utils.currency(order.subtotal);
            const feesTotal = parseFloat(order.delivery_fee) + parseFloat(order.tax);
            document.getElementById('track-fees').textContent = Utils.currency(feesTotal);
            
            const discount = parseFloat(order.discount || 0);
            const discRow = document.getElementById('track-discount-row');
            if (discount > 0) {
                document.getElementById('track-discount').textContent = `-₹${discount.toFixed(2)}`;
                discRow.classList.remove('hidden');
            } else {
                discRow.classList.add('hidden');
            }

            document.getElementById('track-total').textContent = Utils.currency(order.total);

            // Render Items List in Receipt
            const itemsList = document.getElementById('track-order-items-list');
            itemsList.innerHTML = (order.items || []).map(item => `
                <div style="display: flex; justify-content: space-between; font-size: var(--text-sm);">
                    <div style="color: var(--color-text-primary);"><span style="color: var(--color-text-secondary);">${item.quantity}x</span> ${item.name}</div>
                    <div style="font-weight: var(--font-weight-medium);">${Utils.currency(item.price * item.quantity)}</div>
                </div>
            `).join('');

            // Rider Assigned details
            const riderCard = document.getElementById('track-rider-card');
            if (order.rider_id && order.rider_name) {
                document.getElementById('track-rider-name').textContent = order.rider_name;
                document.getElementById('track-rider-vehicle').textContent = `${order.rider_vehicle || 'Motorcycle'} (${order.rider_license || 'No plate'})`;
                document.getElementById('track-rider-call').href = `tel:${order.rider_phone || ''}`;
                riderCard.classList.remove('hidden');
            } else {
                riderCard.classList.add('hidden');
            }

            // Cancel Order button (Only active during 'placed')
            const cancelBtn = document.getElementById('cancel-order-btn');
            if (order.status === 'placed') {
                cancelBtn.classList.remove('hidden');
                cancelBtn.onclick = async () => {
                    const reason = prompt('Please enter a cancellation reason:');
                    if (reason !== null) {
                        try {
                            await api.cancelOrder(orderId, reason || 'User request');
                            Toast.success('Cancelled', 'Your order was cancelled successfully');
                            await loadTrackingDetails(orderId);
                        } catch (err) {
                            Toast.error('Cancellation Failed', err.message);
                        }
                    }
                };
            } else {
                cancelBtn.classList.add('hidden');
            }

            // Update Map Coordinates
            if (trackingMap && order.restaurant_lat && order.customer_lat) {
                const restLatLng = [parseFloat(order.restaurant_lat), parseFloat(order.restaurant_lng)];
                const custLatLng = [parseFloat(order.customer_lat), parseFloat(order.customer_lng)];

                // Set Restaurant Marker
                if (!restaurantMarker) {
                    restaurantMarker = L.marker(restLatLng, {
                        icon: L.divIcon({ html: '🏪', className: 'map-icon', iconSize: [24,24] })
                    }).addTo(trackingMap).bindPopup(order.restaurant_name);
                } else {
                    restaurantMarker.setLatLng(restLatLng);
                }

                // Set Customer Marker
                if (!customerMarker) {
                    customerMarker = L.marker(custLatLng, {
                        icon: L.divIcon({ html: '🏠', className: 'map-icon', iconSize: [24,24] })
                    }).addTo(trackingMap).bindPopup('Delivery Address');
                } else {
                    customerMarker.setLatLng(custLatLng);
                }

                // Fit bounds to show both if no rider yet
                if (!riderMarker && !isPolling) {
                    trackingMap.fitBounds([restLatLng, custLatLng], { padding: [50, 50] });
                }

                // Rider Marker (Live Location)
                if (order.rider_lat && order.rider_lng) {
                    const riderLatLng = [parseFloat(order.rider_lat), parseFloat(order.rider_lng)];
                    if (!riderMarker) {
                        riderMarker = L.marker(riderLatLng, {
                            icon: L.divIcon({ html: '🛵', className: 'map-icon', iconSize: [30,30] })
                        }).addTo(trackingMap).bindPopup(order.rider_name);
                        if (!isPolling) trackingMap.fitBounds([restLatLng, custLatLng, riderLatLng], { padding: [50, 50] });
                    } else {
                        // Animate rider
                        riderMarker.setLatLng(riderLatLng);
                    }
                }
            }

        } catch (err) {
            if (!isPolling) {
                Toast.error('Error', 'Failed to load tracking details');
                Utils.goTo('orders');
            }
        }
    }

    function updateStepperUI(status) {
        const statuses = ['placed', 'confirmed', 'preparing', 'ready', 'picked_up', 'delivered'];
        
        // Map picked_up or on_the_way both to step 'delivery'
        let currentIdx = statuses.indexOf(status);
        if (status === 'on_the_way') {
            currentIdx = 4; // Map on_the_way to picked_up
        }

        const steps = ['placed', 'confirmed', 'preparing', 'ready', 'delivery', 'delivered'];

        steps.forEach((step, idx) => {
            const stepEl = document.getElementById(`step-${step}`);
            if (!stepEl) return;

            stepEl.classList.remove('active', 'completed');
            if (idx < currentIdx) {
                stepEl.classList.add('completed');
            } else if (idx === currentIdx) {
                stepEl.classList.add('active');
            }
        });
    }

    // ── Orders History List Render ──
    async function loadOrdersList() {
        const container = document.getElementById('orders-list-container');
        const emptyState = document.getElementById('orders-empty-state');
        if (!container) return;

        try {
            const res = await api.getOrders();
            let orders = res.data || [];

            // Filter active vs past
            const activeStates = ['placed', 'confirmed', 'preparing', 'ready', 'picked_up', 'on_the_way'];
            if (activeOrderTab === 'active') {
                orders = orders.filter(o => activeStates.includes(o.status));
            } else {
                orders = orders.filter(o => !activeStates.includes(o.status));
            }

            if (orders.length === 0) {
                container.innerHTML = '';
                emptyState.classList.remove('hidden');
                return;
            }

            emptyState.classList.add('hidden');
            container.innerHTML = orders.map(order => `
                <div class="card" style="padding: var(--space-4); border: 1px solid var(--color-border); background: var(--color-bg-secondary);">
                    <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: var(--space-3);">
                        <div>
                            <h4 style="font-family: var(--font-display); font-size: var(--text-sm); font-weight: var(--font-weight-bold); color: var(--color-text-primary);">${order.restaurant_name || 'Restaurant'}</h4>
                            <p style="font-size: 11px; color: var(--color-text-tertiary); margin-top: 2px;">Order #${order.order_number}</p>
                        </div>
                        <span class="badge badge-${getStatusBadgeType(order.status)}" style="font-size: 10px;">${order.status.toUpperCase().replace('_', ' ')}</span>
                    </div>
                    
                    <div style="font-size: var(--text-xs); color: var(--color-text-secondary); margin-bottom: var(--space-3);">
                        Ordered: ${order.placed_at ? Utils.formatDateTime(order.placed_at) : '—'}
                    </div>

                    <div style="display: flex; justify-content: space-between; align-items: center; border-top: 1px solid var(--color-border); padding-top: var(--space-3);">
                        <div style="font-weight: var(--font-weight-extrabold); font-size: var(--text-sm); color: var(--color-primary);">${Utils.currency(order.total)}</div>
                        <div style="display: flex; gap: var(--space-2);">
                            <a href="#tracking/${order.id}" class="btn btn-secondary" style="padding: var(--space-2) var(--space-3); font-size: var(--text-xs); border-radius: var(--radius-md);">Track Order</a>
                            ${order.status === 'delivered' ? `
                                <button class="btn btn-primary rate-btn" data-order-id="${order.id}" data-restaurant-id="${order.restaurant_id}" style="padding: var(--space-2) var(--space-3); font-size: var(--text-xs); border-radius: var(--radius-md);">Rate Order</button>
                            ` : ''}
                        </div>
                    </div>
                </div>
            `).join('');

            // Rating modal bindings
            document.querySelectorAll('.rate-btn').forEach(btn => {
                btn.addEventListener('click', () => {
                    document.getElementById('rate-form').reset();
                    document.getElementById('rate-order-id').value = btn.dataset.orderId;
                    document.getElementById('rate-restaurant-id').value = btn.dataset.restaurantId;
                    toggleModal('rate-modal', true);
                });
            });

        } catch (err) {
            Toast.error('Load Error', 'Failed to retrieve order logs');
        }
    }

    // ── Saved Addresses Management ──
    async function loadSavedAddressesHeader() {
        try {
            const res = await api.getAddresses();
            const addresses = res.data || [];
            const def = addresses.find(a => a.is_default === 1) || addresses[0];
            const label = document.getElementById('current-address-label');

            if (def) {
                label.textContent = `${def.label}: ${def.address_line}, ${def.city}`;
            } else {
                label.textContent = 'Select delivery address...';
            }
        } catch (e) {}
    }

    async function loadAddressesList() {
        const container = document.getElementById('addresses-list');
        if (!container) return;

        try {
            const res = await api.getAddresses();
            const addresses = res.data || [];

            if (addresses.length === 0) {
                container.innerHTML = `<div style="text-align: center; font-size: var(--text-xs); color: var(--color-text-tertiary); padding: var(--space-4) 0;">No saved addresses</div>`;
                return;
            }

            container.innerHTML = addresses.map(addr => `
                <div style="display: flex; justify-content: space-between; align-items: center; padding: var(--space-3); background: var(--color-bg-elevated); border-radius: var(--radius-md); border: 1px solid var(--color-border);">
                    <div style="min-width: 0; flex: 1;">
                        <div style="display: flex; align-items: center; gap: var(--space-2);">
                            <strong style="font-size: var(--text-xs); color: var(--color-text-primary);">${addr.label}</strong>
                            ${addr.is_default ? '<span class="badge badge-success" style="font-size: 8px; padding: 1px 4px;">DEFAULT</span>' : ''}
                        </div>
                        <p style="font-size: var(--text-xs); color: var(--color-text-secondary); margin-top: 2px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">${addr.address_line}, ${addr.city} (${addr.zip})</p>
                    </div>
                    <div style="display: flex; gap: 8px; margin-left: var(--space-2);">
                        ${!addr.is_default ? `
                            <button class="btn-def" data-id="${addr.id}" title="Set Default" style="background: none; border: none; color: var(--color-text-link); cursor: pointer; font-size: var(--text-xs);"><i class="fa-regular fa-star"></i></button>
                        ` : ''}
                        <button class="btn-edit" data-id="${addr.id}" data-label="${addr.label}" data-line="${addr.address_line}" data-city="${addr.city}" data-zip="${addr.zip}" style="background: none; border: none; color: var(--color-text-secondary); cursor: pointer;"><i class="fa-solid fa-pen"></i></button>
                        <button class="btn-del" data-id="${addr.id}" style="background: none; border: none; color: var(--color-danger); cursor: pointer;"><i class="fa-solid fa-trash-can"></i></button>
                    </div>
                </div>
            `).join('');

            // Delete
            document.querySelectorAll('#addresses-list .btn-del').forEach(btn => {
                btn.addEventListener('click', async () => {
                    if (Utils.confirm('Remove this address?')) {
                        try {
                            await api.deleteAddress(btn.dataset.id);
                            Toast.success('Success', 'Address deleted');
                            await loadAddressesList();
                            await loadSavedAddressesHeader();
                        } catch (err) {
                            Toast.error('Delete Failed');
                        }
                    }
                });
            });

            // Set default
            document.querySelectorAll('#addresses-list .btn-def').forEach(btn => {
                btn.addEventListener('click', async () => {
                    try {
                        await api.setDefaultAddress(btn.dataset.id);
                        Toast.success('Success', 'Default address updated');
                        await loadAddressesList();
                        await loadSavedAddressesHeader();
                    } catch (err) {
                        Toast.error('Update Failed');
                    }
                });
            });

            // Edit
            document.querySelectorAll('#addresses-list .btn-edit').forEach(btn => {
                btn.addEventListener('click', () => {
                    document.getElementById('address-id').value = btn.dataset.id;
                    document.getElementById('address-label').value = btn.dataset.label;
                    document.getElementById('address-line').value = btn.dataset.line;
                    document.getElementById('address-city').value = btn.dataset.city;
                    document.getElementById('address-zip').value = btn.dataset.zip;
                    
                    document.getElementById('address-modal-title').textContent = 'Edit Saved Address';
                    toggleModal('address-modal', true);
                });
            });

        } catch (e) {
            console.error(e);
        }
    }

    async function handleSaveAddress(e) {
        e.preventDefault();
        const id = document.getElementById('address-id').value;
        
        const payload = {
            label: document.getElementById('address-label').value.trim(),
            address_line: document.getElementById('address-line').value.trim(),
            city: document.getElementById('address-city').value.trim(),
            zip: document.getElementById('address-zip').value.trim()
        };

        try {
            if (id) {
                payload.id = id;
                await api.updateAddress(payload);
                Toast.success('Success', 'Address updated successfully');
            } else {
                await api.addAddress(payload);
                Toast.success('Success', 'New address added successfully');
            }
            toggleModal('address-modal', false);
            await loadAddressesList();
            await loadSavedAddressesHeader();
            if (window.location.hash === '#cart') {
                await loadCartAddressesDropdown();
            }
        } catch (err) {
            Toast.error('Save Address Failed', err.message);
        }
    }

    // ── Review & Rating Submission ──
    async function handleSubmitReview(e) {
        e.preventDefault();
        
        const orderId = document.getElementById('rate-order-id').value;
        const restId = document.getElementById('rate-restaurant-id').value;
        
        const foodRating = document.querySelector('input[name="food_rating"]:checked');
        const deliveryRating = document.querySelector('input[name="delivery_rating"]:checked');
        const comment = document.getElementById('rate-comment').value.trim();

        if (!foodRating || !deliveryRating) {
            Toast.warning('Ratings Required', 'Please rate both food quality and delivery rider');
            return;
        }

        const payload = {
            order_id: orderId,
            restaurant_id: restId,
            food_rating: foodRating.value,
            delivery_rating: deliveryRating.value,
            comment: comment
        };

        try {
            await api.addReview(payload);
            Toast.success('Thank You', 'Your review helps us maintain high quality standards!');
            toggleModal('rate-modal', false);
            await loadOrdersList();
        } catch (err) {
            Toast.error('Submit Failed', err.message);
        }
    }

    // ── Profile Updates ──
    async function handleProfileUpdate(e) {
        e.preventDefault();
        const name = document.getElementById('profile-name').value.trim();
        const email = document.getElementById('profile-email').value.trim();
        const phone = document.getElementById('profile-phone').value.trim();

        try {
            await api.post('auth.php?action=update_profile', { name, email, phone });
            Toast.success('Profile Saved', 'Personal information details updated');
            currentUser.name = name;
            currentUser.email = email;
            currentUser.phone = phone;
            document.getElementById('username-display').textContent = name;
        } catch (err) {
            Toast.error('Update Failed', err.message);
        }
    }

    async function handlePasswordUpdate(e) {
        e.preventDefault();
        const old_password = document.getElementById('pass-old').value;
        const new_password = document.getElementById('pass-new').value;

        try {
            await api.post('auth.php?action=change_password', { old_password, new_password });
            Toast.success('Password Updated', 'Your security credential changed');
            document.getElementById('password-form').reset();
        } catch (err) {
            Toast.error('Password Failed', err.message);
        }
    }

    // ── Support Tickets ──
    async function loadSupportTickets() {
        const container = document.getElementById('support-tickets-list');
        if (!container) return;

        try {
            const res = await api.getTickets();
            const tickets = res.data || [];

            if (tickets.length === 0) {
                container.innerHTML = `<div style="text-align: center; font-size: var(--text-xs); color: var(--color-text-tertiary); padding: var(--space-4) 0;">No active help tickets</div>`;
                return;
            }

            container.innerHTML = tickets.map(t => `
                <div style="padding: var(--space-3); background: var(--color-bg-elevated); border-radius: var(--radius-md); border: 1px solid var(--color-border); display: flex; flex-direction: column; gap: 4px;">
                    <div style="display: flex; justify-content: space-between; align-items: center;">
                        <span style="font-weight: var(--font-weight-semibold); font-size: var(--text-sm);">${t.subject}</span>
                        <span class="badge badge-${t.status === 'resolved' ? 'success' : (t.status === 'open' ? 'danger' : 'warning')}" style="font-size: 8px;">${t.status.toUpperCase()}</span>
                    </div>
                    <p style="font-size: var(--text-xs); color: var(--color-text-secondary); margin-top: 2px;">Issue: ${t.message}</p>
                    ${t.admin_reply ? `
                        <div style="margin-top: 6px; padding: 6px; background: var(--color-bg-secondary); border-radius: var(--radius-sm); font-size: 11px; border-left: 2px solid var(--color-primary);">
                            <span style="font-weight: var(--font-weight-bold); color: var(--color-primary);">Support: </span>${t.admin_reply}
                        </div>
                    ` : ''}
                </div>
            `).join('');
        } catch (e) {
            console.error(e);
        }
    }

    async function openTicketModal() {
        const orderSelect = document.getElementById('ticket-order-id');
        try {
            const res = await api.getOrders();
            const orders = res.data || [];
            
            orderSelect.innerHTML = `<option value="">-- No Order Selected --</option>` + orders.slice(0, 10).map(o => `
                <option value="${o.id}">Order #${o.order_number} (${o.restaurant_name})</option>
            `).join('');

            document.getElementById('ticket-form').reset();
            toggleModal('ticket-modal', true);
        } catch (e) {
            console.error(e);
        }
    }

    async function handleSubmitTicket(e) {
        e.preventDefault();
        const orderId = document.getElementById('ticket-order-id').value;
        const subject = document.getElementById('ticket-subject').value.trim();
        const message = document.getElementById('ticket-message').value.trim();

        const payload = {
            subject,
            message
        };
        if (orderId) payload.order_id = orderId;

        try {
            await api.createTicket(payload);
            Toast.success('Success', 'Support ticket opened successfully');
            toggleModal('ticket-modal', false);
            await loadSupportTickets();
        } catch (err) {
            Toast.error('Submit Failed', err.message);
        }
    }

    // ── Subscription Management ──
    async function loadSubscriptionStatus() {
        try {
            const res = await api.getMySubscription();
            const subscription = res.data;
            
            const badge = document.getElementById('active-subscription-badge');
            const currentInfo = document.getElementById('current-subscription-info');
            const currentSubscriptionCard = currentInfo.closest('.card');
            const plansContainer = document.getElementById('subscription-plans-container');
            const activeDetails = document.getElementById('active-subscription-details');
            
            if (subscription) {
                // Has active subscription
                badge.classList.remove('hidden');
                if (subscription.status === 'trialing') {
                    badge.textContent = 'Trialing';
                    badge.classList.remove('badge-success');
                    badge.classList.add('badge-warning');
                } else {
                    badge.textContent = 'Active';
                    badge.classList.remove('badge-warning');
                    badge.classList.add('badge-success');
                }
                currentInfo.classList.add('hidden');
                currentSubscriptionCard.classList.add('hidden');
                plansContainer.classList.add('hidden');
                activeDetails.classList.remove('hidden');
                
                document.getElementById('active-plan-name').textContent = subscription.plan_name;
                document.getElementById('active-plan-type').textContent = subscription.plan_type.charAt(0).toUpperCase() + subscription.plan_type.slice(1) + ' Plan';
                document.getElementById('active-start-date').textContent = Utils.formatDate(subscription.start_date);
                document.getElementById('active-end-date').textContent = Utils.formatDate(subscription.end_date);
                document.getElementById('active-amount').textContent = Utils.currency(subscription.amount);
                
                const benefitsList = document.getElementById('active-benefits-list');
                benefitsList.innerHTML = subscription.benefits.map(benefit => `
                    <li style="display: flex; align-items: center; gap: var(--space-2); font-size: var(--text-sm);">
                        <i class="fa-solid fa-check" style="color: var(--color-success);"></i>
                        <span>${benefit}</span>
                    </li>
                `).join('');
            } else {
                // No active subscription
                badge.classList.add('hidden');
                currentInfo.classList.remove('hidden');
                currentSubscriptionCard.classList.remove('hidden');
                plansContainer.classList.add('hidden');
                activeDetails.classList.add('hidden');
            }
        } catch (err) {
            console.error('Failed to load subscription status:', err);
        }
    }

    async function loadSubscriptionPlans() {
        try {
            const res = await api.getSubscriptionPlans();
            const plans = res.data;
            
            const plansGrid = document.getElementById('plans-grid');
            plansGrid.innerHTML = plans.map(plan => `
                <div class="card" style="padding: var(--space-5); border: 1px solid var(--color-border); background: var(--color-bg-secondary); display: flex; flex-direction: column;">
                    <div style="text-align: center; margin-bottom: var(--space-4);">
                        <h4 style="font-size: var(--text-lg); font-weight: var(--font-weight-bold); margin-bottom: var(--space-2);">${plan.name}</h4>
                        <div style="font-size: 2rem; font-weight: var(--font-weight-extrabold); color: var(--color-primary);">
                            ${Utils.currency(plan.price)}
                            <span style="font-size: var(--text-sm); font-weight: var(--font-weight-normal); color: var(--color-text-secondary);">/${plan.plan_type}</span>
                        </div>
                        ${plan.discount_percentage > 0 ? `
                            <span class="badge badge-success" style="font-size: 10px; margin-top: var(--space-2);">Save ${plan.discount_percentage}%</span>
                        ` : ''}
                    </div>
                    <ul style="list-style: none; padding: 0; margin: 0 0 var(--space-4) 0; display: flex; flex-direction: column; gap: var(--space-2); flex: 1;">
                        ${plan.benefits.map(benefit => `
                            <li style="display: flex; align-items: center; gap: var(--space-2); font-size: var(--text-sm);">
                                <i class="fa-solid fa-check" style="color: var(--color-success);"></i>
                                <span>${benefit}</span>
                            </li>
                        `).join('')}
                    </ul>
                    <button class="btn btn-primary purchase-plan-btn" data-plan-type="${plan.plan_type}" data-plan-name="${plan.name}" data-plan-price="${plan.price}" style="width: 100%;">Subscribe Now</button>
                </div>
            `).join('');
            
            // Bind purchase buttons to open payment modal
            document.querySelectorAll('.purchase-plan-btn').forEach(btn => {
                btn.addEventListener('click', () => openSubscriptionPaymentModal(btn.dataset.planType, btn.dataset.planName, btn.dataset.planPrice));
            });
        } catch (err) {
            console.error('Failed to load subscription plans:', err);
        }
    }

    function openSubscriptionPaymentModal(planType, planName, planPrice) {
        document.getElementById('subscription-plan-type').value = planType;
        document.getElementById('subscription-plan-name').value = planName;
        document.getElementById('subscription-plan-price').value = planPrice;
        document.getElementById('payment-plan-name').textContent = planName;
        document.getElementById('payment-plan-price').textContent = Utils.currency(parseFloat(planPrice));
        document.getElementById('subscription-payment-form').reset();
        toggleModal('subscription-payment-modal', true);
    }

    async function handleSubscriptionPayment(e) {
        e.preventDefault();
        const planType = document.getElementById('subscription-plan-type').value;
        const planName = document.getElementById('subscription-plan-name').value;
        const paymentMethod = document.querySelector('input[name="payment_method"]:checked').value;
        
        // Simulate payment processing
        const submitBtn = document.getElementById('subscription-payment-submit-btn');
        submitBtn.disabled = true;
        submitBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Processing...';
        
        setTimeout(async () => {
            try {
                // Purchase subscription
                await api.purchaseSubscription({ plan_type: planType, payment_method: paymentMethod });
                
                // Close payment modal
                toggleModal('subscription-payment-modal', false);
                
                // Show success modal
                document.getElementById('success-plan-name').textContent = planName;
                toggleModal('subscription-success-modal', true);
                
                // Update subscription status
                await loadSubscriptionStatus();
                
            } catch (err) {
                Toast.error('Payment Failed', err.message);
                submitBtn.disabled = false;
                submitBtn.textContent = 'Pay Now';
            }
        }, 2000); // Simulate 2 second payment processing
    }

    async function handleCancelSubscription() {
        if (!Utils.confirm('Are you sure you want to cancel your subscription? You will lose all premium benefits immediately.')) {
            return;
        }
        
        try {
            await api.cancelSubscription();
            Toast.success('Cancelled', 'Subscription cancelled successfully');
            await loadSubscriptionStatus();
        } catch (err) {
            Toast.error('Cancel Failed', err.message);
        }
    }

    // ── Notifications Poller ──
    async function loadNotifications() {
        const list = document.getElementById('notifications-list');
        const badge = document.getElementById('notif-badge');
        if (!list || !badge) return;

        try {
            const res = await api.getNotifications();
            const notifs = res.data || [];
            const unread = notifs.filter(n => parseInt(n.is_read) === 0);

            // Update badge count
            if (unread.length > 0) {
                badge.textContent = unread.length;
                badge.classList.remove('hidden');
            } else {
                badge.classList.add('hidden');
            }

            if (notifs.length === 0) {
                list.innerHTML = `
                    <div style="padding: var(--space-4); text-align: center; color: var(--color-text-tertiary); font-size: var(--text-sm);">
                        No notifications
                    </div>
                `;
                return;
            }

            list.innerHTML = notifs.map(n => `
                <div style="padding: var(--space-3) var(--space-4); border-bottom: 1px solid var(--color-border); background: ${parseInt(n.is_read) === 0 ? 'rgba(255, 107, 53, 0.05)' : 'none'};" data-id="${n.id}">
                    <div style="font-weight: var(--font-weight-semibold); font-size: var(--text-xs); color: var(--color-text-primary);">${n.title}</div>
                    <div style="font-size: 11px; color: var(--color-text-secondary); margin-top: 2px;">${n.message}</div>
                    <div style="font-size: 9px; color: var(--color-text-tertiary); margin-top: 4px;">${Utils.timeAgo(n.created_at)}</div>
                </div>
            `).join('');

            // Click marked as read
            list.querySelectorAll('[data-id]').forEach(el => {
                el.addEventListener('click', async () => {
                    const id = el.dataset.id;
                    try {
                        await api.markNotifRead(id);
                        await loadNotifications();
                    } catch (e) {}
                });
            });

        } catch (e) {
            console.error(e);
        }
    }

    function initNotificationsPoller() {
        // Initially fetch
        loadNotifications();
        
        // Poll notifications every 10 seconds
        setInterval(loadNotifications, 10000);
    }

    // ── Helper Status classes ──
    function getStatusBadgeType(status) {
        const map = {
            placed: 'info',
            confirmed: 'info',
            preparing: 'warning',
            ready: 'warning',
            picked_up: 'primary',
            on_the_way: 'primary',
            delivered: 'success',
            cancelled: 'danger'
        };
        return map[status] || 'secondary';
    }

    function getStatusLabel(status) {
        return status.toUpperCase().replace('_', ' ');
    }

    function cleanupTrackingInterval() {
        if (trackingInterval) {
            clearInterval(trackingInterval);
            trackingInterval = null;
        }
    }
});
