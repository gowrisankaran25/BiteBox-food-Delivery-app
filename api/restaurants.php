<?php
require_once __DIR__ . '/config.php';

$action = getAction();

switch ($action) {
    case 'list':
        listRestaurants();
        break;
    case 'get':
        getRestaurant();
        break;
    case 'search':
        searchRestaurants();
        break;
    case 'create':
        createRestaurant();
        break;
    case 'update':
        updateRestaurant();
        break;
    case 'toggle_status':
        toggleStatus();
        break;
    case 'my_restaurant':
        myRestaurant();
        break;
    default:
        sendError('Invalid action');
}

// ============================================================
// LIST — Get all active restaurants with optional filters
// ============================================================
function listRestaurants() {
    $db = getDB();
    [$page, $perPage, $offset] = getPaginationParams();

    $cuisine  = getParam('cuisine');
    $rating   = getParam('rating');
    $search   = getParam('search');
    $featured = getParam('featured');

    $where  = [];
    $params = [];

    if (!isset($_SESSION['user_role']) || $_SESSION['user_role'] !== 'admin') {
        $where[] = 'r.is_active = 1';
    } else {
        $isActive = getParam('is_active');
        if ($isActive !== null && $isActive !== '') {
            $where[] = 'r.is_active = :is_active';
            $params[':is_active'] = (int)$isActive;
        }
    }

    if ($cuisine) {
        $where[]  = 'r.cuisine LIKE :cuisine';
        $params[':cuisine'] = "%{$cuisine}%";
    }

    if ($rating) {
        $where[]  = 'r.rating >= :rating';
        $params[':rating'] = (float)$rating;
    }

    if ($search) {
        $where[]  = '(r.name LIKE :search OR r.cuisine LIKE :search2)';
        $params[':search']  = "%{$search}%";
        $params[':search2'] = "%{$search}%";
    }

    if ($featured !== null && $featured !== '') {
        $where[]  = 'r.is_featured = :featured';
        $params[':featured'] = (int)$featured;
    }

    $whereSQL = !empty($where) ? implode(' AND ', $where) : '1=1';

    // Count total
    $countStmt = $db->prepare("SELECT COUNT(*) FROM restaurants r WHERE {$whereSQL}");
    $countStmt->execute($params);
    $total = $countStmt->fetchColumn();

    // Fetch paginated
    $sql = "SELECT r.*, u.name as owner_name, u.email as owner_email,
                   (SELECT COUNT(*) FROM reviews rv WHERE rv.restaurant_id = r.id) as review_count
            FROM restaurants r
            LEFT JOIN users u ON r.owner_id = u.id
            WHERE {$whereSQL}
            ORDER BY r.is_featured DESC, r.rating DESC
            LIMIT :limit OFFSET :offset";

    $stmt = $db->prepare($sql);
    foreach ($params as $key => $val) {
        $stmt->bindValue($key, $val);
    }
    $stmt->bindValue(':limit', $perPage, PDO::PARAM_INT);
    $stmt->bindValue(':offset', $offset, PDO::PARAM_INT);
    $stmt->execute();

    $restaurants = $stmt->fetchAll();

    // Parse operating_hours JSON
    foreach ($restaurants as &$r) {
        if ($r['operating_hours'] && is_string($r['operating_hours'])) {
            $r['operating_hours'] = json_decode($r['operating_hours'], true);
        }
    }

    sendPaginated($restaurants, $total, $page, $perPage);
}

// ============================================================
// GET — Single restaurant by ID with avg rating
// ============================================================
function getRestaurant() {
    $db = getDB();
    $id = getParam('id');
    if (!$id) sendError('Restaurant ID is required');

    $sql = "SELECT r.*, u.name as owner_name, u.email as owner_email, u.phone as owner_phone,
                   (SELECT AVG(rv.food_rating) FROM reviews rv WHERE rv.restaurant_id = r.id) as avg_rating,
                   (SELECT COUNT(*) FROM reviews rv WHERE rv.restaurant_id = r.id) as review_count,
                   (SELECT COUNT(*) FROM orders o WHERE o.restaurant_id = r.id AND o.status = 'delivered') as total_orders
            FROM restaurants r
            LEFT JOIN users u ON r.owner_id = u.id
            WHERE r.id = :id";

    $stmt = $db->prepare($sql);
    $stmt->execute([':id' => $id]);
    $restaurant = $stmt->fetch();

    if (!$restaurant) sendError('Restaurant not found', 404);

    // Parse operating_hours JSON
    if ($restaurant['operating_hours'] && is_string($restaurant['operating_hours'])) {
        $restaurant['operating_hours'] = json_decode($restaurant['operating_hours'], true);
    }

    // Get menu items count
    $menuStmt = $db->prepare("SELECT COUNT(*) FROM menu_items WHERE restaurant_id = :id");
    $menuStmt->execute([':id' => $id]);
    $restaurant['menu_count'] = $menuStmt->fetchColumn();

    sendSuccess($restaurant);
}

