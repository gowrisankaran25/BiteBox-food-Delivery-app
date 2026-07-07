<?php
/**
 * Food Delivery App — Users API (Admin)
 */
require_once __DIR__ . '/config.php';

$action = getAction();

switch ($action) {
    case 'list':
        requireRole('admin');
        $role = getParam('role');
        $search = getParam('search');
        $status = getParam('status');
        list($page, $perPage, $offset) = getPaginationParams();
        
        $where = [];
        $params = [];
        
        if ($role) {
            $where[] = "u.role = ?";
            $params[] = $role;
        }
        if ($search) {
            $where[] = "(u.name LIKE ? OR u.email LIKE ? OR u.phone LIKE ?)";
            $params[] = "%$search%";
            $params[] = "%$search%";
            $params[] = "%$search%";
        }
        if ($status) {
            $where[] = "u.status = ?";
            $params[] = $status;
        }
        
        $whereClause = !empty($where) ? 'WHERE ' . implode(' AND ', $where) : '';
        
        // Count total
        $countSql = "SELECT COUNT(*) as total FROM users u $whereClause";
        $countStmt = getDB()->prepare($countSql);
        $countStmt->execute($params);
        $total = $countStmt->fetch()['total'];
        
        // Get paginated results
        $sql = "SELECT u.id, u.name, u.email, u.phone, u.role, u.status, u.avatar, u.created_at
                FROM users u 
                $whereClause
                ORDER BY u.created_at DESC
                LIMIT $perPage OFFSET $offset";
        $stmt = getDB()->prepare($sql);
        $stmt->execute($params);
        
        sendPaginated($stmt->fetchAll(), $total, $page, $perPage);
        break;

    case 'get':
        requireRole('admin');
        requireParams(['id']);
        $id = getParam('id');
        
        $stmt = getDB()->prepare("
            SELECT u.id, u.name, u.email, u.phone, u.role, u.status, u.avatar, u.created_at
            FROM users u WHERE u.id = ?
        ");
        $stmt->execute([$id]);
        $user = $stmt->fetch();
        if (!$user) sendError('User not found', 404);
        
        // Get order count and total spent
        $orderStmt = getDB()->prepare("
            SELECT COUNT(*) as order_count, COALESCE(SUM(total), 0) as total_spent
            FROM orders WHERE customer_id = ? AND status = 'delivered'
        ");
        $orderStmt->execute([$id]);
        $orderData = $orderStmt->fetch();
        $user['order_count'] = (int)$orderData['order_count'];
        $user['total_spent'] = (float)$orderData['total_spent'];
        
        // If restaurant owner, get restaurant info
        if ($user['role'] === 'restaurant') {
            $restStmt = getDB()->prepare("SELECT * FROM restaurants WHERE owner_id = ?");
            $restStmt->execute([$id]);
            $user['restaurant'] = $restStmt->fetch();
        }
        
        // If rider, get rider info
        if ($user['role'] === 'rider') {
            $riderStmt = getDB()->prepare("SELECT * FROM riders WHERE user_id = ?");
            $riderStmt->execute([$id]);
            $user['rider'] = $riderStmt->fetch();
        }
        
        sendSuccess($user);
        break;

    case 'update_status':
        requireRole('admin');
        requireParams(['id', 'status']);
        $input = getInput();
        
        if (!in_array($input['status'], ['active', 'suspended', 'pending'])) {
            sendError('Invalid status');
        }
        
        // Don't allow suspending self
        if ($input['id'] == $_SESSION['user_id']) {
            sendError('Cannot change your own status');
        }
        
        $stmt = getDB()->prepare("UPDATE users SET status = ? WHERE id = ?");
        $stmt->execute([$input['status'], $input['id']]);
        
        if ($stmt->rowCount() === 0) sendError('User not found', 404);
        sendSuccess(null, 'User status updated to ' . $input['status']);
        break;

    case 'count':
        requireRole('admin');
        $stmt = getDB()->query("
            SELECT 
                COUNT(*) as total,
                SUM(role = 'customer') as customers,
                SUM(role = 'restaurant') as restaurant_owners,
                SUM(role = 'rider') as riders,
                SUM(status = 'active') as active,
                SUM(status = 'suspended') as suspended
            FROM users
        ");
        sendSuccess($stmt->fetch());
        break;

    default:
        sendError('Invalid action');
}
