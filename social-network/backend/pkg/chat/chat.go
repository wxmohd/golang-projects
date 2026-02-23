package chat

import (
    "database/sql"
    "encoding/json"
    "fmt"
    "net/http"
    "strings"
    "time"
    "strconv"
    "log"
    // "forum/backend/pkg/session"

    // "forum/backend/pkg/common"

    "social-network/backend/pkg/session"
	"social-network/backend/pkg/common"


)

func GetChatAreaHTML(db *sql.DB, r *http.Request) (string, error) {
    users, err := GetAllUsersStatus(db)
    if err != nil {
        return "", err
    }
    var chatHTML strings.Builder
    chatHTML.WriteString(`<div class="chat-area"><h3>Users</h3><ul>`)
    for _, user := range users {
        status := "offline"
        if HasActiveSession(db, user.UserID) {
            status = "online"
        }
        chatHTML.WriteString(fmt.Sprintf(`<li data-user-id="%d">%s - <span class="%s">%s</span></li>`, user.UserID, user.NickName, status, status))
    }
    chatHTML.WriteString(`</ul></div>`)
    return chatHTML.String(), nil
}

func HasActiveSession(db *sql.DB, userID int) bool {
    var count int
    err := db.QueryRow("SELECT COUNT(*) FROM sessions WHERE user_id = ? AND expires_at > ?", userID, time.Now()).Scan(&count)
    if err != nil {
        return false
    }
    return count > 0
}

func GetAllUsersStatus(db *sql.DB) ([]common.User, error) {
    query := `
        SELECT u.user_id, u.nickname, u.avatar,
               COALESCE(MAX(m.created_at), '') as last_message_timestamp
        FROM users u
        LEFT JOIN (
            SELECT sender_id as user_id, created_at
            FROM messages
            UNION ALL
            SELECT receiver_id as user_id, created_at
            FROM messages
        ) m ON u.user_id = m.user_id
        GROUP BY u.user_id, u.nickname, u.avatar
        ORDER BY last_message_timestamp DESC NULLS LAST, u.nickname
    `
    rows, err := db.Query(query)
    if err != nil {
        return nil, err
    }
    defer rows.Close()

    var users []common.User
    for rows.Next() {
        var u common.User
        var lastMessageTimestamp sql.NullString
        if err := rows.Scan(&u.UserID, &u.NickName, &u.Avatar, &lastMessageTimestamp); err != nil {
            return nil, err
        }
        u.Status = "offline"
        if HasActiveSession(db, u.UserID) {
            u.Status = "online"
        }
        u.LastMessageTimestamp = lastMessageTimestamp.String
        users = append(users, u)
    }
    return users, nil
}

func GetMessageHistory(w http.ResponseWriter, r *http.Request, db *sql.DB) {
    w.Header().Set("Content-Type", "application/json")
    userID1 := r.URL.Query().Get("userId1")
    userID2 := r.URL.Query().Get("userId2")

    offset, _ := strconv.Atoi(r.URL.Query().Get("offset"))
    limit, _ := strconv.Atoi(r.URL.Query().Get("limit"))
    if limit == 0 {
        limit = 10
    }

    // Improved pagination calculation
    rows, err := db.Query(`
        SELECT id, sender_id, receiver_id, content, created_at, sender_name
        FROM messages
        WHERE (sender_id = ? AND receiver_id = ?) OR (sender_id = ? AND receiver_id = ?)
        ORDER BY created_at DESC
        LIMIT ? OFFSET ?
    `, userID1, userID2, userID2, userID1, limit, offset)
    if err != nil {
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error":   err.Error(),
        })
        return
    }
    defer rows.Close()

    var messages []common.Message
    for rows.Next() {
        var msg common.Message
        err := rows.Scan(&msg.ID, &msg.SenderID, &msg.ReceiverID, &msg.Content, &msg.CreatedAt, &msg.SenderName)
        if err != nil {
            json.NewEncoder(w).Encode(map[string]interface{}{
                "success": false,
                "error":   err.Error(),
            })
            return
        }
        messages = append(messages, msg)
    }

    json.NewEncoder(w).Encode(map[string]interface{}{
        "success":  true,
        "messages": messages,
    })
}

