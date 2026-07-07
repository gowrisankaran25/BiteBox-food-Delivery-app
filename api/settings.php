<?php
/**
 * Food Delivery App — Settings API
 */
require_once __DIR__ . '/config.php';

$action = getAction();

switch ($action) {
    case 'list':
        $stmt = getDB()->query("SELECT * FROM settings ORDER BY id ASC");
        $settings = [];
        foreach ($stmt->fetchAll() as $row) {
            $settings[$row['key_name']] = $row['value'];
        }
        sendSuccess($settings);
        break;

    case 'get':
        $key = getParam('key_name');
        if (!$key) sendError('key_name required');
        
        $stmt = getDB()->prepare("SELECT value FROM settings WHERE key_name = ?");
        $stmt->execute([$key]);
        $row = $stmt->fetch();
        if (!$row) sendError('Setting not found', 404);
        sendSuccess(['value' => $row['value']]);
        break;

    case 'update':
        requireRole('admin');
        requireParams(['key_name', 'value']);
        $input = getInput();
        
        $stmt = getDB()->prepare("UPDATE settings SET value = ? WHERE key_name = ?");
        $stmt->execute([sanitize($input['value']), sanitize($input['key_name'])]);
        
        if ($stmt->rowCount() === 0) {
            // Insert if doesn't exist
            $stmt = getDB()->prepare("INSERT INTO settings (key_name, value) VALUES (?, ?)");
            $stmt->execute([sanitize($input['key_name']), sanitize($input['value'])]);
        }
        
        sendSuccess(null, 'Setting updated');
        break;

    case 'update_bulk':
        requireRole('admin');
        $input = getInput();
        $settings = $input['settings'] ?? [];
        
        foreach ($settings as $key => $value) {
            $stmt = getDB()->prepare("UPDATE settings SET value = ? WHERE key_name = ?");
            $stmt->execute([sanitize($value), sanitize($key)]);
        }
        
        sendSuccess(null, 'Settings updated');
        break;

    default:
        sendError('Invalid action');
}
