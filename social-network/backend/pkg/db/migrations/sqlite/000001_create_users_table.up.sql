CREATE TABLE IF NOT EXISTS users (
    user_id INTEGER PRIMARY KEY AUTOINCREMENT,
    nickname TEXT UNIQUE,
    date_of_birth TEXT NOT NULL,
    gender TEXT NOT NULL,
    firstname TEXT NOT NULL,
    lastname TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    password TEXT NOT NULL,
    avatar TEXT,
    about_me TEXT,
    profile_visibility TEXT DEFAULT 'public',
    status TEXT DEFAULT 'offline'
);