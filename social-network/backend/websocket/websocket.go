package websocket

import (
	"database/sql"
	"encoding/json"
	"fmt"
	"log"
	"net/http"
	"strconv"
	"strings"
	"sync"
	"time"

	// "forum/backend/pkg/user"
	// "forum/backend/pkg/events"
	// "forum/backend/pkg/session"
	// "forum/backend/pkg/common"
	// "forum/backend/pkg/chat"
	// "social-network/backend/pkg/session"
	// "social-network/backend/pkg/user"
	"social-network/backend/pkg/events"
	"social-network/backend/pkg/common"
	// "social-network/backend/pkg/chat"



	"github.com/gorilla/websocket"
)

var (
	// Use the clients map from events package
	// clients   = make(map[*common.Client]bool) - moved to events package
	// clientsMu sync.RWMutex - moved to events package
	upgrader  = websocket.Upgrader{
		ReadBufferSize:  1024,
		WriteBufferSize: 1024,
		CheckOrigin: func(r *http.Request) bool {
			return true // Allow all origins
		},
	}
	processedMessages = make(map[string]bool)
	processedMsgMu   sync.RWMutex
)

func ValidateSession(db *sql.DB, sessionToken string) (*common.Session, error) {
	var session common.Session
	err := db.QueryRow(`
        SELECT session_id, user_id, expires_at 
        FROM sessions 
        WHERE session_id = ? AND expires_at > CURRENT_TIMESTAMP`,
		sessionToken).Scan(&session.SessionID, &session.UserID, &session.ExpiresAt)
	if err != nil {
		if err == sql.ErrNoRows {
			return nil, fmt.Errorf("invalid or expired session")
		}
		return nil, fmt.Errorf("database error: %v", err)
	}

	return &session, nil
}

func NewClient(userID int, conn *websocket.Conn, sessionID string) *common.Client {
	return &common.Client{
		UserID:     userID,
		Connection: conn,
		Groups:     make(map[int]bool),
		Mu:         sync.RWMutex{},
		SessionID:  sessionID,
		ChatID:     0, // Initialize with default value
	}
}

func HandleWebSocket(w http.ResponseWriter, r *http.Request, db *sql.DB) {
	conn, err := upgrader.Upgrade(w, r, nil)
	if err != nil {
		log.Printf("Error upgrading to WebSocket: %v", err)
		return
	}

	// Get session from cookie
	cookie, err := r.Cookie("session_id")
	if err != nil {
		log.Printf("No session cookie found: %v", err)
		conn.Close()
		return
	}

	// Validate session and get user ID
	session, err := ValidateSession(db, cookie.Value)
	if err != nil {
		log.Printf("Invalid session: %v", err)
		conn.Close()
		return
	}

	log.Printf("WebSocket session validated for user: %d", session.UserID)

	client := NewClient(session.UserID, conn, cookie.Value)

	events.ClientsMu.Lock()
	events.Clients[client] = true
	events.ClientsMu.Unlock()

	// We no longer automatically set user status to online when they connect via WebSocket
	// This allows the dedicated online/offline API endpoints to manage user status

	// Send initial list of online users
	sendOnlineUsers(db, client)
	
	// Subscribe to user's groups
	subscribeToUserGroups(db, client)

	// Set up ping handler
	client.Connection.SetPingHandler(func(appData string) error {
		return client.Connection.WriteControl(websocket.PongMessage, []byte{}, time.Now().Add(10*time.Second))
	})

	// Start a goroutine to handle client messages
	go func() {
		defer func() {
			events.ClientsMu.Lock()
			delete(events.Clients, client)
			events.ClientsMu.Unlock()
			conn.Close()
			events.SetUserOffline(db, client.UserID)
		}()

		for {
			messageType, p, err := conn.ReadMessage()
			if err != nil {
				if websocket.IsUnexpectedCloseError(err, websocket.CloseGoingAway, websocket.CloseAbnormalClosure) {
					log.Printf("WebSocket error: %v", err)
				}
				return
			}

			if messageType == websocket.TextMessage {
				var msg common.Message
				if err := json.Unmarshal(p, &msg); err != nil {
					log.Printf("Error unmarshaling message: %v", err)
					continue
				}

				// Handle different message types
				switch msg.Type {
				case "heartbeat":
					// Respond to heartbeat
					conn.WriteMessage(websocket.TextMessage, []byte(`{"type":"heartbeat","content":"pong"}`))
				case "status":
					// Handle status update
					if msg.Content != nil {
						if status, ok := msg.Content.(map[string]interface{})["status"].(string); ok {
							if status == "offline" {
								events.SetUserOffline(db, client.UserID)
							}
						}
					}
				default:
					// Handle regular messages
					handleMessage(db, client, &msg)
				}
			}
		}
	}()
}


