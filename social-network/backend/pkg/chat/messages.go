package chat

import (
	"database/sql"
	"encoding/json"
	// "forum/backend/pkg/common"
	// "forum/backend/pkg/session"
	// "forum/backend/websocket"
	"log"
	"net/http"
	"strconv"
	"time"
    "social-network/backend/pkg/session"
	"social-network/backend/pkg/common"
	"social-network/backend/websocket"

)

func GetMessages(w http.ResponseWriter, r *http.Request, db *sql.DB) {
    w.Header().Set("Content-Type", "application/json")
    
    userID, err := strconv.Atoi(r.URL.Query().Get("userId"))
    if err != nil {
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error": "Invalid user ID",
        })
        return
    }

    session, err := session.GetSession(r, db)
    if err != nil {
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error": "Unauthorized",
        })
        return
    }

    // Check if the user can access these messages
    canMessage, err := canSendMessage(db, session.UserID, userID)
    if err != nil {
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error": "Error checking message permissions",
        })
        return
    }

    if !canMessage {
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error": "You cannot message this user. Either follow them or wait for them to follow you.",
        })
        return
    }

    offset, _ := strconv.Atoi(r.URL.Query().Get("offset"))
    limit, _ := strconv.Atoi(r.URL.Query().Get("limit"))
    if limit == 0 {
        limit = 10
    }

    totalCount := 0
    err = db.QueryRow(`
        SELECT COUNT(*) FROM messages 
        WHERE (sender_id = ? AND receiver_id = ?) OR (sender_id = ? AND receiver_id = ?)
        `, session.UserID, userID, userID, session.UserID).Scan(&totalCount)
    if err != nil {
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error": err.Error(),
        })
        return
    }

    offset = totalCount - offset - limit
    if offset < 0 {
        limit = limit + offset
        offset = 0
    }

    rows, err := db.Query(`
        SELECT 
            m.id,
            m.sender_id as senderId,
            m.receiver_id as receiverId,
            m.content,
            m.created_at as createdAt,
            u.nickname as senderName
        FROM messages m
        JOIN users u ON m.sender_id = u.user_id
        WHERE (m.sender_id = ? AND m.receiver_id = ?) 
           OR (m.sender_id = ? AND m.receiver_id = ?)
        ORDER BY m.created_at ASC
        LIMIT ? OFFSET ?
    `, session.UserID, userID, userID, session.UserID, limit, offset)
    
    if err != nil {
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error": err.Error(),
        })
        return
    }
    defer rows.Close()

    var messages []common.Message
    for rows.Next() {
        var msg common.Message
        var createdAt string
        err := rows.Scan(&msg.ID, &msg.SenderID, &msg.ReceiverID, &msg.Content, &createdAt, &msg.SenderName)
        if err != nil {
            continue
        }
        msg.CreatedAt = createdAt
        messages = append(messages, msg)
    }

    json.NewEncoder(w).Encode(map[string]interface{}{
        "success": true,
        "messages": messages,
        "totalCount": totalCount,
    })
}

func canSendMessage(db *sql.DB, senderID, receiverID int) (bool, error) {
    // Check if receiver has a public profile
    var profileVisibility string
    err := db.QueryRow(`
        SELECT profile_visibility 
        FROM users 
        WHERE user_id = ?`, receiverID).Scan(&profileVisibility)
    if err != nil {
        return false, err
    }

    // If receiver has a public profile, allow messaging
    if profileVisibility == "public" {
        return true, nil
    }

    // Check if either user follows the other
    var count int
    err = db.QueryRow(`
        SELECT COUNT(*) 
        FROM followers 
        WHERE (follower_id = ? AND followed_id = ? AND status = 'accepted')
        OR (follower_id = ? AND followed_id = ? AND status = 'accepted')`,
        senderID, receiverID,
        receiverID, senderID).Scan(&count)
    if err != nil {
        return false, err
    }

    return count > 0, nil
}

func GetUserNickname(db *sql.DB, userID int) string {
    var nickname string
    err := db.QueryRow("SELECT nickname FROM users WHERE user_id = ?", userID).Scan(&nickname)
    if err != nil {
        return "Unknown"
    }
    return nickname
}

