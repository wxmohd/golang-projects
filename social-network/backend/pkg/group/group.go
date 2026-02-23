package group

import (
	"database/sql"
	"encoding/json"
	"log"
	"net/http"
	"strings"
	"time"
	"fmt"
	// "forum/backend/pkg/session"
	// "forum/backend/pkg/common"
	// "forum/backend/pkg/events"
	// "github.com/gorilla/websocket"
	"sync"
	"social-network/backend/pkg/session"
	"social-network/backend/pkg/common"
	"social-network/backend/pkg/events"



)

var (
    clients   = make(map[*common.Client]bool)
    clientsMu sync.RWMutex
)

func GetUserIDFromSession(r *http.Request, db *sql.DB) int {
	cookie, err := r.Cookie("session_id")
	if err != nil {
		log.Printf("No session cookie found: %v", err)
		return 0
	}

	var userID int
	err = db.QueryRow("SELECT user_id FROM sessions WHERE session_id = ? AND expires_at > CURRENT_TIMESTAMP", 
		cookie.Value).Scan(&userID)
	if err != nil {
		if err == sql.ErrNoRows {
			log.Printf("No valid session found for token: %s", cookie.Value)
		} else {
			log.Printf("Error querying session: %v", err)
		}
		return 0
	}

	return userID
}

func CreateGroup(w http.ResponseWriter, r *http.Request, db *sql.DB) {
	w.Header().Set("Content-Type", "application/json")
	if r.Method == "OPTIONS" {
		return
	}

	// Get user session
	session, err := session.GetSession(r, db)
	if err != nil {
		log.Printf("Session validation error: %v", err)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Unauthorized",
		})
		return
	}

	// Parse request body
	var group struct {
		Title       string `json:"title"`
		Description string `json:"description"`
	}

	if err := json.NewDecoder(r.Body).Decode(&group); err != nil {
		log.Printf("Error decoding request body: %v", err)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Invalid request format",
		})
		return
	}

	// Validate input
	if strings.TrimSpace(group.Title) == "" {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Title is required",
		})
		return
	}

	// Start transaction
	tx, err := db.Begin()
	if err != nil {
		log.Printf("Error starting transaction: %v", err)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Internal server error",
		})
		return
	}
	defer tx.Rollback()

	// Create group
	result, err := tx.Exec(`
		INSERT INTO groups (title, description, creator_id, members)
		VALUES (?, ?, ?, 1)
	`, group.Title, group.Description, session.UserID)
	if err != nil {
		log.Printf("Error creating group: %v", err)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Error creating group",
		})
		return
	}

	// Get the new group ID
	groupID, err := result.LastInsertId()
	if err != nil {
		log.Printf("Error getting last insert ID: %v", err)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Error creating group",
		})
		return
	}

	// Add creator as a member
	_, err = tx.Exec(`
		INSERT INTO group_memberships (group_id, user_id, status)
		VALUES (?, ?, 'accepted')
	`, groupID, session.UserID)
	if err != nil {
		log.Printf("Error adding creator as member: %v", err)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Error creating group",
		})
		return
	}

	// Commit transaction
	if err := tx.Commit(); err != nil {
		log.Printf("Error committing transaction: %v", err)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Error creating group",
		})
		return
	}

	// Get user's nickname for the group creator
	var creatorNickname string
	err = db.QueryRow("SELECT nickname FROM users WHERE user_id = ?", session.UserID).Scan(&creatorNickname)
	if err != nil {
		log.Printf("Error getting creator nickname: %v", err)
		creatorNickname = "Unknown User"
	}

	// Create group object for response and WebSocket broadcast
	newGroup := map[string]interface{}{
		"id":          groupID,
		"title":       group.Title,
		"description": group.Description,
		"creatorId":   session.UserID,
		"creatorName": creatorNickname,
		"members":     1,
		"isMember":    true,
		"createdAt":   time.Now().Format(time.RFC3339),
	}

	// Broadcast to all connected clients
	clientsMu.Lock()
	for client := range clients {
		// Don't send back to the creator
		if client.UserID != session.UserID {
			// Create a copy of the group data with isMember set to false for other users
			groupCopy := make(map[string]interface{})
			for k, v := range newGroup {
				groupCopy[k] = v
			}
			groupCopy["isMember"] = false
			
			clientMsg := &common.Message{
				Type: "groupEvent",
				Content: map[string]interface{}{
					"eventType": "newGroup",
					"group":     groupCopy,
				},
				SenderID:  session.UserID,
				CreatedAt: time.Now().Format(time.RFC3339),
			}
			
			if err := client.Connection.WriteJSON(clientMsg); err != nil {
				log.Printf("Error sending group creation event: %v", err)
			}
		}
	}
	clientsMu.Unlock()

	json.NewEncoder(w).Encode(map[string]interface{}{
		"success": true,
		"groupId": groupID,
		"group":   newGroup,
	})
}