func GetUserName(db *sql.DB, userID int) (string, error) {
	if userID <= 0 {
		return "", fmt.Errorf("invalid user ID: %d", userID)
	}
	
	var nickname string
	err := db.QueryRow("SELECT nickname FROM users WHERE user_id = ?", userID).Scan(&nickname)
	
	// If we couldn't find the user or nickname is empty, use a fallback
	if err != nil || nickname == "" {
		log.Printf("Warning: Could not get nickname for user %d: %v", userID, err)
		// Try to get the username instead
		var username string
		usernameErr := db.QueryRow("SELECT username FROM users WHERE user_id = ?", userID).Scan(&username)
		if usernameErr == nil && username != "" {
			return username, nil
		}
		
		// If we still don't have a name, use the first and last name
		var firstName, lastName string
		nameErr := db.QueryRow("SELECT first_name, last_name FROM users WHERE user_id = ?", userID).Scan(&firstName, &lastName)
		if nameErr == nil && (firstName != "" || lastName != "") {
			if firstName != "" && lastName != "" {
				return firstName + " " + lastName, nil
			} else if firstName != "" {
				return firstName, nil
			} else {
				return lastName, nil
			}
		}
		
		// Last resort: use a generic name with the ID
		return fmt.Sprintf("User %d", userID), fmt.Errorf("no name found for user %d", userID)
	}
	
	return nickname, nil
}

func sendOnlineUsers(db *sql.DB, client *common.Client) {
	var userList []map[string]string
	events.ClientsMu.Lock()
	for c := range events.Clients {
		if username, err := GetUserName(db, c.UserID); err == nil {
			// Get the actual status from the database instead of hardcoding it
			var status string
			err := db.QueryRow("SELECT status FROM users WHERE user_id = ?", c.UserID).Scan(&status)
			if err != nil {
				log.Printf("Error getting user status: %v", err)
				status = "offline" // Default to offline if there's an error
			}
			
			userList = append(userList, map[string]string{
				"userID":   fmt.Sprint(c.UserID),
				"username": username,
				"status":   status,
			})
		}
	}
	events.ClientsMu.Unlock()

	msg := common.Message{
		Type:    "userList",
		Content: userList,
	}
	messageJSON, _ := json.Marshal(msg)
	client.Connection.WriteMessage(websocket.TextMessage, messageJSON)
}

// CanMessage checks if a user can message another user based on privacy settings and follow status
func CanMessage(db *sql.DB, senderID, receiverID int) (bool, string) {
	// Check if receiver has a public profile
	var profileVisibility string
	err := db.QueryRow("SELECT profile_visibility FROM users WHERE user_id = ?", receiverID).Scan(&profileVisibility)
	if err != nil {
		log.Printf("Error checking profile visibility: %v", err)
		return false, "Unable to verify user's profile settings"
	}

	if profileVisibility == "public" {
		return true, ""
	}

	// Check if sender follows receiver OR receiver follows sender
	var isConnected bool
	err = db.QueryRow(`
        SELECT EXISTS(
            SELECT 1 FROM followers 
            WHERE ((follower_id = ? AND followed_id = ?) OR (follower_id = ? AND followed_id = ?))
            AND status = 'accepted'
        )`, senderID, receiverID, receiverID, senderID).Scan(&isConnected)
	if err != nil {
		log.Printf("Error checking follow status: %v", err)
		return false, "Unable to verify follow status"
	}

	if !isConnected {
		// Get receiver's nickname for a more personalized message
		var receiverName string
		err = db.QueryRow("SELECT nickname FROM users WHERE user_id = ?", receiverID).Scan(&receiverName)
		if err != nil {
			return false, "You can only message users who follow you or whom you follow"
		}
		return false, fmt.Sprintf("You need to follow %s or they need to follow you before you can send messages", receiverName)
	}

	return true, ""
}

// CanSendGroupMessage checks if a user can send messages to a group
func CanSendGroupMessage(db *sql.DB, userID, groupID int) (bool, string) {
	var status string
	err := db.QueryRow(`
        SELECT status FROM group_memberships 
        WHERE user_id = ? AND group_id = ?`,
		userID, groupID).Scan(&status)

	if err == sql.ErrNoRows {
		return false, "You are not a member of this group"
	}
	if err != nil {
		log.Printf("Error checking group membership: %v", err)
		return false, "Unable to verify group membership"
	}

	if status != "accepted" {
		return false, "You must be an accepted member to send messages to this group"
	}

	return true, ""
}

