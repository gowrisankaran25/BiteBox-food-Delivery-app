<?php
/**
 * Food Delivery App — Reviews & Ratings API
 */
require_once __DIR__ . '/config.php';

$action = getAction();
$db = getDB();

switch ($action) {
    // ============================================================
    // LIST REVIEWS
    // ============================================================
    case 'list':
        $restaurantId = getParam('restaurant_id');
        $customerId = getParam('customer_id');
        $userId = requireAuth();
        $role = $_SESSION['user_role'];

        $query = "
            SELECT r.*, u.name AS customer_name, u.avatar AS customer_avatar,
                   rest.name AS restaurant_name
            FROM reviews r
            JOIN users u ON r.customer_id = u.id
            JOIN restaurants rest ON r.restaurant_id = rest.id
        ";
        $where = [];
        $params = [];

        // Apply filters
        if ($restaurantId) {
            $where[] = "r.restaurant_id = ?";
            $params[] = (int)$restaurantId;
        } elseif ($role === 'restaurant') {
            // If logged in as restaurant, default to their reviews
            $restStmt = $db->prepare("SELECT id FROM restaurants WHERE owner_id = ?");
            $restStmt->execute([$userId]);
            $myRestId = $restStmt->fetchColumn();
            
            if ($myRestId) {
                $where[] = "r.restaurant_id = ?";
                $params[] = $myRestId;
            } else {
                sendResponse([], 'No reviews found');
            }
        }

        if ($customerId) {
            $where[] = "r.customer_id = ?";
            $params[] = (int)$customerId;
        }

        if (!empty($where)) {
            $query .= " WHERE " . implode(" AND ", $where);
        }

        $query .= " ORDER BY r.created_at DESC";

        $stmt = $db->prepare($query);
        $stmt->execute($params);
        $reviews = $stmt->fetchAll();

        sendResponse($reviews, 'Reviews retrieved successfully');
        break;

    // ============================================================
    // CREATE REVIEW (Customer only)
    // ============================================================
    case 'create':
        $userId = requireRole('customer');
        $data = getInput();

        $orderId = (int)($data['order_id'] ?? 0);
        $restaurantId = (int)($data['restaurant_id'] ?? 0);
        $foodRating = (int)($data['food_rating'] ?? 5);
        $deliveryRating = (int)($data['delivery_rating'] ?? 5);
        $comment = sanitize($data['comment'] ?? '');

        if (!$orderId || !$restaurantId) {
            sendError('Order ID and Restaurant ID are required');
        }

        // Verify order is delivered and belongs to customer
        $orderStmt = $db->prepare("SELECT id, status FROM orders WHERE id = ? AND customer_id = ?");
        $orderStmt->execute([$orderId, $userId]);
        $order = $orderStmt->fetch();

        if (!$order) {
            sendError('Order not found or access denied', 404);
        }
        if ($order['status'] !== 'delivered') {
            sendError('You can only review delivered orders');
        }

        // Check if already reviewed
        $checkStmt = $db->prepare("SELECT id FROM reviews WHERE order_id = ?");
        $checkStmt->execute([$orderId]);
        if ($checkStmt->fetch()) {
            sendError('You have already submitted a review for this order');
        }

        try {
            $db->beginTransaction();

            $stmt = $db->prepare("
                INSERT INTO reviews (customer_id, restaurant_id, order_id, food_rating, delivery_rating, comment)
                VALUES (?, ?, ?, ?, ?, ?)
            ");
            $stmt->execute([
                $userId,
                $restaurantId,
                $orderId,
                $foodRating,
                $deliveryRating,
                $comment
            ]);

            // Update restaurant average rating in database
            $avgStmt = $db->prepare("
                UPDATE restaurants 
                SET rating = (SELECT AVG(food_rating) FROM reviews WHERE restaurant_id = ?)
                WHERE id = ?
            ");
            $avgStmt->execute([$restaurantId, $restaurantId]);

            // Notify restaurant owner
            $ownerStmt = $db->prepare("SELECT owner_id, name FROM restaurants WHERE id = ?");
            $ownerStmt->execute([$restaurantId]);
            $rest = $ownerStmt->fetch();
            if ($rest && $rest['owner_id']) {
                $notifStmt = $db->prepare("
                    INSERT INTO notifications (user_id, title, message, type, reference_id)
                    VALUES (?, 'New Review Received', ?, 'review', ?)
                ");
                $notifStmt->execute([
                    $rest['owner_id'],
                    "A customer rated your food: {$foodRating}★. Feedback: " . substr($comment, 0, 50),
                    $orderId
                ]);
            }

            $db->commit();
            sendResponse(null, 'Review submitted successfully!', 201);

        } catch (Exception $e) {
            $db->rollBack();
            sendError('Failed to submit review: ' . $e->getMessage());
        }
        break;

    // ============================================================
    // REPLY TO REVIEW (Restaurant only)
    // ============================================================
    case 'reply':
        $userId = requireRole('restaurant');
        $data = getInput();

        $reviewId = (int)($data['id'] ?? 0);
        $replyText = sanitize($data['reply'] ?? $data['admin_reply'] ?? '');

        if (!$reviewId || empty($replyText)) {
            sendError('Review ID and reply text are required');
        }

        // Verify restaurant owns this review
        $checkStmt = $db->prepare("
            SELECT r.id 
            FROM reviews r
            JOIN restaurants rest ON r.restaurant_id = rest.id
            WHERE r.id = ? AND rest.owner_id = ?
        ");
        $checkStmt->execute([$reviewId, $userId]);
        if (!$checkStmt->fetch()) {
            sendError('Access denied. You cannot reply to this review.', 403);
        }

        $stmt = $db->prepare("UPDATE reviews SET reply = ? WHERE id = ?");
        if ($stmt->execute([$replyText, $reviewId])) {
            sendResponse(null, 'Reply saved successfully');
        } else {
            sendError('Failed to save reply');
        }
        break;

    default:
        sendError('Invalid reviews action');
}