// ============================================================
// SEARCH — Full text search on restaurants and menu items
// ============================================================
function searchRestaurants() {
    $db = getDB();
    $q = getParam('q');
    if (!$q) sendError('Search query is required');

    [$page, $perPage, $offset] = getPaginationParams();

    $searchTerm = "%{$q}%";

    // Search in restaurant names, cuisine, and menu item names
    $sql = "SELECT DISTINCT r.*, u.name as owner_name
            FROM restaurants r
            LEFT JOIN users u ON r.owner_id = u.id
            LEFT JOIN menu_items mi ON mi.restaurant_id = r.id
            WHERE r.is_active = 1
              AND (r.name LIKE :q1 OR r.cuisine LIKE :q2 OR r.description LIKE :q3 OR mi.name LIKE :q4)
            ORDER BY r.rating DESC
            LIMIT :limit OFFSET :offset";

    $stmt = $db->prepare($sql);
    $stmt->bindValue(':q1', $searchTerm);
    $stmt->bindValue(':q2', $searchTerm);
    $stmt->bindValue(':q3', $searchTerm);
    $stmt->bindValue(':q4', $searchTerm);
    $stmt->bindValue(':limit', $perPage, PDO::PARAM_INT);
    $stmt->bindValue(':offset', $offset, PDO::PARAM_INT);
    $stmt->execute();

    $restaurants = $stmt->fetchAll();

    // Count total
    $countSQL = "SELECT COUNT(DISTINCT r.id)
                 FROM restaurants r
                 LEFT JOIN menu_items mi ON mi.restaurant_id = r.id
                 WHERE r.is_active = 1
                   AND (r.name LIKE :q1 OR r.cuisine LIKE :q2 OR r.description LIKE :q3 OR mi.name LIKE :q4)";

    $countStmt = $db->prepare($countSQL);
    $countStmt->bindValue(':q1', $searchTerm);
    $countStmt->bindValue(':q2', $searchTerm);
    $countStmt->bindValue(':q3', $searchTerm);
    $countStmt->bindValue(':q4', $searchTerm);
    $countStmt->execute();
    $total = $countStmt->fetchColumn();

    // Parse operating_hours
    foreach ($restaurants as &$r) {
        if ($r['operating_hours'] && is_string($r['operating_hours'])) {
            $r['operating_hours'] = json_decode($r['operating_hours'], true);
        }
    }

    sendPaginated($restaurants, $total, $page, $perPage);
}

