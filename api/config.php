<?php
/**
 * Food Delivery App — API Configuration
 * Database connection, helpers, and middleware
 */

// ============================================================
// Session & Error Handling
// ============================================================
session_start();
error_reporting(E_ALL);
ini_set('display_errors', 0);

// ============================================================
// CORS Headers (allow frontend access)
// ============================================================
header('Content-Type: application/json; charset=utf-8');
if (isset($_SERVER['HTTP_ORIGIN'])) {
    header("Access-Control-Allow-Origin: {$_SERVER['HTTP_ORIGIN']}");
} else {
    header("Access-Control-Allow-Origin: *");
}
header('Access-Control-Allow-Credentials: true');
header('Access-Control-Allow-Methods: GET, POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization, X-Requested-With');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(200);
    exit();
}

// ============================================================
// Database Configuration
// ============================================================
define('DB_HOST', 'localhost');
define('DB_NAME', 'food_delivery_db');
define('DB_USER', 'root');
define('DB_PASS', '');
define('DB_CHARSET', 'utf8mb4');

// ============================================================
// PDO Database Connection
// ============================================================
function getDB() {
    static $pdo = null;
    if ($pdo === null) {
        try {
            $dsn = "mysql:host=" . DB_HOST . ";dbname=" . DB_NAME . ";charset=" . DB_CHARSET;
            $pdo = new PDO($dsn, DB_USER, DB_PASS, [
                PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
                PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
                PDO::ATTR_EMULATE_PREPARES   => false,
            ]);
        } catch (PDOException $e) {
            sendError('Database connection failed: ' . $e->getMessage(), 500);
        }
    }
    return $pdo;
}

// ============================================================
// JSON Response Helpers
// ============================================================
function sendSuccess($data = null, $message = 'Success', $code = 200) {
    http_response_code($code);
    echo json_encode([
        'success' => true,
        'message' => $message,
        'data'    => $data
    ]);
    exit();
}

function sendResponse($data = null, $message = 'Success', $code = 200) {
    sendSuccess($data, $message, $code);
}

function sendError($message = 'Error', $code = 400) {
    http_response_code($code);
    echo json_encode([
        'success' => false,
        'message' => $message,
        'data'    => null
    ]);
    exit();
}

function sendPaginated($data, $total, $page, $perPage) {
    http_response_code(200);
    echo json_encode([
        'success'    => true,
        'data'       => $data,
        'pagination' => [
            'total'       => (int)$total,
            'page'        => (int)$page,
            'per_page'    => (int)$perPage,
            'total_pages' => ceil($total / $perPage)
        ]
    ]);
    exit();
}

// ============================================================
// Input Helpers
// ============================================================
function getInput() {
    $contentType = isset($_SERVER['CONTENT_TYPE']) ? $_SERVER['CONTENT_TYPE'] : '';
    
    if (stripos($contentType, 'application/json') !== false) {
        $input = json_decode(file_get_contents('php://input'), true);
        return $input ?: [];
    }
    
    return array_merge($_GET, $_POST);
}

function getParam($key, $default = null) {
    $input = getInput();
    return isset($input[$key]) ? trim($input[$key]) : 
           (isset($_GET[$key]) ? trim($_GET[$key]) : 
           (isset($_POST[$key]) ? trim($_POST[$key]) : $default));
}

function requireParams($params) {
    $input = getInput();
    $missing = [];
    foreach ($params as $param) {
        $val = isset($input[$param]) ? $input[$param] : 
               (isset($_GET[$param]) ? $_GET[$param] : 
               (isset($_POST[$param]) ? $_POST[$param] : null));
        if ($val === null || $val === '') {
            $missing[] = $param;
        }
    }
    if (!empty($missing)) {
        sendError('Missing required fields: ' . implode(', ', $missing));
    }
}

// ============================================================
// Authentication Middleware
// ============================================================
function requireAuth() {
    if (!isset($_SESSION['user_id'])) {
        sendError('Authentication required. Please login.', 401);
    }
    return $_SESSION['user_id'];
}

function requireRole($roles) {
    requireAuth();
    if (!is_array($roles)) $roles = [$roles];
    if (!in_array($_SESSION['user_role'], $roles)) {
        sendError('Access denied. Insufficient permissions.', 403);
    }
    return $_SESSION['user_id'];
}

function getCurrentUser() {
    if (!isset($_SESSION['user_id'])) return null;
    return [
        'id'    => $_SESSION['user_id'],
        'name'  => $_SESSION['user_name'],
        'email' => $_SESSION['user_email'],
        'role'  => $_SESSION['user_role']
    ];
}

// ============================================================
// Utility Helpers
// ============================================================
function generateOrderNumber() {
    $date = date('Ymd');
    $rand = strtoupper(substr(md5(uniqid()), 0, 4));
    return "QB-{$date}-{$rand}";
}

function sanitize($value) {
    return htmlspecialchars(strip_tags(trim($value)), ENT_QUOTES, 'UTF-8');
}

function getPaginationParams() {
    $page    = max(1, (int)getParam('page', 1));
    $perPage = min(50, max(1, (int)getParam('per_page', 10)));
    $offset  = ($page - 1) * $perPage;
    return [$page, $perPage, $offset];
}

// ============================================================
// Action Router
// ============================================================
function getAction() {
    return getParam('action', '');
}
