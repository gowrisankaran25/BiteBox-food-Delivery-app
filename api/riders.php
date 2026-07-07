<?php
require_once __DIR__ . '/config.php';

$action = getAction();

switch ($action) {

    // ─── List all riders (admin) ───────────────────────────────
    case 'list':
        $userId = requireRole('admin');
        $db = getDB();

        [$page, $perPage, $offset] = getPaginationParams();

        $countStmt = $db->query("SELECT COUNT(*) FROM riders r JOIN users u ON r.user_id = u.id");
        $total = $countStmt->fetchColumn();

        $stmt = $db->prepare("
            SELECT r.*, u.name, u.email, u.phone, u.status AS user_status, u.avatar, u.created_at AS joined_at
            FROM riders r
            JOIN users u ON r.user_id = u.id
            ORDER BY r.id DESC
            LIMIT :limit OFFSET :offset
        ");
        $stmt->bindValue(':limit', $perPage, PDO::PARAM_INT);
        $stmt->bindValue(':offset', $offset, PDO::PARAM_INT);
        $stmt->execute();
        $riders = $stmt->fetchAll();

        sendPaginated($riders, $total, $page, $perPage);
        break;

    // ─── Verify rider (admin) ──────────────────────────────────
    case 'verify':
        $userId = requireRole('admin');
        $db = getDB();
        $riderId = getParam('id');
        $isVerified = getParam('is_verified');

        if (!$riderId) sendError('Rider ID is required');
        if ($isVerified === null) sendError('Verification status is required');

        $stmt = $db->prepare("UPDATE riders SET is_verified = :verified WHERE user_id = :id");
        $stmt->execute([':verified' => (int)$isVerified, ':id' => $riderId]);

        sendSuccess(null, 'Rider verification status updated');
        break;

    // ─── Rider stats ───────────────────────────────────────────
    case 'stats':
        $userId = requireRole('rider');
        $db = getDB();

        // Get rider record
        $rider = $db->prepare("SELECT * FROM riders WHERE user_id = :uid");
        $rider->execute([':uid' => $userId]);
        $riderData = $rider->fetch();

        if (!$riderData) {
            sendError('Rider profile not found', 404);
        }

        // Today's deliveries count
        $todayDeliveries = $db->prepare("
            SELECT COUNT(*) FROM orders
            WHERE rider_id = :uid AND status = 'delivered'
            AND DATE(delivered_at) = CURDATE()
        ");
        $todayDeliveries->execute([':uid' => $userId]);
        $todayCount = $todayDeliveries->fetchColumn();

        // Today's earnings (₹50 per delivery base + delivery_fee)
        $todayEarnings = $db->prepare("
            SELECT COALESCE(SUM(delivery_fee), 0) FROM orders
            WHERE rider_id = :uid AND status = 'delivered'
            AND DATE(delivered_at) = CURDATE()
        ");
        $todayEarnings->execute([':uid' => $userId]);
        $todayEarn = $todayEarnings->fetchColumn();

        // This week's earnings
        $weekEarnings = $db->prepare("
            SELECT COALESCE(SUM(delivery_fee), 0) FROM orders
            WHERE rider_id = :uid AND status = 'delivered'
            AND YEARWEEK(delivered_at, 1) = YEARWEEK(CURDATE(), 1)
        ");
        $weekEarnings->execute([':uid' => $userId]);
        $weekEarn = $weekEarnings->fetchColumn();

        // This month's earnings
        $monthEarnings = $db->prepare("
            SELECT COALESCE(SUM(delivery_fee), 0) FROM orders
            WHERE rider_id = :uid AND status = 'delivered'
            AND MONTH(delivered_at) = MONTH(CURDATE()) AND YEAR(delivered_at) = YEAR(CURDATE())
        ");
        $monthEarnings->execute([':uid' => $userId]);
        $monthEarn = $monthEarnings->fetchColumn();

        // Average delivery time (in minutes) for today
        $avgTime = $db->prepare("
            SELECT AVG(TIMESTAMPDIFF(MINUTE, picked_up_at, delivered_at)) FROM orders
            WHERE rider_id = :uid AND status = 'delivered'
            AND DATE(delivered_at) = CURDATE()
            AND picked_up_at IS NOT NULL
        ");
        $avgTime->execute([':uid' => $userId]);
        $avgDeliveryTime = round($avgTime->fetchColumn() ?? 0);

        // Average rating for rider
        $avgRating = $db->prepare("
            SELECT AVG(delivery_rating) FROM reviews
            WHERE rider_id = :uid AND delivery_rating IS NOT NULL
        ");
        $avgRating->execute([':uid' => $userId]);
        $avgRat = round($avgRating->fetchColumn() ?? 0, 1);

        // Last 7 days earnings for chart
        $chartData = $db->prepare("
            SELECT DATE(delivered_at) AS day, COALESCE(SUM(delivery_fee), 0) AS earnings, COUNT(*) AS deliveries
            FROM orders
            WHERE rider_id = :uid AND status = 'delivered'
            AND delivered_at >= DATE_SUB(CURDATE(), INTERVAL 6 DAY)
            GROUP BY DATE(delivered_at)
            ORDER BY day ASC
        ");
        $chartData->execute([':uid' => $userId]);
        $chart = $chartData->fetchAll();

        sendSuccess([
            'rider'              => $riderData,
            'today_deliveries'   => (int)$todayCount,
            'today_earnings'     => (float)$todayEarn,
            'week_earnings'      => (float)$weekEarn,
            'month_earnings'     => (float)$monthEarn,
            'all_time_earnings'  => (float)$riderData['total_earnings'],
            'total_deliveries'   => (int)$riderData['total_deliveries'],
            'avg_delivery_time'  => (int)$avgDeliveryTime,
            'avg_rating'         => (float)($avgRat ?: $riderData['avg_rating']),
            'chart_data'         => $chart
        ]);
        break;

    // ─── Toggle online/offline ─────────────────────────────────
    case 'toggle_online':
        $userId = requireRole('rider');
        $db = getDB();

        $isOnline = getParam('is_online');
        if ($isOnline === null) {
            sendError('is_online parameter required');
        }
        $isOnline = (int)$isOnline;

        $stmt = $db->prepare("UPDATE riders SET is_online = :online WHERE user_id = :uid");
        $stmt->execute([':online' => $isOnline, ':uid' => $userId]);

        sendSuccess(['is_online' => $isOnline], $isOnline ? 'You are now online' : 'You are now offline');
        break;

    // ─── Update location ───────────────────────────────────────
    case 'update_location':
        $userId = requireRole('rider');
        $db = getDB();

        requireParams(['lat', 'lng']);
        $lat = getParam('lat');
        $lng = getParam('lng');

        $stmt = $db->prepare("UPDATE riders SET current_lat = :lat, current_lng = :lng WHERE user_id = :uid");
        $stmt->execute([':lat' => $lat, ':lng' => $lng, ':uid' => $userId]);

        sendSuccess(null, 'Location updated');
        break;

    // ─── Available orders ──────────────────────────────────────
    case 'available_orders':
        $userId = requireRole('rider');
        $db = getDB();

        $stmt = $db->prepare("
            SELECT o.id, o.order_number, o.status, o.subtotal, o.delivery_fee, o.total,
                   o.delivery_address, o.placed_at, o.payment_method,
                   r.name AS restaurant_name, r.address AS restaurant_address,
                   r.lat AS restaurant_lat, r.lng AS restaurant_lng,
                   u.name AS customer_name, u.phone AS customer_phone,
                   (SELECT COUNT(*) FROM order_items WHERE order_id = o.id) AS items_count
            FROM orders o
            JOIN restaurants r ON o.restaurant_id = r.id
            JOIN users u ON o.customer_id = u.id
            WHERE o.rider_id IS NULL
            AND o.status IN ('confirmed', 'ready', 'preparing')
            ORDER BY o.placed_at DESC
        ");
        $stmt->execute();
        $orders = $stmt->fetchAll();

        sendSuccess($orders);
        break;

    // ─── Accept delivery ───────────────────────────────────────
    case 'accept_delivery':
        $userId = requireRole('rider');
        $db = getDB();

        requireParams(['order_id']);
        $orderId = getParam('order_id');

        // Check if order is still available
        $check = $db->prepare("SELECT id, status FROM orders WHERE id = :id AND rider_id IS NULL");
        $check->execute([':id' => $orderId]);
        $order = $check->fetch();

        if (!$order) {
            sendError('Order is no longer available or already assigned');
        }

        // Assign rider to order
        $stmt = $db->prepare("
            UPDATE orders SET rider_id = :uid, 
            status = CASE WHEN status IN ('confirmed', 'preparing', 'ready') THEN status ELSE status END
            WHERE id = :id AND rider_id IS NULL
        ");
        $stmt->execute([':uid' => $userId, ':id' => $orderId]);

        if ($stmt->rowCount() === 0) {
            sendError('Failed to accept. Order may have been taken by another rider.');
        }

        sendSuccess(['order_id' => $orderId], 'Delivery accepted successfully');
        break;

    // ─── My deliveries (history) ───────────────────────────────
    case 'my_deliveries':
        $userId = requireRole('rider');
        $db = getDB();

        [$page, $perPage, $offset] = getPaginationParams();

        $countStmt = $db->prepare("SELECT COUNT(*) FROM orders WHERE rider_id = :uid");
        $countStmt->execute([':uid' => $userId]);
        $total = $countStmt->fetchColumn();

        $stmt = $db->prepare("
            SELECT o.id, o.order_number, o.status, o.delivery_fee, o.total,
                   o.delivery_address, o.placed_at, o.delivered_at,
                   r.name AS restaurant_name,
                   rv.delivery_rating
            FROM orders o
            JOIN restaurants r ON o.restaurant_id = r.id
            LEFT JOIN reviews rv ON rv.order_id = o.id
            WHERE o.rider_id = :uid
            ORDER BY o.placed_at DESC
            LIMIT :limit OFFSET :offset
        ");
        $stmt->bindValue(':uid', $userId, PDO::PARAM_INT);
        $stmt->bindValue(':limit', $perPage, PDO::PARAM_INT);
        $stmt->bindValue(':offset', $offset, PDO::PARAM_INT);
        $stmt->execute();
        $deliveries = $stmt->fetchAll();

        sendPaginated($deliveries, $total, $page, $perPage);
        break;

    // ─── Current active delivery ───────────────────────────────
    case 'current_delivery':
        $userId = requireRole('rider');
        $db = getDB();

        $stmt = $db->prepare("
            SELECT o.id, o.order_number, o.status, o.subtotal, o.delivery_fee, o.total,
                   o.delivery_address, o.payment_method, o.placed_at,
                   o.confirmed_at, o.preparing_at, o.ready_at, o.picked_up_at,
                   o.special_instructions,
                   r.name AS restaurant_name, r.address AS restaurant_address,
                   r.lat AS restaurant_lat, r.lng AS restaurant_lng, ro.phone AS restaurant_phone,
                   u.name AS customer_name, u.phone AS customer_phone,
                   a.lat AS delivery_lat, a.lng AS delivery_lng
            FROM orders o
            JOIN restaurants r ON o.restaurant_id = r.id
            LEFT JOIN users ro ON r.owner_id = ro.id
            JOIN users u ON o.customer_id = u.id
            LEFT JOIN addresses a ON o.address_id = a.id
            WHERE o.rider_id = :uid
            AND o.status NOT IN ('delivered', 'cancelled')
            ORDER BY o.placed_at DESC
            LIMIT 1
        ");
        $stmt->execute([':uid' => $userId]);
        $delivery = $stmt->fetch();

        if ($delivery) {
            // Get order items
            $items = $db->prepare("SELECT name, price, quantity FROM order_items WHERE order_id = :oid");
            $items->execute([':oid' => $delivery['id']]);
            $delivery['items'] = $items->fetchAll();
        }

        sendSuccess($delivery ?: null);
        break;

    // ─── Update rider profile ──────────────────────────────────
    case 'update_profile':
        $userId = requireRole('rider');
        $db = getDB();

        $vehicleType = getParam('vehicle_type');
        $licensePlate = getParam('license_plate');

        $fields = [];
        $params = [':uid' => $userId];

        if ($vehicleType !== null) {
            $allowed = ['bicycle', 'motorcycle', 'car'];
            if (!in_array($vehicleType, $allowed)) {
                sendError('Invalid vehicle type');
            }
            $fields[] = "vehicle_type = :vtype";
            $params[':vtype'] = $vehicleType;
        }

        if ($licensePlate !== null) {
            $fields[] = "license_plate = :plate";
            $params[':plate'] = sanitize($licensePlate);
        }

        if (empty($fields)) {
            sendError('No fields to update');
        }

        $sql = "UPDATE riders SET " . implode(', ', $fields) . " WHERE user_id = :uid";
        $stmt = $db->prepare($sql);
        $stmt->execute($params);

        sendSuccess(null, 'Profile updated successfully');
        break;

    // ─── Default ───────────────────────────────────────────────
    default:
        sendError('Invalid action: ' . $action);
}
