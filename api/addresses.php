<?php
/**
 * Food Delivery App — Addresses API
 */
require_once __DIR__ . '/config.php';

$action = getAction();

switch ($action) {
    case 'list':
        $userId = requireAuth();
        $stmt = getDB()->prepare("SELECT * FROM addresses WHERE user_id = ? ORDER BY is_default DESC, id DESC");
        $stmt->execute([$userId]);
        sendSuccess($stmt->fetchAll());
        break;

    case 'create':
        $userId = requireAuth();
        requireParams(['address_line']);
        $input = getInput();
        
        $stmt = getDB()->prepare("INSERT INTO addresses (user_id, label, address_line, city, zip, lat, lng, is_default) VALUES (?, ?, ?, ?, ?, ?, ?, ?)");
        $stmt->execute([
            $userId,
            sanitize($input['label'] ?? 'Home'),
            sanitize($input['address_line']),
            sanitize($input['city'] ?? 'New Delhi'),
            sanitize($input['zip'] ?? ''),
            $input['lat'] ?? 28.6139,
            $input['lng'] ?? 77.2090,
            $input['is_default'] ?? 0
        ]);
        
        $addressId = getDB()->lastInsertId();
        
        // If this is set as default, unset other defaults
        if (!empty($input['is_default'])) {
            $stmt = getDB()->prepare("UPDATE addresses SET is_default = 0 WHERE user_id = ? AND id != ?");
            $stmt->execute([$userId, $addressId]);
        }
        
        sendSuccess(['id' => $addressId], 'Address added successfully');
        break;

    case 'update':
        $userId = requireAuth();
        requireParams(['id']);
        $input = getInput();
        
        // Verify ownership
        $stmt = getDB()->prepare("SELECT id FROM addresses WHERE id = ? AND user_id = ?");
        $stmt->execute([$input['id'], $userId]);
        if (!$stmt->fetch()) sendError('Address not found', 404);
        
        $fields = [];
        $values = [];
        foreach (['label', 'address_line', 'city', 'zip'] as $field) {
            if (isset($input[$field])) {
                $fields[] = "$field = ?";
                $values[] = sanitize($input[$field]);
            }
        }
        foreach (['lat', 'lng'] as $field) {
            if (isset($input[$field])) {
                $fields[] = "$field = ?";
                $values[] = $input[$field];
            }
        }
        
        if (!empty($fields)) {
            $values[] = $input['id'];
            $sql = "UPDATE addresses SET " . implode(', ', $fields) . " WHERE id = ?";
            getDB()->prepare($sql)->execute($values);
        }
        
        sendSuccess(null, 'Address updated');
        break;

    case 'delete':
        $userId = requireAuth();
        requireParams(['id']);
        $id = getParam('id');
        
        $stmt = getDB()->prepare("DELETE FROM addresses WHERE id = ? AND user_id = ?");
        $stmt->execute([$id, $userId]);
        
        if ($stmt->rowCount() === 0) sendError('Address not found', 404);
        sendSuccess(null, 'Address deleted');
        break;

    case 'set_default':
        $userId = requireAuth();
        requireParams(['id']);
        $id = getParam('id');
        
        // Unset all defaults for this user
        getDB()->prepare("UPDATE addresses SET is_default = 0 WHERE user_id = ?")->execute([$userId]);
        // Set the selected as default
        getDB()->prepare("UPDATE addresses SET is_default = 1 WHERE id = ? AND user_id = ?")->execute([$id, $userId]);
        
        sendSuccess(null, 'Default address updated');
        break;

    default:
        sendError('Invalid action');
}
