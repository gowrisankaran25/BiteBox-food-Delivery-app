<?php
require_once __DIR__ . '/config.php';

$action = getAction();
$db = getDB();

switch ($action) {
    // ============================================================
    // PLACE ORDER — Create order from cart
    // ============================================================
    case 'place':
        $userId = requireRole('customer');
        $input = getInput();

        $addressId     = getParam('address_id');
        $deliveryAddr  = getParam('delivery_address', '');
        $paymentMethod = getParam('payment_method', 'cod');
        $couponCode    = getParam('coupon_code');
        $instructions  = getParam('special_instructions', '');

        // Get cart items
        $stmt = $db->prepare("
            SELECT c.*, mi.name, mi.price, mi.restaurant_id, mi.is_available
            FROM cart c
            JOIN menu_items mi ON c.menu_item_id = mi.id
            WHERE c.user_id = ?
        ");
        $stmt->execute([$userId]);
        $cartItems = $stmt->fetchAll();

        if (empty($cartItems)) {
            sendError('Your cart is empty.');
        }

        // Check all items available
        foreach ($cartItems as $item) {
            if (!$item['is_available']) {
                sendError("Item '{$item['name']}' is no longer available.");
            }
        }

        $restaurantId = $cartItems[0]['restaurant_id'];

        // Get delivery address
        if ($addressId) {
            $addrStmt = $db->prepare("SELECT address_line, city FROM addresses WHERE id = ? AND user_id = ?");
            $addrStmt->execute([$addressId, $userId]);
            $addr = $addrStmt->fetch();
            if ($addr) {
                $deliveryAddr = $addr['address_line'] . ', ' . $addr['city'];
            }
        }

        if (empty($deliveryAddr)) {
            sendError('Delivery address is required.');
        }

        // Calculate subtotal
        $subtotal = 0;
        foreach ($cartItems as $item) {
            $subtotal += $item['price'] * $item['quantity'];
        }

        // Get restaurant delivery fee
        $restStmt = $db->prepare("SELECT delivery_fee, min_order FROM restaurants WHERE id = ?");
        $restStmt->execute([$restaurantId]);
        $restaurant = $restStmt->fetch();
        $deliveryFee = $restaurant ? (float)$restaurant['delivery_fee'] : 30.00;
        $minOrder = $restaurant ? (float)$restaurant['min_order'] : 0;

        if ($subtotal < $minOrder) {
            sendError("Minimum order amount is ₹{$minOrder}.");
        }

        // Get tax rate from settings
        $taxStmt = $db->prepare("SELECT value FROM settings WHERE key_name = 'tax_rate'");
        $taxStmt->execute();
        $taxRate = (float)($taxStmt->fetchColumn() ?: 5);
        $tax = round($subtotal * $taxRate / 100, 2);

        // Apply coupon
        $discount = 0;
        $couponId = null;
        if ($couponCode) {
            $cStmt = $db->prepare("
                SELECT * FROM coupons 
                WHERE code = ? AND is_active = 1 
                AND (valid_from IS NULL OR valid_from <= CURDATE())
                AND (valid_till IS NULL OR valid_till >= CURDATE())
                AND (max_uses IS NULL OR used_count < max_uses)
            ");
            $cStmt->execute([$couponCode]);
            $coupon = $cStmt->fetch();

            if ($coupon) {
                if ($subtotal >= (float)$coupon['min_order']) {
                    if ($coupon['type'] === 'percentage') {
                        $discount = round($subtotal * (float)$coupon['value'] / 100, 2);
                        if ($coupon['max_discount'] && $discount > (float)$coupon['max_discount']) {
                            $discount = (float)$coupon['max_discount'];
                        }
                    } else {
                        $discount = (float)$coupon['value'];
                    }
                    $couponId = $coupon['id'];
                }
            }
        }

        $total = round($subtotal + $deliveryFee + $tax - $discount, 2);
        $orderNumber = generateOrderNumber();

        try {
            $db->beginTransaction();

            // Insert order
            $orderStmt = $db->prepare("
                INSERT INTO orders (order_number, customer_id, restaurant_id, address_id, delivery_address,
                    status, subtotal, delivery_fee, tax, discount, total, coupon_id,
                    payment_method, payment_status, special_instructions, placed_at)
                VALUES (?, ?, ?, ?, ?, 'placed', ?, ?, ?, ?, ?, ?, ?, 'pending', ?, NOW())
            ");
            $orderStmt->execute([
                $orderNumber, $userId, $restaurantId, $addressId, $deliveryAddr,
                $subtotal, $deliveryFee, $tax, $discount, $total, $couponId,
                $paymentMethod, $instructions
            ]);
            $orderId = $db->lastInsertId();

            // Insert order items
            $itemStmt = $db->prepare("
                INSERT INTO order_items (order_id, menu_item_id, name, price, quantity, addons)
                VALUES (?, ?, ?, ?, ?, ?)
            ");
            foreach ($cartItems as $item) {
                $itemStmt->execute([
                    $orderId, $item['menu_item_id'], $item['name'],
                    $item['price'], $item['quantity'], $item['addons']
                ]);
            }

            // Clear cart
            $clearStmt = $db->prepare("DELETE FROM cart WHERE user_id = ?");
            $clearStmt->execute([$userId]);

            // Update coupon used_count
            if ($couponId) {
                $db->prepare("UPDATE coupons SET used_count = used_count + 1 WHERE id = ?")->execute([$couponId]);
            }

            // Create notification for restaurant owner
            $ownerStmt = $db->prepare("SELECT owner_id FROM restaurants WHERE id = ?");
            $ownerStmt->execute([$restaurantId]);
            $ownerId = $ownerStmt->fetchColumn();
            if ($ownerId) {
                $notifStmt = $db->prepare("
                    INSERT INTO notifications (user_id, title, message, type, reference_id)
                    VALUES (?, 'New Order Received', ?, 'order', ?)
                ");
                $custStmt = $db->prepare("SELECT name FROM users WHERE id = ?");
                $custStmt->execute([$userId]);
                $custName = $custStmt->fetchColumn();
                $notifStmt->execute([
                    $ownerId,
                    "You have a new order {$orderNumber} from {$custName}",
                    $orderId
                ]);
            }

            $db->commit();

            sendSuccess([
                'order_id' => (int)$orderId,
                'order_number' => $orderNumber,
                'total' => $total
            ], 'Order placed successfully!');

        } catch (Exception $e) {
            $db->rollBack();
            sendError('Failed to place order: ' . $e->getMessage(), 500);
        }
        break;

    // ============================================================
    // LIST ORDERS — role-based
    // ============================================================
    case 'list':
        $userId = requireAuth();
        $role = $_SESSION['user_role'];
        [$page, $perPage, $offset] = getPaginationParams();

        $where = [];
        $params = [];

        // Role-based filtering
        if ($role === 'customer') {
            $where[] = 'o.customer_id = ?';
            $params[] = $userId;
        } elseif ($role === 'restaurant') {
            $restStmt = $db->prepare("SELECT id FROM restaurants WHERE owner_id = ?");
            $restStmt->execute([$userId]);
            $restIds = $restStmt->fetchAll(PDO::FETCH_COLUMN);
            if (empty($restIds)) {
                sendPaginated([], 0, $page, $perPage);
            }
            $placeholders = implode(',', array_fill(0, count($restIds), '?'));
            $where[] = "o.restaurant_id IN ($placeholders)";
            $params = array_merge($params, $restIds);
        } elseif ($role === 'rider') {
            $where[] = 'o.rider_id = ?';
            $params[] = $userId;
        }
        // admin: no filter

        // Status filter
        $status = getParam('status');
        if ($status) {
            $where[] = 'o.status = ?';
            $params[] = $status;
        }

        // Date range
        $dateFrom = getParam('date_from');
        $dateTo = getParam('date_to');
        if ($dateFrom) {
            $where[] = 'o.placed_at >= ?';
            $params[] = $dateFrom . ' 00:00:00';
        }
        if ($dateTo) {
            $where[] = 'o.placed_at <= ?';
            $params[] = $dateTo . ' 23:59:59';
        }

        // Search
        $search = getParam('search');
        if ($search) {
            $where[] = '(o.order_number LIKE ? OR cu.name LIKE ? OR r.name LIKE ?)';
            $searchParam = "%{$search}%";
            $params[] = $searchParam;
            $params[] = $searchParam;
            $params[] = $searchParam;
        }

        $whereClause = !empty($where) ? 'WHERE ' . implode(' AND ', $where) : '';

        // Count
        $countSql = "SELECT COUNT(*) FROM orders o
            LEFT JOIN users cu ON o.customer_id = cu.id
            LEFT JOIN restaurants r ON o.restaurant_id = r.id
            $whereClause";
        $countStmt = $db->prepare($countSql);
        $countStmt->execute($params);
        $total = $countStmt->fetchColumn();

        // Fetch
        $sql = "SELECT o.*, 
                cu.name AS customer_name, cu.phone AS customer_phone,
                r.name AS restaurant_name,
                ru.name AS rider_name
            FROM orders o
            LEFT JOIN users cu ON o.customer_id = cu.id
            LEFT JOIN restaurants r ON o.restaurant_id = r.id
            LEFT JOIN users ru ON o.rider_id = ru.id
            $whereClause
            ORDER BY o.placed_at DESC
            LIMIT $perPage OFFSET $offset";
        $stmt = $db->prepare($sql);
        $stmt->execute($params);
        $orders = $stmt->fetchAll();

        sendPaginated($orders, $total, $page, $perPage);
        break;

    // ============================================================
    // GET SINGLE ORDER
    // ============================================================
    case 'get':
        $userId = requireAuth();
        $role = $_SESSION['user_role'];
        $orderId = getParam('id');
        if (!$orderId) sendError('Order ID required.');

        $stmt = $db->prepare("
            SELECT o.*, 
                cu.name AS customer_name, cu.email AS customer_email, cu.phone AS customer_phone,
                r.name AS restaurant_name, r.address AS restaurant_address, r.lat AS restaurant_lat, r.lng AS restaurant_lng,
                ru.name AS rider_name, ru.phone AS rider_phone,
                rid.current_lat AS rider_lat, rid.current_lng AS rider_lng,
                adr.lat AS customer_lat, adr.lng AS customer_lng,
                c.code AS coupon_code
            FROM orders o
            LEFT JOIN users cu ON o.customer_id = cu.id
            LEFT JOIN restaurants r ON o.restaurant_id = r.id
            LEFT JOIN users ru ON o.rider_id = ru.id
            LEFT JOIN riders rid ON o.rider_id = rid.user_id
            LEFT JOIN addresses adr ON o.address_id = adr.id
            LEFT JOIN coupons c ON o.coupon_id = c.id
            WHERE o.id = ?
        ");
        $stmt->execute([$orderId]);
        $order = $stmt->fetch();

        if (!$order) sendError('Order not found.', 404);

        // Access check
        if ($role === 'customer' && $order['customer_id'] != $userId) sendError('Access denied.', 403);
        if ($role === 'rider' && $order['rider_id'] != $userId) sendError('Access denied.', 403);
        if ($role === 'restaurant') {
            $restStmt = $db->prepare("SELECT id FROM restaurants WHERE owner_id = ? AND id = ?");
            $restStmt->execute([$userId, $order['restaurant_id']]);
            if (!$restStmt->fetch()) sendError('Access denied.', 403);
        }

        // Get order items
        $itemsStmt = $db->prepare("
            SELECT oi.*, mi.is_veg, mi.image
            FROM order_items oi
            LEFT JOIN menu_items mi ON oi.menu_item_id = mi.id
            WHERE oi.order_id = ?
        ");
        $itemsStmt->execute([$orderId]);
        $order['items'] = $itemsStmt->fetchAll();

        sendSuccess($order);
        break;

    // ============================================================
    // UPDATE ORDER STATUS
    // ============================================================
    case 'update_status':
        $userId = requireAuth();
        $role = $_SESSION['user_role'];
        $input = getInput();
        $orderId = getParam('id');
        $newStatus = getParam('status');

        if (!$orderId || !$newStatus) sendError('Order ID and status required.');

        $stmt = $db->prepare("SELECT * FROM orders WHERE id = ?");
        $stmt->execute([$orderId]);
        $order = $stmt->fetch();
        if (!$order) sendError('Order not found.', 404);

        $currentStatus = $order['status'];

        // Validate transitions by role
        $allowed = false;
        if ($role === 'admin') {
            $allowed = true; // Admin can set any status
        } elseif ($role === 'restaurant') {
            $restStmt = $db->prepare("SELECT id FROM restaurants WHERE owner_id = ? AND id = ?");
            $restStmt->execute([$userId, $order['restaurant_id']]);
            if (!$restStmt->fetch()) sendError('Access denied.', 403);
            $transitions = [
                'placed' => 'confirmed',
                'confirmed' => 'preparing',
                'preparing' => 'ready'
            ];
            $allowed = isset($transitions[$currentStatus]) && $transitions[$currentStatus] === $newStatus;
        } elseif ($role === 'rider') {
            if ($order['rider_id'] != $userId) sendError('Access denied.', 403);
            $transitions = [
                'ready' => 'picked_up',
                'picked_up' => 'on_the_way',
                'on_the_way' => 'delivered'
            ];
            $allowed = isset($transitions[$currentStatus]) && $transitions[$currentStatus] === $newStatus;
        }

        if (!$allowed) {
            sendError("Cannot change status from '{$currentStatus}' to '{$newStatus}' with your role.");
        }

        // Build timestamp update
        $timestampMap = [
            'confirmed' => 'confirmed_at',
            'preparing' => 'preparing_at',
            'ready' => 'ready_at',
            'picked_up' => 'picked_up_at',
            'on_the_way' => 'picked_up_at', // reuse if needed
            'delivered' => 'delivered_at',
            'cancelled' => 'cancelled_at'
        ];

        $extraSql = '';
        $extraParams = [];
        if (isset($timestampMap[$newStatus])) {
            $col = $timestampMap[$newStatus];
            $extraSql = ", {$col} = NOW()";
        }

        // If delivered, update payment_status for COD
        if ($newStatus === 'delivered') {
            $extraSql .= ", payment_status = 'paid'";

            // Update rider stats
            if ($order['rider_id']) {
                $db->prepare("
                    UPDATE riders 
                    SET total_deliveries = total_deliveries + 1,
                        total_earnings = total_earnings + ?
                    WHERE user_id = ?
                ")->execute([round($order['delivery_fee'] * 0.8, 2), $order['rider_id']]);
            }
        }

        $updateStmt = $db->prepare("UPDATE orders SET status = ? {$extraSql} WHERE id = ?");
        $updateStmt->execute([$newStatus, $orderId]);

        // Create notification for customer
        $statusLabels = [
            'confirmed' => 'Order Confirmed',
            'preparing' => 'Order Being Prepared',
            'ready' => 'Order Ready for Pickup',
            'picked_up' => 'Order Picked Up',
            'on_the_way' => 'Order On the Way',
            'delivered' => 'Order Delivered'
        ];
        if (isset($statusLabels[$newStatus])) {
            $db->prepare("
                INSERT INTO notifications (user_id, title, message, type, reference_id)
                VALUES (?, ?, ?, 'order', ?)
            ")->execute([
                $order['customer_id'],
                $statusLabels[$newStatus],
                "Your order {$order['order_number']} is now: " . str_replace('_', ' ', $newStatus),
                $orderId
            ]);
        }

        sendSuccess(null, 'Order status updated to ' . $newStatus);
        break;

    // ============================================================
    // CANCEL ORDER
    // ============================================================
    case 'cancel':
        $userId = requireAuth();
        $role = $_SESSION['user_role'];
        $orderId = getParam('id');
        $reason = getParam('cancel_reason', 'No reason provided');

        if (!$orderId) sendError('Order ID required.');

        $stmt = $db->prepare("SELECT * FROM orders WHERE id = ?");
        $stmt->execute([$orderId]);
        $order = $stmt->fetch();
        if (!$order) sendError('Order not found.', 404);

        if ($role === 'customer') {
            if ($order['customer_id'] != $userId) sendError('Access denied.', 403);
            if ($order['status'] !== 'placed') {
                sendError('Order can only be cancelled when in "placed" status.');
            }
        } elseif ($role !== 'admin') {
            sendError('Access denied.', 403);
        }

        $db->prepare("
            UPDATE orders SET status = 'cancelled', cancelled_at = NOW(), cancel_reason = ? WHERE id = ?
        ")->execute([$reason, $orderId]);

        // Refund coupon usage
        if ($order['coupon_id']) {
            $db->prepare("UPDATE coupons SET used_count = GREATEST(0, used_count - 1) WHERE id = ?")->execute([$order['coupon_id']]);
        }

        sendSuccess(null, 'Order cancelled successfully.');
        break;

    // ============================================================
    // ASSIGN RIDER
    // ============================================================
    case 'assign_rider':
        $userId = requireAuth();
        $role = $_SESSION['user_role'];
        $orderId = getParam('order_id');
        $riderId = getParam('rider_id');

        if (!$orderId || !$riderId) sendError('Order ID and Rider ID required.');

        if ($role === 'rider') {
            // Self-assign
            if ($riderId != $userId) sendError('Riders can only assign themselves.');
        } elseif ($role !== 'admin') {
            sendError('Access denied.', 403);
        }

        // Verify rider exists
        $riderStmt = $db->prepare("SELECT user_id FROM riders WHERE user_id = ?");
        $riderStmt->execute([$riderId]);
        if (!$riderStmt->fetch()) sendError('Rider not found.');

        $db->prepare("UPDATE orders SET rider_id = ? WHERE id = ?")->execute([$riderId, $orderId]);

        // Notify rider
        $orderStmt = $db->prepare("SELECT order_number FROM orders WHERE id = ?");
        $orderStmt->execute([$orderId]);
        $orderNum = $orderStmt->fetchColumn();

        $db->prepare("
            INSERT INTO notifications (user_id, title, message, type, reference_id)
            VALUES (?, 'New Delivery Assigned', ?, 'order', ?)
        ")->execute([$riderId, "You have been assigned order {$orderNum}", $orderId]);

        sendSuccess(null, 'Rider assigned successfully.');
        break;

    // ============================================================
    // GET CART
    // ============================================================
    case 'get_cart':
        $userId = requireRole('customer');

        $stmt = $db->prepare("
            SELECT c.id, c.menu_item_id, c.quantity, c.addons, c.restaurant_id,
                mi.name, mi.price, mi.image, mi.is_veg, mi.is_available,
                r.name AS restaurant_name, r.delivery_fee, r.min_order
            FROM cart c
            JOIN menu_items mi ON c.menu_item_id = mi.id
            JOIN restaurants r ON c.restaurant_id = r.id
            WHERE c.user_id = ?
            ORDER BY c.created_at
        ");
        $stmt->execute([$userId]);
        $items = $stmt->fetchAll();

        sendSuccess($items);
        break;

    // ============================================================
    // ADD TO CART
    // ============================================================
    case 'add_to_cart':
        $userId = requireRole('customer');
        $menuItemId = getParam('menu_item_id');
        $quantity = max(1, (int)getParam('quantity', 1));
        $addons = getParam('addons');

        if (!$menuItemId) sendError('Menu item ID required.');

        // Get menu item info
        $itemStmt = $db->prepare("SELECT id, restaurant_id, is_available FROM menu_items WHERE id = ?");
        $itemStmt->execute([$menuItemId]);
        $menuItem = $itemStmt->fetch();
        if (!$menuItem) sendError('Menu item not found.');
        if (!$menuItem['is_available']) sendError('This item is currently unavailable.');

        $restaurantId = $menuItem['restaurant_id'];

        // Check if cart has items from a different restaurant
        $cartCheck = $db->prepare("SELECT restaurant_id FROM cart WHERE user_id = ? LIMIT 1");
        $cartCheck->execute([$userId]);
        $existing = $cartCheck->fetch();

        if ($existing && $existing['restaurant_id'] != $restaurantId) {
            // Clear existing cart
            $db->prepare("DELETE FROM cart WHERE user_id = ?")->execute([$userId]);
        }

        // Check if item already exists in cart
        $existItem = $db->prepare("SELECT id, quantity FROM cart WHERE user_id = ? AND menu_item_id = ?");
        $existItem->execute([$userId, $menuItemId]);
        $existingItem = $existItem->fetch();

        if ($existingItem) {
            $newQty = $existingItem['quantity'] + $quantity;
            $db->prepare("UPDATE cart SET quantity = ? WHERE id = ?")->execute([$newQty, $existingItem['id']]);
        } else {
            $addonsJson = $addons ? (is_string($addons) ? $addons : json_encode($addons)) : null;
            $db->prepare("
                INSERT INTO cart (user_id, restaurant_id, menu_item_id, quantity, addons)
                VALUES (?, ?, ?, ?, ?)
            ")->execute([$userId, $restaurantId, $menuItemId, $quantity, $addonsJson]);
        }

        sendSuccess(null, 'Item added to cart.');
        break;

    // ============================================================
    // UPDATE CART ITEM
    // ============================================================
    case 'update_cart':
        $userId = requireRole('customer');
        $cartId = getParam('id');
        $quantity = (int)getParam('quantity');

        if (!$cartId) sendError('Cart item ID required.');
        if ($quantity < 1) sendError('Quantity must be at least 1.');

        $db->prepare("UPDATE cart SET quantity = ? WHERE id = ? AND user_id = ?")->execute([$quantity, $cartId, $userId]);
        sendSuccess(null, 'Cart updated.');
        break;

    // ============================================================
    // REMOVE FROM CART
    // ============================================================
    case 'remove_from_cart':
        $userId = requireRole('customer');
        $cartId = getParam('id');
        if (!$cartId) sendError('Cart item ID required.');

        $db->prepare("DELETE FROM cart WHERE id = ? AND user_id = ?")->execute([$cartId, $userId]);
        sendSuccess(null, 'Item removed from cart.');
        break;

    // ============================================================
    // CLEAR CART
    // ============================================================
    case 'clear_cart':
        $userId = requireRole('customer');
        $db->prepare("DELETE FROM cart WHERE user_id = ?")->execute([$userId]);
        sendSuccess(null, 'Cart cleared.');
        break;

    default:
        sendError('Invalid action.');
}