// ============================================================
// CREATE — New restaurant (restaurant owners only)
// ============================================================
function createRestaurant() {
    $userId = requireRole('restaurant');
    $db = getDB();

    requireParams(['name', 'cuisine', 'address']);

    $name        = sanitize(getParam('name'));
    $description = sanitize(getParam('description', ''));
    $cuisine     = sanitize(getParam('cuisine'));
    $address     = sanitize(getParam('address'));
    $lat         = getParam('lat', 28.6139);
    $lng         = getParam('lng', 77.2090);
    $logo        = getParam('logo', null);
    $coverImage  = getParam('cover_image', null);
    $deliveryTime = sanitize(getParam('delivery_time', '30-40 min'));
    $minOrder    = getParam('min_order', 99.00);
    $deliveryFee = getParam('delivery_fee', 30.00);
    $operatingHours = getParam('operating_hours');

    // Check if owner already has a restaurant
    $check = $db->prepare("SELECT id FROM restaurants WHERE owner_id = :oid");
    $check->execute([':oid' => $userId]);
    if ($check->fetch()) {
        sendError('You already have a restaurant registered');
    }

    $opHoursJSON = $operatingHours ? (is_string($operatingHours) ? $operatingHours : json_encode($operatingHours)) : null;

    $sql = "INSERT INTO restaurants (owner_id, name, description, cuisine, address, lat, lng, logo, cover_image, delivery_time, min_order, delivery_fee, operating_hours)
            VALUES (:owner_id, :name, :description, :cuisine, :address, :lat, :lng, :logo, :cover_image, :delivery_time, :min_order, :delivery_fee, :operating_hours)";

    $stmt = $db->prepare($sql);
    $stmt->execute([
        ':owner_id'        => $userId,
        ':name'            => $name,
        ':description'     => $description,
        ':cuisine'         => $cuisine,
        ':address'         => $address,
        ':lat'             => $lat,
        ':lng'             => $lng,
        ':logo'            => $logo,
        ':cover_image'     => $coverImage,
        ':delivery_time'   => $deliveryTime,
        ':min_order'       => $minOrder,
        ':delivery_fee'    => $deliveryFee,
        ':operating_hours' => $opHoursJSON
    ]);

    $restaurantId = $db->lastInsertId();
    sendSuccess(['id' => $restaurantId], 'Restaurant created successfully', 201);
}

// ============================================================
// UPDATE — Update restaurant fields
// ============================================================
function updateRestaurant() {
    $userId = requireRole(['restaurant', 'admin']);
    $db = getDB();

    $id = getParam('id');
    if (!$id) sendError('Restaurant ID is required');

    // Verify ownership (unless admin)
    if ($_SESSION['user_role'] === 'restaurant') {
        $check = $db->prepare("SELECT id FROM restaurants WHERE id = :id AND owner_id = :oid");
        $check->execute([':id' => $id, ':oid' => $userId]);
        if (!$check->fetch()) {
            sendError('You can only update your own restaurant', 403);
        }
    }

    $fields = [];
    $params = [':id' => $id];

    $allowedFields = ['name', 'description', 'cuisine', 'address', 'lat', 'lng', 'logo',
                      'cover_image', 'delivery_time', 'min_order', 'delivery_fee', 'is_featured'];

    foreach ($allowedFields as $field) {
        $value = getParam($field);
        if ($value !== null) {
            $fields[] = "{$field} = :{$field}";
            $params[":{$field}"] = sanitize($value);
        }
    }

    // Handle operating_hours separately (JSON)
    $opHours = getParam('operating_hours');
    if ($opHours !== null) {
        $fields[] = "operating_hours = :operating_hours";
        $params[':operating_hours'] = is_string($opHours) ? $opHours : json_encode($opHours);
    }

    // Handle is_active toggle by restaurant owner
    $isActive = getParam('is_active');
    if ($isActive !== null) {
        $fields[] = "is_active = :is_active";
        $params[':is_active'] = (int)$isActive;
    }

    if (empty($fields)) sendError('No fields to update');

    $sql = "UPDATE restaurants SET " . implode(', ', $fields) . " WHERE id = :id";
    $stmt = $db->prepare($sql);
    $stmt->execute($params);

    sendSuccess(null, 'Restaurant updated successfully');
}

// ============================================================
// TOGGLE STATUS — Admin only
// ============================================================
function toggleStatus() {
    requireRole('admin');
    $db = getDB();

    $id = getParam('id');
    $isActive = getParam('is_active');

    if (!$id) sendError('Restaurant ID is required');
    if ($isActive === null) sendError('Status is required');

    $stmt = $db->prepare("UPDATE restaurants SET is_active = :status WHERE id = :id");
    $stmt->execute([':status' => (int)$isActive, ':id' => $id]);

    if ($stmt->rowCount() === 0) sendError('Restaurant not found', 404);

    sendSuccess(null, 'Restaurant status updated');
}

