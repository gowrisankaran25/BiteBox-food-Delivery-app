-- ============================================================
-- BiteBox — Database Schema + Seed Data
-- Run this in phpMyAdmin or MySQL CLI to set up the database
-- ============================================================

DROP DATABASE IF EXISTS food_delivery_db;
CREATE DATABASE food_delivery_db CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE food_delivery_db;

-- ============================================================
-- USERS TABLE
-- ============================================================
CREATE TABLE users (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    email VARCHAR(150) NOT NULL UNIQUE,
    phone VARCHAR(20),
    password VARCHAR(255) NOT NULL,
    role ENUM('customer', 'restaurant', 'rider', 'admin') NOT NULL DEFAULT 'customer',
    avatar VARCHAR(255) DEFAULT NULL,
    status ENUM('active', 'suspended', 'pending') NOT NULL DEFAULT 'active',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- ============================================================
-- RESTAURANTS TABLE
-- ============================================================
CREATE TABLE restaurants (
    id INT AUTO_INCREMENT PRIMARY KEY,
    owner_id INT NOT NULL,
    name VARCHAR(150) NOT NULL,
    description TEXT,
    cuisine VARCHAR(255),
    address VARCHAR(255),
    lat DECIMAL(10,8) DEFAULT 28.6139,
    lng DECIMAL(11,8) DEFAULT 77.2090,
    logo VARCHAR(255) DEFAULT NULL,
    cover_image VARCHAR(255) DEFAULT NULL,
    rating DECIMAL(2,1) DEFAULT 0.0,
    total_ratings INT DEFAULT 0,
    delivery_time VARCHAR(20) DEFAULT '30-40 min',
    min_order DECIMAL(10,2) DEFAULT 99.00,
    delivery_fee DECIMAL(10,2) DEFAULT 30.00,
    is_active TINYINT(1) DEFAULT 1,
    is_featured TINYINT(1) DEFAULT 0,
    operating_hours JSON DEFAULT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (owner_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ============================================================
-- CATEGORIES TABLE
-- ============================================================
CREATE TABLE categories (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    icon VARCHAR(50) DEFAULT 'fa-utensils',
    image VARCHAR(255) DEFAULT NULL,
    sort_order INT DEFAULT 0,
    is_active TINYINT(1) DEFAULT 1
) ENGINE=InnoDB;

-- ============================================================
-- MENU ITEMS TABLE
-- ============================================================
CREATE TABLE menu_items (
    id INT AUTO_INCREMENT PRIMARY KEY,
    restaurant_id INT NOT NULL,
    category_id INT DEFAULT NULL,
    name VARCHAR(150) NOT NULL,
    description TEXT,
    price DECIMAL(10,2) NOT NULL,
    image VARCHAR(255) DEFAULT NULL,
    is_veg TINYINT(1) DEFAULT 0,
    is_bestseller TINYINT(1) DEFAULT 0,
    is_available TINYINT(1) DEFAULT 1,
    sort_order INT DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (restaurant_id) REFERENCES restaurants(id) ON DELETE CASCADE,
    FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- ============================================================
-- ITEM ADDONS TABLE
-- ============================================================
CREATE TABLE item_addons (
    id INT AUTO_INCREMENT PRIMARY KEY,
    menu_item_id INT NOT NULL,
    name VARCHAR(100) NOT NULL,
    price DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    FOREIGN KEY (menu_item_id) REFERENCES menu_items(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ============================================================
-- ADDRESSES TABLE
-- ============================================================
CREATE TABLE addresses (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    label VARCHAR(50) DEFAULT 'Home',
    address_line VARCHAR(255) NOT NULL,
    city VARCHAR(100) DEFAULT 'New Delhi',
    zip VARCHAR(10),
    lat DECIMAL(10,8) DEFAULT 28.6139,
    lng DECIMAL(11,8) DEFAULT 77.2090,
    is_default TINYINT(1) DEFAULT 0,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ============================================================
-- COUPONS TABLE
-- ============================================================
CREATE TABLE coupons (
    id INT AUTO_INCREMENT PRIMARY KEY,
    code VARCHAR(30) NOT NULL UNIQUE,
    type ENUM('percentage', 'flat') NOT NULL DEFAULT 'percentage',
    value DECIMAL(10,2) NOT NULL,
    min_order DECIMAL(10,2) DEFAULT 0.00,
    max_discount DECIMAL(10,2) DEFAULT NULL,
    valid_from DATE DEFAULT NULL,
    valid_till DATE DEFAULT NULL,
    max_uses INT DEFAULT NULL,
    used_count INT DEFAULT 0,
    is_active TINYINT(1) DEFAULT 1,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- ============================================================
-- ORDERS TABLE
-- ============================================================
CREATE TABLE orders (
    id INT AUTO_INCREMENT PRIMARY KEY,
    order_number VARCHAR(20) NOT NULL UNIQUE,
    customer_id INT NOT NULL,
    restaurant_id INT NOT NULL,
    rider_id INT DEFAULT NULL,
    address_id INT DEFAULT NULL,
    delivery_address VARCHAR(255),
    status ENUM('placed','confirmed','preparing','ready','picked_up','on_the_way','delivered','cancelled') NOT NULL DEFAULT 'placed',
    subtotal DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    delivery_fee DECIMAL(10,2) NOT NULL DEFAULT 30.00,
    tax DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    discount DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    total DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    coupon_id INT DEFAULT NULL,
    payment_method ENUM('cod','card','upi','wallet') DEFAULT 'cod',
    payment_status ENUM('pending','paid','refunded') DEFAULT 'pending',
    special_instructions TEXT,
    cancel_reason VARCHAR(255),
    placed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    confirmed_at TIMESTAMP NULL,
    preparing_at TIMESTAMP NULL,
    ready_at TIMESTAMP NULL,
    picked_up_at TIMESTAMP NULL,
    delivered_at TIMESTAMP NULL,
    cancelled_at TIMESTAMP NULL,
    estimated_delivery TIME DEFAULT NULL,
    FOREIGN KEY (customer_id) REFERENCES users(id),
    FOREIGN KEY (restaurant_id) REFERENCES restaurants(id),
    FOREIGN KEY (rider_id) REFERENCES users(id),
    FOREIGN KEY (coupon_id) REFERENCES coupons(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- ============================================================
-- ORDER ITEMS TABLE
-- ============================================================
CREATE TABLE order_items (
    id INT AUTO_INCREMENT PRIMARY KEY,
    order_id INT NOT NULL,
    menu_item_id INT,
    name VARCHAR(150) NOT NULL,
    price DECIMAL(10,2) NOT NULL,
    quantity INT NOT NULL DEFAULT 1,
    addons JSON DEFAULT NULL,
    FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE,
    FOREIGN KEY (menu_item_id) REFERENCES menu_items(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- ============================================================
-- REVIEWS TABLE
-- ============================================================
CREATE TABLE reviews (
    id INT AUTO_INCREMENT PRIMARY KEY,
    order_id INT DEFAULT NULL,
    customer_id INT NOT NULL,
    restaurant_id INT NOT NULL,
    rider_id INT DEFAULT NULL,
    food_rating INT NOT NULL CHECK (food_rating BETWEEN 1 AND 5),
    delivery_rating INT DEFAULT NULL CHECK (delivery_rating BETWEEN 1 AND 5),
    comment TEXT,
    reply TEXT DEFAULT NULL,
    replied_at TIMESTAMP NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE SET NULL,
    FOREIGN KEY (customer_id) REFERENCES users(id),
    FOREIGN KEY (restaurant_id) REFERENCES restaurants(id),
    FOREIGN KEY (rider_id) REFERENCES users(id)
) ENGINE=InnoDB;

-- ============================================================
-- FAVORITES TABLE
-- ============================================================
CREATE TABLE favorites (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    restaurant_id INT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY unique_fav (user_id, restaurant_id),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (restaurant_id) REFERENCES restaurants(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ============================================================
-- RIDERS TABLE (Extended rider profile)
-- ============================================================
CREATE TABLE riders (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL UNIQUE,
    vehicle_type ENUM('bicycle','motorcycle','car') DEFAULT 'motorcycle',
    license_plate VARCHAR(20),
    is_online TINYINT(1) DEFAULT 0,
    is_verified TINYINT(1) DEFAULT 0,
    current_lat DECIMAL(10,8) DEFAULT 28.6139,
    current_lng DECIMAL(11,8) DEFAULT 77.2090,
    total_deliveries INT DEFAULT 0,
    total_earnings DECIMAL(10,2) DEFAULT 0.00,
    avg_rating DECIMAL(2,1) DEFAULT 0.0,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ============================================================
-- NOTIFICATIONS TABLE
-- ============================================================
CREATE TABLE notifications (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    title VARCHAR(150) NOT NULL,
    message TEXT,
    type ENUM('order','promo','system','review') DEFAULT 'system',
    reference_id INT DEFAULT NULL,
    is_read TINYINT(1) DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ============================================================
-- SUPPORT TICKETS TABLE
-- ============================================================
CREATE TABLE support_tickets (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    order_id INT DEFAULT NULL,
    subject VARCHAR(200) NOT NULL,
    message TEXT NOT NULL,
    status ENUM('open','in_progress','resolved','closed') DEFAULT 'open',
    priority ENUM('low','medium','high') DEFAULT 'medium',
    admin_reply TEXT DEFAULT NULL,
    resolved_at TIMESTAMP NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id),
    FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- ============================================================
-- SETTINGS TABLE
-- ============================================================
CREATE TABLE settings (
    id INT AUTO_INCREMENT PRIMARY KEY,
    key_name VARCHAR(50) NOT NULL UNIQUE,
    value VARCHAR(255) NOT NULL,
    description VARCHAR(255) DEFAULT NULL
) ENGINE=InnoDB;

-- ============================================================
-- CART TABLE (persistent server-side cart)
-- ============================================================
CREATE TABLE cart (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    restaurant_id INT NOT NULL,
    menu_item_id INT NOT NULL,
    quantity INT NOT NULL DEFAULT 1,
    addons JSON DEFAULT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (restaurant_id) REFERENCES restaurants(id) ON DELETE CASCADE,
    FOREIGN KEY (menu_item_id) REFERENCES menu_items(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ============================================================
-- SUBSCRIPTIONS TABLE (Premium membership)
-- ============================================================
CREATE TABLE subscriptions (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    plan_type ENUM('weekly', 'monthly', 'quarterly', 'yearly', 'lifetime') NOT NULL,
    status ENUM('active', 'expired', 'cancelled', 'trialing') DEFAULT 'active',
    start_date TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    end_date TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    amount DECIMAL(10, 2) NOT NULL,
    payment_method VARCHAR(50) DEFAULT 'card',
    auto_renew TINYINT(1) DEFAULT 1,
    transaction_id VARCHAR(100) DEFAULT NULL,
    trial_ends_at TIMESTAMP NULL DEFAULT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ============================================================
-- SUBSCRIPTION PLANS TABLE
-- ============================================================
CREATE TABLE subscription_plans (
    id INT AUTO_INCREMENT PRIMARY KEY,
    plan_type ENUM('weekly', 'monthly', 'quarterly', 'yearly', 'lifetime') NOT NULL,
    name VARCHAR(100) NOT NULL,
    price DECIMAL(10, 2) NOT NULL,
    discount_percentage INT DEFAULT 0,
    benefits JSON NOT NULL,
    trial_days INT DEFAULT 0,
    is_active TINYINT(1) DEFAULT 1,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;


-- ============================================================
-- ============================================================
--                    S E E D   D A T A
-- ============================================================
-- ============================================================

-- ============================================================
-- SEED: Platform Settings
-- ============================================================
INSERT INTO settings (key_name, value, description) VALUES
('platform_name', 'BiteBox', 'Platform name'),
('commission_rate', '10', 'Platform commission percentage'),
('tax_rate', '5', 'Tax percentage on orders'),
('default_delivery_fee', '30', 'Default delivery fee in currency'),
('currency_symbol', '₹', 'Currency symbol'),
('support_email', 'support@bitebox.com', 'Support email address'),
('min_rider_payout', '500', 'Minimum amount for rider payout');

-- ============================================================
-- SEED: Users (password is hashed version of 'password123')
-- Using PHP password_hash compatible bcrypt
-- ============================================================
INSERT INTO users (id, name, email, phone, password, role, status) VALUES
-- Admin
(1, 'Admin User', 'admin@bitebox.com', '9999000001', '$2y$10$Q0rDdI9e.iSYpAg3nBIUcOjR0rWBGsPdTYHmKJghNJrsNpd0rWKCW', 'admin', 'active'),
-- Restaurant Owners
(2, 'Rajesh Kumar', 'rajesh@email.com', '9999000002', '$2y$10$Q0rDdI9e.iSYpAg3nBIUcOjR0rWBGsPdTYHmKJghNJrsNpd0rWKCW', 'restaurant', 'active'),
(3, 'Priya Sharma', 'priya@email.com', '9999000003', '$2y$10$Q0rDdI9e.iSYpAg3nBIUcOjR0rWBGsPdTYHmKJghNJrsNpd0rWKCW', 'restaurant', 'active'),
(4, 'Marco Rossi', 'marco@email.com', '9999000004', '$2y$10$Q0rDdI9e.iSYpAg3nBIUcOjR0rWBGsPdTYHmKJghNJrsNpd0rWKCW', 'restaurant', 'active'),
(5, 'Chen Wei', 'chen@email.com', '9999000005', '$2y$10$Q0rDdI9e.iSYpAg3nBIUcOjR0rWBGsPdTYHmKJghNJrsNpd0rWKCW', 'restaurant', 'active'),
(6, 'Amit Patel', 'amit@email.com', '9999000006', '$2y$10$Q0rDdI9e.iSYpAg3nBIUcOjR0rWBGsPdTYHmKJghNJrsNpd0rWKCW', 'restaurant', 'active'),
-- Customers
(7, 'Ananya Singh', 'ananya@email.com', '9999000007', '$2y$10$Q0rDdI9e.iSYpAg3nBIUcOjR0rWBGsPdTYHmKJghNJrsNpd0rWKCW', 'customer', 'active'),
(8, 'Vikram Mehta', 'vikram@email.com', '9999000008', '$2y$10$Q0rDdI9e.iSYpAg3nBIUcOjR0rWBGsPdTYHmKJghNJrsNpd0rWKCW', 'customer', 'active'),
(9, 'Neha Gupta', 'neha@email.com', '9999000009', '$2y$10$Q0rDdI9e.iSYpAg3nBIUcOjR0rWBGsPdTYHmKJghNJrsNpd0rWKCW', 'customer', 'active'),
(10, 'Rohan Das', 'rohan@email.com', '9999000010', '$2y$10$Q0rDdI9e.iSYpAg3nBIUcOjR0rWBGsPdTYHmKJghNJrsNpd0rWKCW', 'customer', 'active'),
-- Riders
(11, 'Suresh Yadav', 'suresh@email.com', '9999000011', '$2y$10$Q0rDdI9e.iSYpAg3nBIUcOjR0rWBGsPdTYHmKJghNJrsNpd0rWKCW', 'rider', 'active'),
(12, 'Karan Verma', 'karan@email.com', '9999000012', '$2y$10$Q0rDdI9e.iSYpAg3nBIUcOjR0rWBGsPdTYHmKJghNJrsNpd0rWKCW', 'rider', 'active'),
(13, 'Deepak Joshi', 'deepak@email.com', '9999000013', '$2y$10$Q0rDdI9e.iSYpAg3nBIUcOjR0rWBGsPdTYHmKJghNJrsNpd0rWKCW', 'rider', 'active');

-- ============================================================
-- SEED: Categories
-- ============================================================
INSERT INTO categories (id, name, icon, sort_order) VALUES
(1, 'Pizza', 'fa-pizza-slice', 1),
(2, 'Burgers', 'fa-burger', 2),
(3, 'Indian', 'fa-bowl-food', 3),
(4, 'Chinese', 'fa-bowl-rice', 4),
(5, 'Sushi', 'fa-fish', 5),
(6, 'Biryani', 'fa-plate-wheat', 6),
(7, 'Desserts', 'fa-ice-cream', 7),
(8, 'Beverages', 'fa-mug-hot', 8),
(9, 'Healthy', 'fa-seedling', 9),
(10, 'Street Food', 'fa-store', 10);

-- ============================================================
-- SEED: Restaurants
-- ============================================================
INSERT INTO restaurants (id, owner_id, name, description, cuisine, address, rating, total_ratings, delivery_time, min_order, delivery_fee, is_active, is_featured, operating_hours) VALUES
(1, 2, 'Spice Garden', 'Authentic North Indian cuisine with rich flavors and aromatic spices. Our chefs bring decades of experience to every dish.', 'North Indian, Mughlai', '12 Connaught Place, New Delhi', 4.5, 324, '25-35 min', 150.00, 25.00, 1, 1, '{"mon":"10:00-22:00","tue":"10:00-22:00","wed":"10:00-22:00","thu":"10:00-22:00","fri":"10:00-23:00","sat":"10:00-23:00","sun":"11:00-22:00"}'),
(2, 3, 'Tandoori Nights', 'Premium tandoori specialties and kebabs. Wood-fired flavors that transport you to the streets of Old Delhi.', 'Tandoori, Kebabs, North Indian', '45 Khan Market, New Delhi', 4.3, 256, '30-40 min', 200.00, 30.00, 1, 1, '{"mon":"11:00-23:00","tue":"11:00-23:00","wed":"11:00-23:00","thu":"11:00-23:00","fri":"11:00-23:30","sat":"11:00-23:30","sun":"12:00-22:00"}'),
(3, 4, 'Pizza Roma', 'Handcrafted Italian pizzas with imported ingredients. Thin crust, wood-fired perfection from Naples to your doorstep.', 'Italian, Pizza, Pasta', '78 Hauz Khas Village, New Delhi', 4.6, 412, '20-30 min', 199.00, 20.00, 1, 1, '{"mon":"11:00-23:00","tue":"11:00-23:00","wed":"11:00-23:00","thu":"11:00-23:00","fri":"11:00-00:00","sat":"11:00-00:00","sun":"12:00-23:00"}'),
(4, 5, 'Dragon Wok', 'Sizzling Indo-Chinese favorites with a modern twist. From Manchurian to dim sum, we serve it all.', 'Chinese, Indo-Chinese, Asian', '23 Lajpat Nagar, New Delhi', 4.2, 198, '25-35 min', 149.00, 25.00, 1, 0, '{"mon":"11:00-22:30","tue":"11:00-22:30","wed":"11:00-22:30","thu":"11:00-22:30","fri":"11:00-23:00","sat":"11:00-23:00","sun":"12:00-22:00"}'),
(5, 6, 'Burger Junction', 'Gourmet burgers with premium patties, artisan buns, and secret sauces. Juicy, messy, and absolutely delicious.', 'Burgers, American, Fast Food', '56 Rajouri Garden, New Delhi', 4.4, 287, '15-25 min', 99.00, 15.00, 1, 1, '{"mon":"10:00-23:00","tue":"10:00-23:00","wed":"10:00-23:00","thu":"10:00-23:00","fri":"10:00-00:00","sat":"10:00-00:00","sun":"11:00-23:00"}'),
(6, 2, 'Biryani House', 'Royal Hyderabadi biryani slow-cooked in traditional dum style. Every grain tells a story of patience and perfection.', 'Biryani, Hyderabadi, Mughlai', '34 Chandni Chowk, New Delhi', 4.7, 534, '35-45 min', 199.00, 30.00, 1, 1, '{"mon":"11:00-22:00","tue":"11:00-22:00","wed":"11:00-22:00","thu":"11:00-22:00","fri":"11:00-23:00","sat":"11:00-23:00","sun":"12:00-22:00"}'),
(7, 3, 'Green Bowl', 'Fresh, healthy, and delicious. Salads, smoothie bowls, and wholesome meals for the health-conscious foodie.', 'Healthy, Salads, Bowls', '89 Greater Kailash, New Delhi', 4.1, 145, '20-30 min', 199.00, 25.00, 1, 0, '{"mon":"08:00-21:00","tue":"08:00-21:00","wed":"08:00-21:00","thu":"08:00-21:00","fri":"08:00-22:00","sat":"09:00-22:00","sun":"09:00-21:00"}'),
(8, 4, 'Sweet Cravings', 'Indulge in decadent desserts from around the world. Cakes, pastries, ice creams, and traditional Indian sweets.', 'Desserts, Bakery, Sweets', '67 Saket, New Delhi', 4.5, 367, '20-30 min', 149.00, 20.00, 1, 0, '{"mon":"10:00-22:00","tue":"10:00-22:00","wed":"10:00-22:00","thu":"10:00-22:00","fri":"10:00-23:00","sat":"10:00-23:00","sun":"11:00-22:00"}');

-- ============================================================
-- SEED: Menu Items
-- ============================================================

-- Spice Garden (Restaurant 1) — North Indian
INSERT INTO menu_items (restaurant_id, category_id, name, description, price, is_veg, is_bestseller, is_available) VALUES
(1, 3, 'Butter Chicken', 'Tender chicken in a rich, creamy tomato-butter sauce with aromatic spices', 320.00, 0, 1, 1),
(1, 3, 'Paneer Tikka Masala', 'Grilled paneer cubes in a spicy, smoky masala gravy', 280.00, 1, 1, 1),
(1, 3, 'Dal Makhani', 'Slow-cooked black lentils in a creamy butter sauce, simmered overnight', 220.00, 1, 0, 1),
(1, 3, 'Chicken Biryani', 'Fragrant basmati rice layered with spiced chicken and saffron', 300.00, 0, 1, 1),
(1, 3, 'Garlic Naan', 'Soft tandoori bread topped with fresh garlic and butter', 60.00, 1, 0, 1),
(1, 3, 'Raita', 'Cool yogurt with cucumber, onion, and mild spices', 50.00, 1, 0, 1),
(1, 8, 'Mango Lassi', 'Chilled yogurt smoothie blended with fresh Alphonso mangoes', 90.00, 1, 0, 1);

-- Tandoori Nights (Restaurant 2) — Kebabs
INSERT INTO menu_items (restaurant_id, category_id, name, description, price, is_veg, is_bestseller, is_available) VALUES
(2, 3, 'Seekh Kebab', 'Minced lamb kebabs with herbs and spices, char-grilled on skewers', 350.00, 0, 1, 1),
(2, 3, 'Chicken Tikka', 'Boneless chicken marinated in yogurt and tandoori spices', 280.00, 0, 1, 1),
(2, 3, 'Paneer Tikka', 'Cottage cheese marinated and grilled with bell peppers and onions', 250.00, 1, 0, 1),
(2, 3, 'Tandoori Roti', 'Whole wheat bread baked in the tandoor', 30.00, 1, 0, 1),
(2, 3, 'Mutton Rogan Josh', 'Slow-cooked Kashmiri lamb curry with aromatic spices', 420.00, 0, 1, 1),
(2, 3, 'Dal Tadka', 'Yellow lentils tempered with cumin, garlic, and ghee', 180.00, 1, 0, 1),
(2, 8, 'Masala Chai', 'Traditional Indian spiced tea with ginger and cardamom', 50.00, 1, 0, 1);

-- Pizza Roma (Restaurant 3) — Italian
INSERT INTO menu_items (restaurant_id, category_id, name, description, price, is_veg, is_bestseller, is_available) VALUES
(3, 1, 'Margherita Pizza', 'Classic pizza with San Marzano tomatoes, fresh mozzarella, and basil', 299.00, 1, 1, 1),
(3, 1, 'Pepperoni Pizza', 'Loaded with spicy pepperoni slices and melted mozzarella', 399.00, 0, 1, 1),
(3, 1, 'BBQ Chicken Pizza', 'Smoky BBQ sauce, grilled chicken, red onions, and cilantro', 449.00, 0, 0, 1),
(3, 1, 'Veggie Supreme', 'Bell peppers, olives, mushrooms, onions, and corn on herb crust', 379.00, 1, 0, 1),
(3, 1, 'Garlic Bread', 'Crispy baguette with garlic butter and herbs, served with dip', 149.00, 1, 0, 1),
(3, 1, 'Pasta Alfredo', 'Creamy white sauce pasta with mushrooms and parmesan', 329.00, 1, 0, 1),
(3, 7, 'Tiramisu', 'Classic Italian coffee-flavored layered dessert with mascarpone', 249.00, 1, 0, 1);

-- Dragon Wok (Restaurant 4) — Chinese
INSERT INTO menu_items (restaurant_id, category_id, name, description, price, is_veg, is_bestseller, is_available) VALUES
(4, 4, 'Chicken Manchurian', 'Crispy chicken balls in a tangy, spicy Manchurian sauce', 280.00, 0, 1, 1),
(4, 4, 'Veg Fried Rice', 'Wok-tossed rice with fresh vegetables and soy sauce', 180.00, 1, 0, 1),
(4, 4, 'Chilli Paneer', 'Crispy paneer tossed with peppers in a spicy chilli sauce', 250.00, 1, 1, 1),
(4, 4, 'Hakka Noodles', 'Stir-fried noodles with vegetables in Indo-Chinese style', 200.00, 1, 0, 1),
(4, 4, 'Dragon Chicken', 'Fiery chicken preparation with dried red chillies and garlic', 320.00, 0, 0, 1),
(4, 4, 'Sweet Corn Soup', 'Creamy sweet corn soup with a hint of pepper', 120.00, 1, 0, 1),
(4, 4, 'Spring Rolls', 'Crispy rolls stuffed with seasoned vegetables', 150.00, 1, 0, 1);

-- Burger Junction (Restaurant 5) — Burgers
INSERT INTO menu_items (restaurant_id, category_id, name, description, price, is_veg, is_bestseller, is_available) VALUES
(5, 2, 'Classic Smash Burger', 'Double smashed patty, American cheese, pickles, and secret sauce', 199.00, 0, 1, 1),
(5, 2, 'Veggie Crunch Burger', 'Crispy veggie patty with lettuce, tomato, and chipotle mayo', 179.00, 1, 1, 1),
(5, 2, 'BBQ Bacon Burger', 'Beef patty, smoky bacon, cheddar, caramelized onions, BBQ sauce', 279.00, 0, 0, 1),
(5, 2, 'Chicken Zinger', 'Spicy fried chicken fillet with coleslaw and spicy mayo', 229.00, 0, 0, 1),
(5, 2, 'Loaded Fries', 'Crispy fries topped with cheese sauce, jalapenos, and sour cream', 149.00, 1, 0, 1),
(5, 2, 'Onion Rings', 'Beer-battered crispy onion rings with ranch dip', 129.00, 1, 0, 1),
(5, 8, 'Chocolate Shake', 'Thick, creamy chocolate milkshake with whipped cream', 149.00, 1, 0, 1);

-- Biryani House (Restaurant 6) — Biryani
INSERT INTO menu_items (restaurant_id, category_id, name, description, price, is_veg, is_bestseller, is_available) VALUES
(6, 6, 'Hyderabadi Chicken Biryani', 'Authentic dum biryani with tender chicken and fragrant saffron rice', 320.00, 0, 1, 1),
(6, 6, 'Mutton Biryani', 'Rich and aromatic biryani with slow-cooked mutton pieces', 420.00, 0, 1, 1),
(6, 6, 'Veg Biryani', 'Garden vegetables cooked with basmati rice and whole spices', 240.00, 1, 0, 1),
(6, 6, 'Egg Biryani', 'Flavorful biryani topped with boiled eggs in masala', 260.00, 0, 0, 1),
(6, 3, 'Mirchi Ka Salan', 'Spicy green chilli curry in peanut-sesame gravy', 150.00, 1, 0, 1),
(6, 8, 'Rooh Afza Sharbat', 'Refreshing rose-flavored drink, a perfect biryani companion', 60.00, 1, 0, 1);

-- Green Bowl (Restaurant 7) — Healthy
INSERT INTO menu_items (restaurant_id, category_id, name, description, price, is_veg, is_bestseller, is_available) VALUES
(7, 9, 'Quinoa Buddha Bowl', 'Quinoa, roasted chickpeas, avocado, cherry tomatoes, tahini dressing', 349.00, 1, 1, 1),
(7, 9, 'Grilled Chicken Salad', 'Mixed greens, grilled chicken, feta, cranberries, balsamic vinaigrette', 299.00, 0, 1, 1),
(7, 9, 'Acai Smoothie Bowl', 'Blended acai berries topped with granola, banana, and chia seeds', 279.00, 1, 0, 1),
(7, 9, 'Avocado Toast', 'Sourdough bread with smashed avocado, cherry tomatoes, and microgreens', 249.00, 1, 0, 1),
(7, 8, 'Green Detox Juice', 'Spinach, kale, apple, ginger, and lemon cold-pressed juice', 179.00, 1, 0, 1),
(7, 9, 'Protein Power Bowl', 'Brown rice, grilled tofu, edamame, carrots, sesame dressing', 329.00, 1, 0, 1);

-- Sweet Cravings (Restaurant 8) — Desserts
INSERT INTO menu_items (restaurant_id, category_id, name, description, price, is_veg, is_bestseller, is_available) VALUES
(8, 7, 'Belgian Chocolate Cake', 'Rich, moist triple-layer chocolate cake with ganache frosting', 349.00, 1, 1, 1),
(8, 7, 'Gulab Jamun', 'Soft milk-solid dumplings soaked in cardamom-rose sugar syrup (6 pcs)', 149.00, 1, 1, 1),
(8, 7, 'New York Cheesecake', 'Classic creamy cheesecake with graham cracker crust and berry compote', 299.00, 1, 0, 1),
(8, 7, 'Rasmalai', 'Soft cottage cheese patties in saffron-flavored sweetened milk (4 pcs)', 179.00, 1, 0, 1),
(8, 7, 'Brownie Sundae', 'Warm fudge brownie with vanilla ice cream, hot fudge, and nuts', 249.00, 1, 0, 1),
(8, 8, 'Cold Coffee Frappe', 'Blended iced coffee with cream, chocolate drizzle, and whipped cream', 169.00, 1, 0, 1),
(8, 7, 'Mango Mousse', 'Light and airy Alphonso mango mousse with fresh mango chunks', 199.00, 1, 0, 1);

-- ============================================================
-- SEED: Riders
-- ============================================================
INSERT INTO riders (user_id, vehicle_type, license_plate, is_online, is_verified, total_deliveries, total_earnings, avg_rating) VALUES
(11, 'motorcycle', 'DL-01-AB-1234', 1, 1, 156, 23400.00, 4.6),
(12, 'motorcycle', 'DL-02-CD-5678', 1, 1, 89, 13350.00, 4.3),
(13, 'bicycle', 'N/A', 0, 1, 42, 4200.00, 4.1);

-- ============================================================
-- SEED: Addresses
-- ============================================================
INSERT INTO addresses (user_id, label, address_line, city, zip, is_default) VALUES
(7, 'Home', '42 Vasant Kunj, Sector C', 'New Delhi', '110070', 1),
(7, 'Work', '15 Cyber Hub, DLF Phase 2', 'Gurugram', '122002', 0),
(8, 'Home', '78 Dwarka Sector 12', 'New Delhi', '110075', 1),
(9, 'Home', '23 Rohini Sector 8', 'New Delhi', '110085', 1),
(9, 'Office', '90 Nehru Place', 'New Delhi', '110019', 0),
(10, 'Home', '56 Janakpuri Block B', 'New Delhi', '110058', 1);

-- ============================================================
-- SEED: Coupons
-- ============================================================
INSERT INTO coupons (code, type, value, min_order, max_discount, valid_from, valid_till, max_uses, used_count, is_active) VALUES
('WELCOME50', 'percentage', 50.00, 199.00, 100.00, '2026-01-01', '2026-12-31', 1000, 45, 1),
('FLAT100', 'flat', 100.00, 499.00, 100.00, '2026-01-01', '2026-12-31', 500, 23, 1),
('SPICY20', 'percentage', 20.00, 299.00, 150.00, '2026-06-01', '2026-08-31', 200, 12, 1),
('FREEDEL', 'flat', 30.00, 199.00, 30.00, '2026-01-01', '2026-12-31', NULL, 89, 1),
('SUMMER30', 'percentage', 30.00, 399.00, 200.00, '2026-06-01', '2026-07-31', 300, 67, 1);

-- ============================================================
-- SEED: Sample Orders
-- ============================================================
INSERT INTO orders (order_number, customer_id, restaurant_id, rider_id, delivery_address, status, subtotal, delivery_fee, tax, discount, total, payment_method, payment_status, placed_at, confirmed_at, preparing_at, ready_at, picked_up_at, delivered_at) VALUES
('QB-20260620-001', 7, 1, 11, '42 Vasant Kunj, Sector C, New Delhi', 'delivered', 600.00, 25.00, 31.25, 0.00, 656.25, 'cod', 'paid', '2026-06-20 12:30:00', '2026-06-20 12:32:00', '2026-06-20 12:35:00', '2026-06-20 12:55:00', '2026-06-20 12:58:00', '2026-06-20 13:15:00'),
('QB-20260621-002', 8, 3, 12, '78 Dwarka Sector 12, New Delhi', 'delivered', 698.00, 20.00, 35.90, 100.00, 653.90, 'card', 'paid', '2026-06-21 19:00:00', '2026-06-21 19:03:00', '2026-06-21 19:05:00', '2026-06-21 19:25:00', '2026-06-21 19:28:00', '2026-06-21 19:45:00'),
('QB-20260622-003', 9, 5, 11, '23 Rohini Sector 8, New Delhi', 'delivered', 527.00, 15.00, 27.10, 0.00, 569.10, 'upi', 'paid', '2026-06-22 13:15:00', '2026-06-22 13:17:00', '2026-06-22 13:19:00', '2026-06-22 13:30:00', '2026-06-22 13:33:00', '2026-06-22 13:48:00'),
('QB-20260623-004', 7, 6, 12, '42 Vasant Kunj, Sector C, New Delhi', 'delivered', 740.00, 30.00, 38.50, 0.00, 808.50, 'cod', 'paid', '2026-06-23 20:00:00', '2026-06-23 20:05:00', '2026-06-23 20:08:00', '2026-06-23 20:40:00', '2026-06-23 20:43:00', '2026-06-23 21:00:00'),
('QB-20260624-005', 10, 1, 11, '56 Janakpuri Block B, New Delhi', 'delivered', 380.00, 25.00, 20.25, 50.00, 375.25, 'card', 'paid', '2026-06-24 12:00:00', '2026-06-24 12:02:00', '2026-06-24 12:05:00', '2026-06-24 12:30:00', '2026-06-24 12:33:00', '2026-06-24 12:50:00'),
('QB-20260625-006', 8, 4, NULL, '78 Dwarka Sector 12, New Delhi', 'preparing', 480.00, 25.00, 25.25, 0.00, 530.25, 'cod', 'pending', '2026-06-25 10:00:00', '2026-06-25 10:02:00', '2026-06-25 10:05:00', NULL, NULL, NULL),
('QB-20260625-007', 9, 2, 12, '23 Rohini Sector 8, New Delhi', 'on_the_way', 630.00, 30.00, 33.00, 0.00, 693.00, 'upi', 'pending', '2026-06-25 10:10:00', '2026-06-25 10:12:00', '2026-06-25 10:15:00', '2026-06-25 10:35:00', '2026-06-25 10:38:00', NULL),
('QB-20260625-008', 7, 3, NULL, '15 Cyber Hub, DLF Phase 2, Gurugram', 'placed', 449.00, 20.00, 23.45, 0.00, 492.45, 'card', 'pending', '2026-06-25 10:30:00', NULL, NULL, NULL, NULL, NULL),
('QB-20260624-009', 10, 8, 11, '56 Janakpuri Block B, New Delhi', 'delivered', 498.00, 20.00, 25.90, 0.00, 543.90, 'cod', 'paid', '2026-06-24 15:00:00', '2026-06-24 15:03:00', '2026-06-24 15:05:00', '2026-06-24 15:25:00', '2026-06-24 15:28:00', '2026-06-24 15:45:00'),
('QB-20260623-010', 7, 5, 12, '42 Vasant Kunj, Sector C, New Delhi', 'cancelled', 199.00, 15.00, 10.70, 0.00, 224.70, 'cod', 'refunded', '2026-06-23 14:00:00', '2026-06-23 14:02:00', NULL, NULL, NULL, NULL);

-- SEED: Order Items for the orders above
INSERT INTO order_items (order_id, menu_item_id, name, price, quantity) VALUES
(1, 1, 'Butter Chicken', 320.00, 1),
(1, 3, 'Dal Makhani', 220.00, 1),
(1, 5, 'Garlic Naan', 60.00, 1),
(2, 15, 'Margherita Pizza', 299.00, 1),
(2, 16, 'Pepperoni Pizza', 399.00, 1),
(3, 29, 'Classic Smash Burger', 199.00, 2),
(3, 33, 'Onion Rings', 129.00, 1),
(4, 36, 'Hyderabadi Chicken Biryani', 320.00, 1),
(4, 37, 'Mutton Biryani', 420.00, 1),
(5, 1, 'Butter Chicken', 320.00, 1),
(5, 5, 'Garlic Naan', 60.00, 1),
(6, 22, 'Chicken Manchurian', 280.00, 1),
(6, 24, 'Chilli Paneer', 250.00, 1),
(7, 8, 'Seekh Kebab', 350.00, 1),
(7, 9, 'Chicken Tikka', 280.00, 1),
(8, 17, 'BBQ Chicken Pizza', 449.00, 1),
(9, 43, 'Belgian Chocolate Cake', 349.00, 1),
(9, 48, 'Cold Coffee Frappe', 169.00, 1),
(10, 29, 'Classic Smash Burger', 199.00, 1);

-- ============================================================
-- SEED: Reviews
-- ============================================================
INSERT INTO reviews (order_id, customer_id, restaurant_id, rider_id, food_rating, delivery_rating, comment, reply, created_at) VALUES
(1, 7, 1, 11, 5, 5, 'Absolutely amazing butter chicken! Best I have had in Delhi. The naan was perfectly fluffy too.', 'Thank you so much! We are glad you loved it. Come back soon!', '2026-06-20 14:00:00'),
(2, 8, 3, 12, 4, 4, 'Great pizza, crust was perfect. Delivery was quick. Will order again!', NULL, '2026-06-21 20:30:00'),
(3, 9, 5, 11, 5, 5, 'The smash burger is incredible! Juicy patty and the sauce is to die for.', 'Glad you enjoyed it! Try our BBQ Bacon next time!', '2026-06-22 14:30:00'),
(4, 7, 6, 12, 5, 4, 'The biryani was aromatic and flavorful. Mutton was fall-off-the-bone tender. Slight delay in delivery though.', 'Thank you for your kind words! We will work on delivery times.', '2026-06-23 22:00:00'),
(5, 10, 1, 11, 4, 5, 'Good food as always. Garlic naan could have been a bit hotter.', NULL, '2026-06-24 13:30:00'),
(9, 10, 8, 11, 5, 5, 'The chocolate cake was heavenly! Perfectly moist and rich. Cold coffee was great too.', 'Thank you! Our baker will be thrilled to hear this!', '2026-06-24 16:30:00');

-- ============================================================
-- SEED: Notifications
-- ============================================================
INSERT INTO notifications (user_id, title, message, type, is_read, created_at) VALUES
(7, 'Order Delivered', 'Your order QB-20260620-001 from Spice Garden has been delivered. Enjoy your meal!', 'order', 1, '2026-06-20 13:15:00'),
(7, 'Special Offer!', 'Use code SUMMER30 to get 30% off on your next order. Valid till July 31!', 'promo', 0, '2026-06-24 10:00:00'),
(8, 'Welcome to QuickBite!', 'Start ordering from 500+ restaurants. Use code WELCOME50 for 50% off!', 'system', 1, '2026-06-15 09:00:00'),
(2, 'New Order Received', 'You have a new order QB-20260625-008 from Ananya Singh', 'order', 0, '2026-06-25 10:30:00'),
(11, 'Delivery Completed', 'You have completed delivery of QB-20260624-005. Earnings: ₹150', 'order', 1, '2026-06-24 12:50:00');

-- ============================================================
-- SEED: Support Tickets
-- ============================================================
INSERT INTO support_tickets (user_id, order_id, subject, message, status, priority, admin_reply, created_at) VALUES
(8, 2, 'Late Delivery', 'My order was supposed to arrive in 30 minutes but took 45 minutes. Not acceptable.', 'resolved', 'medium', 'We apologize for the delay. A ₹50 credit has been added to your account.', '2026-06-21 21:00:00'),
(9, NULL, 'Cannot add new address', 'I am trying to add a new delivery address but the save button is not working.', 'open', 'high', NULL, '2026-06-24 18:00:00');

-- ============================================================
-- SEED: Favorites
-- ============================================================
INSERT INTO favorites (user_id, restaurant_id) VALUES
(7, 1), (7, 6), (7, 3),
(8, 3), (8, 5),
(9, 5), (9, 1),
(10, 8), (10, 6);

-- ============================================================
-- SEED: Subscription Plans
-- ============================================================
INSERT INTO subscription_plans (plan_type, name, price, discount_percentage, benefits, trial_days, is_active) VALUES
('weekly', 'BiteBox Weekly', 59.00, 0, '["Free delivery on all orders", "5% cashback on every order", "Standard customer support"]', 3, 1),
('monthly', 'BiteBox Monthly', 199.00, 0, '["Free delivery on all orders", "5% cashback on every order", "Priority customer support", "Exclusive monthly coupons"]', 0, 1),
('quarterly', 'BiteBox Quarterly', 499.00, 17, '["Free delivery on all orders", "10% cashback on every order", "Priority customer support", "Exclusive quarterly coupons", "Birthday special offer"]', 0, 1),
('yearly', 'BiteBox Yearly', 1499.00, 37, '["Free delivery on all orders", "15% cashback on every order", "24/7 VIP customer support", "Exclusive yearly coupons", "Birthday special offer", "Anniversary special offer", "Early access to new restaurants"]', 0, 1),
('lifetime', 'BiteBox Lifetime', 4999.00, 0, '["Free delivery on all orders", "20% cashback on every order", "24/7 VIP customer support", "Exclusive monthly & yearly coupons", "Lifetime benefits guarantee"]', 0, 1);

-- ============================================================
-- Create indexes for performance
-- ============================================================
CREATE INDEX idx_orders_customer ON orders(customer_id);
CREATE INDEX idx_orders_restaurant ON orders(restaurant_id);
CREATE INDEX idx_orders_rider ON orders(rider_id);
CREATE INDEX idx_orders_status ON orders(status);
CREATE INDEX idx_orders_placed_at ON orders(placed_at);
CREATE INDEX idx_menu_items_restaurant ON menu_items(restaurant_id);
CREATE INDEX idx_menu_items_category ON menu_items(category_id);
CREATE INDEX idx_reviews_restaurant ON reviews(restaurant_id);
CREATE INDEX idx_notifications_user ON notifications(user_id);
CREATE INDEX idx_notifications_read ON notifications(is_read);
CREATE INDEX idx_cart_user ON cart(user_id);