func InviteToGroup(w http.ResponseWriter, r *http.Request, db *sql.DB) {
	w.Header().Set("Content-Type", "application/json")
	if r.Method == "OPTIONS" {
		return
	}

	var inviteData struct {
		GroupID   int `json:"groupId"`
		InviteeID int `json:"inviteeId"`
	}

	if err := json.NewDecoder(r.Body).Decode(&inviteData); err != nil {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Invalid request data",
		})
		return
	}

	// Get inviter ID from session
	inviterID := GetUserIDFromSession(r, db)
	if inviterID == 0 {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "You must be logged in to invite members",
		})
		return
	}

	// Check if inviter is a member of the group
	var isMember bool
	err := db.QueryRow("SELECT EXISTS(SELECT 1 FROM group_memberships WHERE group_id = ? AND user_id = ? AND status = 'accepted')", 
		inviteData.GroupID, inviterID).Scan(&isMember)
	if err != nil {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Failed to verify membership status",
		})
		return
	}
	if !isMember {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Only group members can invite users",
		})
		return
	}

	// Check if user exists
	var exists bool
	err = db.QueryRow("SELECT EXISTS(SELECT 1 FROM users WHERE user_id = ?)", inviteData.InviteeID).Scan(&exists)
	if err != nil {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Failed to verify user",
		})
		return
	}
	if !exists {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "User not found",
		})
		return
	}

	// Check if user is already a member
	var isMemberInvitee bool
	err = db.QueryRow("SELECT EXISTS(SELECT 1 FROM group_memberships WHERE group_id = ? AND user_id = ? AND status = 'accepted')", 
		inviteData.GroupID, inviteData.InviteeID).Scan(&isMemberInvitee)
	if err != nil {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Failed to check membership status",
		})
		return
	}
	if isMemberInvitee {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "User is already a member of this group",
		})
		return
	}

	// Check if invitation already exists
	var existingInvitation bool
	err = db.QueryRow(`
		SELECT EXISTS(
			SELECT 1 FROM group_invitations 
			WHERE group_id = ? AND invitee_id = ? AND status = 'pending'
		)`, inviteData.GroupID, inviteData.InviteeID).Scan(&existingInvitation)
	if err != nil {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Failed to check existing invitations",
		})
		return
	}
	if existingInvitation {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "An invitation is already pending for this user",
		})
		return
	}

	// Check if there's a rejected invitation and update it to pending
	var rejectedInvitation bool
	err = db.QueryRow(`
		SELECT EXISTS(
			SELECT 1 FROM group_invitations 
			WHERE group_id = ? AND invitee_id = ? AND status = 'rejected'
		)`, inviteData.GroupID, inviteData.InviteeID).Scan(&rejectedInvitation)
	if err != nil {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Failed to check existing invitations",
		})
		return
	}

	// Start a transaction for atomic operations
	tx, err := db.Begin()
	if err != nil {
		log.Printf("Error starting transaction: %v", err)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Internal server error",
		})
		return
	}
	defer tx.Rollback()

	var invitationID int64

	if rejectedInvitation {
		// Update the rejected invitation to pending
		_, err = tx.Exec(`
			UPDATE group_invitations 
			SET status = 'pending', created_at = CURRENT_TIMESTAMP, inviter_id = ?
			WHERE group_id = ? AND invitee_id = ? AND status = 'rejected'
		`, inviterID, inviteData.GroupID, inviteData.InviteeID)
		if err != nil {
			json.NewEncoder(w).Encode(map[string]interface{}{
				"success": false,
				"error":   "Failed to update invitation",
			})
			return
		}

		// Get the invitation ID
		err = tx.QueryRow(`
			SELECT invitation_id FROM group_invitations 
			WHERE group_id = ? AND invitee_id = ? AND status = 'pending'
		`, inviteData.GroupID, inviteData.InviteeID).Scan(&invitationID)
		if err != nil {
			log.Printf("Error getting invitation ID: %v", err)
			json.NewEncoder(w).Encode(map[string]interface{}{
				"success": false,
				"error":   "Internal server error",
			})
			return
		}
	} else {
		// Create a new invitation
		result, err := tx.Exec(`
			INSERT INTO group_invitations (group_id, inviter_id, invitee_id, status, created_at)
			VALUES (?, ?, ?, 'pending', CURRENT_TIMESTAMP)`,
			inviteData.GroupID, inviterID, inviteData.InviteeID)
		if err != nil {
			json.NewEncoder(w).Encode(map[string]interface{}{
				"success": false,
				"error":   "Failed to create invitation",
			})
			return
		}

		// Get the last inserted ID (invitation ID)
		invitationID, err = result.LastInsertId()
		if err != nil {
			log.Printf("Error getting invitation ID: %v", err)
			json.NewEncoder(w).Encode(map[string]interface{}{
				"success": false,
				"error":   "Internal server error",
			})
			return
		}
	}

	// Get group information
	var groupTitle string
	err = tx.QueryRow(`SELECT title FROM groups WHERE group_id = ?`, inviteData.GroupID).Scan(&groupTitle)
	if err != nil {
		log.Printf("Error fetching group info: %v", err)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Internal server error",
		})
		return
	}

	// Get inviter's nickname
	var inviterNickname string
	err = tx.QueryRow(`SELECT nickname FROM users WHERE user_id = ?`, inviterID).Scan(&inviterNickname)
	if err != nil {
		log.Printf("Error fetching inviter nickname: %v", err)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Internal server error",
		})
		return
	}

	// Create notification for the invited user
	notificationMessage := fmt.Sprintf("%s has invited you to join the group '%s' (invitationId:%d,groupId:%d)", 
		inviterNickname, groupTitle, invitationID, inviteData.GroupID)
	_, err = tx.Exec(`
		INSERT INTO notifications (user_id, sender_id, type, message, created_at)
		VALUES (?, ?, 'group_invitation', ?, CURRENT_TIMESTAMP)
	`, inviteData.InviteeID, inviterID, notificationMessage)
	if err != nil {
		log.Printf("Error creating notification: %v", err)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Failed to create notification",
		})
		return
	}

	// Commit the transaction
	if err = tx.Commit(); err != nil {
		log.Printf("Error committing transaction: %v", err)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Internal server error",
		})
		return
	}

	// Send WebSocket notification to the invited user
	broadcastMsg := &common.Message{
		Type: "notification",
		Content: map[string]interface{}{
			"type":        "groupInvitation",
			"groupId":     inviteData.GroupID,
			"groupTitle":  groupTitle,
			"inviterId":   inviterID,
			"inviterName": inviterNickname,
			"message":     fmt.Sprintf("%s invited you to join group '%s'", inviterNickname, groupTitle),
		},
		SenderID:   inviterID,
		ReceiverID: inviteData.InviteeID,
		CreatedAt:  time.Now().Format(time.RFC3339),
	}

	// Send to the specific user if they're online
	clientsMu.Lock()
	for client := range clients {
		if client.UserID == inviteData.InviteeID {
			if err := client.Connection.WriteJSON(broadcastMsg); err != nil {
				log.Printf("Error sending invitation notification via WebSocket: %v", err)
			}
			break
		}
	}
	clientsMu.Unlock()

	json.NewEncoder(w).Encode(map[string]interface{}{
		"success": true,
		"message": "Invitation sent successfully",
	})
}

func GetUserInvitations(w http.ResponseWriter, r *http.Request, db *sql.DB) {
	w.Header().Set("Content-Type", "application/json")
	if r.Method == "OPTIONS" {
		return
	}

	log.Printf("GetUserInvitations: Starting to fetch invitations")

	// Get user ID from session
	session, err := session.GetSession(r, db)
	if err != nil {
		log.Printf("GetUserInvitations: Session error: %v", err)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Unauthorized",
		})
		return
	}

	userID := session.UserID
	log.Printf("GetUserInvitations: Fetching invitations for user %d", userID)

	rows, err := db.Query(`
		SELECT 
			gi.invitation_id,
			gi.group_id,
			g.title as group_title,
			gi.inviter_id,
			u.nickname as inviter_nickname,
			gi.created_at
		FROM group_invitations gi
		JOIN groups g ON gi.group_id = g.group_id
		JOIN users u ON gi.inviter_id = u.user_id
		WHERE gi.invitee_id = ? AND gi.status = 'pending'
		ORDER BY gi.created_at DESC`,
		userID)
	if err != nil {
		log.Printf("GetUserInvitations: Error querying invitations: %v", err)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Failed to fetch invitations",
		})
		return
	}
	defer rows.Close()

	var invitations []map[string]interface{}
	for rows.Next() {
		var inv struct {
			ID              int
			GroupID         int
			GroupTitle      string
			InviterID       int
			InviterNickname string
			CreatedAt       time.Time
		}
		if err := rows.Scan(&inv.ID, &inv.GroupID, &inv.GroupTitle, &inv.InviterID, 
			&inv.InviterNickname, &inv.CreatedAt); err != nil {
			log.Printf("GetUserInvitations: Error scanning row: %v", err)
			continue
		}

		invitation := map[string]interface{}{
			"id":              inv.ID,
			"groupId":         inv.GroupID,
			"groupTitle":      inv.GroupTitle,
			"inviterId":       inv.InviterID,
			"inviterNickname": inv.InviterNickname,
			"createdAt":       inv.CreatedAt.Format(time.RFC3339),
		}
		log.Printf("GetUserInvitations: Adding invitation: %+v", invitation)
		invitations = append(invitations, invitation)
	}

	if err = rows.Err(); err != nil {
		log.Printf("GetUserInvitations: Error after scanning rows: %v", err)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Error processing invitations",
		})
		return
	}

	log.Printf("GetUserInvitations: Successfully found %d invitations", len(invitations))
	json.NewEncoder(w).Encode(map[string]interface{}{
		"success":     true,
		"invitations": invitations,
	})
}