// ============================================================
// MY RESTAURANT — Get restaurant for current owner
// ============================================================
function myRestaurant() {
    $userId = requireRole('restaurant');
    $db = getDB();

    $sql = "SELECT r.*, u.name as owner_name, u.email as owner_email, u.phone as owner_phone,
                   (SELECT AVG(rv.food_rating) FROM reviews rv WHERE rv.restaurant_id = r.id) as avg_rating,
                   (SELECT COUNT(*) FROM reviews rv WHERE rv.restaurant_id = r.id) as review_count,
                   (SELECT COUNT(*) FROM orders o WHERE o.restaurant_id = r.id AND o.status = 'delivered') as total_orders
            FROM restaurants r
            LEFT JOIN users u ON r.owner_id = u.id
            WHERE r.owner_id = :owner_id
            LIMIT 1";

    $stmt = $db->prepare($sql);
    $stmt->execute([':owner_id' => $userId]);
    $restaurant = $stmt->fetch();

    if (!$restaurant) sendError('No restaurant found for this account', 404);

    // Parse operating_hours
    if ($restaurant['operating_hours'] && is_string($restaurant['operating_hours'])) {
        $restaurant['operating_hours'] = json_decode($restaurant['operating_hours'], true);
    }

    // Today's stats
    $today = date('Y-m-d');
    $statsSQL = "SELECT
                    COUNT(*) as today_orders,
                    COALESCE(SUM(total), 0) as today_revenue,
                    SUM(CASE WHEN status IN ('placed','confirmed') THEN 1 ELSE 0 END) as pending_orders,
                    SUM(CASE WHEN status = 'preparing' THEN 1 ELSE 0 END) as preparing_orders,
                    SUM(CASE WHEN status = 'ready' THEN 1 ELSE 0 END) as ready_orders,
                    SUM(CASE WHEN status = 'delivered' THEN 1 ELSE 0 END) as delivered_orders,
                    SUM(CASE WHEN status = 'cancelled' THEN 1 ELSE 0 END) as cancelled_orders
                 FROM orders
                 WHERE restaurant_id = :rid AND DATE(placed_at) = :today";

    $statsStmt = $db->prepare($statsSQL);
    $statsStmt->execute([':rid' => $restaurant['id'], ':today' => $today]);
    $restaurant['today_stats'] = $statsStmt->fetch();

    // Last 7 days revenue
    $revenueSQL = "SELECT DATE(placed_at) as date, COALESCE(SUM(total), 0) as revenue, COUNT(*) as order_count
                   FROM orders
                   WHERE restaurant_id = :rid
                     AND status NOT IN ('cancelled')
                     AND placed_at >= DATE_SUB(CURDATE(), INTERVAL 7 DAY)
                   GROUP BY DATE(placed_at)
                   ORDER BY date ASC";

    $revStmt = $db->prepare($revenueSQL);
    $revStmt->execute([':rid' => $restaurant['id']]);
    $restaurant['revenue_chart'] = $revStmt->fetchAll();

    // Order status breakdown
    $breakdownSQL = "SELECT status, COUNT(*) as count
                     FROM orders
                     WHERE restaurant_id = :rid
                     GROUP BY status";

    $bdStmt = $db->prepare($breakdownSQL);
    $bdStmt->execute([':rid' => $restaurant['id']]);
    $restaurant['order_breakdown'] = $bdStmt->fetchAll();

    // Popular items
    $popSQL = "SELECT oi.name, SUM(oi.quantity) as total_ordered, oi.price
               FROM order_items oi
               JOIN orders o ON oi.order_id = o.id
               WHERE o.restaurant_id = :rid AND o.status != 'cancelled'
               GROUP BY oi.name, oi.price
               ORDER BY total_ordered DESC
               LIMIT 5";

    $popStmt = $db->prepare($popSQL);
    $popStmt->execute([':rid' => $restaurant['id']]);
    $restaurant['popular_items'] = $popStmt->fetchAll();

    // Recent orders
    $recentSQL = "SELECT o.*, u.name as customer_name,
                         (SELECT COUNT(*) FROM order_items oi WHERE oi.order_id = o.id) as items_count
                  FROM orders o
                  LEFT JOIN users u ON o.customer_id = u.id
                  WHERE o.restaurant_id = :rid
                  ORDER BY o.placed_at DESC
                  LIMIT 5";

    $recentStmt = $db->prepare($recentSQL);
    $recentStmt->execute([':rid' => $restaurant['id']]);
    $restaurant['recent_orders'] = $recentStmt->fetchAll();

    sendSuccess($restaurant);
}
