package user

import (
	"database/sql"
	"encoding/json"
	"fmt"
	"log"
	"net/http"
	"time"
	// "forum/backend/pkg/session"
	// "forum/backend/pkg/events"

	"social-network/backend/pkg/session"
	"social-network/backend/pkg/events"

)

// StartUserStatusMonitor starts a background goroutine that periodically checks
// for active sessions and updates user statuses accordingly
func StartUserStatusMonitor(db *sql.DB) {
	go func() {
		for {
			UpdateUserStatuses(db)
			// Run every 30 seconds to match frontend ping interval
			time.Sleep(30 * time.Second)
		}
	}()
}

// UpdateUserStatuses updates all user statuses based on their active sessions
func UpdateUserStatuses(db *sql.DB) {
	log.Println("Updating user statuses based on active sessions")
	
	// Get current time in the same format as stored in the database
	currentTime := time.Now().Format("2006-01-02 15:04:05")
	
	// Get all users with active sessions
	rows, err := db.Query(`
		SELECT DISTINCT user_id 
		FROM sessions 
		WHERE expires_at > ?
	`, currentTime)
	
	if err != nil {
		log.Printf("Error querying users with active sessions: %v", err)
		return
	}
	defer rows.Close()
	
	// Create a map of users with active sessions
	activeUsers := make(map[int]bool)
	for rows.Next() {
		var userID int
		if err := rows.Scan(&userID); err != nil {
			log.Printf("Error scanning user ID: %v", err)
			continue
		}
		activeUsers[userID] = true
	}
	
	// Get all users and update their status based on whether they have active sessions
	userRows, err := db.Query("SELECT user_id, status FROM users")
	if err != nil {
		log.Printf("Error querying all users: %v", err)
		return
	}
	defer userRows.Close()
	
	for userRows.Next() {
		var userID int
		var currentStatus string
		if err := userRows.Scan(&userID, &currentStatus); err != nil {
			log.Printf("Error scanning user data: %v", err)
			continue
		}
		
		// Check if user should be online or offline
		shouldBeOnline := activeUsers[userID]
		
		// Only update if status needs to change
		if (shouldBeOnline && currentStatus != "online") || (!shouldBeOnline && currentStatus != "offline") {
			newStatus := "offline"
			if shouldBeOnline {
				newStatus = "online"
			}
			
			// Update user status
			_, err := db.Exec("UPDATE users SET status = ? WHERE user_id = ?", newStatus, userID)
			if err != nil {
				log.Printf("Error updating status for user %d: %v", userID, err)
				continue
			}
			
			// Broadcast status change to connected clients
			events.BroadcastUserStatus(db, userID, newStatus)
		}
	}
	
	log.Println("User statuses updated successfully")
}

// HandleSetUserOnline sets the user's status to online
func HandleSetUserOnline(w http.ResponseWriter, r *http.Request, db *sql.DB) {
	session.SetupCORS(w)
	w.Header().Set("Content-Type", "application/json")

	// Handle preflight OPTIONS request
	if r.Method == "OPTIONS" {
		w.WriteHeader(http.StatusOK)
		return
	}

	// Get the user ID from the session
	userID, err := session.GetUserSession(r, db)
	if err != nil {
		log.Printf("Error getting user session: %v", err)
		w.WriteHeader(http.StatusUnauthorized)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Not authenticated",
		})
		return
	}

	// Update user status to online
	err = SetUserOnline(db, userID)
	if err != nil {
		log.Printf("Error setting user online: %v", err)
		w.WriteHeader(http.StatusInternalServerError)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Failed to update status",
		})
		return
	}

	// Broadcast the status change
	events.BroadcastUserStatus(db, userID, "online")

	// Return success
	json.NewEncoder(w).Encode(map[string]interface{}{
		"success": true,
		"message": "User status set to online",
	})
}

// HandleSetUserOffline sets the user's status to offline
func HandleSetUserOffline(w http.ResponseWriter, r *http.Request, db *sql.DB) {
	session.SetupCORS(w)
	w.Header().Set("Content-Type", "application/json")

	// Handle preflight OPTIONS request
	if r.Method == "OPTIONS" {
		w.WriteHeader(http.StatusOK)
		return
	}

	// Get the user ID from the session
	userID, err := session.GetUserSession(r, db)
	if err != nil {
		log.Printf("Error getting user session: %v", err)
		// Don't return an error for offline requests as they might be sent via beacon API
		// when the page is unloading
		w.WriteHeader(http.StatusOK)
		return
	}

	// Update user status to offline
	events.SetUserOffline(db, userID)

	// Return success
	w.WriteHeader(http.StatusOK)
	json.NewEncoder(w).Encode(map[string]interface{}{
		"success": true,
		"message": "User status set to offline",
	})
}

// Add error return value to SetUserOnline
func SetUserOnline(db *sql.DB, userID int) error {
	_, err := db.Exec("UPDATE users SET status = 'online' WHERE user_id = ?", userID)
	if err != nil {
		return fmt.Errorf("error setting user online: %v", err)
	}
	
	// Broadcast the status change to all connected clients
	events.BroadcastUserStatus(db, userID, "online")
	
	return nil
}