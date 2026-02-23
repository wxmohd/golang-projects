package events

import (
	"database/sql"
	"encoding/json"
	"fmt"
	"log"
	// "net/http"
	// "strconv"
	// "strings"
	"sync"
	"time"

	"github.com/gorilla/websocket"

	// "forum/backend/pkg/common"
	"social-network/backend/pkg/common"
	// "social-network/backend/pkg/session"


)
// Global variables for client management
var (
    Clients   = make(map[*common.Client]bool) // Exported for access from other packages
    ClientsMu sync.RWMutex
)
// Helper function to broadcast new user registration to all connected clients
func BroadcastNewUser(user *common.User, db *sql.DB) {
	// Log the broadcast attempt
	log.Printf("Broadcasting new user registration: %s (ID: %d)", user.NickName, user.UserID)

	// First, broadcast the new user information
	newUserMsg := map[string]interface{}{
		"type": "newUser",
		"content": map[string]interface{}{
			"userId":    user.UserID,
			"nickname":  user.NickName,
			"firstName": user.FirstName,
			"lastName":  user.LastName,
			"email":     user.Email,
			"avatar":    user.Avatar,
			"status":    "offline", // Explicitly set status to online
		},
	}

	// Broadcast the new user message to all connected clients
	BroadcastToAll(newUserMsg)

	// Then, broadcast the user's status as online
	// broadcastUserStatus(db, user.UserID, "online")
}

// broadcastUserStatus broadcasts a user's status change via websocket
func BroadcastUserStatus(db *sql.DB, userID int, status string) {
	// Get the username for the status message
	var nickname string
	err := db.QueryRow("SELECT nickname FROM users WHERE user_id = ?", userID).Scan(&nickname)
	if err != nil {
		log.Printf("Error getting username for status broadcast: %v", err)
		return
	}

	// Create status message
	statusMsg := map[string]interface{}{
		"type": "status",
		"content": map[string]interface{}{
			"userID":   userID,
			"username": nickname,
			"status":   status,
		},
	}

	// Broadcast to all connected clients
	BroadcastToAll(statusMsg)
}

func BroadcastToAll(msg interface{}) {
	var messageJSON []byte
	var err error
	
	// Convert the message to JSON based on its type
	switch m := msg.(type) {
	case common.Message:
		messageJSON, err = json.Marshal(m)
	case map[string]interface{}:
		messageJSON, err = json.Marshal(m)
	default:
		log.Printf("Unsupported message type for broadcast: %T", msg)
		return
	}
	
	if err != nil {
		log.Printf("Error marshaling broadcast message: %v", err)
		return
	}

	ClientsMu.Lock()
	defer ClientsMu.Unlock()

	for client := range Clients {
		err := client.Connection.WriteMessage(websocket.TextMessage, messageJSON)
		if err != nil {
			log.Printf("Error broadcasting message: %v", err)
		}
	}
}

func BroadcastGroupCreation(db *sql.DB, client *common.Client, msg *common.Message) {
	var groupData map[string]interface{}
	
	if content, ok := msg.Content.(map[string]interface{}); ok {
		if group, ok := content["group"].(map[string]interface{}); ok {
			groupData = group
			
			// Ensure member count is included
			if _, ok := groupData["members"]; !ok {
				groupData["members"] = 1 // Creator is the first member
			}
		}
	}
	
	// If no group data was found, log an error and return
	if groupData == nil {
		log.Printf("Error in broadcastGroupCreation: No group data found in message")
		return
	}

	// Create a new message to broadcast
	broadcastMsg := &common.Message{
		Type: "groupEvent",
		Content: map[string]interface{}{
			"eventType": "newGroup",
			"group":     groupData,
		},
		SenderID:  client.UserID,
		CreatedAt: time.Now().Format(time.RFC3339),
	}

	// Broadcast to all clients
	ClientsMu.Lock()
	for c := range Clients {
		if c.UserID != client.UserID { // Don't send back to the sender
			// For other users, set isMember to false
			if c.UserID != client.UserID {
				groupDataCopy := make(map[string]interface{})
				for k, v := range groupData {
					groupDataCopy[k] = v
				}
				groupDataCopy["isMember"] = false
				
				// Create a custom message for each recipient
				customMsg := &common.Message{
					Type: "groupEvent",
					Content: map[string]interface{}{
						"eventType": "newGroup",
						"group":     groupDataCopy,
					},
					SenderID:  client.UserID,
					CreatedAt: time.Now().Format(time.RFC3339),
				}
				
				if err := c.Connection.WriteJSON(customMsg); err != nil {
					log.Printf("Error sending group creation event: %v", err)
				}
			} else {
				// For the creator, keep the original message
				if err := c.Connection.WriteJSON(broadcastMsg); err != nil {
					log.Printf("Error sending group creation event: %v", err)
				}
			}
		}
	}
	ClientsMu.Unlock()
}