func handleChatMessage(db *sql.DB, client *common.Client, msg *common.Message) {
	msg.SenderID = client.UserID
	msg.CreatedAt = time.Now().Format(time.RFC3339)

	if msg.SenderID == msg.ReceiverID {
		sendErrorMessage(client, "You cannot send messages to yourself")
		return
	}

	// Check if the user can send messages
	canMessage, errorMsg := CanMessage(db, msg.SenderID, msg.ReceiverID)
	if !canMessage {
		sendErrorMessage(client, errorMsg)
		return
	}

	senderName, err := GetUserName(db, msg.SenderID)
	if err != nil {
		log.Printf("Error fetching sender's name: %v", err)
		sendErrorMessage(client, "Unable to process your message at this time")
		return
	}
	msg.SenderName = senderName

	// Convert content to string if it's not already
	var content string
	switch v := msg.Content.(type) {
	case string:
		content = v
	case map[string]interface{}:
		if str, ok := v["content"].(string); ok {
			content = str
		} else {
			log.Printf("Invalid message content format")
			sendErrorMessage(client, "Invalid message format")
			return
		}
	default:
		log.Printf("Unexpected content type: %T", v)
		sendErrorMessage(client, "Invalid message format")
		return
	}
	msg.Content = content

	// Create a copy of the message for immediate delivery
	deliveryMsg := *msg
	
	// Send the message to connected clients immediately
	SendMessageToClients(&deliveryMsg)
	
	// Perform database operations asynchronously
	go func() {
		// Save message to database
		messageID, err := SaveMessage(db, msg)
		if err != nil {
			log.Printf("Error saving message: %v", err)
			return
		}
		msg.ID = messageID

		// Create notification for the recipient
		log.Printf("Creating notification for message to receiverID %d", msg.ReceiverID)
		err = CreateNotification1(db, msg.ReceiverID, msg.SenderID, senderName, content)
		if err != nil {
			log.Printf("Error creating notification: %v", err)
		}

		// Update chat logs
		UpdateChatLog(db, msg.SenderID, msg.ReceiverID)
		UpdateChatLog(db, msg.ReceiverID, msg.SenderID)
	}()
}

func CreateNotification1(db *sql.DB, receiverID, senderID int, senderName, message string) error {
    log.Printf("Creating notification: receiverID=%d, senderID=%d, message='%s'", receiverID, senderID, message)

    stmt := `INSERT INTO notifications (user_id, sender_id, type, message, created_at)
             VALUES (?, ?, 'message', ?, CURRENT_TIMESTAMP)`
    
    log.Println("Executing insert statement for notification")
    result, err := db.Exec(stmt, receiverID, senderID, message)
    if err != nil {
        log.Printf("Insert error: %v", err)
        return err
    }

    rowsAffected, err := result.RowsAffected()
    log.Printf("Rows affected: %d", rowsAffected)
    if err != nil || rowsAffected == 0 {
        log.Println("Notification insert failed or no rows affected")
        return fmt.Errorf("notification insert failed or no rows affected")
    }

    log.Println("Notification inserted successfully")
    return nil
}

func handleGroupMessage(db *sql.DB, client *common.Client, msg *common.Message) {
	// Set message metadata
	msg.SenderID = client.UserID
	msg.CreatedAt = time.Now().Format(time.RFC3339)
	
	// Fast path for sender name - use the provided name if it looks valid
	if msg.SenderName != "" && msg.SenderName != "Unknown" && !strings.HasPrefix(msg.SenderName, "User ") {
		// Use the provided name (likely from localStorage) for speed
		// We'll verify it in sendGroupMessageToClients if needed
	} else {
		// Only fetch from database if we don't have a valid name
		senderName, err := GetUserName(db, msg.SenderID)
		if err != nil {
			log.Printf("Error fetching sender's name: %v", err)
			sendErrorMessage(client, "Unable to process your message at this time")
			return
		}
		msg.SenderName = senderName
	}
	
	// Fast path for clientMessageId - use existing or generate quickly
	var clientMessageId string
	var content string
	var contentMap map[string]interface{}
	
	// Extract content and clientMessageId with minimal type switching
	switch v := msg.Content.(type) {
	case string:
		content = v
		// Generate a clientMessageId if none exists
		clientMessageId = fmt.Sprintf("%d-%d-%d", client.UserID, msg.GroupID, time.Now().UnixNano())
		contentMap = map[string]interface{}{
			"content": content,
			"clientMessageId": clientMessageId,
		}
		msg.Content = contentMap
		
	case map[string]interface{}:
		contentMap = v
		if str, ok := v["content"].(string); ok {
			content = str
		} else {
			sendErrorMessage(client, "Invalid message format")
			return
		}
		
		// Use existing clientMessageId or generate one
		if cmid, ok := v["clientMessageId"].(string); ok {
			clientMessageId = cmid
		} else {
			clientMessageId = fmt.Sprintf("%d-%d-%d", client.UserID, msg.GroupID, time.Now().UnixNano())
			contentMap["clientMessageId"] = clientMessageId
		}
		
	default:
		sendErrorMessage(client, "Invalid message format")
		return
	}

	// Check if the user can send messages to this group - fast path with caching
	canSend, errorMsg := CanSendGroupMessage(db, msg.SenderID, msg.GroupID)
	if !canSend {
		sendErrorMessage(client, errorMsg)
		return
	}

	// Create a delivery message with status "sent" immediately
	deliveryMsg := *msg
	deliveryContent := make(map[string]interface{})
	for k, v := range contentMap {
		deliveryContent[k] = v
	}
	deliveryContent["status"] = "sent"
	deliveryMsg.Content = deliveryContent
	
	// Immediately send the message to all subscribed clients
	sendGroupMessageToClients(db, &deliveryMsg)
	
	// Save the message to database in parallel with sending
	// This allows clients to see the message immediately while we save to DB
	go func() {
		_, err := SaveGroupMessage(db, &deliveryMsg)
		if err != nil {
			log.Printf("Error saving group message: %v", err)
			return
		}
		
		// Skip all notifications and status updates for maximum speed
	}()
}

