<?php
/**
 * BiteBox — Subscriptions API
 */
require_once __DIR__ . '/config.php';

$action = getAction();
$db = getDB();

switch ($action) {
    // ============================================================
    // LIST SUBSCRIPTION PLANS
    // ============================================================
    case 'plans':
        $stmt = $db->query("SELECT * FROM subscription_plans WHERE is_active = 1 ORDER BY price ASC");
        $plans = $stmt->fetchAll();
        
        // Parse JSON benefits
        foreach ($plans as &$plan) {
            $plan['benefits'] = json_decode($plan['benefits'], true);
        }
        
        sendResponse($plans, 'Subscription plans retrieved');
        break;

    // ============================================================
    // GET USER SUBSCRIPTION
    // ============================================================
    case 'my_subscription':
        $userId = requireAuth();
        
        $stmt = $db->prepare("
            SELECT s.*, sp.name as plan_name, sp.price as plan_price, sp.benefits 
            FROM subscriptions s
            JOIN subscription_plans sp ON s.plan_type = sp.plan_type
            WHERE s.user_id = ? AND (s.status = 'active' OR s.status = 'trialing') AND s.end_date > NOW()
            ORDER BY s.created_at DESC
            LIMIT 1
        ");
        $stmt->execute([$userId]);
        $subscription = $stmt->fetch();
        
        if ($subscription) {
            $subscription['benefits'] = json_decode($subscription['benefits'], true);
            sendResponse($subscription, 'Active subscription found');
        } else {
            sendResponse(null, 'No active subscription');
        }
        break;

    // ============================================================
    // PURCHASE SUBSCRIPTION
    // ============================================================
    case 'purchase':
        $userId = requireAuth();
        $data = getInput();
        
        $planType = sanitize($data['plan_type'] ?? '');
        $paymentMethod = sanitize($data['payment_method'] ?? 'card');
        
        if (empty($planType)) {
            sendError('Plan type is required');
        }
        
        // Validate plan exists
        $planStmt = $db->prepare("SELECT * FROM subscription_plans WHERE plan_type = ? AND is_active = 1");
        $planStmt->execute([$planType]);
        $plan = $planStmt->fetch();
        
        if (!$plan) {
            sendError('Invalid subscription plan');
        }
        
        // Check if user already has active or trialing subscription
        $activeStmt = $db->prepare("
            SELECT id FROM subscriptions 
            WHERE user_id = ? AND (status = 'active' OR status = 'trialing') AND end_date > NOW()
        ");
        $activeStmt->execute([$userId]);
        if ($activeStmt->fetch()) {
            sendError('You already have an active subscription');
        }
        
        // Calculate end date based on plan type
        $startDate = date('Y-m-d H:i:s');
        if ($planType === 'weekly') {
            $endDate = date('Y-m-d H:i:s', strtotime($startDate . ' +1 week'));
        } elseif ($planType === 'monthly') {
            $endDate = date('Y-m-d H:i:s', strtotime($startDate . ' +1 month'));
        } elseif ($planType === 'quarterly') {
            $endDate = date('Y-m-d H:i:s', strtotime($startDate . ' +3 months'));
        } elseif ($planType === 'yearly') {
            $endDate = date('Y-m-d H:i:s', strtotime($startDate . ' +1 year'));
        } elseif ($planType === 'lifetime') {
            $endDate = '2037-12-31 23:59:59';
        } else {
            $endDate = date('Y-m-d H:i:s', strtotime($startDate . ' +1 month'));
        }
        
        // Handle trial fields
        $trialDays = isset($plan['trial_days']) ? (int)$plan['trial_days'] : 0;
        $status = 'active';
        $trialEndsAt = null;
        
        if ($trialDays > 0) {
            $status = 'trialing';
            $trialEndsAt = date('Y-m-d H:i:s', strtotime($startDate . " +{$trialDays} days"));
        }
        
        $autoRenew = isset($data['auto_renew']) ? (int)$data['auto_renew'] : 1;
        $transactionId = sanitize($data['transaction_id'] ?? 'TXN_' . strtoupper(uniqid()));
        
        // Create subscription
        $insertStmt = $db->prepare("
            INSERT INTO subscriptions (user_id, plan_type, status, start_date, end_date, amount, payment_method, auto_renew, transaction_id, trial_ends_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ");
        
        try {
            $db->beginTransaction();
            $insertStmt->execute([$userId, $planType, $status, $startDate, $endDate, $plan['price'], $paymentMethod, $autoRenew, $transactionId, $trialEndsAt]);
            $subscriptionId = $db->lastInsertId();
            $db->commit();
            
            sendResponse([
                'id' => $subscriptionId,
                'plan_type' => $planType,
                'end_date' => $endDate,
                'amount' => $plan['price'],
                'status' => $status,
                'auto_renew' => $autoRenew,
                'transaction_id' => $transactionId,
                'trial_ends_at' => $trialEndsAt
            ], 'Subscription purchased successfully', 201);
        } catch (Exception $e) {
            $db->rollBack();
            sendError('Failed to purchase subscription: ' . $e->getMessage());
        }
        break;

    // ============================================================
    // CANCEL SUBSCRIPTION
    // ============================================================
    case 'cancel':
        $userId = requireAuth();
        
        $stmt = $db->prepare("
            UPDATE subscriptions 
            SET status = 'cancelled', auto_renew = 0 
            WHERE user_id = ? AND (status = 'active' OR status = 'trialing') AND end_date > NOW()
        ");
        
        if ($stmt->execute([$userId])) {
            sendResponse(null, 'Subscription cancelled successfully');
        } else {
            sendError('No active subscription found to cancel');
        }
        break;

    // ============================================================
    // GET SUBSCRIPTION HISTORY
    // ============================================================
    case 'history':
        $userId = requireAuth();
        
        $stmt = $db->prepare("
            SELECT s.*, sp.name as plan_name 
            FROM subscriptions s
            JOIN subscription_plans sp ON s.plan_type = sp.plan_type
            WHERE s.user_id = ?
            ORDER BY s.created_at DESC
        ");
        $stmt->execute([$userId]);
        $history = $stmt->fetchAll();
        
        sendResponse($history, 'Subscription history retrieved');
        break;

    // ============================================================
    // ADMIN: GET SUBSCRIPTION STATISTICS
    // ============================================================
    case 'admin_stats':
        requireRole('admin');
        
        // Total active subscribers
        $activeStmt = $db->query("SELECT COUNT(*) as count FROM subscriptions WHERE (status = 'active' OR status = 'trialing') AND end_date > NOW()");
        $activeCount = $activeStmt->fetch()['count'];
        
        // Total subscribers (all time)
        $totalStmt = $db->query("SELECT COUNT(*) as count FROM subscriptions");
        $totalCount = $totalStmt->fetch()['count'];
        
        // Revenue this month
        $revenueStmt = $db->query("SELECT SUM(amount) as revenue FROM subscriptions WHERE created_at >= DATE_FORMAT(NOW(), '%Y-%m-01')");
        $monthlyRevenue = $revenueStmt->fetch()['revenue'] ?? 0;
        
        // Subscribers by plan type
        $planStmt = $db->query("
            SELECT sp.name, COUNT(s.id) as count 
            FROM subscription_plans sp
            LEFT JOIN subscriptions s ON sp.plan_type = s.plan_type AND (s.status = 'active' OR s.status = 'trialing') AND s.end_date > NOW()
            WHERE sp.is_active = 1
            GROUP BY sp.id, sp.name
        ");
        $planStats = $planStmt->fetchAll();
        
        sendResponse([
            'active_subscribers' => $activeCount,
            'total_subscribers' => $totalCount,
            'monthly_revenue' => $monthlyRevenue,
            'by_plan' => $planStats
        ], 'Subscription statistics retrieved');
        break;

    // ============================================================
    // ADMIN: LIST ALL SUBSCRIPTIONS
    // ============================================================
    case 'admin_list':
        requireRole('admin');
        
        $stmt = $db->query("
            SELECT s.*, u.name as user_name, u.email as user_email, sp.name as plan_name 
            FROM subscriptions s
            JOIN users u ON s.user_id = u.id
            JOIN subscription_plans sp ON s.plan_type = sp.plan_type
            ORDER BY s.created_at DESC
        ");
        $subscriptions = $stmt->fetchAll();
        
        sendResponse($subscriptions, 'All subscriptions retrieved');
        break;

    // ============================================================
    // ADMIN: CANCEL USER SUBSCRIPTION
    // ============================================================
    case 'admin_cancel':
        requireRole('admin');
        $data = getInput();
        $subscriptionId = sanitize($data['subscription_id'] ?? '');
        
        if (empty($subscriptionId)) {
            sendError('Subscription ID is required');
        }
        
        $stmt = $db->prepare("
            UPDATE subscriptions 
            SET status = 'cancelled' 
            WHERE id = ?
        ");
        
        if ($stmt->execute([$subscriptionId])) {
            sendResponse(null, 'Subscription cancelled successfully');
        } else {
            sendError('Failed to cancel subscription');
        }
        break;

    default:
        sendError('Invalid subscriptions action');
}
