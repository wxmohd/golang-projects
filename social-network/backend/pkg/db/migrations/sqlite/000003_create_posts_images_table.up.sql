CREATE TABLE IF NOT EXISTS post_images (
    image_id INTEGER PRIMARY KEY AUTOINCREMENT,
    post_id INTEGER NOT NULL,
    image_path TEXT NOT NULL,
    created_at DATETIME DEFAULT (DATETIME('now')),
    FOREIGN KEY (post_id) REFERENCES posts(post_id) ON DELETE CASCADE
);