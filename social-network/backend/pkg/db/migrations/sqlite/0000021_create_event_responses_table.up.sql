CREATE TABLE IF NOT EXISTS event_responses (
    response_id INTEGER PRIMARY KEY AUTOINCREMENT,
    event_id INTEGER NOT NULL,
    user_id INTEGER NOT NULL,
    response_status TEXT NOT NULL CHECK (response_status IN ('going', 'not_going')),
    updated_at DATETIME NOT NULL,
    FOREIGN KEY (event_id) REFERENCES group_events(event_id),
    FOREIGN KEY (user_id) REFERENCES users(user_id)
);