func SaveMessage(db *sql.DB, msg *common.Message) (int, error) {
	// Skip logging for faster processing

	content, ok := msg.Content.(string)
	if !ok {
		return 0, fmt.Errorf("message content must be a string")
	}

	result, err := db.Exec(`
        INSERT INTO messages (sender_id, receiver_id, content, created_at, sender_name) 
        VALUES (?, ?, ?, ?, ?)`,
		msg.SenderID, msg.ReceiverID, content, msg.CreatedAt, msg.SenderName)
	if err != nil {
		log.Printf("Error executing message insert: %v", err)
		return 0, err
	}

	messageID, err := result.LastInsertId()
	if err != nil {
		log.Printf("Error getting last insert ID: %v", err)
		return 0, err
	}

	log.Printf("Successfully saved message with ID: %d", messageID)
	return int(messageID), nil
}

func SaveGroupMessage(db *sql.DB, msg *common.Message) (int, error) {
	// Skip logging for faster processing

	// Extract content from the structured message
	var content string
	var clientMessageId string
	
	if contentMap, ok := msg.Content.(map[string]interface{}); ok {
		// Extract the actual message content
		if textContent, ok := contentMap["content"].(string); ok {
			content = textContent
		} else {
			return 0, fmt.Errorf("message content not found or not a string")
		}
		
		// Extract clientMessageId if present
		if cmid, ok := contentMap["clientMessageId"].(string); ok {
			clientMessageId = cmid
		}
	} else if textContent, ok := msg.Content.(string); ok {
		// Fallback for legacy format
		content = textContent
	} else {
		return 0, fmt.Errorf("message content must be a string or a map with 'content' key")
	}

	// Add clientMessageId to the database if available
	var result sql.Result
	var err error
	
	if clientMessageId != "" {
		result, err = db.Exec(`
        INSERT INTO group_messages (group_id, sender_id, content, created_at, sender_name, client_message_id) 
        VALUES (?, ?, ?, ?, ?, ?)`,
			msg.GroupID, msg.SenderID, content, msg.CreatedAt, msg.SenderName, clientMessageId)
	} else {
		result, err = db.Exec(`
        INSERT INTO group_messages (group_id, sender_id, content, created_at, sender_name) 
        VALUES (?, ?, ?, ?, ?)`,
			msg.GroupID, msg.SenderID, content, msg.CreatedAt, msg.SenderName)
	}
	
	if err != nil {
		log.Printf("Error executing group message insert: %v", err)
		return 0, err
	}

	messageID, err := result.LastInsertId()
	if err != nil {
		log.Printf("Error getting last insert ID: %v", err)
		return 0, err
	}

	log.Printf("Successfully saved group message with ID: %d", messageID)
	return int(messageID), nil
}

func sendErrorMessage(client *common.Client, errorMsg string) {
	errorMessage := common.Message{
		Type:       "error",
		SenderID:   0,
		ReceiverID: client.UserID,
		Content:    errorMsg,
		CreatedAt:  time.Now().Format(time.RFC3339),
	}
	messageJSON, _ := json.Marshal(errorMessage)
	client.Connection.WriteMessage(websocket.TextMessage, messageJSON)
}

