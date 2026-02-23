CREATE TABLE IF NOT EXISTS private_post_viewers (
    post_id INTEGER NOT NULL,
    viewer_id INTEGER NOT NULL,
    FOREIGN KEY (post_id) REFERENCES posts(post_id) ON DELETE CASCADE,
    FOREIGN KEY (viewer_id) REFERENCES users(user_id),
    PRIMARY KEY (post_id, viewer_id)
);