func BroadcastGroupUpdate(db *sql.DB, client *common.Client, msg *common.Message) {
	var groupID int
	var groupData map[string]interface{}

	if content, ok := msg.Content.(map[string]interface{}); ok {
		if gid, ok := content["groupId"].(float64); ok {
			groupID = int(gid)
		}
		if group, ok := content["group"].(map[string]interface{}); ok {
			groupData = group
		}
	}

	// If groupID is missing, try to get it from groupData
	if groupID == 0 && groupData != nil {
		if gid, ok := groupData["id"].(float64); ok {
			groupID = int(gid)
		}
	}

	// If we still don't have a valid groupID, log an error and return
	if groupID == 0 {
		log.Printf("Error in broadcastGroupUpdate: No valid groupId found in message")
		return
	}

	// Get updated member count if not included
	if groupData != nil && groupData["members"] == nil {
		var memberCount int
		err := db.QueryRow("SELECT COUNT(*) FROM group_memberships WHERE group_id = ? AND status = 'accepted'", groupID).Scan(&memberCount)
		if err != nil {
			log.Printf("Error counting members: %v", err)
		} else {
			groupData["members"] = memberCount
		}
	}

	// Create a new message to broadcast
	broadcastMsg := &common.Message{
		Type: "groupEvent",
		Content: map[string]interface{}{
			"eventType": "groupUpdated",
			"groupId":   groupID,
			"group":     groupData,
		},
		SenderID:  client.UserID,
		CreatedAt: time.Now().Format(time.RFC3339),
	}

	// Broadcast to all clients subscribed to this group
	ClientsMu.Lock()
	for c := range Clients {
		// Access the Groups map directly since we already have a lock on clientsMu
		isSubscribed := c.Groups[groupID]

		if isSubscribed {
			// Check if user is a member for each recipient
			var isMember bool
			err := db.QueryRow(`
				SELECT EXISTS(
					SELECT 1 FROM group_memberships 
					WHERE group_id = ? AND user_id = ? AND status = 'accepted'
				)
			`, groupID, c.UserID).Scan(&isMember)
			if err != nil {
				log.Printf("Error checking membership: %v", err)
				isMember = false
			}

			// Create a custom message with the correct isMember flag for this user
			if groupData != nil {
				groupDataCopy := make(map[string]interface{})
				for k, v := range groupData {
					groupDataCopy[k] = v
				}
				groupDataCopy["isMember"] = isMember

				customMsg := &common.Message{
					Type: "groupEvent",
					Content: map[string]interface{}{
						"eventType": "groupUpdated",
						"groupId":   groupID,
						"group":     groupDataCopy,
					},
					SenderID:  client.UserID,
					CreatedAt: time.Now().Format(time.RFC3339),
				}

				if err := c.Connection.WriteJSON(customMsg); err != nil {
					log.Printf("Error sending group update event: %v", err)
				}
			} else {
				// If no group data, just send the original message
				if err := c.Connection.WriteJSON(broadcastMsg); err != nil {
					log.Printf("Error sending group update event: %v", err)
				}
			}
		}
	}
	ClientsMu.Unlock()
}

