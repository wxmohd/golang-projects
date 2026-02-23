package websocket

import (
	"database/sql"
	"encoding/json"
	"log"
	"net/http"
	"time"

	"github.com/gorilla/websocket"
	// "forum/backend/pkg/common"
	// "forum/backend/pkg/events"
	// "forum/backend/pkg/user"

	"social-network/backend/pkg/common"
	"social-network/backend/pkg/events"
	// "social-network/backend/pkg/user"


)

// Use the shared upgrader and clients map from websocket.go
var (
    // We'll use the upgrader from websocket.go
    // upgrader is already defined in websocket.go
    
    // We'll use the clients map from events package
    // Clients and ClientsMu are defined in events package
    
    // We'll use the processedMessages and processedMsgMu from websocket.go
    // processedMessages and processedMsgMu are already defined in websocket.go
)


// Using existing Client and Message types from structs.go

// HandleProfileWebSocket handles WebSocket connections for the profile page
func HandleProfileWebSocket(w http.ResponseWriter, r *http.Request, db *sql.DB) {
	// Start timing the connection process
	startTime := time.Now()

	conn, err := upgrader.Upgrade(w, r, nil)
	if err != nil {
		log.Printf("Error upgrading to WebSocket: %v", err)
		return
	}

	log.Printf("WebSocket upgrade completed in %v ms", time.Since(startTime).Milliseconds())

	// Get session from cookie
	cookie, err := r.Cookie("session_id")
	if err != nil {
		log.Printf("No session cookie found: %v", err)
		conn.WriteMessage(websocket.TextMessage, []byte(`{"type":"error","content":"Authentication required"}`))
		conn.Close()
		return
	}

	// Validate session
	sessionStartTime := time.Now()
	session, err := ValidateSession(db, cookie.Value)
	if err != nil {
		log.Printf("Invalid session: %v", err)
		conn.WriteMessage(websocket.TextMessage, []byte(`{"type":"error","content":"Invalid session"}`))
		conn.Close()
		return
	}
	log.Printf("Session validation completed in %v ms", time.Since(sessionStartTime).Milliseconds())

	client := NewClient(session.UserID, conn, cookie.Value)

	events.ClientsMu.Lock()
	events.Clients[client] = true
	events.ClientsMu.Unlock()

	// Send success message immediately to confirm connection
	client.Connection.WriteMessage(websocket.TextMessage, []byte(`{"type":"connection","content":"established"}`))

	// Set user as online and fetch online users in a separate goroutine
	// to avoid blocking the connection establishment
	go func() {
		// Set user as online
		events.SetUserOnline(db, client.UserID)

		// Send initial state
		sendProfileOnlineUsers(db, client)

		log.Printf("Total WebSocket connection process completed in %v ms", time.Since(startTime).Milliseconds())
	}()

	// Handle WebSocket connection
	handleProfileMessages(db, client)
}

func handleProfileMessages(db *sql.DB, client *common.Client) {
	defer func() {
		events.ClientsMu.Lock()
		delete(events.Clients, client)
		events.ClientsMu.Unlock()

		// Set user as offline
		events.SetUserOffline(db, client.UserID)

		client.Connection.Close()
	}()

	client.Connection.SetReadLimit(512 * 1024) // 512KB max message size
	client.Connection.SetReadDeadline(time.Now().Add(60 * time.Second))

	client.Connection.SetPongHandler(func(string) error {
		client.Connection.SetReadDeadline(time.Now().Add(60 * time.Second))
		return nil
	})

	// Start ping ticker
	ticker := time.NewTicker(30 * time.Second)
	go func() {
		defer ticker.Stop()
		for range ticker.C {
			client.Mu.Lock()
			err := client.Connection.WriteMessage(websocket.PingMessage, nil)
			client.Mu.Unlock()
			if err != nil {
				return
			}
		}
	}()

	for {
		_, payload, err := client.Connection.ReadMessage()
		if err != nil {
			if websocket.IsUnexpectedCloseError(err, websocket.CloseGoingAway, websocket.CloseAbnormalClosure) {
				log.Printf("WebSocket error: %v", err)
			}
			break
		}

		var msg common.Message
		if err := json.Unmarshal(payload, &msg); err != nil {
			log.Printf("Error parsing message: %v", err)
			continue
		}

		// Handle different message types
		switch msg.Type {
		case "ping":
			client.Mu.Lock()
			client.Connection.WriteMessage(websocket.TextMessage, []byte(`{"type":"pong"}`))
			client.Mu.Unlock()
		case "comment_like":
			handleCommentLike(db, client, msg.Content)
		case "comment_dislike":
			handleCommentDislike(db, client, msg.Content)
		case "post_like":
			handlePostLike(db, client, msg.Content)
		case "post_comment":
			handlePostComment(db, client, msg.Content)
		case "notification_read":
			handleNotificationRead(db, client, msg.Content)
		case "follow":
			handleFollowEvent(db, client, msg.Content)
		}
	}
}

