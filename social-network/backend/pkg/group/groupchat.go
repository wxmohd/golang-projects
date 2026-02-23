package group

import (
	"database/sql"
	"encoding/json"
	"log"
	"net/http"
	"strings"
	"time"
	// "forum/backend/pkg/session"
	"social-network/backend/pkg/session"

)

// GetGroupMessages retrieves messages for a specific group
func GetGroupMessages(w http.ResponseWriter, r *http.Request, db *sql.DB) {
	w.Header().Set("Content-Type", "application/json")

	// Debug logging
	log.Printf("URL Path: %s", r.URL.Path)

	// Extract group ID from URL
	pathParts := strings.Split(strings.TrimPrefix(r.URL.Path, "/api/chat/group/"), "/")
	log.Printf("GetGroupMessages path parts: %v", pathParts)
	
	if len(pathParts) < 2 {
		log.Printf("Invalid URL path parts: %v", pathParts)
		http.Error(w, "Invalid URL", http.StatusBadRequest)
		return
	}
	
	groupID := pathParts[0]
	log.Printf("Extracted group ID: %s", groupID)

	// Get current user's session
	session, err := session.GetSession(r, db)
	if err != nil {
		log.Printf("Session error in GetGroupMessages: %v", err)
		http.Error(w, "Unauthorized", http.StatusUnauthorized)
		return
	}

	// Check if user is a member of the group
	var isMember bool
	err = db.QueryRow(`
		SELECT EXISTS (
			SELECT 1 FROM group_memberships 
			WHERE group_id = ? AND user_id = ? AND status = 'accepted'
		)`, groupID, session.UserID).Scan(&isMember)
	if err != nil {
		log.Printf("Error checking group membership: %v", err)
		http.Error(w, "Database error", http.StatusInternalServerError)
		return
	}

	if !isMember {
		http.Error(w, "Not a group member", http.StatusForbidden)
		return
	}

	// Get messages
	log.Printf("Querying messages for group %s", groupID)
	rows, err := db.Query(`
		SELECT m.id, m.sender_id, m.content, m.created_at, 
			   m.sender_name, u.avatar as sender_avatar
		FROM group_messages m
		LEFT JOIN users u ON m.sender_id = u.user_id
		WHERE m.group_id = ?
		ORDER BY m.created_at ASC
		LIMIT 50
	`, groupID)
	if err != nil {
		log.Printf("Error querying messages: %v", err)
		http.Error(w, "Database error", http.StatusInternalServerError)
		return
	}
	defer rows.Close()

	messages := make([]struct {
		ID           int       `json:"id"`
		SenderID     int       `json:"senderId"`
		Content      string    `json:"content"`
		CreatedAt    time.Time `json:"timestamp"`
		SenderName   string    `json:"senderName"`
		SenderAvatar string    `json:"senderAvatar,omitempty"`
	}, 0)

	for rows.Next() {
		var msg struct {
			ID           int
			SenderID     int
			Content      string
			CreatedAt    time.Time
			SenderName   string
			SenderAvatar sql.NullString
		}
		err := rows.Scan(&msg.ID, &msg.SenderID, &msg.Content, &msg.CreatedAt,
			&msg.SenderName, &msg.SenderAvatar)
		if err != nil {
			log.Printf("Error scanning message row: %v", err)
			http.Error(w, "Database error", http.StatusInternalServerError)
			return
		}

		message := struct {
			ID           int       `json:"id"`
			SenderID     int       `json:"senderId"`
			Content      string    `json:"content"`
			CreatedAt    time.Time `json:"timestamp"`
			SenderName   string    `json:"senderName"`
			SenderAvatar string    `json:"senderAvatar,omitempty"`
		}{
			ID:         msg.ID,
			SenderID:   msg.SenderID,
			Content:    msg.Content,
			CreatedAt:  msg.CreatedAt,
			SenderName: msg.SenderName,
		}
		if msg.SenderAvatar.Valid {
			message.SenderAvatar = msg.SenderAvatar.String
		}
		messages = append(messages, message)
	}

	// Check for errors from iterating over rows
	if err = rows.Err(); err != nil {
		log.Printf("Error iterating over rows: %v", err)
		http.Error(w, "Database error", http.StatusInternalServerError)
		return
	}

	log.Printf("Successfully retrieved %d messages for group %s", len(messages), groupID)
	if err := json.NewEncoder(w).Encode(map[string]interface{}{
		"success":  true,
		"messages": messages,
	}); err != nil {
		log.Printf("Error encoding response: %v", err)
		http.Error(w, "Error encoding response", http.StatusInternalServerError)
		return
	}
}