func BroadcastMemberEvent(db *sql.DB, client *common.Client, msg *common.Message, eventAction string) {
	var groupID int
	var userID int
	var groupTitle string

	if content, ok := msg.Content.(map[string]interface{}); ok {
		if gid, ok := content["groupId"].(float64); ok {
			groupID = int(gid)
		}
		if uid, ok := content["userId"].(float64); ok {
			userID = int(uid)
		}
		if title, ok := content["groupTitle"].(string); ok {
			groupTitle = title
		}
	}

	// Get group title if not provided
	if groupTitle == "" {
		err := db.QueryRow("SELECT title FROM groups WHERE id = ?", groupID).Scan(&groupTitle)
		if err != nil {
			log.Printf("Error getting group title: %v", err)
			groupTitle = "Unknown Group"
		}
	}

	// Get user nickname
	var nickname string
	err := db.QueryRow("SELECT nickname FROM users WHERE user_id = ?", userID).Scan(&nickname)
	if err != nil {
		log.Printf("Error getting user nickname: %v", err)
		nickname = "Unknown User"
	}

	// Get updated member count
	var memberCount int
	err = db.QueryRow("SELECT COUNT(*) FROM group_memberships WHERE group_id = ? AND status = 'accepted'", groupID).Scan(&memberCount)
	if err != nil {
		log.Printf("Error counting members: %v", err)
		// Default to 0 if there's an error
		memberCount = 0
	}

	// Create a new message to broadcast
	broadcastMsg := &common.Message{
		Type: "groupEvent",
		Content: map[string]interface{}{
			"eventType":   "member" + eventAction,
			"groupId":     groupID,
			"groupTitle":  groupTitle,
			"userId":      userID,
			"nickname":    nickname,
			"memberCount": memberCount,
		},
		SenderID:  client.UserID,
		CreatedAt: time.Now().Format(time.RFC3339),
	}

	// Broadcast to all clients subscribed to this group
	ClientsMu.Lock()
	for c := range Clients {
		// Access the Groups map directly since we already have a lock on clientsMu
		isSubscribed := c.Groups[groupID]

		if isSubscribed {
			if err := c.Connection.WriteJSON(broadcastMsg); err != nil {
				log.Printf("Error sending member event: %v", err)
			}
		}
	}
	ClientsMu.Unlock()
}

func BroadcastToGroupMembers(db *sql.DB, groupID int, msg common.Message) {
	// Get all members of the group
	rows, err := db.Query(
		"SELECT user_id FROM group_memberships WHERE group_id = ? AND status = 'accepted'",
		groupID,
	)
	if err != nil {
		log.Printf("Error fetching group members: %v", err)
		return
	}
	defer rows.Close()

	var memberIDs []int
	for rows.Next() {
		var userID int
		if err := rows.Scan(&userID); err != nil {
			log.Printf("Error scanning member ID: %v", err)
			continue
		}
		memberIDs = append(memberIDs, userID)
	}

	// Convert message to JSON
	msgJSON, err := json.Marshal(msg)
	if err != nil {
		log.Printf("Error marshaling message: %v", err)
		return
	}

	// Send to all connected clients who are members of the group
	ClientsMu.Lock()
	for client := range Clients {
		for _, memberID := range memberIDs {
			if client.UserID == memberID {
				if err := client.Connection.WriteMessage(websocket.TextMessage, msgJSON); err != nil {
					log.Printf("Error sending message to client %d: %v", client.UserID, err)
				}
				break
			}
		}
	}
	ClientsMu.Unlock()
}

