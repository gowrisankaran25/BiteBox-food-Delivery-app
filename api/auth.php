<?php
/**
 * Food Delivery App — Authentication API
 */
require_once __DIR__ . '/config.php';

$action = getAction();
$db = getDB();

switch ($action) {
    case 'login':
        $data = getInput();
        $email = sanitize($data['email'] ?? '');
        $password = $data['password'] ?? '';

        if (empty($email) || empty($password)) {
            sendError('Email and password are required');
        }

        $stmt = $db->prepare("SELECT * FROM users WHERE email = ?");
        $stmt->execute([$email]);
        $user = $stmt->fetch();

        if (!$user || !password_verify($password, $user['password'])) {
            sendError('Invalid email or password', 401);
        }

        if ($user['status'] === 'suspended') {
            sendError('Your account has been suspended. Please contact support.', 403);
        }

        $_SESSION['user_id'] = $user['id'];
        $_SESSION['user_name'] = $user['name'];
        $_SESSION['user_email'] = $user['email'];
        $_SESSION['user_role'] = $user['role'];

        sendResponse([
            'id' => $user['id'],
            'name' => $user['name'],
            'email' => $user['email'],
            'role' => $user['role'],
            'phone' => $user['phone'],
            'avatar' => $user['avatar']
        ], 'Login successful');
        break;

    case 'register':
        $data = getInput();
        $name = sanitize($data['name'] ?? '');
        $email = sanitize($data['email'] ?? '');
        $phone = sanitize($data['phone'] ?? '');
        $password = $data['password'] ?? '';
        $role = sanitize($data['role'] ?? 'customer');

        if (empty($name) || empty($email) || empty($password)) {
            sendError('Name, email, and password are required');
        }

        if (!in_array($role, ['customer', 'restaurant', 'rider'])) {
            sendError('Invalid role specified');
        }

        // Check if email already exists
        $stmt = $db->prepare("SELECT id FROM users WHERE email = ?");
        $stmt->execute([$email]);
        if ($stmt->fetch()) {
            sendError('Email is already registered');
        }

        $hashedPassword = password_hash($password, PASSWORD_DEFAULT);

        try {
            $db->beginTransaction();

            // Insert into users table
            $stmt = $db->prepare("
                INSERT INTO users (name, email, phone, password, role, status)
                VALUES (?, ?, ?, ?, ?, 'active')
            ");
            $stmt->execute([$name, $email, $phone, $hashedPassword, $role]);
            $userId = $db->lastInsertId();

            // Handle role-specific inserts
            if ($role === 'restaurant') {
                $restaurantName = sanitize($data['restaurant_name'] ?? ($name . "'s Kitchen"));
                $cuisine = sanitize($data['cuisine'] ?? 'General');
                $address = sanitize($data['address'] ?? 'Not Specified');
                
                $rStmt = $db->prepare("
                    INSERT INTO restaurants (owner_id, name, cuisine, address, min_order, delivery_fee, delivery_time, is_active)
                    VALUES (?, ?, ?, ?, 100.00, 30.00, 30, 1)
                ");
                $rStmt->execute([$userId, $restaurantName, $cuisine, $address]);
            } else if ($role === 'rider') {
                $vehicleType = sanitize($data['vehicle_type'] ?? 'motorcycle');
                $licensePlate = sanitize($data['license_plate'] ?? '');

                $riderStmt = $db->prepare("
                    INSERT INTO riders (user_id, vehicle_type, license_plate, is_online, is_verified)
                    VALUES (?, ?, ?, 0, 1)
                ");
                $riderStmt->execute([$userId, $vehicleType, $licensePlate]);
            }

            $db->commit();

            // Auto-login
            $_SESSION['user_id'] = $userId;
            $_SESSION['user_name'] = $name;
            $_SESSION['user_email'] = $email;
            $_SESSION['user_role'] = $role;

            sendResponse([
                'id' => $userId,
                'name' => $name,
                'email' => $email,
                'role' => $role,
                'phone' => $phone,
                'avatar' => null
            ], 'Registration successful', 201);

        } catch (Exception $e) {
            $db->rollBack();
            sendError('Failed to register user: ' . $e->getMessage());
        }
        break;

    case 'logout':
        $_SESSION = [];
        if (ini_get("session.use_cookies")) {
            $params = session_get_cookie_params();
            setcookie(session_name(), '', time() - 42000,
                $params["path"], $params["domain"],
                $params["secure"], $params["httponly"]
            );
        }
        session_destroy();
        sendResponse(null, 'Logged out successfully');
        break;

    case 'session':
        if (!isset($_SESSION['user_id'])) {
            sendError('No active session', 401);
        }

        $stmt = $db->prepare("SELECT id, name, email, role, phone, avatar, status FROM users WHERE id = ?");
        $stmt->execute([$_SESSION['user_id']]);
        $user = $stmt->fetch();

        if (!$user) {
            sendError('User not found', 404);
        }

        if ($user['status'] === 'suspended') {
            sendError('Your account has been suspended. Please contact support.', 403);
        }

        sendResponse([
            'id' => $user['id'],
            'name' => $user['name'],
            'email' => $user['email'],
            'role' => $user['role'],
            'phone' => $user['phone'],
            'avatar' => $user['avatar']
        ], 'Active session found');
        break;

    case 'update_profile':
        $userId = requireAuth();
        $data = getInput();
        $name = sanitize($data['name'] ?? '');
        $email = sanitize($data['email'] ?? '');
        $phone = sanitize($data['phone'] ?? '');

        if (empty($name) || empty($email)) {
            sendError('Name and email are required');
        }

        // Check email uniqueness if email is changing
        $checkStmt = $db->prepare("SELECT id FROM users WHERE email = ? AND id != ?");
        $checkStmt->execute([$email, $userId]);
        if ($checkStmt->fetch()) {
            sendError('Email is already in use by another user');
        }

        $stmt = $db->prepare("UPDATE users SET name = ?, email = ?, phone = ? WHERE id = ?");
        if ($stmt->execute([$name, $email, $phone, $userId])) {
            $_SESSION['user_name'] = $name;
            $_SESSION['user_email'] = $email;
            sendResponse(null, 'Profile updated successfully');
        } else {
            sendError('Failed to update profile');
        }
        break;

    case 'change_password':
        $userId = requireAuth();
        $data = getInput();
        $oldPassword = $data['old_password'] ?? '';
        $newPassword = $data['new_password'] ?? '';

        if (empty($oldPassword) || empty($newPassword)) {
            sendError('Old password and new password are required');
        }

        $stmt = $db->prepare("SELECT password FROM users WHERE id = ?");
        $stmt->execute([$userId]);
        $hashed = $stmt->fetchColumn();

        if (!password_verify($oldPassword, $hashed)) {
            sendError('Incorrect old password', 400);
        }

        $newHashed = password_hash($newPassword, PASSWORD_DEFAULT);
        $updateStmt = $db->prepare("UPDATE users SET password = ? WHERE id = ?");
        if ($updateStmt->execute([$newHashed, $userId])) {
            sendResponse(null, 'Password changed successfully');
        } else {
            sendError('Failed to change password');
        }
        break;

    default:
        sendError('Invalid auth action');
}