// SendGroupMessage handles sending a new message to a group
func SendGroupMessage(w http.ResponseWriter, r *http.Request, db *sql.DB) {
	w.Header().Set("Content-Type", "application/json")

	// Extract group ID from URL
	pathParts := strings.Split(strings.TrimPrefix(r.URL.Path, "/api/chat/group/"), "/")
	log.Printf("SendGroupMessage path parts: %v", pathParts)
	
	if len(pathParts) < 2 {
		log.Printf("Invalid URL path parts: %v", pathParts)
		http.Error(w, "Invalid URL", http.StatusBadRequest)
		return
	}
	
	groupID := pathParts[0]
	log.Printf("Extracted group ID: %s", groupID)

	// Parse request body
	var requestData struct {
		Content string `json:"content"`
	}
	if err := json.NewDecoder(r.Body).Decode(&requestData); err != nil {
		log.Printf("Error decoding request body: %v", err)
		http.Error(w, "Invalid request body", http.StatusBadRequest)
		return
	}
	log.Printf("Message content: %s", requestData.Content)

	// Get current user's session
	session, err := session.GetSession(r, db)
	if err != nil {
		log.Printf("Session error in SendGroupMessage: %v", err)
		http.Error(w, "Unauthorized", http.StatusUnauthorized)
		return
	}
	log.Printf("User ID from session: %d", session.UserID)

	// Check if user is a member of the group
	var isMember bool
	err = db.QueryRow(`
		SELECT EXISTS (
			SELECT 1 FROM group_memberships 
			WHERE group_id = ? AND user_id = ? AND status = 'accepted'
		)`, groupID, session.UserID).Scan(&isMember)
	if err != nil {
		log.Printf("Error checking group membership: %v", err)
		http.Error(w, "Database error", http.StatusInternalServerError)
		return
	}

	if !isMember {
		http.Error(w, "Not a group member", http.StatusForbidden)
		return
	}

	// Get sender's name
	var senderName string
	err = db.QueryRow("SELECT nickname FROM users WHERE user_id = ?", session.UserID).Scan(&senderName)
	if err != nil {
		log.Printf("Error getting sender name: %v", err)
		http.Error(w, "Database error", http.StatusInternalServerError)
		return
	}

	// Insert the message
	result, err := db.Exec(`
		INSERT INTO group_messages (group_id, sender_id, content, sender_name)
		VALUES (?, ?, ?, ?)
	`, groupID, session.UserID, requestData.Content, senderName)
	if err != nil {
		log.Printf("Error inserting message: %v", err)
		http.Error(w, "Database error", http.StatusInternalServerError)
		return
	}

	messageID, err := result.LastInsertId()
	if err != nil {
		log.Printf("Error getting last insert ID: %v", err)
		http.Error(w, "Database error", http.StatusInternalServerError)
		return
	}

	// Get the created message timestamp
	var createdAt time.Time
	err = db.QueryRow(`
		SELECT created_at 
		FROM group_messages 
		WHERE id = ?
	`, messageID).Scan(&createdAt)
	if err != nil {
		log.Printf("Error getting message timestamp: %v", err)
		http.Error(w, "Database error", http.StatusInternalServerError)
		return
	}

	// Return the created message
	json.NewEncoder(w).Encode(map[string]interface{}{
		"success": true,
		"message": map[string]interface{}{
			"id":        messageID,
			"senderId": session.UserID,
			"content":   requestData.Content,
			"timestamp": createdAt,
			"senderName": senderName,
		},
	})
}
