package session

import (
	"database/sql"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"log"
	"net/http"
	"time"

	// "forum/backend/pkg/auth"
	// "forum/backend/pkg/events"
	// "forum/backend/pkg/user"
	// "forum/backend/websocket"
	// "forum/backend/pkg/common"

	"golang.org/x/crypto/bcrypt"
	// "github.com/gorilla/websocket"
	"sync"

	"social-network/backend/pkg/common"
	"social-network/backend/pkg/events"



)

var (
    clients   = make(map[*common.Client]bool)
    clientsMu sync.RWMutex
)

var sessionData = make(map[string]*common.Session)

func GetSessionID() string {
	timestamp := time.Now().UnixNano()
	data := []byte(fmt.Sprintf("%d", timestamp))
	hashedBytes, err := bcrypt.GenerateFromPassword(data, bcrypt.DefaultCost)
	if err != nil {
		return ""
	}
	return base64.URLEncoding.EncodeToString(hashedBytes)
}

func CreateSession(w http.ResponseWriter, userID int, db *sql.DB) string {
	SetupCORS(w)
	log.Printf("Starting session creation for user ID: %d", userID)
	
	// Start a transaction
	tx, err := db.Begin()
	if err != nil {
		log.Printf("Error starting transaction: %v", err)
		return ""
	}
	defer tx.Rollback() // Will rollback if not committed

	// Delete any existing sessions for this user to ensure only one session at a time
	// First, get the existing session IDs to notify clients
	var existingSessionIDs []string
	rows, err := tx.Query("SELECT session_id FROM sessions WHERE user_id = ?", userID)
	if err != nil {
		log.Printf("Error querying existing sessions: %v", err)
	} else {
		defer rows.Close()
		for rows.Next() {
			var sessionID string
			if err := rows.Scan(&sessionID); err == nil {
				existingSessionIDs = append(existingSessionIDs, sessionID)
			}
		}
	}

	// Now delete the sessions
	_, err = tx.Exec("DELETE FROM sessions WHERE user_id = ?", userID)
	if err != nil {
		log.Printf("Error deleting existing sessions: %v", err)
		// Continue anyway, we still want to create the new session
	}
	
	// Store the session IDs to notify after transaction completes
	if len(existingSessionIDs) > 0 {
		go func(sessionIDs []string) {
			events.NotifySessionsTerminated(sessionIDs)
		}(existingSessionIDs)
	}

	// Set the user's status to online
	_, err = tx.Exec("UPDATE users SET status = 'online' WHERE user_id = ?", userID)
	if err != nil {
		log.Printf("Error setting user online: %v", err)
		// Continue anyway, not critical
	}

	sessionID := GetSessionID()
	log.Printf("Generated session ID: %s", sessionID)
	
	expiresAt := time.Now().Add(24 * time.Hour)
	expiresAtStr := expiresAt.Format("2006-01-02 15:04:05")
	sessionObj := &common.Session{
		SessionID: sessionID,
		UserID:    userID,
		ExpiresAt: expiresAtStr,
	}
	
	// Remove any existing session from memory map
	for existingSessionID, session := range sessionData {
		if session.UserID == userID {
			delete(sessionData, existingSessionID)
		}
	}
	
	// Add new session to memory map
	sessionData[sessionID] = sessionObj

	cookie := http.Cookie{
		Name:     "session_id",
		Value:    sessionID,
		Path:     "/",
		Domain:   "localhost",
		MaxAge:   86400, // 24 hours
		HttpOnly: true,
		Secure:   false, // Set to false for localhost
		SameSite: http.SameSiteLaxMode,
	}

	http.SetCookie(w, &cookie)
	log.Printf("Set session cookie for user ID: %d with session ID: %s", userID, sessionID)

	// Insert session within the transaction
	log.Printf("Inserting session with ID: %s, user ID: %d, expires at: %s", sessionID, userID, expiresAtStr)
	
	_, err = tx.Exec(`
		INSERT INTO sessions (session_id, user_id, expires_at) 
		VALUES (?, ?, ?)`,
		sessionID, userID, expiresAtStr)
	
	if err != nil {
		log.Printf("Error inserting session: %v", err)
		return ""
	}

	// Commit the transaction
	err = tx.Commit()
	if err != nil {
		log.Printf("Error committing transaction: %v", err)
		return ""
	}

	return sessionID
}