func GetChatArea(w http.ResponseWriter, r *http.Request, db *sql.DB) {
    w.Header().Set("Content-Type", "application/json")
    
    users, err := GetAllUsersStatus(db)
    if err != nil {
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error": "Failed to get users",
        })
        return
    }

    session, err := session.GetSession(r, db)
    if err != nil {
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error": "Unauthorized",
        })
        return
    }

    recentChats, err := GetRecentChats(db, session.UserID)
    if err != nil {
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error": "Failed to get recent chats",
        })
        return
    }

    json.NewEncoder(w).Encode(map[string]interface{}{
        "success": true,
        "users": users,
        "recentChats": recentChats,
    })
}

func GetRecentChats(db *sql.DB, currentUserID int) ([]common.RecentChat, error) {
    query := `
        SELECT 
            CASE 
                WHEN sender_id = ? THEN receiver_id 
                ELSE sender_id 
            END AS other_user_id,
            u.nickname AS other_user_name,
            m.content AS last_message
        FROM messages m
        JOIN users u ON u.user_id = CASE 
            WHEN m.sender_id = ? THEN m.receiver_id 
            ELSE m.sender_id 
        END
        WHERE ? IN (sender_id, receiver_id)
        GROUP BY other_user_id
        ORDER BY m.created_at DESC
        LIMIT 10
    `
    rows, err := db.Query(query, currentUserID, currentUserID, currentUserID)
    if err != nil {
        return nil, err
    }
    defer rows.Close()

    var recentChats []common.RecentChat
    for rows.Next() {
        var chat common.RecentChat
        err := rows.Scan(&chat.UserID, &chat.UserName, &chat.LastMessage)
        if err != nil {
            return nil, err
        }
        recentChats = append(recentChats, chat)
    }

    return recentChats, nil
}

// CanMessageHandler handles the API endpoint for checking if a user can message another user
func CanMessageHandler(w http.ResponseWriter, r *http.Request, db *sql.DB) {
    w.Header().Set("Content-Type", "application/json")
    
    // Get target user ID from query params
    userID, err := strconv.Atoi(r.URL.Query().Get("userId"))
    if err != nil {
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error": "Invalid user ID",
        })
        return
    }

    // Get current user's session
    session, err := session.GetSession(r, db)
    if err != nil {
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error": "Unauthorized",
        })
        return
    }

    // Check if the user can message
    canMessage, errorMsg := canSendMessage(db, session.UserID, userID)
    
    json.NewEncoder(w).Encode(map[string]interface{}{
        "success": canMessage,
        "error": errorMsg,
    })
}