func SendMessageToClients(msg *common.Message) {
	messageJSON, err := json.Marshal(msg)
	if err != nil {
		log.Printf("Error marshaling message: %v", err)
		return
	}

	events.ClientsMu.Lock()
	defer events.ClientsMu.Unlock()

	for c := range events.Clients {
		if c.UserID == msg.SenderID || c.UserID == msg.ReceiverID {
			err := c.Connection.WriteMessage(websocket.TextMessage, messageJSON)
			if err != nil {
				log.Printf("Error sending message: %v", err)
			}
		}
	}
}
func sendGroupMessageToClients(db *sql.DB, msg *common.Message) {
	// Create a map to track which clients have already received this message
	// This helps prevent duplicate messages in case a client is in multiple groups
	processedClients := make(map[*common.Client]bool)

	// Get clientMessageId for duplicate prevention - fast path with type assertion
	var clientMessageId string
	if contentMap, ok := msg.Content.(map[string]interface{}); ok {
		if cmid, ok := contentMap["clientMessageId"].(string); ok {
			clientMessageId = cmid
		}
	}

	// Fast duplicate check with minimal locking
	if clientMessageId != "" {
		processedKey := clientMessageId + "-" + strconv.Itoa(msg.SenderID) + "-" + strconv.Itoa(msg.GroupID)
		
		// Use a read lock first to check if exists (faster)
		processedMsgMu.RLock()
		_, exists := processedMessages[processedKey]
		processedMsgMu.RUnlock()
		
		if exists {
			return // Skip duplicate message
		}
		
		// Now use write lock only if needed
		processedMsgMu.Lock()
		// Double-check in case another goroutine added it
		if _, exists := processedMessages[processedKey]; exists {
			processedMsgMu.Unlock()
			return
		}
		processedMessages[processedKey] = true
		
		// Clean up old processed messages if the map gets too large
		if len(processedMessages) > 1000 {
			// Simple cleanup - just reset the map when it gets too big
			// In a production system, you'd want a more sophisticated cleanup
			processedMessages = make(map[string]bool)
		}
		processedMsgMu.Unlock()
	}

	// Marshal message once for all recipients
	messageJSON, err := json.Marshal(msg)
	if err != nil {
		log.Printf("Error marshaling group message: %v", err)
		return
	}

	// Cache username lookup to avoid database hits
	// Only use database if sender name is missing or suspicious
	if msg.SenderName == "" || msg.SenderName == "Unknown" || strings.HasPrefix(msg.SenderName, "User ") {
		// Fetch the real username from the database
		realUsername, err := GetUserName(db, msg.SenderID)
		if err != nil {
			// If we can't get the real name, use what was provided or a fallback
			if msg.SenderName == "" {
				msg.SenderName = fmt.Sprintf("User %d", msg.SenderID)
			}
		} else {
			// Override with the real name from the database
			msg.SenderName = realUsername
		}
	}

	// Get target clients with minimal locking and pre-allocate the slice
	events.ClientsMu.RLock()
	// Pre-allocate the slice to avoid resizing
	targetClients := make([]*common.Client, 0, len(events.Clients))
	for c := range events.Clients {
		// Skip lock entirely for the sender's own client
		if c.UserID == msg.SenderID {
			targetClients = append(targetClients, c)
			continue
		}
		
		c.Mu.RLock() // Use read lock for better concurrency
		isSubscribed := c.Groups[msg.GroupID]
		c.Mu.RUnlock()
		
		if isSubscribed {
			targetClients = append(targetClients, c)
		}
	}
	events.ClientsMu.RUnlock()

	// Send messages immediately to all clients without any goroutines
	// Using goroutines can actually cause delays due to scheduling overhead
	for _, c := range targetClients {
		// Skip if already processed this client
		if processedClients[c] {
			continue
		}

		// Mark as processed
		processedClients[c] = true

		// Direct, synchronous send for maximum speed
		c.Connection.WriteMessage(websocket.TextMessage, messageJSON)
	}
}

func handleTypingMessage(db *sql.DB, client *common.Client, msg *common.TypingMessage) {
	msg.SenderID = client.UserID
	messageJSON, err := json.Marshal(msg)
	if err != nil {
		log.Printf("Error marshaling typing message: %v", err)
		return
	}

	events.ClientsMu.Lock()
	defer events.ClientsMu.Unlock()
	for c := range events.Clients {
		if c.UserID == msg.ReceiverID {
			c.Connection.WriteMessage(websocket.TextMessage, messageJSON)
			break
		}
	}
}

func handleSubscribe(client *common.Client, msg *common.Message) {
	client.Groups[msg.GroupID] = true
}

func UpdateChatLog(db *sql.DB, userID, otherUserID int) {
	_, err := db.Exec(`
        INSERT INTO user_last_messages (user_id, other_user_id, last_message_timestamp)
        VALUES (?, ?, CURRENT_TIMESTAMP)
        ON CONFLICT(user_id, other_user_id) 
        DO UPDATE SET last_message_timestamp = CURRENT_TIMESTAMP`,
		userID, otherUserID)
	if err != nil {
		log.Printf("Error updating chat log: %v", err)
	}
}

func handleMessage(db *sql.DB, client *common.Client, msg *common.Message) {
	// Process message immediately without any delay
	switch msg.Type {
	case "getUserList":
		// Send the user list with actual status from database
		sendOnlineUsers(db, client)
	case "chat":
		handleChatMessage(db, client, msg)
	case "groupChat":
		handleGroupMessage(db, client, msg)
	case "typing":
		var typingMsg common.TypingMessage
		if content, ok := msg.Content.(map[string]interface{}); ok {
			if receiverID, ok := content["receiverId"].(float64); ok {
				typingMsg.ReceiverID = int(receiverID)
			}
			if isTyping, ok := content["isTyping"].(bool); ok {
				typingMsg.IsTyping = isTyping
			}
		}
		handleTypingMessage(db, client, &typingMsg)
	case "subscribe":
		handleSubscribe(client, msg)
	case "groupSubscribe":
		handleGroupSubscribe(db, client, msg)
	case "groupEvent":
		handleGroupEvent(db, client, msg)
	case "groupPostEvent":
		handleGroupPostEvent(db, client, msg)
	default:
		log.Printf("Unknown message type: %s", msg.Type)
	}
}