func GetSession(r *http.Request, db *sql.DB) (*common.Session, error) {
	cookie, err := r.Cookie("session_id")
	if err != nil {
		return nil, fmt.Errorf("no session cookie: %v", err)
	}

	var session common.Session

	err = db.QueryRow(`
		SELECT session_id, user_id, expires_at 
		FROM sessions 
		WHERE session_id = ?`, 
		cookie.Value).Scan(&session.SessionID, &session.UserID, &session.ExpiresAt)
	if err != nil {
		if err == sql.ErrNoRows {
			return nil, fmt.Errorf("no session found")
		}
		return nil, fmt.Errorf("database error: %v", err)
	}

	// We no longer automatically update user status to online here
	// This allows the dedicated online/offline API endpoints to manage user status

	// Parse the expires_at string to check if session has expired
	expiresAt, err := time.Parse("2006-01-02 15:04:05", session.ExpiresAt)
	if err != nil {
		log.Printf("Error parsing expires_at: %v", err)
		return nil, fmt.Errorf("invalid expiration time: %v", err)
	}

	// Check if session has expired
	if time.Now().After(expiresAt) {
		// Delete expired session
		log.Printf("Session %s has expired, removing it", session.SessionID)
		// Set user status to offline when session expires
		_, err = db.Exec("UPDATE users SET status = 'offline' WHERE user_id = ?", session.UserID)
		if err != nil {
			log.Printf("Error updating user status to offline: %v", err)
		}
		RemoveSession(db, session.SessionID)
		return nil, fmt.Errorf("session expired")
	}

	return &session, nil
}

func RemoveSession(db *sql.DB, sessionID string) error {
	log.Printf("Removing session: %s", sessionID)
	
	// Start a transaction
	tx, err := db.Begin()
	if err != nil {
		log.Printf("Error starting transaction: %v", err)
		return err
	}
	defer tx.Rollback() // Will rollback if not committed

	// Get the user ID associated with this session before deleting it
	var userID int
	err = tx.QueryRow("SELECT user_id FROM sessions WHERE session_id = ?", sessionID).Scan(&userID)
	if err != nil {
		if err != sql.ErrNoRows {
			log.Printf("Error getting user ID for session: %v", err)
		}
		// Continue with deletion even if we couldn't get the user ID
	} else {
		// Check if the user has any other active sessions
		currentTime := time.Now().Format("2006-01-02 15:04:05")
		var count int
		err = tx.QueryRow("SELECT COUNT(*) FROM sessions WHERE user_id = ? AND expires_at > ? AND session_id != ?", 
			userID, currentTime, sessionID).Scan(&count)
		
		if err != nil {
			log.Printf("Error checking for remaining sessions: %v", err)
		} else if count == 0 {
			// Only set user offline if they have no other active sessions
			_, err = tx.Exec("UPDATE users SET status = 'offline' WHERE user_id = ?", userID)
			if err != nil {
				log.Printf("Error updating user status to offline: %v", err)
				// Continue with deletion even if status update fails
			}
			
			// Broadcast the status change
			defer func(db *sql.DB, userID int) {
				events.BroadcastUserStatus(db, userID, "offline")
			}(db, userID)
		}
	}

	// Delete session from database
	_, err = tx.Exec("DELETE FROM sessions WHERE session_id = ?", sessionID)
	if err != nil {
		log.Printf("Error deleting session from database: %v", err)
		return err
	}

	// Delete from memory map
	delete(sessionData, sessionID)

	// Commit the transaction
	err = tx.Commit()
	if err != nil {
		log.Printf("Error committing transaction: %v", err)
		return err
	}

	log.Printf("Successfully removed session: %s", sessionID)
	return nil
}

func SetupCORS(w http.ResponseWriter) {
    w.Header().Set("Access-Control-Allow-Origin", "http://localhost:3000")
    w.Header().Set("Access-Control-Allow-Credentials", "true")
    w.Header().Set("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS")
    w.Header().Set("Access-Control-Allow-Headers", "Content-Type, Authorization, Cookie")
}

func CheckSession(w http.ResponseWriter, r *http.Request, db *sql.DB) {
	w.Header().Set("Content-Type", "application/json")
	
	session, err := GetSession(r, db)
	if err != nil {
		log.Printf("Session check failed: %v", err)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"loggedIn": false,
			"error": err.Error(),
		})
		return
	}

	user, err := GetUserByID1(db, session.UserID)
	if err != nil {
		log.Printf("User lookup failed: %v", err)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"loggedIn": false,
			"error": "User not found",
		})
		return
	}

	json.NewEncoder(w).Encode(map[string]interface{}{
		"success": true,
		"loggedIn": true,
		"user": map[string]interface{}{
			"id": user.UserID,
			"username": user.NickName,
			"email": user.Email,
		},
	})
}
func GetUserByID1(db *sql.DB, userID int) (*common.User, error) {
	user := &common.User{}
	query := `SELECT user_id, email, nickname FROM users WHERE user_id = ?`
	err := db.QueryRow(query, userID).Scan(&user.UserID, &user.Email, &user.NickName)
	if err != nil {
		return nil, err
	}
	return user, nil
}