func RespondToInvitation(w http.ResponseWriter, r *http.Request, db *sql.DB) {
	w.Header().Set("Content-Type", "application/json")
	if r.Method == "OPTIONS" {
		return
	}

	// Get user ID from session
	userID := GetUserIDFromSession(r, db)
	if userID == 0 {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Unauthorized",
		})
		return
	}

	var req struct {
		InvitationID int    `json:"invitationId"`
		Response     string `json:"response"` // "accept" or "reject"
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Invalid request format",
		})
		return
	}

	// Start transaction
	tx, err := db.Begin()
	if err != nil {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Internal server error",
		})
		return
	}
	defer tx.Rollback()

	// Verify invitation belongs to user and get group info
	var invitationData struct {
		GroupID    int
		GroupTitle string
		InviterID  int
	}
	err = tx.QueryRow(`
		SELECT gi.group_id, g.title, gi.inviter_id 
		FROM group_invitations gi
		JOIN groups g ON gi.group_id = g.group_id
		WHERE gi.invitation_id = ? AND gi.invitee_id = ? AND gi.status = 'pending'`,
		req.InvitationID, userID).Scan(&invitationData.GroupID, &invitationData.GroupTitle, &invitationData.InviterID)
	if err != nil {
		if err == sql.ErrNoRows {
			json.NewEncoder(w).Encode(map[string]interface{}{
				"success": false,
				"error":   "Invalid invitation",
			})
		} else {
			json.NewEncoder(w).Encode(map[string]interface{}{
				"success": false,
				"error":   "Failed to verify invitation",
			})
		}
		return
	}

	// Get user nickname for notifications
	var userNickname string
	err = tx.QueryRow("SELECT nickname FROM users WHERE user_id = ?", userID).Scan(&userNickname)
	if err != nil {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Failed to get user information",
		})
		return
	}

	if req.Response == "accept" {
		// Add user to group
		_, err = tx.Exec(`
			INSERT INTO group_memberships (group_id, user_id, status, joined_at)
			VALUES (?, ?, 'accepted', CURRENT_TIMESTAMP)`,
			invitationData.GroupID, userID)
		if err != nil {
			json.NewEncoder(w).Encode(map[string]interface{}{
				"success": false,
				"error":   "Failed to add user to group",
			})
			return
		}

		// Update group members count
		_, err = tx.Exec(`
			UPDATE groups 
			SET members = members + 1 
			WHERE group_id = ?`,
			invitationData.GroupID)
		if err != nil {
			json.NewEncoder(w).Encode(map[string]interface{}{
				"success": false,
				"error":   "Failed to update group members count",
			})
			return
		}
	}

	// Update invitation status
	status := "accepted"
	if req.Response == "reject" {
		status = "rejected"
	}
	
	_, err = tx.Exec(`
		UPDATE group_invitations 
		SET status = ?, responded_at = CURRENT_TIMESTAMP
		WHERE invitation_id = ?`,
		status, req.InvitationID)
	if err != nil {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Failed to update invitation status",
		})
		return
	}

	// Get the updated member count
	var memberCount int
	err = tx.QueryRow("SELECT members FROM groups WHERE group_id = ?", invitationData.GroupID).Scan(&memberCount)
	if err != nil {
		log.Printf("Failed to get updated member count: %v", err)
		// Continue anyway, this is not critical
	}

	if err = tx.Commit(); err != nil {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Failed to commit changes",
		})
		return
	}

	// Send WebSocket notification to the inviter
	if req.Response == "accept" {
		// Notification to the inviter that their invitation was accepted
		inviterMsg := common.Message{
			Type: "notification",
			Content: map[string]interface{}{
				"type":         "invitationAccepted",
				"groupId":      invitationData.GroupID,
				"groupTitle":   invitationData.GroupTitle,
				"userId":       userID,
				"userNickname": userNickname,
				"memberCount":  memberCount,
				"message":      fmt.Sprintf("%s accepted your invitation to join %s", userNickname, invitationData.GroupTitle),
			},
		}

		// Send to the inviter
		clientsMu.Lock()
		for client := range clients {
			if client.UserID == invitationData.InviterID {
				if err := client.Connection.WriteJSON(inviterMsg); err != nil {
					log.Printf("Error sending invitation accepted notification: %v", err)
				}
				break
			}
		}
		clientsMu.Unlock()

		// Notification to the user who accepted the invitation
		userMsg := common.Message{
			Type: "notification",
			Content: map[string]interface{}{
				"type":         "joinedGroup",
				"groupId":      invitationData.GroupID,
				"groupTitle":   invitationData.GroupTitle,
				"userId":       userID,
				"userNickname": userNickname,
				"memberCount":  memberCount,
				"message":      fmt.Sprintf("You have joined the group %s", invitationData.GroupTitle),
			},
		}

		// Send to the user who accepted
		clientsMu.Lock()
		for client := range clients {
			if client.UserID == userID {
				if err := client.Connection.WriteJSON(userMsg); err != nil {
					log.Printf("Error sending joined group notification: %v", err)
				}
				break
			}
		}
		clientsMu.Unlock()

		// Broadcast to all group members that a new member has joined
		events.BroadcastToGroupMembers(db, invitationData.GroupID, common.Message{
			Type: "notification",
			Content: map[string]interface{}{
				"type":         "memberJoined",
				"groupId":      invitationData.GroupID,
				"groupTitle":   invitationData.GroupTitle,
				"userId":       userID,
				"userNickname": userNickname,
				"memberCount":  memberCount,
				"message":      fmt.Sprintf("%s has joined the group %s", userNickname, invitationData.GroupTitle),
			},
		})
	} else if req.Response == "reject" {
		// Notification to the inviter that their invitation was rejected
		inviterMsg := common.Message{
			Type: "notification",
			Content: map[string]interface{}{
				"type":         "invitationRejected",
				"groupId":      invitationData.GroupID,
				"groupTitle":   invitationData.GroupTitle,
				"userId":       userID,
				"userNickname": userNickname,
				"message":      fmt.Sprintf("%s rejected your invitation to join %s", userNickname, invitationData.GroupTitle),
			},
		}

		// Send to the inviter
		clientsMu.Lock()
		for client := range clients {
			if client.UserID == invitationData.InviterID {
				if err := client.Connection.WriteJSON(inviterMsg); err != nil {
					log.Printf("Error sending invitation rejected notification: %v", err)
				}
				break
			}
		}
		clientsMu.Unlock()
	}

	json.NewEncoder(w).Encode(map[string]interface{}{
		"success": true,
		"message": fmt.Sprintf("Successfully %s invitation", status),
		"groupId": invitationData.GroupID,
		"groupTitle": invitationData.GroupTitle,
		"memberCount": memberCount,
	})
}

