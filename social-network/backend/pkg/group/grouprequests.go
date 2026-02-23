package group

import (
	"database/sql"
	"encoding/json"
	"log"
	"net/http"
	"strings"
	"time"
	// "forum/backend/pkg/session"
	// "forum/backend/pkg/common"
	// "forum/backend/pkg/events"

	"social-network/backend/pkg/session"
	"social-network/backend/pkg/common"
	"social-network/backend/pkg/events"

)

// JoinRequest represents a group join request
type JoinRequest struct {
	ID        int       `json:"id"`
	UserID    int       `json:"userId"`
	GroupID   int       `json:"groupId"`
	Status    string    `json:"status"`
	CreatedAt time.Time `json:"createdAt"`
	User      struct {
		Nickname string `json:"nickname"`
		Avatar   string `json:"avatar,omitempty"`
	} `json:"user"`
}

// GetGroupJoinRequests handles fetching join requests for a group
func GetGroupJoinRequests(w http.ResponseWriter, r *http.Request, db *sql.DB) {
	w.Header().Set("Content-Type", "application/json")

	// Get group ID from query params
	groupIDStr := r.URL.Query().Get("groupId")
	if groupIDStr == "" {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Group ID is required",
			"requests": []JoinRequest{},
		})
		return
	}

	// Get user session
	session, err := session.GetSession(r, db)
	if err != nil {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Unauthorized",
			"requests": []JoinRequest{},
		})
		return
	}

	// Check if user is group creator
	var creatorID int
	err = db.QueryRow("SELECT creator_id FROM groups WHERE group_id = ?", groupIDStr).Scan(&creatorID)
	if err != nil {
		log.Printf("Error checking group creator: %v", err)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Error checking group permissions",
			"requests": []JoinRequest{},
		})
		return
	}

	if creatorID != session.UserID {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Unauthorized",
			"requests": []JoinRequest{},
		})
		return
	}

	// Get join requests
	rows, err := db.Query(`
		SELECT 
			gjr.id,
			gjr.user_id,
			gjr.group_id,
			gjr.status,
			gjr.created_at,
			u.nickname,
			u.avatar
		FROM group_join_requests gjr
		JOIN users u ON gjr.user_id = u.user_id
		WHERE gjr.group_id = ? AND gjr.status = 'pending'
		ORDER BY gjr.created_at DESC
	`, groupIDStr)
	if err != nil {
		log.Printf("Error fetching join requests: %v", err)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Error fetching join requests",
			"requests": []JoinRequest{},
		})
		return
	}
	defer rows.Close()

	var requests []JoinRequest
	for rows.Next() {
		var req JoinRequest
		var avatar sql.NullString
		err := rows.Scan(
			&req.ID,
			&req.UserID,
			&req.GroupID,
			&req.Status,
			&req.CreatedAt,
			&req.User.Nickname,
			&avatar,
		)
		if err != nil {
			log.Printf("Error scanning join request: %v", err)
			continue
		}
		if avatar.Valid {
			req.User.Avatar = avatar.String
		}
		requests = append(requests, req)
	}

	if err = rows.Err(); err != nil {
		log.Printf("Error after scanning rows: %v", err)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Error processing join requests",
			"requests": []JoinRequest{},
		})
		return
	}

	json.NewEncoder(w).Encode(map[string]interface{}{
		"success": true,
		"requests": requests,
	})
}

// HandleJoinRequest handles accepting or rejecting a join request
func HandleJoinRequest(w http.ResponseWriter, r *http.Request, db *sql.DB) {
	if r.Method != http.MethodPost {
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}

	// Set response headers
	w.Header().Set("Content-Type", "application/json")

	// Get request ID and action from URL
	parts := strings.Split(r.URL.Path, "/")
	if len(parts) < 4 {
		http.Error(w, "Invalid URL", http.StatusBadRequest)
		return
	}
	requestID := parts[len(parts)-2]
	action := parts[len(parts)-1]

	if action != "accept" && action != "reject" {
		http.Error(w, "Invalid action", http.StatusBadRequest)
		return
	}

	// Get user session
	userID, err := session.GetUserSession(r, db)
	if err != nil {
		http.Error(w, "Unauthorized", http.StatusUnauthorized)
		return
	}

	// Start transaction
	tx, err := db.Begin()
	if err != nil {
		log.Printf("Error starting transaction: %v", err)
		http.Error(w, "Internal server error", http.StatusInternalServerError)
		return
	}
	defer tx.Rollback()

	// Get request details
	var groupID int
	var requestUserID int
	err = tx.QueryRow("SELECT group_id, user_id FROM group_join_requests WHERE id = ?", requestID).Scan(&groupID, &requestUserID)
	if err != nil {
		log.Printf("Error fetching request details: %v", err)
		http.Error(w, "Error fetching request details", http.StatusInternalServerError)
		return
	}

	// Check if user is group creator
	var creatorID int
	err = tx.QueryRow("SELECT creator_id FROM groups WHERE id = ?", groupID).Scan(&creatorID)
	if err != nil {
		log.Printf("Error checking group creator: %v", err)
		http.Error(w, "Error checking group permissions", http.StatusInternalServerError)
		return
	}

	if creatorID != userID {
		http.Error(w, "Unauthorized", http.StatusUnauthorized)
		return
	}

	// Update request status
	_, err = tx.Exec("UPDATE group_join_requests SET status = ? WHERE id = ?", action, requestID)
	if err != nil {
		log.Printf("Error updating request status: %v", err)
		http.Error(w, "Error updating request", http.StatusInternalServerError)
		return
	}

	// If accepted, add user to group
	if action == "accept" {
		_, err = tx.Exec("INSERT INTO group_members (group_id, user_id) VALUES (?, ?)", groupID, requestUserID)
		if err != nil {
			log.Printf("Error adding user to group: %v", err)
			http.Error(w, "Error adding user to group", http.StatusInternalServerError)
			return
		}

		// Update group member count
		_, err = tx.Exec("UPDATE groups SET members = members + 1 WHERE id = ?", groupID)
		if err != nil {
			log.Printf("Error updating group member count: %v", err)
			http.Error(w, "Error updating group", http.StatusInternalServerError)
			return
		}
	}

	// Commit transaction
	err = tx.Commit()
	if err != nil {
		log.Printf("Error committing transaction: %v", err)
		http.Error(w, "Error completing request", http.StatusInternalServerError)
		return
	}

	json.NewEncoder(w).Encode(map[string]interface{}{
		"success": true,
		"message": "Request handled successfully",
	})
}

