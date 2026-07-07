<?php
/**
 * Food Delivery App — Notifications API
 */
require_once __DIR__ . '/config.php';

$action = getAction();

switch ($action) {
    case 'list':
        $userId = requireAuth();
        $stmt = getDB()->prepare("
            SELECT * FROM notifications 
            WHERE user_id = ? 
            ORDER BY created_at DESC 
            LIMIT 50
        ");
        $stmt->execute([$userId]);
        $notifications = $stmt->fetchAll();
        
        // Get unread count
        $countStmt = getDB()->prepare("SELECT COUNT(*) as count FROM notifications WHERE user_id = ? AND is_read = 0");
        $countStmt->execute([$userId]);
        $unread = $countStmt->fetch()['count'];
        
        sendSuccess([
            'notifications' => $notifications,
            'unread_count' => (int)$unread
        ]);
        break;

    case 'mark_read':
        $userId = requireAuth();
        requireParams(['id']);
        $id = getParam('id');
        
        $stmt = getDB()->prepare("UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?");
        $stmt->execute([$id, $userId]);
        sendSuccess(null, 'Notification marked as read');
        break;

    case 'mark_all_read':
        $userId = requireAuth();
        $stmt = getDB()->prepare("UPDATE notifications SET is_read = 1 WHERE user_id = ? AND is_read = 0");
        $stmt->execute([$userId]);
        sendSuccess(null, 'All notifications marked as read');
        break;

    case 'create':
        // Internal use — create notification for a user
        requireAuth();
        requireParams(['user_id', 'title', 'message']);
        $input = getInput();
        
        $stmt = getDB()->prepare("INSERT INTO notifications (user_id, title, message, type, reference_id) VALUES (?, ?, ?, ?, ?)");
        $stmt->execute([
            $input['user_id'],
            sanitize($input['title']),
            sanitize($input['message']),
            $input['type'] ?? 'system',
            $input['reference_id'] ?? null
        ]);
        sendSuccess(['id' => getDB()->lastInsertId()]);
        break;

    default:
        sendError('Invalid action');
}