func RequestToJoinGroup(w http.ResponseWriter, r *http.Request, db *sql.DB) {
	w.Header().Set("Content-Type", "application/json")

	var requestData struct {
		GroupID int `json:"groupId"`
	}

	if err := json.NewDecoder(r.Body).Decode(&requestData); err != nil {
		log.Printf("Error decoding join request data: %v", err)
		http.Error(w, "Invalid request format", http.StatusBadRequest)
		return
	}

	// Retrieve user ID from session
	session, err := session.GetSession(r, db)
	if err != nil {
		log.Printf("Session validation error: %v", err)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Unauthorized",
		})
		return
	}

	// Check if user is already a member
	var isMember bool
	err = db.QueryRow(`
		SELECT EXISTS(
			SELECT 1 FROM group_memberships 
			WHERE group_id = ? AND user_id = ? AND status = 'accepted'
		)
	`, requestData.GroupID, session.UserID).Scan(&isMember)
	if err != nil {
		log.Printf("Error checking membership: %v", err)
		http.Error(w, "Error checking membership", http.StatusInternalServerError)
		return
	}

	if isMember {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Already a member of this group",
		})
		return
	}

	// Check if there's already a pending request
	var hasPendingRequest bool
	err = db.QueryRow(`
		SELECT EXISTS(
			SELECT 1 FROM group_join_requests 
			WHERE group_id = ? AND user_id = ? AND status = 'pending'
		)
	`, requestData.GroupID, session.UserID).Scan(&hasPendingRequest)
	if err != nil {
		log.Printf("Error checking pending requests: %v", err)
		http.Error(w, "Error checking pending requests", http.StatusInternalServerError)
		return
	}

	if hasPendingRequest {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Already have a pending request for this group",
		})
		return
	}

	// Start a transaction for atomic operations
	tx, err := db.Begin()
	if err != nil {
		log.Printf("Error starting transaction: %v", err)
		http.Error(w, "Error processing request", http.StatusInternalServerError)
		return
	}
	defer tx.Rollback()

	// Check if there's a rejected request that can be updated
	var hasRejectedRequest bool
	var rejectedRequestID int64
	err = tx.QueryRow(`
		SELECT EXISTS(
			SELECT 1 FROM group_join_requests 
			WHERE group_id = ? AND user_id = ? AND status = 'rejected'
		)
	`, requestData.GroupID, session.UserID).Scan(&hasRejectedRequest)
	if err != nil {
		log.Printf("Error checking rejected requests: %v", err)
		http.Error(w, "Error checking rejected requests", http.StatusInternalServerError)
		return
	}

	var requestID int64
	if hasRejectedRequest {
		// Get the rejected request ID
		err = tx.QueryRow(`
			SELECT id FROM group_join_requests 
			WHERE group_id = ? AND user_id = ? AND status = 'rejected'
			ORDER BY created_at DESC LIMIT 1
		`, requestData.GroupID, session.UserID).Scan(&rejectedRequestID)
		if err != nil {
			log.Printf("Error getting rejected request ID: %v", err)
			http.Error(w, "Error processing request", http.StatusInternalServerError)
			return
		}

		// Update the rejected request to pending
		_, err = tx.Exec(`
			UPDATE group_join_requests 
			SET status = 'pending', created_at = CURRENT_TIMESTAMP
			WHERE id = ?
		`, rejectedRequestID)
		if err != nil {
			log.Printf("Error updating rejected request: %v", err)
			http.Error(w, "Error updating request", http.StatusInternalServerError)
			return
		}
		requestID = rejectedRequestID
	} else {
		// Insert new join request
		result, err := tx.Exec(`
			INSERT INTO group_join_requests (group_id, user_id, status, created_at)
			VALUES (?, ?, 'pending', CURRENT_TIMESTAMP)
		`, requestData.GroupID, session.UserID)
		if err != nil {
			log.Printf("Error creating join request: %v", err)
			http.Error(w, "Error creating join request", http.StatusInternalServerError)
			return
		}
		
		// Get the last inserted ID (request ID)
		requestID, err = result.LastInsertId()
		if err != nil {
			log.Printf("Error getting request ID: %v", err)
			http.Error(w, "Error processing request", http.StatusInternalServerError)
			return
		}
	}

	// Get group information and creator ID
	var groupTitle string
	var creatorID int
	err = tx.QueryRow(`
		SELECT title, creator_id FROM groups WHERE group_id = ?
	`, requestData.GroupID).Scan(&groupTitle, &creatorID)
	if err != nil {
		log.Printf("Error fetching group info: %v", err)
		http.Error(w, "Error processing request", http.StatusInternalServerError)
		return
	}

	// Get user's nickname for the notification message
	var userNickname string
	err = tx.QueryRow(`
		SELECT nickname FROM users WHERE user_id = ?
	`, session.UserID).Scan(&userNickname)
	if err != nil {
		log.Printf("Error fetching user nickname: %v", err)
		http.Error(w, "Error processing request", http.StatusInternalServerError)
		return
	}

	// Create notification for group creator with request ID and group ID embedded
	notificationMessage := fmt.Sprintf("%s has requested to join your group '%s' (requestId:%d,groupId:%d)", 
		userNickname, groupTitle, requestID, requestData.GroupID)
	_, err = tx.Exec(`
		INSERT INTO notifications (user_id, sender_id, type, message, created_at)
		VALUES (?, ?, 'group_join_request', ?, CURRENT_TIMESTAMP)
	`, creatorID, session.UserID, notificationMessage)
	if err != nil {
		log.Printf("Error creating notification: %v", err)
		http.Error(w, "Error processing request", http.StatusInternalServerError)
		return
	}

	// Commit the transaction
	if err = tx.Commit(); err != nil {
		log.Printf("Error committing transaction: %v", err)
		http.Error(w, "Error processing request", http.StatusInternalServerError)
		return
	}

	// Send WebSocket notification to the group creator
	broadcastMsg := &common.Message{
		Type: "notification",
		Content: map[string]interface{}{
			"type":          "groupJoinRequest",
			"groupId":       requestData.GroupID,
			"groupTitle":    groupTitle,
			"requesterId":   session.UserID,
			"requesterName": userNickname,
			"message":       fmt.Sprintf("%s requested to join your group '%s'", userNickname, groupTitle),
		},
		SenderID:   session.UserID,
		ReceiverID: creatorID,
		CreatedAt:  time.Now().Format(time.RFC3339),
	}

	// Send to the group creator if they're online
	clientsMu.Lock()
	for client := range clients {
		if client.UserID == creatorID {
			if err := client.Connection.WriteJSON(broadcastMsg); err != nil {
				log.Printf("Error sending join request notification via WebSocket: %v", err)
			}
			break
		}
	}
	clientsMu.Unlock()

	json.NewEncoder(w).Encode(map[string]interface{}{
		"success": true,
		"message": "Join request sent successfully",
	})
}

func RejectGroupInvite(w http.ResponseWriter, r *http.Request, db *sql.DB) {
	w.Header().Set("Content-Type", "application/json")

	var requestData struct {
		GroupID int `json:"groupId"`
		UserID  int `json:"userId"` // The ID of the user rejecting the invitation
	}

	if err := json.NewDecoder(r.Body).Decode(&requestData); err != nil {
		log.Printf("Error decoding reject invitation data: %v", err)
		http.Error(w, "Invalid request format", http.StatusBadRequest)
		return
	}

	log.Printf("User %d rejecting invitation to group %d", requestData.UserID, requestData.GroupID)

	// Check if the invitation exists and is pending
	var exists bool
	err := db.QueryRow("SELECT EXISTS(SELECT 1 FROM group_invitations WHERE group_id = ? AND invitee_id = ? AND status = 'pending')",
		requestData.GroupID, requestData.UserID).Scan(&exists)
	if err != nil || !exists {
		log.Printf("No pending invitation found for user %d in group %d", requestData.UserID, requestData.GroupID)
		http.Error(w, "No pending invitation found", http.StatusNotFound)
		return
	}

	// Update the invitation status to 'rejected'
	_, err = db.Exec("UPDATE group_invitations SET status = 'rejected' WHERE group_id = ? AND invitee_id = ? AND status = 'pending'",
		requestData.GroupID, requestData.UserID)
	if err != nil {
		log.Printf("Error rejecting invitation: %v", err)
		http.Error(w, "Failed to reject invitation", http.StatusInternalServerError)
		return
	}

	log.Printf("Invitation to group %d rejected by user %d", requestData.GroupID, requestData.UserID)
	json.NewEncoder(w).Encode(map[string]interface{}{
		"success": true,
		"message": "Invitation rejected",
	})
}