// CreateJoinRequest handles creating a new join request
func CreateJoinRequest(w http.ResponseWriter, r *http.Request, db *sql.DB) {
	if r.Method != http.MethodPost {
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}

	// Set response headers
	w.Header().Set("Content-Type", "application/json")

	// Get group ID from URL
	parts := strings.Split(r.URL.Path, "/")
	if len(parts) < 4 {
		http.Error(w, "Invalid URL", http.StatusBadRequest)
		return
	}
	groupID := parts[len(parts)-2]

	// Get user session
	userID, err := session.GetUserSession(r, db)
	if err != nil {
		http.Error(w, "Unauthorized", http.StatusUnauthorized)
		return
	}

	// Check if user is already a member
	var exists bool
	err = db.QueryRow("SELECT EXISTS(SELECT 1 FROM group_members WHERE group_id = ? AND user_id = ?)", groupID, userID).Scan(&exists)
	if err != nil {
		log.Printf("Error checking membership: %v", err)
		http.Error(w, "Error checking membership", http.StatusInternalServerError)
		return
	}

	if exists {
		http.Error(w, "Already a member", http.StatusBadRequest)
		return
	}

	// Check if there's already a pending request
	err = db.QueryRow("SELECT EXISTS(SELECT 1 FROM group_join_requests WHERE group_id = ? AND user_id = ? AND status = 'pending')", groupID, userID).Scan(&exists)
	if err != nil {
		log.Printf("Error checking existing request: %v", err)
		http.Error(w, "Error checking request", http.StatusInternalServerError)
		return
	}

	if exists {
		http.Error(w, "Request already pending", http.StatusBadRequest)
		return
	}

	// Create join request
	_, err = db.Exec("INSERT INTO group_join_requests (group_id, user_id, status) VALUES (?, ?, 'pending')", groupID, userID)
	if err != nil {
		log.Printf("Error creating join request: %v", err)
		http.Error(w, "Error creating request", http.StatusInternalServerError)
		return
	}

	json.NewEncoder(w).Encode(map[string]interface{}{
		"success": true,
		"message": "Join request sent successfully",
	})
}