func BroadcastNewGroupEvent(db *sql.DB, client *common.Client, msg *common.Message) {
	var groupID int
	var eventData map[string]interface{}

	if content, ok := msg.Content.(map[string]interface{}); ok {
		if gid, ok := content["groupId"].(float64); ok {
			groupID = int(gid)
		}
		if event, ok := content["event"].(map[string]interface{}); ok {
			eventData = event
		}
	}

	if groupID == 0 || eventData == nil {
		log.Printf("Invalid group event data")
		return
	}

	// Broadcast to all group members
	BroadcastToGroupMembers(db, groupID, *msg)
}

func BroadcastEventResponse(db *sql.DB, client *common.Client, msg *common.Message) {
	var groupID int
	var eventID int

	if content, ok := msg.Content.(map[string]interface{}); ok {
		if gid, ok := content["groupId"].(float64); ok {
			groupID = int(gid)
		}
		if eid, ok := content["eventId"].(float64); ok {
			eventID = int(eid)
		}
	}

	if groupID == 0 || eventID == 0 {
		log.Printf("Invalid event response data")
		return
	}

	// Broadcast to all group members
	BroadcastToGroupMembers(db, groupID, *msg)
}

// BroadcastToNotificationsChannel sends a message to all clients subscribed to the notifications channel
func BroadcastToNotificationsChannel(message []byte) {
	ClientsMu.RLock()
	defer ClientsMu.RUnlock()
	
	for client := range Clients {
		// Check if client has subscribed to notifications channel
		// Access the Groups map directly since we already have a lock on clientsMu
		isSubscribed := client.Groups[-1] // Using -1 as a special ID for notifications channel
		
		if isSubscribed {
			err := client.Connection.WriteMessage(1, message) // 1 = TextMessage
			if err != nil {
				log.Printf("Error broadcasting to notifications channel: %v", err)
			}
		}
	}
}

// BroadcastFollowEvent sends a follow event notification to both users involved
func BroadcastFollowEvent(db *sql.DB, followerID, targetUserID int, status string) {
	// Get usernames
	var followerUsername, targetUsername string
	err := db.QueryRow("SELECT nickname FROM users WHERE user_id = ?", followerID).Scan(&followerUsername)
	if err != nil {
		log.Printf("Error getting follower username: %v", err)
		return
	}
	
	err = db.QueryRow("SELECT nickname FROM users WHERE user_id = ?", targetUserID).Scan(&targetUsername)
	if err != nil {
		log.Printf("Error getting target username: %v", err)
		return
	}
	
	// Create follow event message
	msg := common.Message{
		Type: "followEvent",
		Content: map[string]interface{}{
			"followerId":      followerID,
			"followerUsername": followerUsername,
			"targetUserId":     targetUserID,
			"targetUsername":   targetUsername,
			"status":           status,
			"timestamp":        time.Now().Unix(),
		},
	}

	payload := common.EncodeMessage(msg)
	if payload == nil {
		return
	}

	// Broadcast to all connected clients
	ClientsMu.Lock()
	defer ClientsMu.Unlock()

	for client := range Clients {
		// Send to both the follower and the target user
		if client.UserID == followerID || client.UserID == targetUserID {
			// Access the Connection directly since we already have a lock on clientsMu
			client.Connection.WriteMessage(websocket.TextMessage, payload)
		}
	}
}

// BroadcastToUser sends a message to a specific user by their user ID
func BroadcastToUser(userId int, message interface{}) {
	ClientsMu.RLock()
	defer ClientsMu.RUnlock()
	
	// Convert the message to JSON if it's not already in byte form
	var messageJSON []byte
	var err error
	
	switch m := message.(type) {
	case []byte:
		messageJSON = m
	case common.Message:
		messageJSON, err = json.Marshal(m)
	case *common.Message:
		messageJSON, err = json.Marshal(m)
	default:
		messageJSON, err = json.Marshal(m)
	}
	
	if err != nil {
		log.Printf("Error marshaling user message: %v", err)
		return
	}
	
	// Find clients for this user and send the message
	for client := range Clients {
		if client.UserID == userId {
			err := client.Connection.WriteMessage(websocket.TextMessage, messageJSON)
			if err != nil {
				log.Printf("Error sending message to user %d: %v", userId, err)
			}
		}
	}
}


