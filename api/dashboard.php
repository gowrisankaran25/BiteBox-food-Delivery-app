<?php
/**
 * Food Delivery App — Dashboard Analytics API
 */
require_once __DIR__ . '/config.php';

$action = getAction();
$db = getDB();

switch ($action) {
    // ============================================================
    // STATS METRICS
    // ============================================================
    case 'stats':
        $userId = requireAuth();
        $role = $_SESSION['user_role'];

        if ($role === 'admin') {
            // Admin stats
            $totalOrders = $db->query("SELECT COUNT(*) FROM orders WHERE status != 'cancelled'")->fetchColumn();
            $totalRevenue = $db->query("SELECT SUM(total) FROM orders WHERE status = 'delivered'")->fetchColumn() ?: 0.00;
            $totalUsers = $db->query("SELECT COUNT(*) FROM users")->fetchColumn();
            $activeRestaurants = $db->query("SELECT COUNT(*) FROM restaurants WHERE is_active = 1")->fetchColumn();
            $activeRiders = $db->query("SELECT COUNT(*) FROM riders WHERE is_online = 1")->fetchColumn();
            
            $todayOrders = $db->query("SELECT COUNT(*) FROM orders WHERE DATE(placed_at) = CURDATE()")->fetchColumn();
            $todayRevenue = $db->query("SELECT SUM(total) FROM orders WHERE status = 'delivered' AND DATE(delivered_at) = CURDATE()")->fetchColumn() ?: 0.00;

            sendSuccess([
                'total_orders' => (int)$totalOrders,
                'total_revenue' => (float)$totalRevenue,
                'total_users' => (int)$totalUsers,
                'active_restaurants' => (int)$activeRestaurants,
                'active_riders' => (int)$activeRiders,
                'today_orders' => (int)$todayOrders,
                'today_revenue' => (float)$todayRevenue
            ]);
        } elseif ($role === 'restaurant') {
            // Get restaurant ID
            $restStmt = $db->prepare("SELECT id FROM restaurants WHERE owner_id = ?");
            $restStmt->execute([$userId]);
            $restaurantId = $restStmt->fetchColumn();

            if (!$restaurantId) {
                sendSuccess([
                    'today_orders' => 0,
                    'today_revenue' => 0.00,
                    'avg_rating' => 0.0,
                    'rating_count' => 0,
                    'pending_orders' => 0
                ]);
            }

            // Today's orders
            $todayOrders = $db->prepare("
                SELECT COUNT(*) FROM orders 
                WHERE restaurant_id = ? AND DATE(placed_at) = CURDATE() AND status != 'cancelled'
            ");
            $todayOrders->execute([$restaurantId]);
            $todayOrdersCount = $todayOrders->fetchColumn();

            // Today's revenue (Merchant share = subtotal - discount)
            $todayRevenue = $db->prepare("
                SELECT SUM(subtotal - discount) FROM orders 
                WHERE restaurant_id = ? AND status = 'delivered' AND DATE(delivered_at) = CURDATE()
            ");
            $todayRevenue->execute([$restaurantId]);
            $todayRevenueAmt = $todayRevenue->fetchColumn() ?: 0.00;

            // Avg rating
            $ratingStmt = $db->prepare("
                SELECT AVG(food_rating), COUNT(*) FROM reviews 
                WHERE restaurant_id = ?
            ");
            $ratingStmt->execute([$restaurantId]);
            $ratingRow = $ratingStmt->fetch(PDO::FETCH_NUM);
            $avgRating = $ratingRow[0] ? round($ratingRow[0], 1) : 0.0;
            $ratingCount = $ratingRow[1];

            // Pending orders count
            $pendingStmt = $db->prepare("
                SELECT COUNT(*) FROM orders 
                WHERE restaurant_id = ? AND status IN ('placed', 'confirmed', 'preparing', 'ready')
            ");
            $pendingStmt->execute([$restaurantId]);
            $pendingCount = $pendingStmt->fetchColumn();

            sendSuccess([
                'today_orders' => (int)$todayOrdersCount,
                'today_revenue' => (float)$todayRevenueAmt,
                'avg_rating' => (float)$avgRating,
                'rating_count' => (int)$ratingCount,
                'pending_orders' => (int)$pendingCount
            ]);
        } elseif ($role === 'rider') {
            // Rider stats
            $todayDeliveries = $db->prepare("
                SELECT COUNT(*) FROM orders 
                WHERE rider_id = ? AND status = 'delivered' AND DATE(delivered_at) = CURDATE()
            ");
            $todayDeliveries->execute([$userId]);
            $todayCount = $todayDeliveries->fetchColumn();

            // Today's earnings (80% of delivery fee)
            $todayEarnings = $db->prepare("
                SELECT SUM(delivery_fee * 0.8) FROM orders 
                WHERE rider_id = ? AND status = 'delivered' AND DATE(delivered_at) = CURDATE()
            ");
            $todayEarnings->execute([$userId]);
            $todayEarningsAmt = $todayEarnings->fetchColumn() ?: 0.00;

            // Total deliveries
            $totalStmt = $db->prepare("SELECT total_deliveries, total_earnings, avg_rating FROM riders WHERE user_id = ?");
            $totalStmt->execute([$userId]);
            $riderData = $totalStmt->fetch();

            sendSuccess([
                'today_deliveries' => (int)$todayCount,
                'today_earnings' => (float)$todayEarningsAmt,
                'total_deliveries' => (int)($riderData['total_deliveries'] ?? 0),
                'total_earnings' => (float)($riderData['total_earnings'] ?? 0.00),
                'avg_rating' => (float)($riderData['avg_rating'] ?? 0.0)
            ]);
        } else {
            sendError('Unauthorized role access');
        }
        break;

    // ============================================================
    // REVENUE CHART — Last 7 Days
    // ============================================================
    case 'revenue_chart':
        $userId = requireAuth();
        $role = $_SESSION['user_role'];
        $db = getDB();

        $query = "";
        $params = [];

        if ($role === 'admin') {
            $query = "
                SELECT DATE(delivered_at) AS date, SUM(total) AS revenue
                FROM orders
                WHERE status = 'delivered' AND delivered_at >= DATE_SUB(CURDATE(), INTERVAL 6 DAY)
                GROUP BY DATE(delivered_at)
                ORDER BY date ASC
            ";
        } elseif ($role === 'restaurant') {
            $restStmt = $db->prepare("SELECT id FROM restaurants WHERE owner_id = ?");
            $restStmt->execute([$userId]);
            $restaurantId = $restStmt->fetchColumn();

            $query = "
                SELECT DATE(delivered_at) AS date, SUM(subtotal - discount) AS revenue
                FROM orders
                WHERE restaurant_id = ? AND status = 'delivered' AND delivered_at >= DATE_SUB(CURDATE(), INTERVAL 6 DAY)
                GROUP BY DATE(delivered_at)
                ORDER BY date ASC
            ";
            $params = [$restaurantId];
        } elseif ($role === 'rider') {
            $query = "
                SELECT DATE(delivered_at) AS date, SUM(delivery_fee * 0.8) AS revenue
                FROM orders
                WHERE rider_id = ? AND status = 'delivered' AND delivered_at >= DATE_SUB(CURDATE(), INTERVAL 6 DAY)
                GROUP BY DATE(delivered_at)
                ORDER BY date ASC
            ";
            $params = [$userId];
        }

        $stmt = $db->prepare($query);
        $stmt->execute($params);
        $rawChart = $stmt->fetchAll();

        // Format to output full 7 days even with zero sales
        $chartData = [];
        for ($i = 6; $i >= 0; $i--) {
            $date = date('Y-m-d', strtotime("-$i days"));
            $revenue = 0.00;
            
            foreach ($rawChart as $row) {
                if ($row['date'] === $date) {
                    $revenue = (float)$row['revenue'];
                    break;
                }
            }
            $chartData[] = [
                'label' => date('D', strtotime($date)),
                'revenue' => $revenue
            ];
        }

        sendSuccess($chartData);
        break;

    // ============================================================
    // ORDER STATUS BREAKDOWN
    // ============================================================
    case 'order_status_breakdown':
        $userId = requireAuth();
        $role = $_SESSION['user_role'];

        $query = "SELECT status, COUNT(*) AS count FROM orders ";
        $params = [];

        if ($role === 'restaurant') {
            $restStmt = $db->prepare("SELECT id FROM restaurants WHERE owner_id = ?");
            $restStmt->execute([$userId]);
            $restaurantId = $restStmt->fetchColumn();

            $query .= " WHERE restaurant_id = ?";
            $params = [$restaurantId];
        } elseif ($role === 'rider') {
            $query .= " WHERE rider_id = ?";
            $params = [$userId];
        }

        $query .= " GROUP BY status";

        $stmt = $db->prepare($query);
        $stmt->execute($params);
        $breakdown = $stmt->fetchAll(PDO::FETCH_KEY_PAIR);

        // Fill all statuses to ensure uniform chart labels
        $allStatuses = ['placed', 'confirmed', 'preparing', 'ready', 'picked_up', 'on_the_way', 'delivered', 'cancelled'];
        $formatted = [];
        foreach ($allStatuses as $st) {
            $formatted[$st] = (int)($breakdown[$st] ?? 0);
        }

        sendSuccess($formatted);
        break;

    // ============================================================
    // POPULAR ITEMS
    // ============================================================
    case 'popular_items':
        $userId = requireAuth();
        $role = $_SESSION['user_role'];

        if ($role !== 'restaurant' && $role !== 'admin') {
            sendError('Access denied', 403);
        }

        $query = "
            SELECT mi.name, COUNT(oi.id) AS order_count, SUM(oi.quantity) AS qty_sold
            FROM order_items oi
            JOIN menu_items mi ON oi.menu_item_id = mi.id
        ";
        $params = [];

        if ($role === 'restaurant') {
            $restStmt = $db->prepare("SELECT id FROM restaurants WHERE owner_id = ?");
            $restStmt->execute([$userId]);
            $restaurantId = $restStmt->fetchColumn();

            $query .= " WHERE mi.restaurant_id = ?";
            $params = [$restaurantId];
        }

        $query .= " GROUP BY oi.menu_item_id ORDER BY qty_sold DESC LIMIT 5";

        $stmt = $db->prepare($query);
        $stmt->execute($params);
        $items = $stmt->fetchAll();

        sendSuccess($items);
        break;

    default:
        sendError('Invalid dashboard action');
}