func GetGroups(w http.ResponseWriter, r *http.Request, db *sql.DB) {
	// Set CORS headers
	w.Header().Set("Access-Control-Allow-Origin", "http://localhost:3000")
	w.Header().Set("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS")
	w.Header().Set("Access-Control-Allow-Headers", "Content-Type, Authorization")
	w.Header().Set("Access-Control-Allow-Credentials", "true")
	w.Header().Set("Content-Type", "application/json")

	// Handle preflight OPTIONS request
	if r.Method == http.MethodOptions {
		w.WriteHeader(http.StatusOK)
		return
	}

	log.Printf("GetGroups called with method: %s", r.Method)
	log.Printf("Request headers: %+v", r.Header)
	log.Printf("Request cookies: %+v", r.Cookies())

	if r.Method != http.MethodGet {
		log.Printf("Method not allowed: %s", r.Method)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Method not allowed",
		})
		return
	}

	// First check if the database connection is working
	err := db.Ping()
	if err != nil {
		log.Printf("Database connection error: %v", err)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Database connection error",
			"details": err.Error(),
		})
		return
	}

	session, err := session.GetSession(r, db)
	if err != nil {
		log.Printf("Session error: %v", err)
		log.Printf("Cookies received: %v", r.Cookies())
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Unauthorized",
			"details": err.Error(),
		})
		return
	}

	log.Printf("Session found for user ID: %d", session.UserID)

	// First check if there are any groups at all
	var groupCount int
	err = db.QueryRow("SELECT COUNT(*) FROM groups").Scan(&groupCount)
	if err != nil {
		log.Printf("Error counting groups: %v", err)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Error counting groups",
			"details": err.Error(),
		})
		return
	}
	log.Printf("Total number of groups in database: %d", groupCount)

	rows, err := db.Query(`
		SELECT 
			group_id,
			title,
			description,
			creator_id,
			created_at,
			avatar
		FROM groups
		ORDER BY created_at DESC
	`)
	if err != nil {
		log.Printf("Database error in GetGroups: %v", err)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Error fetching groups",
			"details": err.Error(),
		})
		return
	}
	defer rows.Close()

	var groups []map[string]interface{}
	for rows.Next() {
		var id int
		var title, description string
		var creatorID int
		var createdAt time.Time
		var avatar sql.NullString

		if err := rows.Scan(&id, &title, &description, &creatorID, &createdAt, &avatar); err != nil {
			log.Printf("Scan error: %v", err)
			continue
		}

		// Get member count
		memberCount := 0
		err = db.QueryRow("SELECT COUNT(*) FROM group_memberships WHERE group_id = ? AND status = 'accepted'", id).Scan(&memberCount)
		if err != nil {
			log.Printf("Error counting members: %v", err)
		}

		// Check if current user is a member
		var isMember bool
		err = db.QueryRow(`
			SELECT EXISTS(
				SELECT 1 FROM group_memberships 
				WHERE group_id = ? AND user_id = ? AND status = 'accepted'
			)
		`, id, session.UserID).Scan(&isMember)
		if err != nil {
			log.Printf("Error checking membership: %v", err)
			isMember = false
		}

		group := map[string]interface{}{
			"id":          id,
			"title":       title,
			"description": description,
			"creatorId":   creatorID,
			"members":     memberCount,
			"isMember":    isMember,
			"createdAt":   createdAt.Format(time.RFC3339),
			"avatar":      avatar.String,
		}
		
		log.Printf("Adding group: %+v", group)
		groups = append(groups, group)
	}

	log.Printf("Session UserID: %d", session.UserID)
	log.Printf("Total groups found: %d", len(groups))
	log.Printf("Groups to be sent: %+v", groups)

	json.NewEncoder(w).Encode(map[string]interface{}{
		"success": true,
		"groups":  groups,
	})
}

func GetGroupDetails(w http.ResponseWriter, r *http.Request, db *sql.DB) {
	w.Header().Set("Content-Type", "application/json")

	// Extract group ID from URL
	path := strings.TrimPrefix(r.URL.Path, "/api/groups/")
	parts := strings.Split(path, "/")
	if len(parts) < 1 || parts[0] == "" {
		http.Error(w, "Invalid URL", http.StatusBadRequest)
		return
	}
	groupID := parts[0]

	// Get user session
	session, err := session.GetSession(r, db)
	if err != nil {
		log.Printf("Session error in GetGroupDetails: %v", err)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Unauthorized",
		})
		return
	}

	// Get group details
	var group struct {
		ID          int       `json:"id"`
		Title       string    `json:"title"`
		Description string    `json:"description"`
		Avatar      string    `json:"avatar"`
		CreatorID   int       `json:"creatorId"`
		CreatedAt   time.Time `json:"createdAt"`
	}

	err = db.QueryRow(`
		SELECT id, title, description, avatar, creator_id, created_at
		FROM groups
		WHERE id = ?`, groupID).Scan(
		&group.ID, &group.Title, &group.Description,
		&group.Avatar, &group.CreatorID, &group.CreatedAt,
	)

	if err != nil {
		if err == sql.ErrNoRows {
			json.NewEncoder(w).Encode(map[string]interface{}{
				"success": false,
				"error":   "Group not found",
			})
		} else {
			log.Printf("Database error in GetGroupDetails: %v", err)
			json.NewEncoder(w).Encode(map[string]interface{}{
				"success": false,
				"error":   "Failed to fetch group details",
			})
		}
		return
	}

	// Get member count
	memberCount := 0
	err = db.QueryRow("SELECT COUNT(*) FROM group_memberships WHERE group_id = ? AND status = 'accepted'", groupID).Scan(&memberCount)
	if err != nil {
		log.Printf("Error counting members: %v", err)
	}

	// Check if current user is a member
	var isMember bool
	err = db.QueryRow(`
		SELECT EXISTS(
			SELECT 1 FROM group_memberships 
			WHERE group_id = ? AND user_id = ? AND status = 'accepted'
		)
	`, groupID, session.UserID).Scan(&isMember)
	if err != nil {
		log.Printf("Error checking membership: %v", err)
		isMember = false
	}

	// Create response with the same structure as GetGroups
	groupResponse := map[string]interface{}{
		"id":          group.ID,
		"title":       group.Title,
		"description": group.Description,
		"creatorId":   group.CreatorID,
		"members":     memberCount,
		"isMember":    isMember,
		"createdAt":   group.CreatedAt.Format(time.RFC3339),
	}
	
	if group.Avatar != "" {
		groupResponse["avatar"] = group.Avatar
	}

	json.NewEncoder(w).Encode(map[string]interface{}{
		"success": true,
		"group":   groupResponse,
	})
}