func CreateNotification(db *sql.DB, receiverID, senderID int, senderName, message string) error {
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

func MarkNotificationAsRead(w http.ResponseWriter, r *http.Request, db *sql.DB) {
    w.Header().Set("Content-Type", "application/json")
    if r.Method != http.MethodPost {
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error":   "Method not allowed",
        })
        return
    }

    var requestData struct {
        NotificationID int `json:"notificationId"`
    }

    if err := json.NewDecoder(r.Body).Decode(&requestData); err != nil {
        log.Printf("Error decoding request data: %v", err)
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error":   "Invalid request format",
        })
        return
    }

    // Update the notification as read instead of deleting it
    _, err := db.Exec("UPDATE notifications SET read = TRUE WHERE id = ?", requestData.NotificationID)
    if err != nil {
        log.Printf("Error marking notification as read: %v", err)
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error":   err.Error(),
        })
        return
    }

    json.NewEncoder(w).Encode(map[string]interface{}{
        "success": true,
        "message": "Notification marked as read",
    })
}

func GetNotifications(w http.ResponseWriter, r *http.Request, db *sql.DB) {
    w.Header().Set("Content-Type", "application/json")
    
    var userID string
    
    // Get userID from query parameter
    userID = r.URL.Query().Get("userId")
    
    // If no userID provided, get it from the session
    if userID == "" {
        session, err := session.GetSession(r, db)
        if err != nil {
            log.Printf("Session validation error: %v", err)
            json.NewEncoder(w).Encode(map[string]interface{}{
                "success": false,
                "error":   "Unauthorized",
                "notifications": []common.Notification{},
            })
            return
        }
        userID = fmt.Sprintf("%d", session.UserID)
    }

    log.Printf("Fetching notifications for user %s", userID)

    // Create a direct database connection to ensure we get the latest data
    // This is critical to fix the issue where notifications don't appear until server restart
    dbConn, err := sql.Open("sqlite3", "./forum.db")
    if err != nil {
        log.Printf("Error opening direct database connection: %v", err)
        // Continue with the passed db connection as fallback
    } else {
        defer dbConn.Close()
        db = dbConn // Use the direct connection instead
        log.Printf("Using direct database connection for notifications")
    }

    // First, check for follow requests directly from the followers table
    // This ensures we catch any follow requests that might not have notifications yet
    followRequestRows, err := db.Query(`
        SELECT f.id, f.follower_id, u.nickname, f.status, f.created_at
        FROM followers f
        LEFT JOIN users u ON f.follower_id = u.user_id
        WHERE f.followed_id = ? AND f.status = 'pending'
        ORDER BY f.created_at DESC
    `, userID)
    
    if err != nil {
        log.Printf("Error querying follow requests: %v", err)
        // Continue to regular notifications
    } else {
        defer followRequestRows.Close()
    }

    // Now query regular notifications
    // Use a LEFT JOIN instead of an INNER JOIN to include notifications where the sender might not exist
    rows, err := db.Query(`
        SELECT n.id, n.sender_id, n.type, COALESCE(u.nickname, 'Unknown User'), n.message, n.created_at, n.read
        FROM notifications n
        LEFT JOIN users u ON n.sender_id = u.user_id
        WHERE n.user_id = ?
        ORDER BY n.created_at DESC
    `, userID)
    if err != nil {
        log.Printf("Error querying notifications: %v", err)
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error":   err.Error(),
            "notifications": []common.Notification{},
        })
        return
    }
    defer rows.Close()

    var notifications []common.Notification
    
    // Process follow requests first
    if followRequestRows != nil {
        for followRequestRows.Next() {
            var id int64
            var followerId int
            var nickname string
            var status string
            var createdAt time.Time
            
            err := followRequestRows.Scan(&id, &followerId, &nickname, &status, &createdAt)
            if err != nil {
                log.Printf("Error scanning follow request row: %v", err)
                continue
            }
            
            // Create a notification object for this follow request
            if nickname == "" {
                nickname = "Someone"
            }
            
            message := fmt.Sprintf("%s wants to follow you (requestId:%d,followerId:%d,userId:%s)", 
                nickname, id, followerId, userID)
            
            n := common.Notification{
                ID:        int(id), // Convert int64 to int
                SenderID:  followerId,
                Type:      "follow_request",
                Sender:    nickname,
                Message:   message,
                CreatedAt: createdAt,
                Read:      false,
            }
            
            // Check if we already have this notification to avoid duplicates
            isDuplicate := false
            for _, existing := range notifications {
                if existing.Type == "follow_request" && existing.SenderID == followerId {
                    isDuplicate = true
                    break
                }
            }
            
            if !isDuplicate {
                notifications = append(notifications, n)
                log.Printf("Added follow request notification from followers table: %d from %s", id, nickname)
            }
        }
    }

    // Process regular notifications
    for rows.Next() {
        var n common.Notification
        err := rows.Scan(&n.ID, &n.SenderID, &n.Type, &n.Sender, &n.Message, &n.CreatedAt, &n.Read)
        if err != nil {
            log.Printf("Error scanning notification row: %v", err)
            continue
        }
        
        // Check if this is a follow request and if we already have it
        if n.Type == "follow_request" {
            isDuplicate := false
            for _, existing := range notifications {
                if existing.Type == "follow_request" && existing.SenderID == n.SenderID {
                    isDuplicate = true
                    break
                }
            }
            
            if isDuplicate {
                continue
            }
        }
        
        notifications = append(notifications, n)
    }

    // Log the notifications for debugging
    log.Printf("Notifications fetched for user %s: %d notifications", userID, len(notifications))
    
    // Always return an empty array instead of null if no notifications
    if notifications == nil {
        notifications = []common.Notification{}
    }

    json.NewEncoder(w).Encode(map[string]interface{}{
        "success":       true,
        "notifications": notifications,
    })
}

