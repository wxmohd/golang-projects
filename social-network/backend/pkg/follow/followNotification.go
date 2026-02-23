package follow

import (
	"database/sql"
	"log"
	"net/http"
	"encoding/json"
	"fmt"
	"time"
	"strings"
	// "forum/backend/pkg/session"
	// "forum/backend/pkg/common"

	"social-network/backend/pkg/session"
	"social-network/backend/pkg/common"


)

// CreateNotification inserts a new notification into the database
func CreateFollowNotification(db *sql.DB, userID int, senderID int, notificationType, message string) error {
    _, err := db.Exec("INSERT INTO notifications (user_id, sender_id, type, message) VALUES (?, ?, ?, ?)", userID, senderID, notificationType, message)
    if err != nil {
        log.Printf("Error creating notification: %v", err)
        return err
    }
    log.Printf("Notification created for user %d from sender %d: %s", userID, senderID, message)
    return nil
}

// NotifyNewFollowRequest creates a notification for a new follow request
func NotifyNewFollowRequest(db *sql.DB, followerID, followedID int) error {
    message := "You have a new follow request"
    return CreateFollowNotification(db, followedID, followerID, "follow_request", message)
}

// NotifyFollowAccepted creates a notification when a follow request is accepted
func NotifyFollowAccepted(executor interface{}, followerID, followedID int) error {
    log.Printf("NotifyFollowAccepted called: followerID=%d, followedID=%d", followerID, followedID)
    
    // Get followed user's username and avatar for the notification message
    var followedUsername string
    var followedAvatar string
    var err error

    switch e := executor.(type) {
    case *sql.DB:
        log.Printf("Using *sql.DB executor")
        err = e.QueryRow("SELECT username, avatar FROM users WHERE user_id = ?", followedID).Scan(&followedUsername, &followedAvatar)
    case *sql.Tx:
        log.Printf("Using *sql.Tx executor")
        err = e.QueryRow("SELECT username, avatar FROM users WHERE user_id = ?", followedID).Scan(&followedUsername, &followedAvatar)
    default:
        log.Printf("Invalid executor type: %T", executor)
        return fmt.Errorf("invalid executor type: must be *sql.DB or *sql.Tx")
    }

    if err != nil {
        log.Printf("Error getting followed username: %v", err)
        return fmt.Errorf("error getting followed username: %v", err)
    }
    log.Printf("Followed username: %s, avatar: %s", followedUsername, followedAvatar)

    // Create notification message with embedded IDs for frontend processing
    notificationMessage := fmt.Sprintf("%s has accepted your follow request (userId:%d)", 
        followedUsername, followedID)
    log.Printf("Notification message created: %s", notificationMessage)
    
    // Create notification with type 'follow_accepted'
    query := `
        INSERT INTO notifications (user_id, sender_id, type, message, created_at, read)
        VALUES (?, ?, 'follow_accepted', ?, CURRENT_TIMESTAMP, FALSE)
    `
    
    var execErr error
    var rowsAffected int64
    
    switch e := executor.(type) {
    case *sql.DB:
        var result sql.Result
        result, execErr = e.Exec(query, followerID, followedID, notificationMessage)
        if execErr == nil {
            rowsAffected, _ = result.RowsAffected()
        }
    case *sql.Tx:
        var result sql.Result
        result, execErr = e.Exec(query, followerID, followedID, notificationMessage)
        if execErr == nil {
            rowsAffected, _ = result.RowsAffected()
        }
    }

    if execErr != nil {
        log.Printf("Error creating follow accepted notification: %v", execErr)
        return fmt.Errorf("error creating follow accepted notification: %v", execErr)
    }
    
    log.Printf("Follow accepted notification created successfully. Rows affected: %d", rowsAffected)
    return nil
}

