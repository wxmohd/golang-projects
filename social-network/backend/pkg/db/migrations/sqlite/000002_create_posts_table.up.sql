CREATE TABLE IF NOT EXISTS posts (
    post_id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    post_content TEXT NOT NULL,
    post_created_at DATETIME DEFAULT (DATETIME('now')),
    privacy_level TEXT DEFAULT 'public',
    FOREIGN KEY (user_id) REFERENCES users(user_id)
);