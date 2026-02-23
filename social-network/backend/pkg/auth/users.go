package auth

import (
	"database/sql"
	"encoding/json"
	"log"
	"net/http"
	// "forum/backend/pkg/common"
	// "forum/backend/pkg/session"
	"social-network/backend/pkg/session"
	"social-network/backend/pkg/common"


)

func GetUserList(w http.ResponseWriter, r *http.Request, db *sql.DB) {
	// Get current user's session
	session, err := session.GetSession(r, db)
	if err != nil {
		log.Printf("Session error in GetUserList: %v", err)
		http.Error(w, "Unauthorized", http.StatusUnauthorized)
		return
	}

	// Check if we should filter for follow relationships only
	followOnly := r.URL.Query().Get("followOnly") == "true"

	var rows *sql.Rows
	if followOnly {
		// Query to get users who either have a follow relationship with the current user
		// OR have chat history with the current user
		// This ensures chat history remains accessible even after unfollowing
		rows, err = db.Query(`
			SELECT u.user_id, u.nickname, u.date_of_birth, u.gender, u.firstname, u.lastname, 
				   u.email, u.avatar, u.about_me, u.profile_visibility, u.status,
				   (
					   SELECT MAX(created_at) 
					   FROM messages 
					   WHERE (sender_id = u.user_id AND receiver_id = ?) OR 
							 (sender_id = ? AND receiver_id = u.user_id)
				   ) AS last_message_timestamp
			FROM users u
			WHERE u.user_id != ? AND (
				-- Include users with follow relationship
				EXISTS (
					SELECT 1 FROM followers 
					WHERE (follower_id = ? AND followed_id = u.user_id) OR 
						  (follower_id = u.user_id AND followed_id = ?)
				)
				-- OR include users with chat history
				OR EXISTS (
					SELECT 1 FROM messages
					WHERE ((sender_id = ? AND receiver_id = u.user_id) OR
						   (sender_id = u.user_id AND receiver_id = ?))
				)
			)
			ORDER BY last_message_timestamp DESC NULLS LAST, u.firstname, u.lastname
		`, session.UserID, session.UserID, session.UserID, session.UserID, session.UserID, session.UserID, session.UserID)
	} else {
		// Query to get all users with last message timestamp
		rows, err = db.Query(`
			SELECT u.user_id, u.nickname, u.date_of_birth, u.gender, u.firstname, u.lastname, 
				   u.email, u.avatar, u.about_me, u.profile_visibility, u.status,
				   (
					   SELECT MAX(created_at) 
					   FROM messages 
					   WHERE (sender_id = u.user_id AND receiver_id = ?) OR 
							 (sender_id = ? AND receiver_id = u.user_id)
				   ) AS last_message_timestamp
			FROM users u
			WHERE u.user_id != ?
			ORDER BY last_message_timestamp DESC NULLS LAST, u.firstname, u.lastname
		`, session.UserID, session.UserID, session.UserID)
	}

	if err != nil {
		log.Printf("Database query error in GetUserList: %v", err)
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
	defer rows.Close()

	var users []common.User
	for rows.Next() {
		var user common.User
		var avatar, aboutMe, lastMessageTimestamp, status sql.NullString
		err := rows.Scan(
			&user.UserID,
			&user.NickName,
			&user.DateOfBirth,
			&user.Gender,
			&user.FirstName,
			&user.LastName,
			&user.Email,
			&avatar,
			&aboutMe,
			&user.ProfileVisibility,
			&status,
			&lastMessageTimestamp,
		)
		if err != nil {
			log.Printf("Error scanning user row: %v", err)
			http.Error(w, err.Error(), http.StatusInternalServerError)
			return
		}

		// Handle null values
		if avatar.Valid {
			user.Avatar = avatar.String
		}
		if aboutMe.Valid {
			user.AboutMe = aboutMe.String
		}
		if lastMessageTimestamp.Valid {
			user.LastMessageTimestamp = lastMessageTimestamp.String
		}
		if status.Valid {
			user.Status = status.String
		} else {
			user.Status = "offline" // Default to offline if not set
		}
		if user.ProfileVisibility == "" {
			user.ProfileVisibility = "public" // Default to public if not set
		}

		users = append(users, user)
	}

	if err = rows.Err(); err != nil {
		log.Printf("Error after scanning rows: %v", err)
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}

	// Create response in the expected format
	response := map[string]interface{}{
		"success": true,
		"users":   users,
	}

	w.Header().Set("Content-Type", "application/json")
	if err := json.NewEncoder(w).Encode(response); err != nil {
		log.Printf("Error encoding response: %v", err)
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
}