func GetGroupMembers(w http.ResponseWriter, r *http.Request, db *sql.DB) {
	w.Header().Set("Content-Type", "application/json")

	// Extract group ID from URL path
	path := strings.TrimPrefix(r.URL.Path, "/api/groups/")
	parts := strings.Split(path, "/")
	if len(parts) < 2 {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Invalid group ID",
		})
		return
	}

	groupID := parts[0]
	if groupID == "" {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Group ID is required",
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

	// Check if user is a member of the group
	var isMember bool
	err = db.QueryRow(`
		SELECT EXISTS(
			SELECT 1 FROM group_memberships 
			WHERE group_id = ? AND user_id = ? AND status = 'accepted'
		)
	`, groupID, session.UserID).Scan(&isMember)
	if err != nil {
		log.Printf("Error checking membership: %v", err)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Error checking group membership",
		})
		return
	}

	if !isMember {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Not a member of this group",
		})
		return
	}

	// Get group members
	rows, err := db.Query(`
		SELECT 
			u.user_id,
			u.nickname,
			u.avatar,
			CASE 
				WHEN g.creator_id = u.user_id THEN 'creator'
				ELSE 'member'
			END as role
		FROM group_memberships gm
		JOIN users u ON gm.user_id = u.user_id
		JOIN groups g ON gm.group_id = g.group_id
		WHERE gm.group_id = ? AND gm.status = 'accepted'
		ORDER BY role DESC, u.nickname
	`, groupID)
	if err != nil {
		log.Printf("Error fetching group members: %v", err)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Error fetching group members",
		})
		return
	}
	defer rows.Close()

	var members []map[string]interface{}
	for rows.Next() {
		var member struct {
			ID       int
			Nickname string
			Avatar   sql.NullString
			Role     string
		}
		if err := rows.Scan(&member.ID, &member.Nickname, &member.Avatar, &member.Role); err != nil {
			log.Printf("Error scanning member row: %v", err)
			continue
		}

		memberMap := map[string]interface{}{
			"id":       member.ID,
			"nickname": member.Nickname,
			"role":     member.Role,
		}
		if member.Avatar.Valid {
			memberMap["avatar"] = member.Avatar.String
		}
		members = append(members, memberMap)
	}

	if err := rows.Err(); err != nil {
		log.Printf("Error iterating member rows: %v", err)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Error processing members",
		})
		return
	}

	json.NewEncoder(w).Encode(map[string]interface{}{
		"success": true,
		"members": members,
	})
}

func RemoveGroupMember(w http.ResponseWriter, r *http.Request, db *sql.DB) {
	if r.Method != http.MethodDelete {
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}

	session, err := session.GetSession(r, db)
	if err != nil {
		http.Error(w, "Unauthorized", http.StatusUnauthorized)
		return
	}

	parts := strings.Split(r.URL.Path, "/")
	if len(parts) != 6 {
		http.Error(w, "Invalid URL", http.StatusBadRequest)
		return
	}
	
	groupID := parts[3]
	memberID := parts[5]

	// Verify creator
	var creatorID int
	err = db.QueryRow("SELECT creator_id FROM groups WHERE group_id = ?", groupID).Scan(&creatorID)
	if err != nil || session.UserID != creatorID {
		http.Error(w, "Not authorized", http.StatusForbidden)
		return
	}

	// Remove member
	_, err = db.Exec("DELETE FROM group_memberships WHERE group_id = ? AND user_id = ?", groupID, memberID)
	if err != nil {
		http.Error(w, "Failed to remove member", http.StatusInternalServerError)
		return
	}

	json.NewEncoder(w).Encode(map[string]interface{}{
		"success": true,
		"message": "Member removed successfully",
	})
}

// LeaveGroup allows a user to leave a group they are a member of
func LeaveGroup(w http.ResponseWriter, r *http.Request, db *sql.DB) {
	w.Header().Set("Content-Type", "application/json")
	if r.Method == "OPTIONS" {
		return
	}

	if r.Method != http.MethodPost {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Method not allowed",
		})
		return
	}

	// Get user session
	session, err := session.GetSession(r, db)
	if err != nil {
		log.Printf("Session validation error: %v", err)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Unauthorized",
		})
		return
	}

	// Parse request body
	var request struct {
		GroupID int `json:"groupId"`
	}

	if err := json.NewDecoder(r.Body).Decode(&request); err != nil {
		log.Printf("Error decoding request body: %v", err)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Invalid request format",
		})
		return
	}

	// Check if user is a member of the group
	var count int
	err = db.QueryRow("SELECT COUNT(*) FROM group_memberships WHERE group_id = ? AND user_id = ?", 
		request.GroupID, session.UserID).Scan(&count)
	if err != nil {
		log.Printf("Database error checking membership: %v", err)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Internal server error",
		})
		return
	}

	if count == 0 {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "You are not a member of this group",
		})
		return
	}

	// Check if user is the creator of the group
	var creatorID int
	var groupTitle string
	err = db.QueryRow("SELECT creator_id, title FROM groups WHERE group_id = ?", request.GroupID).Scan(&creatorID, &groupTitle)
	if err != nil {
		log.Printf("Database error checking creator: %v", err)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Internal server error",
		})
		return
	}

	if creatorID == session.UserID {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Group creator cannot leave the group. Transfer ownership first or delete the group.",
		})
		return
	}

	// Get user's nickname for the WebSocket notification
	var userNickname string
	err = db.QueryRow("SELECT nickname FROM users WHERE user_id = ?", session.UserID).Scan(&userNickname)
	if err != nil {
		log.Printf("Error getting user nickname: %v", err)
		userNickname = "Unknown User"
	}

	// Start transaction
	tx, err := db.Begin()
	if err != nil {
		log.Printf("Error starting transaction: %v", err)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Internal server error",
		})
		return
	}
	defer tx.Rollback()

	// Remove user from group
	_, err = tx.Exec("DELETE FROM group_memberships WHERE group_id = ? AND user_id = ?", 
		request.GroupID, session.UserID)
	if err != nil {
		log.Printf("Error removing user from group: %v", err)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Failed to leave group",
		})
		return
	}

	// Also delete any invitation records to allow the user to be invited again in the future
	_, err = tx.Exec("DELETE FROM group_invitations WHERE group_id = ? AND invitee_id = ?", 
		request.GroupID, session.UserID)
	if err != nil {
		log.Printf("Error removing invitations: %v", err)
		// Don't return error here, continue with the process
	}

	// Also delete any join requests to allow the user to request to join again in the future
	_, err = tx.Exec("DELETE FROM group_join_requests WHERE group_id = ? AND user_id = ?", 
		request.GroupID, session.UserID)
	if err != nil {
		log.Printf("Error removing join requests: %v", err)
		// Don't return error here, continue with the process
	}

	// Update member count
	_, err = tx.Exec("UPDATE groups SET members = members - 1 WHERE group_id = ?", request.GroupID)
	if err != nil {
		log.Printf("Error updating member count: %v", err)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Failed to update group",
		})
		return
	}

	// Commit transaction
	if err := tx.Commit(); err != nil {
		log.Printf("Error committing transaction: %v", err)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Internal server error",
		})
		return
	}

	// Get the updated member count
	var memberCount int
	err = db.QueryRow("SELECT members FROM groups WHERE group_id = ?", request.GroupID).Scan(&memberCount)
	if err != nil {
		log.Printf("Error getting updated member count: %v", err)
		// Continue even if we can't get the count
	}

	// Send WebSocket notification to all group members and the user who left
	clientsMu.Lock()
	log.Printf("LeaveGroup: Sending WebSocket notifications for user %d leaving group %d", session.UserID, request.GroupID)
	
	for client := range clients {
		// Create a message for the WebSocket notification
		clientMsg := &common.Message{
			Type: "groupEvent",
			Content: map[string]interface{}{
				"eventType":    "memberLeft",
				"groupId":      request.GroupID,
				"groupTitle":   groupTitle,
				"userId":       session.UserID,
				"userNickname": userNickname,
				"message":      fmt.Sprintf("%s has left the group %s", userNickname, groupTitle),
				"memberCount":  memberCount,
			},
			SenderID:  session.UserID,
			CreatedAt: time.Now().Format(time.RFC3339),
		}
		
		// Send to all members still in the group
		if client.Groups[request.GroupID] {
			log.Printf("LeaveGroup: Sending notification to group member with ID %d", client.UserID)
			if err := client.Connection.WriteJSON(clientMsg); err != nil {
				log.Printf("Error sending member left event to group member: %v", err)
			}
		}
		
		// Also send to the user who left the group
		if client.UserID == session.UserID {
			log.Printf("LeaveGroup: Sending notification to leaving user with ID %d", client.UserID)
			if err := client.Connection.WriteJSON(clientMsg); err != nil {
				log.Printf("Error sending member left event to leaving user: %v", err)
			}
			
			// Remove the user from the group's subscription list
			log.Printf("LeaveGroup: Removing group %d from user %d's subscriptions", request.GroupID, session.UserID)
			delete(client.Groups, request.GroupID)
		}
	}
	clientsMu.Unlock()

	json.NewEncoder(w).Encode(map[string]interface{}{
		"success": true,
		"message": "Successfully left the group",
	})
}