// HandleSendMessage processes API requests to send messages between users
func HandleSendMessage(w http.ResponseWriter, r *http.Request, db *sql.DB) {
	session.SetupCORS(w)
	w.Header().Set("Content-Type", "application/json")

	// Handle preflight OPTIONS request
	if r.Method == "OPTIONS" {
		w.WriteHeader(http.StatusOK)
		return
	}

	// Only accept POST requests
	if r.Method != http.MethodPost {
		w.WriteHeader(http.StatusMethodNotAllowed)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Method not allowed",
		})
		return
	}

	// Get the current user ID from session
	senderID, err := session.GetUserSession(r, db)
	if err != nil {
		log.Printf("Error getting session: %v", err)
		w.WriteHeader(http.StatusUnauthorized)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "You must be logged in to send messages",
		})
		return
	}

	// Parse the request body
	var messageData struct {
		ReceiverID int    `json:"receiverId"`
		Content    string `json:"content"`
	}

	if err := json.NewDecoder(r.Body).Decode(&messageData); err != nil {
		log.Printf("Error decoding message data: %v", err)
		w.WriteHeader(http.StatusBadRequest)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Invalid request format",
		})
		return
	}

	// Validate the message
	if messageData.Content == "" {
		w.WriteHeader(http.StatusBadRequest)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Message content cannot be empty",
		})
		return
	}

	// Don't allow sending messages to yourself
	if senderID == messageData.ReceiverID {
		w.WriteHeader(http.StatusBadRequest)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "You cannot send messages to yourself",
		})
		return
	}

	// Check if the user can send messages to the receiver
	canMessage, errorMsg := websocket.CanMessage(db, senderID, messageData.ReceiverID)
	if !canMessage {
		w.WriteHeader(http.StatusForbidden)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   errorMsg,
		})
		return
	}

	// Get sender's name for the message
	senderName, err := websocket.GetUserName(db, senderID)
	if err != nil {
		log.Printf("Error getting sender name: %v", err)
		w.WriteHeader(http.StatusInternalServerError)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Error processing message",
		})
		return
	}

	// Create the message object
	msg := &common.Message{
		Type:       "chat",
		SenderID:   senderID,
		ReceiverID: messageData.ReceiverID,
		Content:    messageData.Content,
		SenderName: senderName,
		CreatedAt:  time.Now().Format(time.RFC3339),
	}

	// Save the message to the database
	messageID, err := websocket.SaveMessage(db, msg)
	if err != nil {
		log.Printf("Error saving message: %v", err)
		w.WriteHeader(http.StatusInternalServerError)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Failed to save message",
		})
		return
	}

	// Set the message ID
	msg.ID = messageID

	// Broadcast the message to connected clients via WebSocket
	websocket.SendMessageToClients(msg)

	// Update the chat log for both users
	websocket.UpdateChatLog(db, senderID, messageData.ReceiverID)
	websocket.UpdateChatLog(db, messageData.ReceiverID, senderID)

	// Return success response
	w.WriteHeader(http.StatusOK)
	json.NewEncoder(w).Encode(map[string]interface{}{
		"success": true,
		"message": "Message sent successfully",
		"data": map[string]interface{}{
			"id":        messageID,
			"createdAt": msg.CreatedAt,
		},
	})
}

// HandleGetMessages returns messages between two users
func HandleGetMessages(w http.ResponseWriter, r *http.Request, db *sql.DB) {
	session.SetupCORS(w)
	w.Header().Set("Content-Type", "application/json")

	// Handle preflight OPTIONS request
	if r.Method == "OPTIONS" {
		w.WriteHeader(http.StatusOK)
		return
	}

	// Only accept GET requests
	if r.Method != http.MethodGet {
		w.WriteHeader(http.StatusMethodNotAllowed)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Method not allowed",
		})
		return
	}

	// Get the current user ID from session
	userID, err := session.GetUserSession(r, db)
	if err != nil {
		log.Printf("Error getting session: %v", err)
		w.WriteHeader(http.StatusUnauthorized)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "You must be logged in to view messages",
		})
		return
	}

	// Get the other user ID from query parameters
	otherUserID := r.URL.Query().Get("userId")
	if otherUserID == "" {
		w.WriteHeader(http.StatusBadRequest)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Missing user ID",
		})
		return
	}

	// Query for messages between the two users
	rows, err := db.Query(`
		SELECT id, sender_id, receiver_id, content, created_at, sender_name
		FROM messages
		WHERE (sender_id = ? AND receiver_id = ?) OR (sender_id = ? AND receiver_id = ?)
		ORDER BY created_at ASC
	`, userID, otherUserID, otherUserID, userID)

	if err != nil {
		log.Printf("Error querying messages: %v", err)
		w.WriteHeader(http.StatusInternalServerError)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Error retrieving messages",
		})
		return
	}
	defer rows.Close()

	// Prepare result array
	var messages []map[string]interface{}

	// Process each message
	for rows.Next() {
		var msg common.Message
		if err := rows.Scan(&msg.ID, &msg.SenderID, &msg.ReceiverID, &msg.Content, &msg.CreatedAt, &msg.SenderName); err != nil {
			log.Printf("Error scanning message: %v", err)
			continue
		}

		// Add to result array
		messages = append(messages, map[string]interface{}{
			"id":         msg.ID,
			"senderId":   msg.SenderID,
			"receiverId": msg.ReceiverID,
			"content":    msg.Content,
			"createdAt":  msg.CreatedAt,
			"senderName": msg.SenderName,
		})
	}

	// Return the messages
	w.WriteHeader(http.StatusOK)
	json.NewEncoder(w).Encode(map[string]interface{}{
		"success":  true,
		"messages": messages,
	})
}
