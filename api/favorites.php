<?php
/**
 * Food Delivery App — Favorites API
 */
require_once __DIR__ . '/config.php';

$action = getAction();

switch ($action) {
    case 'list':
        $userId = requireAuth();
        $stmt = getDB()->prepare("
            SELECT f.id, f.restaurant_id, f.created_at,
                   r.name, r.cuisine, r.rating, r.total_ratings, r.delivery_time, r.delivery_fee, r.logo, r.cover_image, r.is_active
            FROM favorites f
            JOIN restaurants r ON f.restaurant_id = r.id
            WHERE f.user_id = ?
            ORDER BY f.created_at DESC
        ");
        $stmt->execute([$userId]);
        sendSuccess($stmt->fetchAll());
        break;

    case 'toggle':
        $userId = requireAuth();
        requireParams(['restaurant_id']);
        $restaurantId = getParam('restaurant_id');
        
        // Check if already favorited
        $stmt = getDB()->prepare("SELECT id FROM favorites WHERE user_id = ? AND restaurant_id = ?");
        $stmt->execute([$userId, $restaurantId]);
        $existing = $stmt->fetch();
        
        if ($existing) {
            // Remove favorite
            getDB()->prepare("DELETE FROM favorites WHERE id = ?")->execute([$existing['id']]);
            sendSuccess(['favorited' => false], 'Removed from favorites');
        } else {
            // Add favorite
            getDB()->prepare("INSERT INTO favorites (user_id, restaurant_id) VALUES (?, ?)")->execute([$userId, $restaurantId]);
            sendSuccess(['favorited' => true], 'Added to favorites');
        }
        break;

    case 'check':
        $userId = requireAuth();
        $restaurantId = getParam('restaurant_id');
        $stmt = getDB()->prepare("SELECT id FROM favorites WHERE user_id = ? AND restaurant_id = ?");
        $stmt->execute([$userId, $restaurantId]);
        sendSuccess(['favorited' => (bool)$stmt->fetch()]);
        break;

    default:
        sendError('Invalid action');
}
