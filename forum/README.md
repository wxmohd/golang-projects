# Welcome to Forum

This project serves as a platform for users to discuss and share information about music groups. It includes features for posting comments, liking posts, and managing user sessions.

# Forum (Go)

Small forum web app written in Go that uses SQLite and server-side HTML templates.

## Overview

- The app serves HTML from the `temp/` folder and provides handlers in the `functions/` package.
- SQLite DB is stored at `temp/forum.db` and initialized using the SQL in `functions/schema.sql` on startup.
- Sessions are cookie-based and persisted in the `sessions` table.

## Features

- User registration and login
- Create posts and comments
- Like / dislike posts and comments
- Categories for posts

## Key files

- [main.go](main.go#L1-L200): application entry point; registers routes and starts the server.
- [functions/sqlExc.go](functions/sqlExc.go#L1-L200): loads and executes `functions/schema.sql` to initialize DB.
- [functions/session.go](functions/session.go#L1-L200): session creation, retrieval and DB persistence.
- [functions/log.go](functions/log.go#L1-L200): login and logout handlers and helpers.
- [functions/reg.go](functions/reg.go#L1-L200): registration handler.
- [functions/post.go](functions/post.go#L1-L200): post creation and retrieval logic.
- [functions/mainPage.go](functions/mainPage.go#L1-L200): main page rendering and filtering.
- [functions/structs.go](functions/structs.go#L1-L200): domain structs (User, Post, Comment, Category, Session).
- [functions/schema.sql](functions/schema.sql#L1-L200): SQL schema for tables.
- `temp/`: HTML templates and CSS used by the frontend (e.g., `temp/main.html`, `temp/loginPage.html`).

## Requirements

- Go 1.18+ (module-aware)
- SQLite (optional: bundled via `github.com/mattn/go-sqlite3`)

## Setup & Run

1. From the project root, ensure modules are present:

```bash
go mod tidy
```

2. Run the server (will create `temp/forum.db` and apply the schema automatically):

```bash
go run main.go
```

3. Open http://localhost:8800 in your browser.

Notes:
- Static files and templates are served from the `temp/` directory.
- The server logs to `log.txt`.

## Database

- The SQLite DB file is `temp/forum.db`.
- Schema is in [functions/schema.sql](functions/schema.sql#L1-L200) and executed on startup by `main.go` via `ExecuteSQLFile`.

## Development notes

- Registration and login do not currently hash passwords before storing (see `functions/log.go` and `functions/reg.go`). Consider adding bcrypt password hashing in `HandleReg` and checking hashed passwords in `HandleLog`.
- Session IDs are generated in `functions/session.go` and stored in `sessions` table.

## Next steps / Suggestions

- Add password hashing (bcrypt) before storing passwords.
- Add input validation and CSRF protection for forms.
- Add tests for DB functions and handlers.
- Add graceful shutdown handling for the HTTP server.

---

Created by Walaa Mohamed