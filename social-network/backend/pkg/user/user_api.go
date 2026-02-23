package user

import (
	"database/sql"
	"encoding/json"

	// "forum/backend/websocket"
    // "social-network/backend/websocket"
	"social-network/backend/pkg/events"

	"log"
	"net/http"
)

// GetCurrentUserHandler handles requests to get the currently logged in user's information
func GetCurrentUserHandler(w http.ResponseWriter, r *http.Request, db *sql.DB) {
	w.Header().Set("Content-Type", "application/json")

	// Get session from cookie
	cookie, err := r.Cookie("session_id")
	if err != nil {
		log.Printf("No session cookie found: %v", err)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Authentication required",
		})
		return
	}

	// Validate the session
	session, err := events.ValidateSession(db, cookie.Value)
	if err != nil {
		log.Printf("Invalid session: %v", err)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Invalid or expired session",
		})
		return
	}

	// Get user information
	var user struct {
		ID       int    `json:"id"`
		Username string `json:"username"`
		Email    string `json:"email"`
		Name     string `json:"name"`
	}

	err = db.QueryRow(
		"SELECT id, username, email, first_name || ' ' || last_name as name FROM users WHERE id = ?",
		session.UserID,
	).Scan(&user.ID, &user.Username, &user.Email, &user.Name)

	if err != nil {
		log.Printf("Error getting user information: %v", err)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Failed to get user information",
		})
		return
	}

	// Return user information
	json.NewEncoder(w).Encode(map[string]interface{}{
		"success": true,
		"user":    user,
	})
}
