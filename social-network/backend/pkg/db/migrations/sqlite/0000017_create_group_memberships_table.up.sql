CREATE TABLE IF NOT EXISTS group_memberships (
    group_id INTEGER NOT NULL,
    user_id INTEGER NOT NULL,
    status TEXT NOT NULL DEFAULT 'accepted',
    joined_at DATETIME DEFAULT (DATETIME('now')),
    FOREIGN KEY (group_id) REFERENCES groups(group_id) ON DELETE CASCADE,
    FOREIGN KEY (user_id) REFERENCES users(user_id),
    PRIMARY KEY (group_id, user_id)
);