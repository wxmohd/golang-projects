package auth

import (
	"database/sql"
	"encoding/json"
	// "forum/backend/pkg/common"
	// "forum/backend/pkg/events"

	"log"
	"net/http"
	"time"

	"golang.org/x/crypto/bcrypt"
	// "forum/backend/pkg/common"
	// "forum/backend/websocket"
	// "forum/backend/pkg/session"
	"social-network/backend/pkg/events"
	"social-network/backend/pkg/common"
	"social-network/backend/pkg/session"


)

// HandleLogin processes user login
func HandleLogin(w http.ResponseWriter, r *http.Request, db *sql.DB) {
	session.SetupCORS(w)  // Use the same CORS setup as other handlers
	w.Header().Set("Content-Type", "application/json")

	// Handle preflight OPTIONS request
	if r.Method == "OPTIONS" {
		w.WriteHeader(http.StatusOK)
		return
	}

	// Only allow POST requests
	if r.Method != http.MethodPost {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Method not allowed",
		})
		return
	}

	// Parse JSON body
	var credentials struct {
		Username string `json:"username"` // Can be username or email
		Password string `json:"password"`
	}

	if err := json.NewDecoder(r.Body).Decode(&credentials); err != nil {
		log.Printf("Error decoding JSON: %v", err)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Invalid request format",
		})
		return
	}

	log.Printf("Login attempt for username: %s", credentials.Username)

	// Lookup user by email or username
	user, err := ValByEmailOrUsername(db, credentials.Username)
	if err != nil {
		log.Printf("Error retrieving user: %v", err)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Invalid credentials",
		})
		return
	}
	
	// Check if user was found
	if user == nil {
		log.Printf("User not found for: %s", credentials.Username)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Invalid username or password",
		})
		return
	}
	
	log.Printf("User retrieved: %+v", user) // Log to confirm user retrieval

	// Compare passwords
	err = bcrypt.CompareHashAndPassword([]byte(user.Password), []byte(credentials.Password))
	if err != nil {
		log.Printf("Password mismatch for user ID: %d", user.UserID)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Invalid username or password",
		})
		return
	}

	// Create a new session (this will also delete any existing sessions)
	sessionID := session.CreateSession(w, user.UserID, db)
	if sessionID == "" {
		// Handle session creation failure
		w.WriteHeader(http.StatusInternalServerError)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Failed to create session",
		})
		return
	}

	// Optionally broadcast user status
	events.BroadcastUserStatus(db, user.UserID, "online")

	// Return success response
	json.NewEncoder(w).Encode(map[string]interface{}{
		"success": true,
		"user": map[string]interface{}{
			"id":       user.UserID,
			"username": user.NickName,
			"email":    user.Email,
		},
	})
}

func Logout(w http.ResponseWriter, r *http.Request, db *sql.DB) {
    w.Header().Set("Content-Type", "application/json")

    session, err := session.GetSession(r, db)
    if err != nil {
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error":   "Session not found",
        })
        return
    }

    // Broadcast the user going offline before removing the session
    events.BroadcastUserStatus(db, session.UserID, "offline")

    err = events.RemoveSession(db, session.SessionID)
    if err != nil {
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error":   "Error removing session",
        })
        return
    }

    // Clear the session cookie
    http.SetCookie(w, &http.Cookie{
        Name:     "session_id",
        Value:    "",
        Path:     "/",
        HttpOnly: true,
        MaxAge:   -1,
    })

    json.NewEncoder(w).Encode(map[string]interface{}{
        "success": true,
        "message": "Logged out successfully",
    })
}

func IsLoggedIn(r *http.Request, db *sql.DB) bool {
	session, err := session.GetSession(r, db)
	if err != nil {
		return false
	}
	
	// Parse the expires_at string
	expiresAt, err := time.Parse("2006-01-02 15:04:05", session.ExpiresAt)
	if err != nil {
		return false
	}
	
	return session != nil && expiresAt.After(time.Now())
}

func GetUserByID(db *sql.DB, userID int) (*common.User, error) {
	user := &common.User{}
	query := `SELECT user_id, email, nickname FROM users WHERE user_id = ?`
	err := db.QueryRow(query, userID).Scan(&user.UserID, &user.Email, &user.NickName)
	if err != nil {
		return nil, err
	}
	return user, nil
}
