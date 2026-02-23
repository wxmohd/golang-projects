CREATE TABLE IF NOT EXISTS user_last_messages (
    user_id INTEGER,
    other_user_id INTEGER,
    last_message_timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id, other_user_id),
    FOREIGN KEY (user_id) REFERENCES users(user_id),
    FOREIGN KEY (other_user_id) REFERENCES users(user_id)
);