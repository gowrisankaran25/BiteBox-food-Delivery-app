INSERT INTO subscription_plans (plan_type, name, price, discount_percentage, benefits, is_active) VALUES 
('monthly', 'BiteBox Monthly', 199.00, 0, '["Free delivery on all orders", "5% cashback on every order", "Priority customer support", "Exclusive monthly coupons"]', 1),
('quarterly', 'BiteBox Quarterly', 499.00, 17, '["Free delivery on all orders", "10% cashback on every order", "Priority customer support", "Exclusive quarterly coupons", "Birthday special offer"]', 1),
('yearly', 'BiteBox Yearly', 1499.00, 37, '["Free delivery on all orders", "15% cashback on every order", "24/7 VIP customer support", "Exclusive yearly coupons", "Birthday special offer", "Anniversary special offer", "Early access to new restaurants"]', 1)
ON DUPLICATE KEY UPDATE name=VALUES(name), price=VALUES(price), discount_percentage=VALUES(discount_percentage), benefits=VALUES(benefits);
