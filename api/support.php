<?php
/**
 * Food Delivery App — Support Tickets API
 */
require_once __DIR__ . '/config.php';

$action = getAction();
$db = getDB();

switch ($action) {
    // ============================================================
    // LIST TICKETS
    // ============================================================
    case 'list':
        $userId = requireAuth();
        $role = $_SESSION['user_role'];
        [$page, $perPage, $offset] = getPaginationParams();

        $query = "
            SELECT t.*, u.name AS user_name, u.email AS user_email, u.role AS user_role,
                   o.order_number
            FROM support_tickets t
            JOIN users u ON t.user_id = u.id
            LEFT JOIN orders o ON t.order_id = o.id
        ";
        $where = [];
        $params = [];

        // Customers only list their own tickets
        if ($role === 'customer' || $role === 'restaurant' || $role === 'rider') {
            $where[] = "t.user_id = ?";
            $params[] = $userId;
        }

        $status = getParam('status');
        if ($status) {
            $where[] = "t.status = ?";
            $params[] = $status;
        }

        if (!empty($where)) {
            $query .= " WHERE " . implode(" AND ", $where);
        }

        $query .= " ORDER BY t.id DESC LIMIT ? OFFSET ?";
        
        // Count total for pagination
        $countQuery = "SELECT COUNT(*) FROM support_tickets t";
        if (!empty($where)) {
            $countQuery .= " WHERE " . implode(" AND ", $where);
        }
        $countStmt = $db->prepare($countQuery);
        // Execute with count params (without limit/offset)
        $countStmt->execute($params);
        $total = $countStmt->fetchColumn();

        // Append pagination values to query execution
        $params[] = $perPage;
        $params[] = $offset;

        $stmt = $db->prepare($query);
        // Bind parameters manually due to LIMIT/OFFSET integer bindings
        $idx = 1;
        foreach ($params as $param) {
            $type = is_int($param) ? PDO::PARAM_INT : PDO::PARAM_STR;
            $stmt->bindValue($idx++, $param, $type);
        }
        $stmt->execute();
        $tickets = $stmt->fetchAll();

        sendPaginated($tickets, $total, $page, $perPage);
        break;

    // ============================================================
    // CREATE SUPPORT TICKET (Authenticated users)
    // ============================================================
    case 'create':
        $userId = requireAuth();
        $data = getInput();

        $subject = sanitize($data['subject'] ?? '');
        $message = sanitize($data['message'] ?? '');
        $orderId = isset($data['order_id']) && $data['order_id'] !== '' ? (int)$data['order_id'] : null;
        $priority = sanitize($data['priority'] ?? 'medium');

        if (empty($subject) || empty($message)) {
            sendError('Subject and message are required');
        }

        if (!in_array($priority, ['low', 'medium', 'high'])) {
            $priority = 'medium';
        }

        $stmt = $db->prepare("
            INSERT INTO support_tickets (user_id, order_id, subject, message, status, priority)
            VALUES (?, ?, ?, ?, 'open', ?)
        ");
        $success = $stmt->execute([$userId, $orderId, $subject, $message, $priority]);

        if ($success) {
            sendResponse(['id' => $db->lastInsertId()], 'Support ticket created successfully', 201);
        } else {
            sendError('Failed to open support ticket');
        }
        break;

    // ============================================================
    // REPLY TO TICKET & AUTO RESOLVE (Admin only)
    // ============================================================
    case 'reply':
        $userId = requireRole('admin');
        $data = getInput();

        $ticketId = (int)($data['id'] ?? 0);
        $adminReply = sanitize($data['admin_reply'] ?? '');

        if (!$ticketId || empty($adminReply)) {
            sendError('Ticket ID and response reply are required');
        }

        // Verify ticket exists
        $checkStmt = $db->prepare("SELECT user_id, subject FROM support_tickets WHERE id = ?");
        $checkStmt->execute([$ticketId]);
        $ticket = $checkStmt->fetch();

        if (!$ticket) {
            sendError('Support ticket not found', 404);
        }

        // Update reply and mark as resolved
        $stmt = $db->prepare("
            UPDATE support_tickets 
            SET admin_reply = ?, status = 'resolved', updated_at = NOW() 
            WHERE id = ?
        ");
        $success = $stmt->execute([$adminReply, $ticketId]);

        if ($success) {
            // Notify user of support reply
            $notifStmt = $db->prepare("
                INSERT INTO notifications (user_id, title, message, type, reference_id)
                VALUES (?, 'Support Ticket Resolved', ?, 'system', ?)
            ");
            $notifStmt->execute([
                $ticket['user_id'],
                "Your ticket regarding '{$ticket['subject']}' has been answered: " . substr($adminReply, 0, 50),
                $ticketId
            ]);

            sendResponse(null, 'Reply submitted and ticket marked resolved');
        } else {
            sendError('Failed to submit response reply');
        }
        break;

    // ============================================================
    // UPDATE STATUS MANUALLY (Admin only)
    // ============================================================
    case 'update_status':
        $userId = requireRole('admin');
        $data = getInput();
        
        $ticketId = (int)($data['id'] ?? 0);
        $status = sanitize($data['status'] ?? 'open');

        if (!$ticketId || !in_array($status, ['open', 'in_progress', 'resolved'])) {
            sendError('Valid ticket ID and status are required');
        }

        $stmt = $db->prepare("UPDATE support_tickets SET status = ?, updated_at = NOW() WHERE id = ?");
        if ($stmt->execute([$status, $ticketId])) {
            sendResponse(null, 'Ticket status updated successfully');
        } else {
            sendError('Failed to update status');
        }
        break;

    default:
        sendError('Invalid support action');
}