func sendProfileOnlineUsers(db *sql.DB, client *common.Client) {
	// Send online users list
	rows, err := db.Query("SELECT id, username FROM users WHERE is_online = 1")
	if err != nil {
		log.Printf("Error getting online users: %v", err)
		return
	}
	defer rows.Close()

	var users []map[string]interface{}
	for rows.Next() {
		var id int
		var username string
		if err := rows.Scan(&id, &username); err != nil {
			log.Printf("Error scanning user row: %v", err)
			continue
		}
		users = append(users, map[string]interface{}{
			"id":       id,
			"username": username,
		})
	}

	msg := common.Message{
		Type: "online_users",
		Content: map[string]interface{}{
			"users": users,
		},
	}

	payload := common.EncodeMessage(msg)
	if payload != nil {
		client.Mu.Lock()
		client.Connection.WriteMessage(websocket.TextMessage, payload)
		client.Mu.Unlock()
	}
}

func handleCommentLike(db *sql.DB, client *common.Client, content interface{}) {
	data, ok := content.(map[string]interface{})
	if !ok {
		log.Printf("Invalid content format for comment like")
		return
	}

	commentID, ok := data["comment_id"].(float64)
	if !ok {
		log.Printf("Invalid comment_id format")
		return
	}

	// Check if the comment exists
	var exists bool
	err := db.QueryRow("SELECT EXISTS(SELECT 1 FROM comments WHERE comment_id = ?)", int(commentID)).Scan(&exists)
	if err != nil {
		sendErrorMessage(client, "Database error")
		return
	}
	if !exists {
		sendErrorMessage(client, "Comment not found")
		return
	}

	// Start a transaction
	tx, err := db.Begin()
	if err != nil {
		sendErrorMessage(client, "Database error")
		return
	}
	defer tx.Rollback()

	// Check if user already liked/disliked the comment
	var isLiked bool
	err = tx.QueryRow(`
		SELECT EXISTS(
			SELECT 1 FROM comment_likes 
			WHERE comment_id = ? AND user_id = ? AND is_like = true
		)
	`, commentID, client.UserID).Scan(&isLiked)
	if err != nil {
		sendErrorMessage(client, "Database error")
		return
	}

	if isLiked {
		// If already liked, remove the like
		_, err = tx.Exec(`
			DELETE FROM comment_likes 
			WHERE comment_id = ? AND user_id = ?
		`, commentID, client.UserID)
	} else {
		// Remove any existing dislike first
		_, err = tx.Exec(`
			DELETE FROM comment_likes 
			WHERE comment_id = ? AND user_id = ? AND is_like = false
		`, commentID, client.UserID)
		if err != nil {
			sendErrorMessage(client, "Database error")
			return
		}

		// Add the like
		_, err = tx.Exec(`
			INSERT INTO comment_likes (comment_id, user_id, is_like)
			VALUES (?, ?, true)
		`, commentID, client.UserID)
	}

	if err != nil {
		sendErrorMessage(client, "Database error")
		return
	}

	// Get updated counts
	var likeCount, dislikeCount int
	err = tx.QueryRow(`
		SELECT 
			COUNT(*) FILTER (WHERE is_like = true) as likes,
			COUNT(*) FILTER (WHERE is_like = false) as dislikes
		FROM comment_likes 
		WHERE comment_id = ?
	`, commentID).Scan(&likeCount, &dislikeCount)
	if err != nil {
		sendErrorMessage(client, "Error counting reactions")
		return
	}

	// Commit the transaction
	if err := tx.Commit(); err != nil {
		sendErrorMessage(client, "Database error")
		return
	}

	// Determine the user's current reaction
	var userReaction string
	if isLiked {
		userReaction = "none" // We removed the like
	} else {
		userReaction = "like" // We added a like
	}

	// Broadcast the update to all connected clients
	msg := common.Message{
		Type: "comment_like_update",
		Content: map[string]interface{}{
			"comment_id":    commentID,
			"likes":         likeCount,
			"dislikes":      dislikeCount,
			"user_reaction": userReaction,
		},
	}
	events.BroadcastToAll(msg)
}