// GetUserSession retrieves the user ID from the current session
// CleanupExpiredSessions removes all expired sessions from the database
func CleanupExpiredSessions(db *sql.DB) error {
	log.Printf("Cleaning up expired sessions")
	
	// Start a transaction
	tx, err := db.Begin()
	if err != nil {
		log.Printf("Error starting transaction for cleanup: %v", err)
		return err
	}
	defer tx.Rollback() // Will rollback if not committed

	// Get current time in the same format as stored in the database
	currentTime := time.Now().Format("2006-01-02 15:04:05")
	
	// First, get the user IDs of expired sessions so we can set them to offline
	rows, err := tx.Query("SELECT user_id FROM sessions WHERE expires_at < ?", currentTime)
	if err != nil {
		log.Printf("Error querying expired sessions: %v", err)
		return err
	}
	
	// Set all users with expired sessions to offline
	var userIDs []int
	for rows.Next() {
		var userID int
		if err := rows.Scan(&userID); err != nil {
			log.Printf("Error scanning user ID: %v", err)
			continue
		}
		userIDs = append(userIDs, userID)
	}
	rows.Close()
	
	// Set users to offline
	for _, userID := range userIDs {
		_, err := tx.Exec("UPDATE users SET status = 'offline' WHERE user_id = ?", userID)
		if err != nil {
			log.Printf("Error setting user %d offline: %v", userID, err)
		}
	}
	
	// Delete expired sessions from database
	result, err := tx.Exec("DELETE FROM sessions WHERE expires_at < ?", currentTime)
	if err != nil {
		log.Printf("Error deleting expired sessions: %v", err)
		return err
	}
	
	rowsAffected, err := result.RowsAffected()
	if err != nil {
		log.Printf("Error getting rows affected: %v", err)
	} else {
		log.Printf("Deleted %d expired sessions", rowsAffected)
	}

	// Commit the transaction
	err = tx.Commit()
	if err != nil {
		log.Printf("Error committing transaction: %v", err)
		return err
	}

	// Also clean up the in-memory session data
	for sessionID, session := range sessionData {
		expiresAt, err := time.Parse("2006-01-02 15:04:05", session.ExpiresAt)
		if err != nil {
			log.Printf("Error parsing expires_at for session %s: %v", sessionID, err)
			continue
		}
		
		if time.Now().After(expiresAt) {
			delete(sessionData, sessionID)
			log.Printf("Removed expired session from memory: %s", sessionID)
		}
	}

	return nil
}

func GetUserSession(r *http.Request, db *sql.DB) (int, error) {
	session, err := GetSession(r, db)
	if err != nil {
		return 0, err
	}
	return session.UserID, nil
}

// ValidateSessionHandler checks if a session is valid without modifying it
func ValidateSessionHandler(w http.ResponseWriter, r *http.Request, db *sql.DB) {
	SetupCORS(w)
	w.Header().Set("Content-Type", "application/json")
	
	// Get the session
	session, err := GetSession(r, db)
	if err != nil {
		log.Printf("Session validation failed: %v", err)
		w.WriteHeader(http.StatusUnauthorized)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"message": "Invalid or expired session",
		})
		return
	}
	
	// Session is valid, return success with user ID
	w.WriteHeader(http.StatusOK)
	json.NewEncoder(w).Encode(map[string]interface{}{
		"success": true,
		"userId": session.UserID,
		"expiresAt": session.ExpiresAt,
	})
}

func HandleLogout(w http.ResponseWriter, r *http.Request, db *sql.DB) {
	SetupCORS(w)
	w.Header().Set("Content-Type", "application/json")

	// Get session cookie
	cookie, err := r.Cookie("session_id")
	if err != nil {
		log.Printf("No session cookie found during logout: %v", err)
		w.WriteHeader(http.StatusUnauthorized)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "No session found",
		})
		return
	}

	// Get user ID from session before removing it
	session, err := GetSession(r, db)
	if err == nil && session != nil {
		// Get the session ID from the cookie
		cookieValue := cookie.Value
		
		// Remove this specific session
		RemoveSession(db, cookieValue)
		
		// Check if the user has any other active sessions
		currentTime := time.Now().Format("2006-01-02 15:04:05")
		var count int
		err = db.QueryRow("SELECT COUNT(*) FROM sessions WHERE user_id = ? AND expires_at > ? AND session_id != ?", 
			session.UserID, currentTime, cookieValue).Scan(&count)
		
		if err != nil {
			log.Printf("Error checking for remaining sessions: %v", err)
		} else if count == 0 {
			// Only set user offline if they have no other active sessions
			events.SetUserOffline(db, session.UserID)
		}
	}

	// Note: We've already removed the session in the code above, so we don't need to do it again here
	// Just continue with clearing the cookie

	// Clear the session cookie
	http.SetCookie(w, &http.Cookie{
		Name:     "session_id",
		Value:    "",
		Path:     "/",
		Domain:   "localhost",
		MaxAge:   -1,
		HttpOnly: true,
		Secure:   false,
		SameSite: http.SameSiteLaxMode,
	})

	w.WriteHeader(http.StatusOK)
	json.NewEncoder(w).Encode(map[string]interface{}{
		"success": true,
		"message": "Successfully logged out",
	})
}