// DeleteGroup allows a group creator to delete their group
func DeleteGroup(w http.ResponseWriter, r *http.Request, db *sql.DB) {
	w.Header().Set("Content-Type", "application/json")
	log.Printf("DeleteGroup endpoint called with method: %s", r.Method)
	
	if r.Method == "OPTIONS" {
		return
	}

	// Check if the method is POST
	if r.Method != "POST" {
		log.Printf("Invalid method for DeleteGroup: %s", r.Method)
		w.WriteHeader(http.StatusMethodNotAllowed)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Method not allowed",
		})
		return
	}

	// Get user session
	session, err := session.GetSession(r, db)
	if err != nil {
		log.Printf("Session validation error: %v", err)
		w.WriteHeader(http.StatusUnauthorized)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "You must be logged in to delete a group",
		})
		return
	}
	log.Printf("User ID from session: %d", session.UserID)

	// Parse request body
	var request struct {
		GroupID int `json:"groupId"`
	}

	if err := json.NewDecoder(r.Body).Decode(&request); err != nil {
		log.Printf("Error decoding request body: %v", err)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Invalid request format",
		})
		return
	}
	log.Printf("Request to delete group ID: %d", request.GroupID)

	// Verify the user is the creator of the group
	var creatorID int
	var groupTitle string
	err = db.QueryRow("SELECT creator_id, title FROM groups WHERE group_id = ?", request.GroupID).Scan(&creatorID, &groupTitle)
	if err != nil {
		if err == sql.ErrNoRows {
			json.NewEncoder(w).Encode(map[string]interface{}{
				"success": false,
				"error":   "Group not found",
			})
		} else {
			log.Printf("Error querying group: %v", err)
			json.NewEncoder(w).Encode(map[string]interface{}{
				"success": false,
				"error":   "Internal server error",
			})
		}
		return
	}

	// Check if the user is the creator
	if session.UserID != creatorID {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Only the group creator can delete the group",
		})
		return
	}

	// Get all members of the group for WebSocket notification
	rows, err := db.Query(`
		SELECT u.user_id
		FROM group_memberships gm
		JOIN users u ON gm.user_id = u.user_id
		WHERE gm.group_id = ?
	`, request.GroupID)
	if err != nil {
		log.Printf("Error fetching group members: %v", err)
		// Continue with deletion even if we can't fetch members for notification
	}

	memberIDs := []int{}
	if rows != nil {
		defer rows.Close()
		for rows.Next() {
			var userID int
			if err := rows.Scan(&userID); err != nil {
				log.Printf("Error scanning member ID: %v", err)
				continue
			}
			memberIDs = append(memberIDs, userID)
		}
	}

	// Get creator's nickname for the notification
	var creatorNickname string
	err = db.QueryRow("SELECT nickname FROM users WHERE user_id = ?", session.UserID).Scan(&creatorNickname)
	if err != nil {
		log.Printf("Error getting creator nickname: %v", err)
		creatorNickname = "Unknown User"
	}

	// Start transaction
	tx, err := db.Begin()
	if err != nil {
		log.Printf("Error starting transaction: %v", err)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Internal server error",
		})
		return
	}
	defer tx.Rollback()

	// Delete all group-related data in the correct order to maintain referential integrity
	
	// 1. Delete group chat messages
	_, err = tx.Exec("DELETE FROM group_messages WHERE group_id = ?", request.GroupID)
	if err != nil {
		log.Printf("Error deleting group messages: %v", err)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Error deleting group data",
		})
		return
	}
	
	// 2. Delete group events and responses
	_, err = tx.Exec("DELETE FROM event_responses WHERE event_id IN (SELECT event_id FROM group_events WHERE group_id = ?)", request.GroupID)
	if err != nil {
		log.Printf("Error deleting event responses: %v", err)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Error deleting group data",
		})
		return
	}
	
	_, err = tx.Exec("DELETE FROM group_events WHERE group_id = ?", request.GroupID)
	if err != nil {
		log.Printf("Error deleting group events: %v", err)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Error deleting group data",
		})
		return
	}
	
	// 3. Delete group posts, comments, and reactions
	// First, handle comments and reactions for group posts
	_, err = tx.Exec(`DELETE FROM comment_likes 
					WHERE comment_id IN (
						SELECT comment_id FROM comments 
						WHERE post_id IN (
							SELECT post_id FROM group_posts WHERE group_id = ?
						)
					)`, request.GroupID)
	if err != nil {
		log.Printf("Error deleting comment likes: %v", err)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Error deleting group data",
		})
		return
	}
	
	_, err = tx.Exec(`DELETE FROM comment_dislikes 
					WHERE comment_id IN (
						SELECT comment_id FROM comments 
						WHERE post_id IN (
							SELECT post_id FROM group_posts WHERE group_id = ?
						)
					)`, request.GroupID)
	if err != nil {
		log.Printf("Error deleting comment dislikes: %v", err)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Error deleting group data",
		})
		return
	}
	
	_, err = tx.Exec(`DELETE FROM comments 
					WHERE post_id IN (
						SELECT post_id FROM group_posts WHERE group_id = ?
					)`, request.GroupID)
	if err != nil {
		log.Printf("Error deleting comments: %v", err)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Error deleting group data",
		})
		return
	}
	
	// Now handle post reactions
	_, err = tx.Exec(`DELETE FROM post_likes 
					WHERE post_id IN (
						SELECT post_id FROM group_posts WHERE group_id = ?
					)`, request.GroupID)
	if err != nil {
		log.Printf("Error deleting post likes: %v", err)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Error deleting group data",
		})
		return
	}
	
	_, err = tx.Exec(`DELETE FROM post_dislikes 
					WHERE post_id IN (
						SELECT post_id FROM group_posts WHERE group_id = ?
					)`, request.GroupID)
	if err != nil {
		log.Printf("Error deleting post dislikes: %v", err)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Error deleting group data",
		})
		return
	}
	
	// Finally delete the posts
	_, err = tx.Exec("DELETE FROM group_posts WHERE group_id = ?", request.GroupID)
	if err != nil {
		log.Printf("Error deleting group posts: %v", err)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Error deleting group data",
		})
		return
	}
	
	// 4. Delete group invitations
	_, err = tx.Exec("DELETE FROM group_invitations WHERE group_id = ?", request.GroupID)
	if err != nil {
		log.Printf("Error deleting group invitations: %v", err)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Error deleting group data",
		})
		return
	}
	
	// 5. Delete group join requests
	_, err = tx.Exec("DELETE FROM group_join_requests WHERE group_id = ?", request.GroupID)
	if err != nil {
		log.Printf("Error deleting group join requests: %v", err)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Error deleting group data",
		})
		return
	}
	
	// 6. Delete group members
	_, err = tx.Exec("DELETE FROM group_memberships WHERE group_id = ?", request.GroupID)
	if err != nil {
		log.Printf("Error deleting group members: %v", err)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Error deleting group data",
		})
		return
	}
	
	// 7. Finally, delete the group itself
	_, err = tx.Exec("DELETE FROM groups WHERE group_id = ?", request.GroupID)
	if err != nil {
		log.Printf("Error deleting group: %v", err)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Error deleting group",
		})
		return
	}

	// Commit the transaction
	if err := tx.Commit(); err != nil {
		log.Printf("Error committing transaction: %v", err)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Error finalizing group deletion",
		})
		return
	}

	// Send WebSocket notification to all members
	clientsMu.Lock()
	for client := range clients {
		// Send to all members who were in the group
		if contains(memberIDs, client.UserID) {
			// Create a message for the WebSocket notification
			clientMsg := &common.Message{
				Type: "groupEvent",
				Content: map[string]interface{}{
					"eventType":      "groupDeleted",
					"groupId":        request.GroupID,
					"groupTitle":     groupTitle,
					"creatorId":      session.UserID,
					"creatorNickname": creatorNickname,
					"message":        fmt.Sprintf("The group '%s' has been deleted by %s", groupTitle, creatorNickname),
				},
				SenderID:  session.UserID,
				CreatedAt: time.Now().Format(time.RFC3339),
			}
			
			if err := client.Connection.WriteJSON(clientMsg); err != nil {
				log.Printf("Error sending group deleted event: %v", err)
			}
		}
	}
	clientsMu.Unlock()

	// Return success
	json.NewEncoder(w).Encode(map[string]interface{}{
		"success": true,
		"message": "Group deleted successfully",
	})
}

