# BiteBox — Food Delivery Platform

A multi-role food delivery web app (Customer, Restaurant, Rider, Admin) with a
PHP + MySQL backend and a vanilla HTML/CSS/JS frontend.

### Separate animated 3D login portals
The app opens directly on a clean **Portal Hub** (`index.html`) — no marketing
landing page. It shows four animated portal cards, and each role has its own
dedicated, visually distinct, animated 3D sign-in page:

| Portal     | Theme  | 3D scene                                   |
|------------|--------|--------------------------------------------|
| Customer   | Orange | Tumbling food cube, orbiting spheres, ring |
| Restaurant | Green  | Rotating pyramids, utensil cube, plate orb |
| Rider      | Cyan   | Moving road grid, speed streaks, wheels    |
| Admin      | Purple | Security grid floor, shield cube, pyramid  |

Shared styling lives in `css/auth.css`; shared behaviour in `js/auth.js`
(driven by `data-*` attributes on each page's `<body>`).

### Upgraded auth features
- **Login *and* registration** on each portal (Customer / Restaurant / Rider).
  Admin is sign-in only.
- **Show / hide password** toggle.
- **Caps Lock warning** while typing the password.
- **Remember email** (per role, via `localStorage`).
- **Demo credential quick-fill** button on every portal.
- **Forgot password** helper.
- **Wrong-portal guard** — signing in with the wrong role is rejected with a
  helpful message instead of leaking into the wrong dashboard.

### Upgraded Premium Subscription System
- **Weekly & Lifetime Plan Options** — Added a ₹59/week plan (with a 3-day free trial) and a ₹4,999 lifetime plan (with the end date safely capped at year 2037 to prevent MySQL timestamp overflow errors).
- **Free Trial support** — Dynamic trial duration tracking via `trial_days` configuration.
- **Auto-Renewal & Transaction ID logs** — Tracks user auto-renewal preferences and records simulated payment transaction references.
- **Dynamic Badge States** — Shows a distinct yellow `TRIALING` badge state in both the Customer Portal and Admin Console.

### Robust Admin Console Controls
- **Offline Action Labels** — Action buttons (Edit & Delete) in Coupons and Food Categories tables now include explicit text labels to remain functional even if FontAwesome icons fail to load (e.g., when offline or when a CDN is blocked).

## Running locally

```bash
# 1. Create the database + seed data
mysql -u root < database/schema.sql

# 2. Serve the app (PHP built-in server)
php -S localhost:8080

# 3. Open http://localhost:8080/index.html
```

The DB connection is configured in `api/config.php`
(`DB_HOST=localhost`, `DB_NAME=food_delivery_db`, `DB_USER=root`, `DB_PASS=''`).

## Demo credentials

All seed accounts use the password **`password123`**.

| Role       | Email                 |
|------------|-----------------------|
| Admin      | admin@quickbite.com   |
| Restaurant | rajesh@email.com      |
| Customer   | ananya@email.com      |
| Rider      | suresh@email.com      |

(Use the "Fill demo credentials" button on each portal to auto-fill.)
## License

This project is licensed under the Apache License 2.0. See the LICENSE file for details.