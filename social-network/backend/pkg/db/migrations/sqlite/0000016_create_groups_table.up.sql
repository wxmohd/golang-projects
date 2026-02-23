CREATE TABLE IF NOT EXISTS groups (
    group_id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    description TEXT,
    creator_id INTEGER NOT NULL,
    members INTEGER DEFAULT 1,
    avatar TEXT,
    created_at DATETIME DEFAULT (DATETIME('now')),
    FOREIGN KEY (creator_id) REFERENCES users(user_id)
);