// SyncFollowRequestsToNotifications fetches all pending follow requests from the followers table
// and ensures they have corresponding entries in the notifications table
func SyncFollowRequestsToNotifications(db *sql.DB) error {
	log.Printf("Starting to sync pending follow requests to notifications")
	
	// Start a transaction to ensure consistency
	tx, err := db.Begin()
	if err != nil {
		log.Printf("Error starting transaction: %v", err)
		return err
	}
	defer func() {
		if err != nil {
			tx.Rollback()
		}
	}()
	
	// Query to get all pending follow requests that don't have a corresponding notification
	query := `
		SELECT 
			f.id,
			f.follower_id,
			f.followed_id,
			COALESCE(u.nickname, 'User') as nickname
		FROM followers f
		LEFT JOIN users u ON f.follower_id = u.user_id
		WHERE f.status = 'pending'
		AND NOT EXISTS (
			SELECT 1 FROM notifications n 
			WHERE n.user_id = f.followed_id 
			AND n.sender_id = f.follower_id 
			AND n.type = 'follow_request'
		)
	`
	
	rows, err := tx.Query(query)
	if err != nil {
		log.Printf("Error querying pending follow requests: %v", err)
		return err
	}
	defer rows.Close()
	
	var syncedCount int
	for rows.Next() {
		var request struct {
			ID         int
			FollowerID int
			FollowedID int
			Nickname   string
		}
		
		err := rows.Scan(
			&request.ID,
			&request.FollowerID,
			&request.FollowedID,
			&request.Nickname,
		)
		
		if err != nil {
			log.Printf("Error scanning follow request: %v", err)
			continue
		}
		
		// Create notification message
		notificationMessage := fmt.Sprintf("%s wants to follow you (requestId:%d,followerId:%d,userId:%d)",
			request.Nickname, request.ID, request.FollowerID, request.FollowedID)
		
		// Insert notification with retry logic
		var insertErr error
		for retries := 0; retries < 3; retries++ {
			// Insert notification
			_, insertErr = tx.Exec(`
				INSERT INTO notifications (user_id, sender_id, type, message, created_at, read)
				VALUES (?, ?, 'follow_request', ?, CURRENT_TIMESTAMP, FALSE)
			`, request.FollowedID, request.FollowerID, notificationMessage)
			
			if insertErr == nil {
				break // Success, exit retry loop
			}
			
			// Check if it's a database lock error
			if strings.Contains(insertErr.Error(), "database is locked") {
				log.Printf("Database locked, retrying in %d ms...", (retries+1)*100)
				time.Sleep(time.Duration(retries+1) * 100 * time.Millisecond)
				continue
			}
			
			// If it's not a lock error, break out of retry loop
			break
		}
		
		if insertErr != nil {
			log.Printf("Error creating notification for follow request ID %d: %v", request.ID, insertErr)
			continue
		}
		
		syncedCount++
		log.Printf("Created notification for follow request ID %d from %s to user ID %d", 
			request.ID, request.Nickname, request.FollowedID)
	}
	
	// Now clean up stale notifications for follow requests that no longer exist
	cleanupQuery := `
		DELETE FROM notifications 
		WHERE type = 'follow_request' 
		AND NOT EXISTS (
			SELECT 1 FROM followers f
			WHERE f.status = 'pending'
			AND (
				(f.id = CAST(substr(notifications.message, instr(notifications.message, 'requestId:') + 9, instr(substr(notifications.message, instr(notifications.message, 'requestId:') + 9), ',') - 1) AS INTEGER))
				OR (notifications.sender_id = f.follower_id AND notifications.user_id = f.followed_id)
			)
		)
	`
	
	result, err := tx.Exec(cleanupQuery)
	if err != nil {
		log.Printf("Error cleaning up stale follow request notifications: %v", err)
		// Continue with the transaction, as this is not critical
	} else {
		rowsAffected, _ := result.RowsAffected()
		log.Printf("Cleaned up %d stale follow request notifications", rowsAffected)
	}
	
	// Commit the transaction
	if err = tx.Commit(); err != nil {
		log.Printf("Error committing transaction: %v", err)
		return err
	}
	
	log.Printf("Successfully synced %d pending follow requests to notifications", syncedCount)
	return nil
}

// ScheduleSyncFollowRequestsToNotifications schedules periodic syncing of follow requests to notifications
func ScheduleSyncFollowRequestsToNotifications(db *sql.DB) {
	// Run immediately on startup
	err := SyncFollowRequestsToNotifications(db)
	if err != nil {
		log.Printf("Error in initial sync of follow requests to notifications: %v", err)
	}
	
	// Then run periodically
	go func() {
		for {
			time.Sleep(15 * time.Minute) // Run every 15 minutes
			err := SyncFollowRequestsToNotifications(db)
			if err != nil {
				log.Printf("Error in periodic sync of follow requests to notifications: %v", err)
			}
		}
	}()
}

// SyncFollowRequestsHandler handles the API endpoint to manually trigger syncing follow requests to notifications
func SyncFollowRequestsHandler(w http.ResponseWriter, r *http.Request, db *sql.DB) {
	// Check if the user is authenticated
	session, err := session.GetSession(r, db)
	if err != nil {
		http.Error(w, "Unauthorized", http.StatusUnauthorized)
		return
	}
	
	// Check if the user is an admin (optional, can be removed if all users should be able to trigger this)
	var isAdmin bool
	err = db.QueryRow("SELECT is_admin FROM users WHERE user_id = ?", session.UserID).Scan(&isAdmin)
	if err != nil || !isAdmin {
		http.Error(w, "Forbidden", http.StatusForbidden)
		return
	}
	
	// Sync follow requests to notifications
	err = SyncFollowRequestsToNotifications(db)
	if err != nil {
		log.Printf("Error syncing follow requests to notifications: %v", err)
		http.Error(w, "Failed to sync follow requests", http.StatusInternalServerError)
		return
	}
	
	// Return success response
	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(map[string]interface{}{
		"success": true,
		"message": "Successfully synced follow requests to notifications",
	})
}

func GetFollowNotifications(w http.ResponseWriter, r *http.Request, db *sql.DB) {
    w.Header().Set("Content-Type", "application/json")

    userID := r.URL.Query().Get("userId")
    rows, err := db.Query("SELECT id, sender_id, type, message, created_at, read FROM notifications WHERE user_id = ? ORDER BY created_at DESC", userID)
    if err != nil {
        log.Printf("Error retrieving notifications for user %s: %v", userID, err)
        http.Error(w, "Failed to retrieve notifications", http.StatusInternalServerError)
        return
    }
    defer rows.Close()

    var notifications []common.Notification
    for rows.Next() {
        var n common.Notification
        err := rows.Scan(&n.ID, &n.SenderID, &n.Type, &n.Message, &n.CreatedAt, &n.Read)
        if err != nil {
            log.Printf("Error scanning notification for user %s: %v", userID, err)
            continue
        }
        notifications = append(notifications, n)
    }

    json.NewEncoder(w).Encode(map[string]interface{}{
        "success":       true,
        "notifications": notifications,
    })
}