// KickGroupMember allows a group creator to remove a member from their group
func KickGroupMember(w http.ResponseWriter, r *http.Request, db *sql.DB) {
	w.Header().Set("Content-Type", "application/json")
	log.Printf("KickGroupMember endpoint called with method: %s", r.Method)
	
	if r.Method == "OPTIONS" {
		return
	}

	// Check if the method is POST
	if r.Method != "POST" {
		log.Printf("Invalid method for KickGroupMember: %s", r.Method)
		w.WriteHeader(http.StatusMethodNotAllowed)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Method not allowed",
		})
		return
	}

	// Get user session
	session, err := session.GetSession(r, db)
	if err != nil {
		log.Printf("Session validation error: %v", err)
		w.WriteHeader(http.StatusUnauthorized)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "You must be logged in to kick a member",
		})
		return
	}
	log.Printf("User ID from session: %d", session.UserID)

	// Parse request body
	var request struct {
		GroupID  int `json:"groupId"`
		MemberID int `json:"memberId"`
	}

	if err := json.NewDecoder(r.Body).Decode(&request); err != nil {
		log.Printf("Error decoding request body: %v", err)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Invalid request format",
		})
		return
	}
	log.Printf("Request to kick member ID: %d from group ID: %d", request.MemberID, request.GroupID)

	// Verify the user is the creator of the group
	var creatorID int
	var groupTitle string
	err = db.QueryRow("SELECT creator_id, title FROM groups WHERE group_id = ?", request.GroupID).Scan(&creatorID, &groupTitle)
	if err != nil {
		if err == sql.ErrNoRows {
			json.NewEncoder(w).Encode(map[string]interface{}{
				"success": false,
				"error":   "Group not found",
			})
		} else {
			log.Printf("Error querying group: %v", err)
			json.NewEncoder(w).Encode(map[string]interface{}{
				"success": false,
				"error":   "Internal server error",
			})
		}
		return
	}

	// Check if the user is the creator
	if session.UserID != creatorID {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Only the group creator can kick members",
		})
		return
	}
	
	// Check that the user is not trying to kick themselves (the creator)
	if request.MemberID == creatorID {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Group creator cannot be kicked",
		})
		return
	}

	// Get the kicked member's nickname for notification
	var memberNickname string
	err = db.QueryRow("SELECT nickname FROM users WHERE user_id = ?", request.MemberID).Scan(&memberNickname)
	if err != nil {
		log.Printf("Error fetching member nickname: %v", err)
		// Continue even if we can't get the nickname
	}

	// Remove the member from the group
	_, err = db.Exec("DELETE FROM group_memberships WHERE group_id = ? AND user_id = ?", request.GroupID, request.MemberID)
	if err != nil {
		log.Printf("Error removing member: %v", err)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Failed to remove member from group",
		})
		return
	}

	// Also delete any join requests for this user and group
	_, err = db.Exec("DELETE FROM group_join_requests WHERE group_id = ? AND user_id = ?", request.GroupID, request.MemberID)
	if err != nil {
		log.Printf("Error removing join requests: %v", err)
		// Continue even if this fails
	}

	// Also delete any invitations for this user and group
	_, err = db.Exec("DELETE FROM group_invitations WHERE group_id = ? AND invitee_id = ?", request.GroupID, request.MemberID)
	if err != nil {
		log.Printf("Error removing invitations: %v", err)
		// Continue even if this fails
	}

	// Update the members count in the groups table
	_, err = db.Exec("UPDATE groups SET members = members - 1 WHERE group_id = ?", request.GroupID)
	if err != nil {
		log.Printf("Error updating members count: %v", err)
		// Not returning an error here as the member was successfully removed
	}
	
	// Get the updated member count
	var memberCount int
	err = db.QueryRow("SELECT members FROM groups WHERE group_id = ?", request.GroupID).Scan(&memberCount)
	if err != nil {
		log.Printf("Error getting updated member count: %v", err)
		// Continue even if we can't get the count
	}

	// Send WebSocket notification to all members including the kicked member
	log.Printf("Sending WebSocket notification for member kicked from group %d", request.GroupID)
	
	// Get all members of the group for notification
	rows, err := db.Query(`
		SELECT u.user_id
		FROM group_memberships gm
		JOIN users u ON gm.user_id = u.user_id
		WHERE gm.group_id = ?
	`, request.GroupID)
	
	memberIDs := []int{}
	if err == nil && rows != nil {
		defer rows.Close()
		for rows.Next() {
			var userID int
			if err := rows.Scan(&userID); err != nil {
				log.Printf("Error scanning member ID: %v", err)
				continue
			}
			memberIDs = append(memberIDs, userID)
		}
	}
	
	// Add the kicked member to the notification list
	if !contains(memberIDs, request.MemberID) {
		memberIDs = append(memberIDs, request.MemberID)
	}
	
	// Send notification to all members and the kicked member
	clientsMu.Lock()
	for client := range clients {
		if contains(memberIDs, client.UserID) {
			// Create a message for the WebSocket notification
			clientMsg := &common.Message{
				Type: "groupEvent",
				Content: map[string]interface{}{
					"eventType":     "memberKicked",
					"groupId":       request.GroupID,
					"groupTitle":    groupTitle,
					"userId":        request.MemberID,
					"userNickname":  memberNickname,
					"kickedByUserId": session.UserID,
					"memberCount":   memberCount,
				},
				SenderID:  session.UserID,
				CreatedAt: time.Now().Format(time.RFC3339),
			}
			
			if err := client.Connection.WriteJSON(clientMsg); err != nil {
				log.Printf("Error sending member kicked event: %v", err)
			}
		}
	}
	clientsMu.Unlock()

	// Return success
	json.NewEncoder(w).Encode(map[string]interface{}{
		"success": true,
		"message": "Member kicked successfully",
	})
}

// Helper function to check if an int slice contains a value
func contains(slice []int, val int) bool {
	for _, item := range slice {
		if item == val {
			return true
		}
	}
	return false
}