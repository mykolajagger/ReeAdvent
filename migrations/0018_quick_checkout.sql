-- Швидке замовлення: до оплати лише пошта; імена, партнер, місто й дата — після оплати. Режим «для нас» / «у подарунок».
ALTER TABLE orders ADD COLUMN mode TEXT;
ALTER TABLE orders ADD COLUMN setup_hash TEXT;
ALTER TABLE orders ADD COLUMN setup_hash2 TEXT;
ALTER TABLE orders ADD COLUMN setup_at INTEGER;
CREATE TABLE IF NOT EXISTS invites (token_hash TEXT PRIMARY KEY, member_id TEXT NOT NULL, created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL, claimed_at INTEGER);
