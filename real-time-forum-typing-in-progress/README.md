# Real-Time Forum with Typing Indicator

A full-stack real-time forum application built with Go and vanilla JavaScript, featuring live chat with typing indicators, user authentication, posts, and comments.

## Features

- **User Authentication**: Register, login, and logout functionality with secure session management
- **Posts & Comments**: Create forum posts and comment on existing posts with timestamps
- **Real-Time Chat**: Private messaging between users with WebSocket support
- **Typing Indicators**: See when other users are typing in real-time
- **User Profiles**: View user details and last login information
- **Database**: SQLite for persistent data storage

## Tech Stack

- **Backend**: Go 1.23
- **Frontend**: HTML, CSS, Vanilla JavaScript
- **Real-Time Communication**: WebSocket (Gorilla)
- **Database**: SQLite3
- **Security**: Password hashing with crypto

## Project Structure

```
├── main.go                 # Application entry point and route setup
├── go.mod                  # Go dependencies
├── schema.sql              # Database schema
├── server/
│   └── routes/
│       ├── auth.go         # Authentication handlers (register, login, logout)
│       ├── user.go         # User profile and data handlers
│       ├── post.go         # Post creation and retrieval
│       ├── comment.go       # Comment handlers
│       ├── chat.go         # Private messaging handlers
│       ├── websocket.go     # WebSocket connection handling
│       └── structs.go      # Data structures
└── static/
    ├── index.html          # Main HTML template
    ├── styles.css          # Styling
    └── js/
        ├── app.js          # Main application logic
        ├── auth.js         # Authentication UI logic
        ├── chat.js         # Chat functionality
        ├── post.js         # Post and comment UI
        ├── history.js      # Message history
        ├── pages.js        # Page navigation
        └── utils.js        # Utility functions
```

## Dependencies

- `github.com/google/uuid` - UUID generation
- `github.com/gorilla/websocket` - WebSocket support
- `github.com/mattn/go-sqlite3` - SQLite database driver
- `golang.org/x/crypto` - Password hashing and security

## Getting Started

### Prerequisites

- Go 1.23 or higher
- SQLite3

### Installation

1. Clone the repository:
```bash
git clone <repository-url>
cd real-time-forum-typing-in-progress
```

2. Install dependencies:
```bash
go mod download
```

3. Initialize the database:
```bash
sqlite3 forum.db < schema.sql
```

4. Run the application:
```bash
go run main.go
```

5. Open your browser and navigate to:
```
http://localhost:8080
```

## API Endpoints

### Authentication
- `POST /register` - Register a new user
- `POST /login` - Login user
- `POST /logout` - Logout user
- `GET /is_logged_in` - Check user login status

### Posts & Comments
- `POST /create_post` - Create a new forum post
- `GET /fetch_posts` - Retrieve all posts
- `POST /comment_post` - Add comment to a post
- `GET /fetch_comments` - Get comments for a post

### Users
- `GET /fetch_users` - List all users
- `GET /fetch_user_data` - Get user profile details

### Chat & Messaging
- `GET /get_messages` - Retrieve private messages
- `GET /last_message` - Get the most recent message
- `POST /chat` - Send a message
- `WebSocket /ws` - Real-time chat connection

## Database Schema

### Users Table
- Stores user profile information (nickname, email, age, gender, name)
- Includes password hash and login status

### Posts Table
- Forum posts with user_id, category, content, and timestamp

### Comments Table
- Comments linked to posts with user_id and timestamp

### Sessions Table
- Session tokens for user authentication

### Private Messages Table
- Direct messages between users with read status

## Usage

### Creating an Account
1. Click "Register" on the login page
2. Enter your details (nickname, email, password, age, gender)
3. Submit the form

### Creating a Post
1. Login to your account
2. Fill in the post details (category, content)
3. Click "Create Post"

### Real-Time Chat
1. Select a user from the users list
2. Start typing - other users will see the typing indicator
3. Send messages in real-time via WebSocket

## Development

### File Modifications
- Edit frontend files in `static/` for UI changes
- Edit route handlers in `server/routes/` for backend logic
- Update `schema.sql` for database schema changes

### Building
```bash
go build -o forum
```

## License

Specify your license here

## Contributing

Feel free to submit issues and enhancement requests!