func handleCommentDislike(db *sql.DB, client *common.Client, content interface{}) {
	data, ok := content.(map[string]interface{})
	if !ok {
		log.Printf("Invalid content format for comment dislike")
		return
	}

	commentID, ok := data["comment_id"].(float64)
	if !ok {
		log.Printf("Invalid comment_id format")
		return
	}

	// Check if the comment exists
	var exists bool
	err := db.QueryRow("SELECT EXISTS(SELECT 1 FROM comments WHERE comment_id = ?)", int(commentID)).Scan(&exists)
	if err != nil {
		sendErrorMessage(client, "Database error")
		return
	}
	if !exists {
		sendErrorMessage(client, "Comment not found")
		return
	}

	// Start a transaction
	tx, err := db.Begin()
	if err != nil {
		sendErrorMessage(client, "Database error")
		return
	}
	defer tx.Rollback()

	// Check if user already disliked the comment
	var isDisliked bool
	err = tx.QueryRow(`
		SELECT EXISTS(
			SELECT 1 FROM comment_likes 
			WHERE comment_id = ? AND user_id = ? AND is_like = false
		)
	`, commentID, client.UserID).Scan(&isDisliked)
	if err != nil {
		sendErrorMessage(client, "Database error")
		return
	}

	if isDisliked {
		// If already disliked, remove the dislike
		_, err = tx.Exec(`
			DELETE FROM comment_likes 
			WHERE comment_id = ? AND user_id = ?
		`, commentID, client.UserID)
	} else {
		// Remove any existing like first
		_, err = tx.Exec(`
			DELETE FROM comment_likes 
			WHERE comment_id = ? AND user_id = ? AND is_like = true
		`, commentID, client.UserID)
		if err != nil {
			sendErrorMessage(client, "Database error")
			return
		}

		// Add the dislike
		_, err = tx.Exec(`
			INSERT INTO comment_likes (comment_id, user_id, is_like)
			VALUES (?, ?, false)
		`, commentID, client.UserID)
	}

	if err != nil {
		sendErrorMessage(client, "Database error")
		return
	}

	// Get updated counts
	var likeCount, dislikeCount int
	err = tx.QueryRow(`
		SELECT 
			COUNT(*) FILTER (WHERE is_like = true) as likes,
			COUNT(*) FILTER (WHERE is_like = false) as dislikes
		FROM comment_likes 
		WHERE comment_id = ?
	`, commentID).Scan(&likeCount, &dislikeCount)
	if err != nil {
		sendErrorMessage(client, "Error counting reactions")
		return
	}

	// Commit the transaction
	if err := tx.Commit(); err != nil {
		sendErrorMessage(client, "Database error")
		return
	}

	// Determine the user's current reaction
	var userReaction string
	if isDisliked {
		userReaction = "none" // We removed the dislike
	} else {
		userReaction = "dislike" // We added a dislike
	}

	// Broadcast the update to all connected clients
	msg := common.Message{
		Type: "comment_like_update",
		Content: map[string]interface{}{
			"comment_id":    commentID,
			"likes":         likeCount,
			"dislikes":      dislikeCount,
			"user_reaction": userReaction,
		},
	}
	events.BroadcastToAll(msg)
}

func handlePostLike(db *sql.DB, client *common.Client, content interface{}) {
	// TO DO: implement post like handling
}

func handlePostComment(db *sql.DB, client *common.Client, content interface{}) {
	// TO DO: implement post comment handling
}

func handleNotificationRead(db *sql.DB, client *common.Client, content interface{}) {
	// TO DO: implement notification read handling
}

func handleFollowEvent(db *sql.DB, client *common.Client, content interface{}) {
	data, ok := content.(map[string]interface{})
	if !ok {
		log.Printf("Invalid content format for follow event")
		return
	}

	targetUserID, ok := data["targetUserId"].(float64)
	if !ok {
		log.Printf("Invalid targetUserId format")
		return
	}

	action, ok := data["action"].(string)
	if !ok {
		log.Printf("Invalid action format")
		return
	}

	// Process follow/unfollow action
	var status string
	if action == "follow" {
		status = "pending" // or "accepted" depending on privacy settings
	} else if action == "unfollow" {
		status = "none"
	} else {
		log.Printf("Invalid follow action: %s", action)
		return
	}

	// Broadcast the follow event
	events.BroadcastFollowEvent(db, client.UserID, int(targetUserID), status)
}

