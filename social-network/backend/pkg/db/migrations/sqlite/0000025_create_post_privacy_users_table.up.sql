CREATE TABLE IF NOT EXISTS post_privacy_users (
    privacy_id INTEGER PRIMARY KEY AUTOINCREMENT,
    post_id INTEGER NOT NULL,
    allowed_user_id INTEGER NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (post_id) REFERENCES posts(post_id) ON DELETE CASCADE,
    FOREIGN KEY (allowed_user_id) REFERENCES users(user_id),
    UNIQUE(post_id, allowed_user_id)
);