func AcceptJoinRequest(w http.ResponseWriter, r *http.Request, db *sql.DB) {
	w.Header().Set("Content-Type", "application/json")

	// Parse request body
	var requestData struct {
		RequestID int `json:"requestId"`
		GroupID   int `json:"groupId"`
	}

	if err := json.NewDecoder(r.Body).Decode(&requestData); err != nil {
		http.Error(w, "Invalid request format", http.StatusBadRequest)
		return
	}

	// Get user session
	session, err := session.GetSession(r, db)
	if err != nil {
		http.Error(w, "Unauthorized", http.StatusUnauthorized)
		return
	}

	// Check if user is group creator
	var creatorID int
	err = db.QueryRow("SELECT creator_id FROM groups WHERE group_id = ?", requestData.GroupID).Scan(&creatorID)
	if err != nil {
		log.Printf("Error checking group creator: %v", err)
		http.Error(w, "Error checking group permissions", http.StatusInternalServerError)
		return
	}

	if creatorID != session.UserID {
		http.Error(w, "Unauthorized", http.StatusUnauthorized)
		return
	}

	// Start transaction
	tx, err := db.Begin()
	if err != nil {
		log.Printf("Error starting transaction: %v", err)
		http.Error(w, "Internal server error", http.StatusInternalServerError)
		return
	}
	defer tx.Rollback()

	// Get user ID from request
	var userID int
	err = tx.QueryRow("SELECT user_id FROM group_join_requests WHERE id = ?", requestData.RequestID).Scan(&userID)
	if err != nil {
		log.Printf("Error getting user ID: %v", err)
		http.Error(w, "Error processing request", http.StatusInternalServerError)
		return
	}

	// Update request status
	_, err = tx.Exec("UPDATE group_join_requests SET status = 'accepted' WHERE id = ?", requestData.RequestID)
	if err != nil {
		log.Printf("Error updating request: %v", err)
		http.Error(w, "Error processing request", http.StatusInternalServerError)
		return
	}

	// Add user to group members
	_, err = tx.Exec(`
        INSERT INTO group_memberships (group_id, user_id, status)
        VALUES (?, ?, 'accepted')
    `, requestData.GroupID, userID)
	if err != nil {
		log.Printf("Error adding member: %v", err)
		http.Error(w, "Error processing request", http.StatusInternalServerError)
		return
	}

	// Update group members count
	_, err = tx.Exec("UPDATE groups SET members = members + 1 WHERE group_id = ?", requestData.GroupID)
	if err != nil {
		log.Printf("Error updating members count: %v", err)
		http.Error(w, "Error processing request", http.StatusInternalServerError)
		return
	}

	// Commit transaction
	if err := tx.Commit(); err != nil {
		log.Printf("Error committing transaction: %v", err)
		http.Error(w, "Error processing request", http.StatusInternalServerError)
		return
	}

	// Get group and user information for notifications
	var groupTitle string
	var username string
	var memberCount int
	
	err = db.QueryRow("SELECT title, members FROM groups WHERE group_id = ?", requestData.GroupID).Scan(&groupTitle, &memberCount)
	if err != nil {
		log.Printf("Error getting group title and member count: %v", err)
	}
	
	err = db.QueryRow("SELECT nickname FROM users WHERE user_id = ?", userID).Scan(&username)
	if err != nil {
		log.Printf("Error getting username: %v", err)
	}

	// Send WebSocket notification to the user who requested to join
	joinRequestAcceptedMsg := common.Message{
		Type: "notification",
		Content: map[string]interface{}{
			"type": "joinRequestAccepted",
			"userId": userID,
			"groupId": requestData.GroupID,
			"groupTitle": groupTitle,
			"memberCount": memberCount,
			"message": "Your request to join " + groupTitle + " has been accepted",
		},
	}
	
	// Send to the specific user who requested to join
	clientsMu.Lock()
	for client := range clients {
		if client.UserID == userID {
			err := client.Connection.WriteJSON(joinRequestAcceptedMsg)
			if err != nil {
				log.Printf("Error sending join request accepted notification: %v", err)
			}
			break
		}
	}
	clientsMu.Unlock()
	
	// Send WebSocket notification to all group members about the new member
	memberJoinedMsg := common.Message{
		Type: "groupEvent",
		Content: map[string]interface{}{
			"eventType": "memberJoined",
			"userId": userID,
			"nickname": username,
			"groupId": requestData.GroupID,
			"groupTitle": groupTitle,
			"memberCount": memberCount,
		},
		SenderID: session.UserID,
		CreatedAt: time.Now().Format(time.RFC3339),
	}
	
	// Broadcast to all group members
	events.BroadcastToGroupMembers(db, requestData.GroupID, memberJoinedMsg)

	json.NewEncoder(w).Encode(map[string]interface{}{
		"success": true,
		"message": "Join request accepted",
	})
}

func RejectJoinRequest(w http.ResponseWriter, r *http.Request, db *sql.DB) {
	w.Header().Set("Content-Type", "application/json")

	// Parse request body
	var data struct {
		RequestID int `json:"requestId"`
		GroupID   int `json:"groupId"`
	}
	if err := json.NewDecoder(r.Body).Decode(&data); err != nil {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Invalid request data",
		})
		return
	}

	// Get user session
	session, err := session.GetSession(r, db)
	if err != nil {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Unauthorized",
		})
		return
	}

	// Get request details
	var groupID int
	err = db.QueryRow("SELECT group_id FROM group_join_requests WHERE id = ?", data.RequestID).Scan(&groupID)
	if err != nil {
		log.Printf("Error getting request details: %v", err)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Error getting request details",
		})
		return
	}

	// Check if user is group creator
	var creatorID int
	err = db.QueryRow("SELECT creator_id FROM groups WHERE group_id = ?", groupID).Scan(&creatorID)
	if err != nil {
		log.Printf("Error checking group creator: %v", err)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Error checking group permissions",
		})
		return
	}

	if creatorID != session.UserID {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Unauthorized",
		})
		return
	}

	// Update request status
	_, err = db.Exec("UPDATE group_join_requests SET status = 'rejected' WHERE id = ?", data.RequestID)
	if err != nil {
		log.Printf("Error rejecting request: %v", err)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Error rejecting request",
		})
		return
	}

	json.NewEncoder(w).Encode(map[string]interface{}{
		"success": true,
		"message": "Join request rejected",
	})
}
