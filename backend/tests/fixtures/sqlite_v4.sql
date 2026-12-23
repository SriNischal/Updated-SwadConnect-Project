
CREATE TABLE IF NOT EXISTS users (
 id INTEGER PRIMARY KEY, email TEXT UNIQUE COLLATE NOCASE NOT NULL,
 name TEXT NOT NULL, password TEXT NOT NULL, role TEXT NOT NULL CHECK(role IN ('admin','partner','customer','rider')),
 blocked INTEGER NOT NULL DEFAULT 0 CHECK(blocked IN (0,1)), created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
 digest TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS restaurants (
 id INTEGER PRIMARY KEY, public_id TEXT UNIQUE NOT NULL, owner_id INTEGER NOT NULL REFERENCES users(id),
 profile TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','suspended')),
 accepting INTEGER DEFAULT 0, auto_accept INTEGER DEFAULT 0, reopen TEXT DEFAULT '', day_off TEXT DEFAULT '',
 docs_checked INTEGER NOT NULL DEFAULT 0, commission REAL NOT NULL DEFAULT 15 CHECK(commission BETWEEN 0 AND 40), sections TEXT NOT NULL DEFAULT '[]'
);
CREATE TABLE IF NOT EXISTS dishes (
 id INTEGER PRIMARY KEY, public_id TEXT UNIQUE NOT NULL, restaurant_id INTEGER NOT NULL REFERENCES restaurants(id),
 data TEXT NOT NULL, deleted INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS rider_profiles (
 user_id INTEGER PRIMARY KEY REFERENCES users(id), profile TEXT NOT NULL, docs TEXT NOT NULL,
 kyc TEXT NOT NULL DEFAULT 'pending' CHECK(kyc IN ('pending','verified','suspended')),
 online INTEGER DEFAULT 0, shift TEXT DEFAULT 'full', since INTEGER DEFAULT 0,
 mins REAL DEFAULT 0, cash INTEGER DEFAULT 0, rejected INTEGER DEFAULT 0
);
CREATE TABLE IF NOT EXISTS customer_profiles (
 user_id INTEGER PRIMARY KEY REFERENCES users(id), preferences TEXT NOT NULL DEFAULT '{}'
);
CREATE TABLE IF NOT EXISTS addresses (
 id TEXT PRIMARY KEY, customer_id INTEGER NOT NULL REFERENCES users(id), data TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS favourites (
 customer_id INTEGER NOT NULL REFERENCES users(id), restaurant_id INTEGER NOT NULL REFERENCES restaurants(id),
 dish_id TEXT NOT NULL DEFAULT '', PRIMARY KEY(customer_id, restaurant_id, dish_id)
);
CREATE TABLE IF NOT EXISTS orders (
 id INTEGER PRIMARY KEY AUTOINCREMENT, customer_id INTEGER NOT NULL REFERENCES users(id),
 restaurant_id INTEGER NOT NULL REFERENCES restaurants(id), rider_id INTEGER REFERENCES users(id),
 status TEXT NOT NULL CHECK(status IN ('placed','accepted','ready','picked','delivered','rejected','cancelled')),
 rider_stage TEXT NOT NULL DEFAULT '', created_at INTEGER NOT NULL, accepted_at INTEGER DEFAULT 0,
 prep_minutes INTEGER DEFAULT 0, ready_at INTEGER DEFAULT 0, delivered_at INTEGER DEFAULT 0,
 reason TEXT DEFAULT '', payload TEXT NOT NULL, code_digest TEXT NOT NULL, code_secret TEXT NOT NULL,
 code_attempts INTEGER DEFAULT 0, code_retry_at INTEGER DEFAULT 0, idempotency TEXT NOT NULL,
 UNIQUE(customer_id,idempotency)
);
CREATE UNIQUE INDEX IF NOT EXISTS one_active_job ON orders(rider_id)
 WHERE rider_id IS NOT NULL AND status NOT IN ('delivered','cancelled','rejected');
CREATE TABLE IF NOT EXISTS order_events (
 id INTEGER PRIMARY KEY, order_id INTEGER NOT NULL REFERENCES orders(id), status TEXT NOT NULL,
 at INTEGER NOT NULL, actor_id INTEGER NOT NULL REFERENCES users(id)
);
CREATE TABLE IF NOT EXISTS delivery_rejections (
 order_id INTEGER NOT NULL REFERENCES orders(id), rider_id INTEGER NOT NULL REFERENCES users(id),
 PRIMARY KEY(order_id,rider_id)
);
CREATE TABLE IF NOT EXISTS ratings (
 order_id INTEGER PRIMARY KEY REFERENCES orders(id), food INTEGER NOT NULL CHECK(food BETWEEN 1 AND 5),
 rider INTEGER NOT NULL CHECK(rider BETWEEN 1 AND 5), text TEXT NOT NULL, reply TEXT DEFAULT ''
);
CREATE TABLE IF NOT EXISTS restaurant_resources (
 id INTEGER PRIMARY KEY, restaurant_id INTEGER NOT NULL REFERENCES restaurants(id),
 kind TEXT NOT NULL CHECK(kind IN ('offer','ad','staff')), data TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS tickets (
 id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), order_id INTEGER REFERENCES orders(id),
 restaurant_id INTEGER REFERENCES restaurants(id), subject TEXT NOT NULL, message TEXT NOT NULL,
 at INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'open', reply TEXT DEFAULT ''
);
CREATE TABLE IF NOT EXISTS notifications (
 id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), title TEXT NOT NULL,
 body TEXT NOT NULL, at INTEGER NOT NULL, read INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS platform_settings (id INTEGER PRIMARY KEY CHECK(id=1), data TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS audit_log (
 id INTEGER PRIMARY KEY, actor_id INTEGER REFERENCES users(id), action TEXT NOT NULL, at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS settlements (
 key TEXT PRIMARY KEY, paid_at INTEGER NOT NULL, actor_id INTEGER NOT NULL REFERENCES users(id), reference TEXT NOT NULL DEFAULT ''
);
CREATE TABLE IF NOT EXISTS cash_records (
 id INTEGER PRIMARY KEY, rider_id INTEGER NOT NULL REFERENCES users(id), amount INTEGER NOT NULL,
 at INTEGER NOT NULL, actor_id INTEGER NOT NULL REFERENCES users(id), kind TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS orders_restaurant ON orders(restaurant_id,status);
CREATE INDEX IF NOT EXISTS orders_customer ON orders(customer_id,created_at);
CREATE INDEX IF NOT EXISTS sessions_expiry ON sessions(expires);
CREATE INDEX IF NOT EXISTS dishes_rest ON dishes(restaurant_id,deleted);
CREATE INDEX IF NOT EXISTS notifications_user ON notifications(user_id,at);
PRAGMA user_version=3;

CREATE TABLE IF NOT EXISTS feature_requests (
 id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL REFERENCES users(id),
 role TEXT NOT NULL, restaurant_id INTEGER REFERENCES restaurants(id), module TEXT NOT NULL,
 payload TEXT NOT NULL, status TEXT NOT NULL CHECK(status IN ('submitted','applied','reviewed','rejected')),
 created_at INTEGER NOT NULL, reviewed_at INTEGER, review_note TEXT DEFAULT '', reviewer_id INTEGER REFERENCES users(id)
);
CREATE TABLE IF NOT EXISTS feature_submission_keys (
 user_id INTEGER NOT NULL REFERENCES users(id), request_key TEXT NOT NULL,
 request_id INTEGER NOT NULL REFERENCES feature_requests(id), PRIMARY KEY(user_id,request_key)
);
CREATE INDEX IF NOT EXISTS feature_request_owner ON feature_requests(user_id,restaurant_id,module,id);
CREATE TABLE IF NOT EXISTS feature_preferences (
 user_id INTEGER NOT NULL REFERENCES users(id), scope TEXT NOT NULL, module TEXT NOT NULL,
 data TEXT NOT NULL, updated_at INTEGER NOT NULL, PRIMARY KEY(user_id,scope,module)
);
CREATE TABLE IF NOT EXISTS dish_inventory (
 dish_id INTEGER PRIMARY KEY REFERENCES dishes(id), quantity INTEGER NOT NULL CHECK(quantity>=0),
 threshold INTEGER NOT NULL CHECK(threshold>=0), updated_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS stock_reservations (
 order_id INTEGER NOT NULL REFERENCES orders(id), dish_id INTEGER NOT NULL REFERENCES dishes(id),
 quantity INTEGER NOT NULL CHECK(quantity>0), released INTEGER NOT NULL DEFAULT 0,
 PRIMARY KEY(order_id,dish_id)
);
CREATE TABLE IF NOT EXISTS platform_coupons (
 code TEXT PRIMARY KEY COLLATE NOCASE, label TEXT NOT NULL, kind TEXT NOT NULL,
 value REAL NOT NULL, minimum INTEGER NOT NULL, redemption_limit INTEGER NOT NULL,
 starts TEXT NOT NULL, ends TEXT NOT NULL, audience TEXT NOT NULL, enabled INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE IF NOT EXISTS coupon_redemptions (
 order_id INTEGER PRIMARY KEY REFERENCES orders(id), code TEXT NOT NULL REFERENCES platform_coupons(code)
);
CREATE TABLE IF NOT EXISTS verified_phones (
 user_id INTEGER PRIMARY KEY REFERENCES users(id), phone TEXT UNIQUE NOT NULL, verified_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS otp_challenges (
 id TEXT PRIMARY KEY, user_id INTEGER REFERENCES users(id), role TEXT NOT NULL, phone_digest TEXT NOT NULL,
 phone TEXT NOT NULL, purpose TEXT NOT NULL, provider_sid TEXT, expires INTEGER NOT NULL, attempts INTEGER NOT NULL DEFAULT 0,
 used INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS otp_phone_time ON otp_challenges(phone_digest,created_at);
CREATE TABLE IF NOT EXISTS payment_intents (
 id TEXT PRIMARY KEY, customer_id INTEGER NOT NULL REFERENCES users(id), idempotency TEXT NOT NULL,
 amount INTEGER NOT NULL CHECK(amount>0), currency TEXT NOT NULL DEFAULT 'INR', checkout_data TEXT NOT NULL,
 status TEXT NOT NULL, gateway_order_id TEXT UNIQUE, gateway_payment_id TEXT UNIQUE,
 order_id INTEGER UNIQUE REFERENCES orders(id), detail TEXT DEFAULT '', created_at INTEGER NOT NULL,
 updated_at INTEGER NOT NULL, refund_id TEXT UNIQUE, refund_status TEXT,
 UNIQUE(customer_id,idempotency)
);
CREATE TABLE IF NOT EXISTS payment_events (
 event_id TEXT PRIMARY KEY, received_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS rider_locations (
 order_id INTEGER PRIMARY KEY REFERENCES orders(id), rider_id INTEGER NOT NULL REFERENCES users(id),
 lat REAL NOT NULL, lng REAL NOT NULL, accuracy REAL NOT NULL, recorded_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS push_devices (
 token TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), session_digest TEXT NOT NULL,
 created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS push_queue (
 notification_id INTEGER NOT NULL REFERENCES notifications(id), token TEXT NOT NULL,
 status TEXT NOT NULL DEFAULT 'pending', attempts INTEGER NOT NULL DEFAULT 0,
 retry_at INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(notification_id,token)
);
CREATE INDEX IF NOT EXISTS push_pending ON push_queue(status,retry_at);
PRAGMA user_version=4;