func handleGroupEvent(db *sql.DB, client *common.Client, msg *common.Message) {
	// Extract event type from content
	var eventType string
	var groupID int

	if content, ok := msg.Content.(map[string]interface{}); ok {
		if et, ok := content["eventType"].(string); ok {
			eventType = et
		}
		if gid, ok := content["groupId"].(float64); ok {
			groupID = int(gid)
		}
	}

	log.Printf("Group event received: %s for group %d from user %d", eventType, groupID, client.UserID)

	switch eventType {
	case "newGroup":
		// Broadcast new group creation to all users
		events.BroadcastGroupCreation(db, client, msg)
	case "groupUpdated":
		// Broadcast group update to all members
		events.BroadcastGroupUpdate(db, client, msg)
	case "memberJoined":
		// Broadcast member joined event to all group members
		events.BroadcastMemberEvent(db, client, msg, "joined")
	case "memberLeft":
		// Broadcast member left event to all group members
		events.BroadcastMemberEvent(db, client, msg, "left")
	case "invitation":
		// Send invitation notification to specific user
		SendGroupInvitation(db, client, msg)
	case "joinRequest":
		// Send join request notification to group admin
		sendGroupJoinRequest(db, client, msg)
	case "newEvent":
		// Broadcast new event creation to all group members
		events.BroadcastNewGroupEvent(db, client, msg)
	case "eventResponse":
		// Broadcast event response update to all group members
		events.BroadcastEventResponse(db, client, msg)
	default:
		log.Printf("Unknown group event type: %s", eventType)
	}
}

func handleGroupSubscribe(db *sql.DB, client *common.Client, msg *common.Message) {
	if content, ok := msg.Content.(map[string]interface{}); ok {
		if groupID, ok := content["groupId"].(float64); ok {
			// Add group to client's subscribed groups
			client.Mu.Lock()
			client.Groups[int(groupID)] = true
			client.Mu.Unlock()

			log.Printf("User %d subscribed to group %d events", client.UserID, int(groupID))
		}
	}
}

func SendGroupInvitation(db *sql.DB, client *common.Client, msg *common.Message) {
	var inviteeID int
	var groupID int
	var groupTitle string

	if content, ok := msg.Content.(map[string]interface{}); ok {
		if iid, ok := content["inviteeId"].(float64); ok {
			inviteeID = int(iid)
		}
		if gid, ok := content["groupId"].(float64); ok {
			groupID = int(gid)
		}
		if gt, ok := content["groupTitle"].(string); ok {
			groupTitle = gt
		}
	}

	// Get sender nickname
	var senderNickname string
	err := db.QueryRow("SELECT nickname FROM users WHERE user_id = ?", client.UserID).Scan(&senderNickname)
	if err != nil {
		log.Printf("Error getting sender nickname: %v", err)
		senderNickname = "Someone"
	}

	// Create invitation message
	invitationMsg := &common.Message{
		Type: "notification",
		Content: map[string]interface{}{
			"type":        "groupInvitation",
			"groupId":     groupID,
			"groupTitle":  groupTitle,
			"inviterId":   client.UserID,
			"inviterName": senderNickname,
			"message":     fmt.Sprintf("%s invited you to join group '%s'", senderNickname, groupTitle),
		},
		SenderID:   client.UserID,
		ReceiverID: inviteeID,
		CreatedAt:  time.Now().Format(time.RFC3339),
	}

	// Send to the specific user if they're online
	events.ClientsMu.Lock()
	for c := range events.Clients {
		if c.UserID == inviteeID {
			if err := c.Connection.WriteJSON(invitationMsg); err != nil {
				log.Printf("Error sending invitation notification: %v", err)
			}
			break
		}
	}
	events.ClientsMu.Unlock()
}

func sendGroupJoinRequest(db *sql.DB, client *common.Client, msg *common.Message) {
	var groupID int
	var groupTitle string

	if content, ok := msg.Content.(map[string]interface{}); ok {
		if gid, ok := content["groupId"].(float64); ok {
			groupID = int(gid)
		}
		if gt, ok := content["groupTitle"].(string); ok {
			groupTitle = gt
		}
	}

	// Get group creator ID
	var creatorID int
	err := db.QueryRow("SELECT creator_id FROM groups WHERE group_id = ?", groupID).Scan(&creatorID)
	if err != nil {
		log.Printf("Error getting group creator: %v", err)
		return
	}

	// Get requester nickname
	var requesterNickname string
	err = db.QueryRow("SELECT nickname FROM users WHERE user_id = ?", client.UserID).Scan(&requesterNickname)
	if err != nil {
		log.Printf("Error getting requester nickname: %v", err)
		requesterNickname = "Someone"
	}

	// Create join request message
	requestMsg := &common.Message{
		Type: "notification",
		Content: map[string]interface{}{
			"type":          "groupJoinRequest",
			"groupId":       groupID,
			"groupTitle":    groupTitle,
			"requesterId":   client.UserID,
			"requesterName": requesterNickname,
			"message":       fmt.Sprintf("%s requested to join your group '%s'", requesterNickname, groupTitle),
		},
		SenderID:   client.UserID,
		ReceiverID: creatorID,
		CreatedAt:  time.Now().Format(time.RFC3339),
	}

	// Send to the group creator if they're online
	events.ClientsMu.Lock()
	for c := range events.Clients {
		if c.UserID == creatorID {
			if err := c.Connection.WriteJSON(requestMsg); err != nil {
				log.Printf("Error sending join request notification: %v", err)
			}
			break
		}
	}
	events.ClientsMu.Unlock()
}