func DeleteNotification(w http.ResponseWriter, r *http.Request, db *sql.DB) {
    w.Header().Set("Content-Type", "application/json")
    if r.Method != http.MethodPost {
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error":   "Method not allowed",
        })
        return
    }

    var requestData struct {
        NotificationID int `json:"notificationId"`
    }

    if err := json.NewDecoder(r.Body).Decode(&requestData); err != nil {
        log.Printf("Error decoding request data: %v", err)
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error":   "Invalid request format",
        })
        return
    }

    // Delete the notification from the database
    _, err := db.Exec("DELETE FROM notifications WHERE id = ?", requestData.NotificationID)
    if err != nil {
        log.Printf("Error deleting notification: %v", err)
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error":   err.Error(),
        })
        return
    }

    json.NewEncoder(w).Encode(map[string]interface{}{
        "success": true,
        "message": "Notification deleted successfully",
    })
}

func ClearNotificationsBySender(w http.ResponseWriter, r *http.Request, db *sql.DB) {
    w.Header().Set("Content-Type", "application/json")
    if r.Method != http.MethodPost {
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error":   "Method not allowed",
        })
        return
    }

    // Get current user from session
    session, err := session.GetSession(r, db)
    if err != nil {
        log.Printf("Session validation error: %v", err)
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error":   "Unauthorized",
        })
        return
    }

    // Parse request body to get sender ID
    var requestData struct {
        SenderID int `json:"senderId"`
    }

    if err := json.NewDecoder(r.Body).Decode(&requestData); err != nil {
        log.Printf("Error decoding request data: %v", err)
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error":   "Invalid request format",
        })
        return
    }

    // Only clear message notifications from this sender
    result, err := db.Exec("DELETE FROM notifications WHERE user_id = ? AND sender_id = ? AND type = 'message'", session.UserID, requestData.SenderID)
    if err != nil {
        log.Printf("Error clearing notifications by sender: %v", err)
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error":   err.Error(),
        })
        return
    }

    // Get number of affected rows
    rowsAffected, _ := result.RowsAffected()
    log.Printf("Cleared %d notifications from sender %d for user %d", rowsAffected, requestData.SenderID, session.UserID)

    json.NewEncoder(w).Encode(map[string]interface{}{
        "success": true,
        "message": fmt.Sprintf("Cleared %d notifications", rowsAffected),
    })
}