// Add error return value to SetUserOnline
func SetUserOnline(db *sql.DB, userID int) error {
	_, err := db.Exec("UPDATE users SET status = 'online' WHERE user_id = ?", userID)
	if err != nil {
		return fmt.Errorf("error setting user online: %v", err)
	}
	
	// Broadcast the status change to all connected clients
	BroadcastUserStatus(db, userID, "online")
	
	return nil
}

// ValidateSession validates a session and returns the session data
func ValidateSession(db *sql.DB, sessionID string) (*common.Session, error) {
	// Get session from database
	var session common.Session
	var expiresAt string

	err := db.QueryRow("SELECT id, user_id, expires_at FROM sessions WHERE id = ?", sessionID).Scan(
		&session.UserID, &session.UserID, &expiresAt)

	if err != nil {
		if err == sql.ErrNoRows {
			return nil, fmt.Errorf("session not found")
		}
		return nil, fmt.Errorf("database error: %v", err)
	}

	// Check if session is expired
	expires, err := time.Parse("2006-01-02 15:04:05", expiresAt)
	if err != nil {
		return nil, fmt.Errorf("invalid expiration date format: %v", err)
	}

	if time.Now().After(expires) {
		return nil, fmt.Errorf("session expired")
	}

	return &session, nil
}

// RemoveSession removes a session from the database
func RemoveSession(db *sql.DB, sessionID string) error {
	// Delete the session from the database
	result, err := db.Exec("DELETE FROM sessions WHERE id = ?", sessionID)
	if err != nil {
		return fmt.Errorf("error deleting session: %v", err)
	}
	
	// Check if any rows were affected
	rowsAffected, err := result.RowsAffected()
	if err != nil {
		return fmt.Errorf("error checking rows affected: %v", err)
	}
	
	if rowsAffected == 0 {
		return fmt.Errorf("session not found")
	}
	
	return nil
}

// SetUserOffline is a helper function to set a user's status to offline
func SetUserOffline(db *sql.DB, userID int) {
	// Check if user has other active sessions
	currentTime := time.Now().Format("2006-01-02 15:04:05")
	var count int
	err := db.QueryRow("SELECT COUNT(*) FROM sessions WHERE user_id = ? AND expires_at > ?", 
		userID, currentTime).Scan(&count)
	
	if err != nil {
		log.Printf("Error checking for remaining sessions: %v", err)
		return
	}
	
	if count > 0 {
		// User still has other active sessions, don't set them offline
		log.Printf("User %d has %d active sessions, not setting offline", userID, count)
		return
	}
	
	// Update user status to offline
	_, err = db.Exec("UPDATE users SET status = 'offline' WHERE user_id = ?", userID)
	if err != nil {
		log.Printf("Error setting user offline: %v", err)
		return
	}
	
	// Broadcast the status change
	BroadcastUserStatus(db, userID, "offline")
}

// NotifySessionsTerminated notifies clients with the given session IDs that their session has been terminated
func NotifySessionsTerminated(sessionIDs []string) {
	if len(sessionIDs) == 0 {
		return
	}

	ClientsMu.Lock()
	defer ClientsMu.Unlock()

	for client := range Clients {
		client.Mu.Lock()
		// Check if this client's connection is associated with one of the terminated sessions
		for _, sessionID := range sessionIDs {
			if client.SessionID == sessionID {
				// Send session terminated message
				msg := map[string]interface{}{
					"type": "session_terminated",
					"content": "Your session has been terminated because you logged in from another device",
				}
				messageJSON, _ := json.Marshal(msg)
				client.Connection.WriteMessage(websocket.TextMessage, messageJSON)
				
				// We'll close the connection after a short delay to ensure the message is sent
				go func(c *common.Client) {
					time.Sleep(500 * time.Millisecond)
					c.Connection.Close()
				}(client)
				break
			}
		}
		client.Mu.Unlock()
	}
}