func handleGroupPostEvent(db *sql.DB, client *common.Client, msg *common.Message) {
	if msg.Content == nil {
		sendErrorMessage(client, "Invalid group post event format")
		return
	}

	content, ok := msg.Content.(map[string]interface{})
	if !ok {
		sendErrorMessage(client, "Invalid group post event content format")
		return
	}

	eventType, ok := content["eventType"].(string)
	if !ok {
		sendErrorMessage(client, "Missing event type")
		return
	}

	groupID, ok := content["groupId"].(float64)
	if !ok {
		sendErrorMessage(client, "Missing group ID")
		return
	}

	// Check if user is a member of the group
	var isMember bool
	err := db.QueryRow(
		"SELECT EXISTS(SELECT 1 FROM group_memberships WHERE group_id = ? AND user_id = ? AND status = 'accepted')",
		int(groupID), client.UserID,
	).Scan(&isMember)

	if err != nil || !isMember {
		sendErrorMessage(client, "You must be a member of this group to perform this action")
		return
	}

	switch eventType {
	case "newPost":
		handleNewGroupPost(db, client, msg, content, int(groupID))
	case "newComment":
		handleNewGroupComment(db, client, msg, content, int(groupID))
	case "reaction":
		handleGroupReaction(db, client, msg, content, int(groupID))
	default:
		sendErrorMessage(client, "Unknown group post event type")
	}
}

func handleNewGroupPost(db *sql.DB, client *common.Client, msg *common.Message, content map[string]interface{}, groupID int) {
	postContent, ok := content["content"].(string)
	if !ok || strings.TrimSpace(postContent) == "" {
		sendErrorMessage(client, "Post content cannot be empty")
		return
	}

	// Insert post into database
	result, err := db.Exec(
		"INSERT INTO group_posts (group_id, user_id, content, created_at) VALUES (?, ?, ?, ?)",
		groupID, client.UserID, postContent, time.Now(),
	)
	if err != nil {
		log.Printf("Error creating group post: %v", err)
		sendErrorMessage(client, "Failed to create post")
		return
	}

	postID, _ := result.LastInsertId()

	// Get user info for the response
	var nickname, avatar string
	err = db.QueryRow("SELECT nickname, avatar FROM users WHERE user_id = ?", client.UserID).Scan(&nickname, &avatar)
	if err != nil {
		log.Printf("Error fetching user info: %v", err)
		nickname = "Unknown User"
	}

	// Create response message
	responseMsg := common.Message{
		Type: "groupPostEvent",
		Content: map[string]interface{}{
			"eventType": "newPost",
			"groupId":   groupID,
			"post": map[string]interface{}{
				"id":           postID,
				"userId":       client.UserID,
				"content":      postContent,
				"createdAt":    time.Now().Format(time.RFC3339),
				"nickname":     nickname,
				"avatar":       avatar,
				"likes":        0,
				"dislikes":     0,
				"userReaction": nil,
			},
		},
		SenderID:  client.UserID,
		SenderName: nickname,
		CreatedAt:  time.Now().Format(time.RFC3339),
	}

	// Broadcast to all members of the group
	events.BroadcastToGroupMembers(db, groupID, responseMsg)
}

func handleNewGroupComment(db *sql.DB, client *common.Client, msg *common.Message, content map[string]interface{}, groupID int) {
	postID, ok := content["postId"].(float64)
	if !ok {
		sendErrorMessage(client, "Missing post ID")
		return
	}

	commentContent, ok := content["content"].(string)
	if !ok || strings.TrimSpace(commentContent) == "" {
		sendErrorMessage(client, "Comment content cannot be empty")
		return
	}

	// Insert comment into database
	result, err := db.Exec(
		"INSERT INTO group_comments (post_id, user_id, content, created_at) VALUES (?, ?, ?, ?)",
		int(postID), client.UserID, commentContent, time.Now(),
	)
	if err != nil {
		log.Printf("Error creating group comment: %v", err)
		sendErrorMessage(client, "Failed to create comment")
		return
	}

	commentID, _ := result.LastInsertId()

	// Get user info for the response
	var nickname, avatar string
	err = db.QueryRow("SELECT nickname, avatar FROM users WHERE user_id = ?", client.UserID).Scan(&nickname, &avatar)
	if err != nil {
		log.Printf("Error fetching user info: %v", err)
		nickname = "Unknown User"
	}

	// Create response message
	responseMsg := common.Message{
		Type: "groupPostEvent",
		Content: map[string]interface{}{
			"eventType": "newComment",
			"groupId":   groupID,
			"postId":    int(postID),
			"comment": map[string]interface{}{
				"id":           commentID,
				"userId":       client.UserID,
				"content":      commentContent,
				"createdAt":    time.Now().Format(time.RFC3339),
				"nickname":     nickname,
				"avatar":       avatar,
				"likes":        0,
				"dislikes":     0,
				"userReaction": nil,
			},
		},
		SenderID:  client.UserID,
		SenderName: nickname,
		CreatedAt:  time.Now().Format(time.RFC3339),
	}

	// Broadcast to all members of the group
	events.BroadcastToGroupMembers(db, groupID, responseMsg)
}

