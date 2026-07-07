<?php
/**
 * Food Delivery App — Menu API
 */
require_once __DIR__ . '/config.php';

$action = getAction();
$db = getDB();

switch ($action) {
    // ============================================================
    // LIST MENU ITEMS — filterable
    // ============================================================
    case 'list':
        $restaurantId = (int)getParam('restaurant_id');
        $categoryId = getParam('category_id');
        $isAvailable = getParam('is_available');

        if (!$restaurantId) {
            sendError('Restaurant ID required.');
        }

        $query = "
            SELECT mi.*, c.name AS category_name
            FROM menu_items mi
            LEFT JOIN categories c ON mi.category_id = c.id
            WHERE mi.restaurant_id = ?
        ";
        $params = [$restaurantId];

        if ($categoryId) {
            $query .= " AND mi.category_id = ?";
            $params[] = (int)$categoryId;
        }

        if ($isAvailable !== null && $isAvailable !== '') {
            $query .= " AND mi.is_available = ?";
            $params[] = (int)$isAvailable;
        }

        $query .= " ORDER BY mi.sort_order, mi.id ASC";

        $stmt = $db->prepare($query);
        $stmt->execute($params);
        $items = $stmt->fetchAll();

        sendResponse($items, 'Menu items retrieved successfully');
        break;

    // ============================================================
    // CREATE MENU ITEM
    // ============================================================
    case 'create':
        $userId = requireRole('restaurant');
        $data = getInput();

        $name = sanitize($data['name'] ?? '');
        $description = sanitize($data['description'] ?? '');
        $price = floatval($data['price'] ?? 0.00);
        $categoryId = getParam('category_id');
        $isVeg = (int)($data['is_veg'] ?? 1);
        $isBestseller = (int)($data['is_bestseller'] ?? 0);
        $isAvailable = (int)($data['is_available'] ?? 1);
        $image = sanitize($data['image'] ?? '');

        if (empty($name) || $price <= 0) {
            sendError('Name and valid price are required');
        }

        // Verify user owns the restaurant
        $restStmt = $db->prepare("SELECT id FROM restaurants WHERE owner_id = ?");
        $restStmt->execute([$userId]);
        $restaurantId = $restStmt->fetchColumn();

        if (!$restaurantId) {
            sendError('No restaurant profile associated with your account', 404);
        }

        $stmt = $db->prepare("
            INSERT INTO menu_items (restaurant_id, category_id, name, description, price, is_veg, is_bestseller, is_available, image)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        ");
        $success = $stmt->execute([
            $restaurantId,
            $categoryId ? (int)$categoryId : null,
            $name,
            $description,
            $price,
            $isVeg,
            $isBestseller,
            $isAvailable,
            $image
        ]);

        if ($success) {
            sendResponse(['id' => $db->lastInsertId()], 'Menu item created successfully', 201);
        } else {
            sendError('Failed to create menu item');
        }
        break;

    // ============================================================
    // UPDATE MENU ITEM
    // ============================================================
    case 'update':
        $userId = requireRole('restaurant');
        $data = getInput();
        $itemId = (int)($data['id'] ?? 0);

        if (!$itemId) {
            sendError('Menu item ID is required');
        }

        // Verify ownership
        $ownerCheck = $db->prepare("
            SELECT mi.id, mi.restaurant_id 
            FROM menu_items mi
            JOIN restaurants r ON mi.restaurant_id = r.id
            WHERE mi.id = ? AND r.owner_id = ?
        ");
        $ownerCheck->execute([$itemId, $userId]);
        if (!$ownerCheck->fetch()) {
            sendError('Access denied. You do not own this menu item.', 403);
        }

        $name = sanitize($data['name'] ?? '');
        $description = sanitize($data['description'] ?? '');
        $price = floatval($data['price'] ?? 0.00);
        $categoryId = getParam('category_id');
        $isVeg = (int)($data['is_veg'] ?? 1);
        $isBestseller = (int)($data['is_bestseller'] ?? 0);
        $isAvailable = (int)($data['is_available'] ?? 1);
        $image = sanitize($data['image'] ?? '');

        if (empty($name) || $price <= 0) {
            sendError('Name and valid price are required');
        }

        $stmt = $db->prepare("
            UPDATE menu_items 
            SET category_id = ?, name = ?, description = ?, price = ?, is_veg = ?, is_bestseller = ?, is_available = ?, image = ?
            WHERE id = ?
        ");
        $success = $stmt->execute([
            $categoryId ? (int)$categoryId : null,
            $name,
            $description,
            $price,
            $isVeg,
            $isBestseller,
            $isAvailable,
            $image,
            $itemId
        ]);

        if ($success) {
            sendResponse(null, 'Menu item updated successfully');
        } else {
            sendError('Failed to update menu item');
        }
        break;

    // ============================================================
    // DELETE MENU ITEM
    // ============================================================
    case 'delete':
        $userId = requireRole('restaurant');
        $data = getInput();
        $itemId = (int)($data['id'] ?? getParam('id'));

        if (!$itemId) {
            sendError('Menu item ID is required');
        }

        // Verify ownership
        $ownerCheck = $db->prepare("
            SELECT mi.id 
            FROM menu_items mi
            JOIN restaurants r ON mi.restaurant_id = r.id
            WHERE mi.id = ? AND r.owner_id = ?
        ");
        $ownerCheck->execute([$itemId, $userId]);
        if (!$ownerCheck->fetch()) {
            sendError('Access denied. You do not own this menu item.', 403);
        }

        $stmt = $db->prepare("DELETE FROM menu_items WHERE id = ?");
        if ($stmt->execute([$itemId])) {
            sendResponse(null, 'Menu item deleted successfully');
        } else {
            sendError('Failed to delete menu item');
        }
        break;

    // ============================================================
    // TOGGLE MENU ITEM AVAILABILITY
    // ============================================================
    case 'toggle_availability':
        $userId = requireRole('restaurant');
        $data = getInput();
        $itemId = (int)($data['id'] ?? getParam('id'));
        $isAvailable = (int)($data['is_available'] ?? getParam('is_available', 1));

        if (!$itemId) {
            sendError('Menu item ID is required');
        }

        // Verify ownership
        $ownerCheck = $db->prepare("
            SELECT mi.id 
            FROM menu_items mi
            JOIN restaurants r ON mi.restaurant_id = r.id
            WHERE mi.id = ? AND r.owner_id = ?
        ");
        $ownerCheck->execute([$itemId, $userId]);
        if (!$ownerCheck->fetch()) {
            sendError('Access denied. You do not own this menu item.', 403);
        }

        $stmt = $db->prepare("UPDATE menu_items SET is_available = ? WHERE id = ?");
        if ($stmt->execute([$isAvailable, $itemId])) {
            sendResponse(null, 'Availability status updated');
        } else {
            sendError('Failed to toggle availability');
        }
        break;

    // ============================================================
    // LIST CATEGORIES
    // ============================================================
    case 'categories':
        $stmt = $db->query("SELECT * FROM categories ORDER BY sort_order, id ASC");
        $categories = $stmt->fetchAll();
        sendResponse($categories, 'Categories retrieved');
        break;

    // ============================================================
    // CREATE CATEGORY (Admin only)
    // ============================================================
    case 'create_category':
        requireRole('admin');
        $data = getInput();
        $name = sanitize($data['name'] ?? '');
        $icon = sanitize($data['icon'] ?? 'fa-utensils');
        $sortOrder = (int)($data['sort_order'] ?? 0);

        if (empty($name)) {
            sendError('Category name is required');
        }

        $stmt = $db->prepare("INSERT INTO categories (name, icon, sort_order) VALUES (?, ?, ?)");
        if ($stmt->execute([$name, $icon, $sortOrder])) {
            sendResponse(['id' => $db->lastInsertId()], 'Category created successfully', 201);
        } else {
            sendError('Failed to create category');
        }
        break;

    // ============================================================
    // UPDATE CATEGORY (Admin only)
    // ============================================================
    case 'update_category':
        requireRole('admin');
        $data = getInput();
        $id = (int)($data['id'] ?? 0);
        $name = sanitize($data['name'] ?? '');
        $icon = sanitize($data['icon'] ?? '');
        $sortOrder = (int)($data['sort_order'] ?? 0);

        if (!$id || empty($name)) {
            sendError('Category ID and name are required');
        }

        $stmt = $db->prepare("UPDATE categories SET name = ?, icon = ?, sort_order = ? WHERE id = ?");
        if ($stmt->execute([$name, $icon, $sortOrder, $id])) {
            sendResponse(null, 'Category updated successfully');
        } else {
            sendError('Failed to update category');
        }
        break;

    // ============================================================
    // DELETE CATEGORY (Admin only)
    // ============================================================
    case 'delete_category':
        requireRole('admin');
        $data = getInput();
        $id = (int)($data['id'] ?? getParam('id'));

        if (!$id) {
            sendError('Category ID is required');
        }

        $stmt = $db->prepare("DELETE FROM categories WHERE id = ?");
        if ($stmt->execute([$id])) {
            sendResponse(null, 'Category deleted successfully');
        } else {
            sendError('Failed to delete category');
        }
        break;

    default:
        sendError('Invalid menu action');
}
