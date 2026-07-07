<?php
/**
 * Food Delivery App — Coupons API
 */
require_once __DIR__ . '/config.php';

$action = getAction();
$db = getDB();

switch ($action) {
    // ============================================================
    // LIST COUPONS
    // ============================================================
    case 'list':
        $userId = requireAuth();
        $role = $_SESSION['user_role'];

        if ($role === 'admin') {
            // Admin lists all coupons
            $stmt = $db->query("SELECT * FROM coupons ORDER BY id DESC");
            $coupons = $stmt->fetchAll();
            sendResponse($coupons, 'All coupons retrieved');
        } else {
            // Customer lists active valid coupons
            $stmt = $db->query("
                SELECT code, type, value, min_order, max_discount, valid_till 
                FROM coupons 
                WHERE is_active = 1 
                AND (valid_till IS NULL OR valid_till >= CURDATE()) 
                AND (max_uses IS NULL OR used_count < max_uses)
                ORDER BY id DESC
            ");
            $coupons = $stmt->fetchAll();
            sendResponse($coupons, 'Active coupons retrieved');
        }
        break;

    // ============================================================
    // VALIDATE COUPON (Customer checkout validation)
    // ============================================================
    case 'validate':
        $userId = requireRole('customer');
        $code = sanitize(getParam('code'));
        $orderTotal = floatval(getParam('total'));

        if (empty($code) || $orderTotal <= 0) {
            sendError('Coupon code and valid order total are required');
        }

        $stmt = $db->prepare("
            SELECT * FROM coupons 
            WHERE code = ? AND is_active = 1
        ");
        $stmt->execute([$code]);
        $coupon = $stmt->fetch();

        if (!$coupon) {
            sendError('Invalid or expired coupon code', 404);
        }

        // Validity dates check
        if ($coupon['valid_from'] && $coupon['valid_from'] > date('Y-m-d')) {
            sendError('This coupon is not active yet');
        }
        if ($coupon['valid_till'] && $coupon['valid_till'] < date('Y-m-d')) {
            sendError('This coupon has expired');
        }

        // Usage limit check
        if ($coupon['max_uses'] !== null && $coupon['used_count'] >= $coupon['max_uses']) {
            sendError('This coupon has reached its maximum usage limit');
        }

        // Min order total check
        if ($orderTotal < $coupon['min_order']) {
            sendError("Minimum order total of ₹{$coupon['min_order']} is required to use this coupon");
        }

        sendResponse([
            'id' => (int)$coupon['id'],
            'code' => $coupon['code'],
            'type' => $coupon['type'],
            'value' => (float)$coupon['value'],
            'min_order' => (float)$coupon['min_order'],
            'max_discount' => $coupon['max_discount'] !== null ? (float)$coupon['max_discount'] : null
        ], 'Coupon is valid');
        break;

    // ============================================================
    // CREATE COUPON (Admin only)
    // ============================================================
    case 'create':
        $userId = requireRole('admin');
        $data = getInput();

        $code = strtoupper(sanitize($data['code'] ?? ''));
        $type = sanitize($data['type'] ?? 'percentage');
        $value = floatval($data['value'] ?? 0.00);
        $minOrder = floatval($data['min_order'] ?? 0.00);
        $maxDiscount = isset($data['max_discount']) && $data['max_discount'] !== '' ? floatval($data['max_discount']) : null;
        $validFrom = !empty($data['valid_from']) ? sanitize($data['valid_from']) : null;
        $validTill = !empty($data['valid_till']) ? sanitize($data['valid_till']) : null;
        $maxUses = isset($data['max_uses']) && $data['max_uses'] !== '' ? (int)$data['max_uses'] : null;

        if (empty($code) || $value <= 0) {
            sendError('Coupon code and valid discount value are required');
        }

        // Check uniqueness
        $checkStmt = $db->prepare("SELECT id FROM coupons WHERE code = ?");
        $checkStmt->execute([$code]);
        if ($checkStmt->fetch()) {
            sendError('Coupon code already exists');
        }

        $stmt = $db->prepare("
            INSERT INTO coupons (code, type, value, min_order, max_discount, valid_from, valid_till, max_uses, is_active)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)
        ");
        $success = $stmt->execute([$code, $type, $value, $minOrder, $maxDiscount, $validFrom, $validTill, $maxUses]);

        if ($success) {
            sendResponse(['id' => $db->lastInsertId()], 'Coupon created successfully', 201);
        } else {
            sendError('Failed to create coupon');
        }
        break;

    // ============================================================
    // UPDATE COUPON (Admin only)
    // ============================================================
    case 'update':
        $userId = requireRole('admin');
        $data = getInput();
        $couponId = (int)($data['id'] ?? 0);

        if (!$couponId) {
            sendError('Coupon ID is required');
        }

        $code = strtoupper(sanitize($data['code'] ?? ''));
        $type = sanitize($data['type'] ?? 'percentage');
        $value = floatval($data['value'] ?? 0.00);
        $minOrder = floatval($data['min_order'] ?? 0.00);
        $maxDiscount = isset($data['max_discount']) && $data['max_discount'] !== '' ? floatval($data['max_discount']) : null;
        $validFrom = !empty($data['valid_from']) ? sanitize($data['valid_from']) : null;
        $validTill = !empty($data['valid_till']) ? sanitize($data['valid_till']) : null;
        $maxUses = isset($data['max_uses']) && $data['max_uses'] !== '' ? (int)$data['max_uses'] : null;
        $isActive = (int)($data['is_active'] ?? 1);

        if (empty($code) || $value <= 0) {
            sendError('Coupon code and valid discount value are required');
        }

        // Check unique code excluding itself
        $checkStmt = $db->prepare("SELECT id FROM coupons WHERE code = ? AND id != ?");
        $checkStmt->execute([$code, $couponId]);
        if ($checkStmt->fetch()) {
            sendError('Coupon code already exists');
        }

        $stmt = $db->prepare("
            UPDATE coupons 
            SET code = ?, type = ?, value = ?, min_order = ?, max_discount = ?, valid_from = ?, valid_till = ?, max_uses = ?, is_active = ?
            WHERE id = ?
        ");
        $success = $stmt->execute([$code, $type, $value, $minOrder, $maxDiscount, $validFrom, $validTill, $maxUses, $isActive, $couponId]);

        if ($success) {
            sendResponse(null, 'Coupon updated successfully');
        } else {
            sendError('Failed to update coupon');
        }
        break;

    // ============================================================
    // DELETE COUPON (Admin only)
    // ============================================================
    case 'delete':
        $userId = requireRole('admin');
        $data = getInput();
        $couponId = (int)($data['id'] ?? getParam('id'));

        if (!$couponId) {
            sendError('Coupon ID is required');
        }

        $stmt = $db->prepare("DELETE FROM coupons WHERE id = ?");
        if ($stmt->execute([$couponId])) {
            sendResponse(null, 'Coupon deleted successfully');
        } else {
            sendError('Failed to delete coupon');
        }
        break;

    default:
        sendError('Invalid coupons action');
}