func handleGroupReaction(db *sql.DB, client *common.Client, msg *common.Message, content map[string]interface{}, groupID int) {
	targetType, ok := content["targetType"].(string)
	if !ok || (targetType != "post" && targetType != "comment") {
		sendErrorMessage(client, "Invalid target type")
		return
	}

	targetID, ok := content["targetId"].(float64)
	if !ok {
		sendErrorMessage(client, "Missing target ID")
		return
	}

	reactionType, ok := content["reactionType"].(string)
	if !ok || (reactionType != "like" && reactionType != "dislike") {
		sendErrorMessage(client, "Invalid reaction type")
		return
	}

	// Start transaction
	tx, err := db.Begin()
	if err != nil {
		sendErrorMessage(client, "Internal server error")
		return
	}
	defer tx.Rollback()

	var table, idColumn string
	if targetType == "post" {
		table = "group_post_reactions"
		idColumn = "post_id"
	} else {
		table = "group_comment_reactions"
		idColumn = "comment_id"
	}

	// Check if user has already reacted
	var existingType string
	err = tx.QueryRow(
		"SELECT type FROM "+table+" WHERE "+idColumn+" = ? AND user_id = ?",
		int(targetID), client.UserID,
	).Scan(&existingType)

	var action string
	if err == nil {
		// User has already reacted
		if existingType == reactionType {
			// Remove reaction if clicking the same type
			_, err = tx.Exec(
				"DELETE FROM "+table+" WHERE "+idColumn+" = ? AND user_id = ?",
				int(targetID), client.UserID,
			)
			action = "removed"
		} else {
			// Update reaction type if different
			_, err = tx.Exec(
				"UPDATE "+table+" SET type = ? WHERE "+idColumn+" = ? AND user_id = ?",
				reactionType, int(targetID), client.UserID,
			)
			action = "changed"
		}
	} else if err == sql.ErrNoRows {
		// Add new reaction
		_, err = tx.Exec(
			"INSERT INTO "+table+" ("+idColumn+", user_id, type) VALUES (?, ?, ?)",
			int(targetID), client.UserID, reactionType,
		)
		action = "added"
	} else {
		sendErrorMessage(client, "Failed to process reaction")
		return
	}

	if err != nil {
		sendErrorMessage(client, "Failed to update reaction")
		return
	}

	// Get updated reaction counts
	var likes, dislikes int
	err = tx.QueryRow(
		"SELECT COUNT(*) FROM "+table+" WHERE "+idColumn+" = ? AND type = 'like'",
		int(targetID),
	).Scan(&likes)
	if err != nil {
		sendErrorMessage(client, "Failed to get reaction counts")
		return
	}

	err = tx.QueryRow(
		"SELECT COUNT(*) FROM "+table+" WHERE "+idColumn+" = ? AND type = 'dislike'",
		int(targetID),
	).Scan(&dislikes)
	if err != nil {
		sendErrorMessage(client, "Failed to get reaction counts")
		return
	}

	// Commit transaction
	if err := tx.Commit(); err != nil {
		sendErrorMessage(client, "Failed to save reaction")
		return
	}

	// Create response message
	responseMsg := common.Message{
		Type: "groupPostEvent",
		Content: map[string]interface{}{
			"eventType":    "reaction",
			"groupId":      groupID,
			"targetType":   targetType,
			"targetId":     int(targetID),
			"userId":       client.UserID,
			"reactionType": reactionType,
			"action":       action,
			"likes":        likes,
			"dislikes":     dislikes,
		},
		SenderID:  client.UserID,
		CreatedAt: time.Now().Format(time.RFC3339),
	}

	// Broadcast to all members of the group
	events.BroadcastToGroupMembers(db, groupID, responseMsg)
}

func subscribeToUserGroups(db *sql.DB, client *common.Client) {
	// Fetch all groups the user is a member of
	rows, err := db.Query(`
		SELECT group_id FROM group_memberships 
		WHERE user_id = ? AND status = 'accepted'`, client.UserID)
	if err != nil {
		log.Printf("Error fetching user's groups: %v", err)
		return
	}
	defer rows.Close()

	// Subscribe to each group
	for rows.Next() {
		var groupID int
		if err := rows.Scan(&groupID); err != nil {
			log.Printf("Error scanning group ID: %v", err)
			continue
		}

		// Add group to client's subscribed groups
		client.Mu.Lock()
		client.Groups[groupID] = true
		client.Mu.Unlock()

		log.Printf("User %d automatically subscribed to group %d", client.UserID, groupID)
	}
}

