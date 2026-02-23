package group

import (
    "database/sql"
    "encoding/json"
    "fmt"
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

func CreateGroupEvent(w http.ResponseWriter, r *http.Request, db *sql.DB) {
    w.Header().Set("Content-Type", "application/json")
    
    session, err := session.GetSession(r, db)
    if err != nil {
        log.Printf("Unauthorized attempt to create group event: %v", err)
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error": "Unauthorized",
        })
        return
    }

    var eventData struct {
        GroupID     int       `json:"groupId"`
        Title       string    `json:"title"`
        Description string    `json:"description"`
        DateTime    time.Time `json:"dateTime"`
    }

    if err := json.NewDecoder(r.Body).Decode(&eventData); err != nil {
        log.Printf("Error decoding event data: %v", err)
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error": "Invalid request format",
        })
        return
    }

    // Verify user is a member of the group
    var isMember bool
    err = db.QueryRow(
        "SELECT EXISTS(SELECT 1 FROM group_memberships WHERE group_id = ? AND user_id = ? AND status = 'accepted')",
        eventData.GroupID, session.UserID,
    ).Scan(&isMember)

    if err != nil || !isMember {
        log.Printf("User %d attempted to create event in group %d without membership", session.UserID, eventData.GroupID)
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error": "You must be a member of this group to create events",
        })
        return
    }

    // Validate event data
    if strings.TrimSpace(eventData.Title) == "" || strings.TrimSpace(eventData.Description) == "" {
        log.Printf("Invalid event data: empty title or description")
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error": "Title and description are required",
        })
        return
    }

    // Start a transaction for atomic operations
    tx, err := db.Begin()
    if err != nil {
        log.Printf("Error starting transaction: %v", err)
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error": "Internal server error",
        })
        return
    }
    defer tx.Rollback()

    // Create the event
    result, err := tx.Exec(
        "INSERT INTO group_events (group_id, creator_id, title, description, event_date, created_at) VALUES (?, ?, ?, ?, ?, ?)",
        eventData.GroupID, session.UserID, eventData.Title, eventData.Description, eventData.DateTime, time.Now(),
    )
    if err != nil {
        log.Printf("Error creating event: %v", err)
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error": "Failed to create event",
        })
        return
    }

    eventID, _ := result.LastInsertId()
    log.Printf("New group event created: ID %d in group %d by user %d", eventID, eventData.GroupID, session.UserID)

    // Get group information
    var groupTitle string
    err = tx.QueryRow("SELECT title FROM groups WHERE group_id = ?", eventData.GroupID).Scan(&groupTitle)
    if err != nil {
        log.Printf("Error fetching group info: %v", err)
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error": "Internal server error",
        })
        return
    }

    // Get creator's nickname
    var creatorNickname string
    err = tx.QueryRow("SELECT nickname FROM users WHERE user_id = ?", session.UserID).Scan(&creatorNickname)
    if err != nil {
        log.Printf("Error fetching creator nickname: %v", err)
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error": "Internal server error",
        })
        return
    }

    // Get all group members except the creator
    rows, err := tx.Query(`
        SELECT user_id FROM group_memberships 
        WHERE group_id = ? AND user_id != ? AND status = 'accepted'
    `, eventData.GroupID, session.UserID)
    if err != nil {
        log.Printf("Error fetching group members: %v", err)
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error": "Internal server error",
        })
        return
    }
    defer rows.Close()

    // Create notification message
    formattedDate := eventData.DateTime.Format("Jan 2, 2006 at 3:04 PM")
    notificationMessage := fmt.Sprintf("%s created a new event '%s' in group '%s' on %s (eventId:%d,groupId:%d)", 
        creatorNickname, eventData.Title, groupTitle, formattedDate, eventID, eventData.GroupID)

    // Send notifications to all group members
    for rows.Next() {
        var memberID int
        if err := rows.Scan(&memberID); err != nil {
            log.Printf("Error scanning member ID: %v", err)
            continue
        }

        // Create notification for this member
        _, err = tx.Exec(`
            INSERT INTO notifications (user_id, sender_id, type, message, created_at)
            VALUES (?, ?, 'group_event', ?, CURRENT_TIMESTAMP)
        `, memberID, session.UserID, notificationMessage)
        if err != nil {
            log.Printf("Error creating notification for user %d: %v", memberID, err)
            // Continue with other members even if one fails
        }
        
        // Send real-time notification to this member via WebSocket if they're online
        notificationMsg := common.Message{
            Type: "notification",
            Content: map[string]interface{}{
                "type":        "group_event",
                "eventId":     eventID,
                "groupId":     eventData.GroupID,
                "groupTitle":  groupTitle,
                "creatorId":   session.UserID,
                "creatorName": creatorNickname,
                "eventTitle":  eventData.Title,
                "eventDate":   eventData.DateTime.Format(time.RFC3339),
                "message":     notificationMessage,
            },
            SenderID:   session.UserID,
            ReceiverID: memberID,
            CreatedAt:  time.Now().Format(time.RFC3339),
        }
        
        // Send to the specific user if they're online
        clientsMu.Lock()
        for c := range clients {
            if c.UserID == memberID {
                if err := c.Connection.WriteJSON(notificationMsg); err != nil {
                    log.Printf("Error sending event notification: %v", err)
                }
                break
            }
        }
        clientsMu.Unlock()
    }

    // Commit transaction
    if err = tx.Commit(); err != nil {
        log.Printf("Error committing transaction: %v", err)
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error": "Internal server error",
        })
        return
    }

    // Create event object for WebSocket broadcast
    newEvent := map[string]interface{}{
        "eventId":      eventID,
        "title":        eventData.Title,
        "description":  eventData.Description,
        "eventDate":    eventData.DateTime.Format(time.RFC3339),
        "createdAt":    time.Now().Format(time.RFC3339),
        "creatorId":    session.UserID,
        "creatorName":  creatorNickname,
        "goingCount":   0,
        "notGoingCount": 0,
        "userResponse": "",
    }

    // Broadcast the new event to all group members via WebSocket
    broadcastMsg := common.Message{
        Type: "groupEvent",
        Content: map[string]interface{}{
            "eventType": "newEvent",
            "groupId":   eventData.GroupID,
            "event":     newEvent,
        },
        SenderID:  session.UserID,
        CreatedAt: time.Now().Format(time.RFC3339),
    }

    // Broadcast to all connected clients who are members of this group
    events.BroadcastToGroupMembers(db, eventData.GroupID, broadcastMsg)

    json.NewEncoder(w).Encode(map[string]interface{}{
        "success": true,
        "eventId": eventID,
        "message": "Event created successfully",
    })
}

func RespondToEvent(w http.ResponseWriter, r *http.Request, db *sql.DB) {
    w.Header().Set("Content-Type", "application/json")
    
    session, err := session.GetSession(r, db)
    if err != nil {
        log.Printf("Unauthorized attempt to respond to event: %v", err)
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error": "Unauthorized",
        })
        return
    }

    var responseData struct {
        EventID int    `json:"eventId"`
        GroupID int    `json:"groupId"`
        Status  string `json:"status"` // "going" or "not_going"
    }

    if err := json.NewDecoder(r.Body).Decode(&responseData); err != nil {
        log.Printf("Error decoding event response: %v", err)
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error": "Invalid request format",
        })
        return
    }

    // Validate response status
    if responseData.Status != "going" && responseData.Status != "not_going" {
        log.Printf("Invalid event response status: %s", responseData.Status)
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error": "Invalid response status",
        })
        return
    }

    // Check if response exists
    var exists bool
    var currentStatus string
    
    // First check if the response exists
    err = db.QueryRow(
        "SELECT EXISTS(SELECT 1 FROM event_responses WHERE event_id = ? AND user_id = ?)",
        responseData.EventID, session.UserID,
    ).Scan(&exists)

    if err != nil {
        log.Printf("Error checking existing response: %v", err)
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error": "Failed to check existing response",
        })
        return
    }

    // If exists, get the current status
    if exists {
        err = db.QueryRow(
            "SELECT response_status FROM event_responses WHERE event_id = ? AND user_id = ?",
            responseData.EventID, session.UserID,
        ).Scan(&currentStatus)

        if err != nil {
            log.Printf("Error getting current response status: %v", err)
            json.NewEncoder(w).Encode(map[string]interface{}{
                "success": false,
                "error": "Failed to get current response status",
            })
            return
        }
    }

    // Variable to track the new status for WebSocket broadcast
    var newStatus string = responseData.Status
    
    if exists && currentStatus == responseData.Status {
        // If the user is clicking the same button again, remove their response
        _, err = db.Exec(
            "DELETE FROM event_responses WHERE event_id = ? AND user_id = ?",
            responseData.EventID, session.UserID,
        )
        
        if err != nil {
            log.Printf("Error removing event response: %v", err)
            json.NewEncoder(w).Encode(map[string]interface{}{
                "success": false,
                "error": "Failed to remove response",
            })
            return
        }
        
        // Set newStatus to "none" for the broadcast
        newStatus = "none"
        
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": true,
            "message": "Response removed successfully",
            "status": "none",
        })
    } else if exists {
        // Update existing response to the new status
        _, err = db.Exec(
            "UPDATE event_responses SET response_status = ?, updated_at = ? WHERE event_id = ? AND user_id = ?",
            responseData.Status, time.Now(), responseData.EventID, session.UserID,
        )
        
        if err != nil {
            log.Printf("Error saving event response: %v", err)
            json.NewEncoder(w).Encode(map[string]interface{}{
                "success": false,
                "error": "Failed to save response",
            })
            return
        }
        
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": true,
            "message": "Response updated successfully",
            "status": responseData.Status,
        })
    } else {
        // Insert new response
        _, err = db.Exec(
            "INSERT INTO event_responses (event_id, user_id, response_status, updated_at) VALUES (?, ?, ?, ?)",
            responseData.EventID, session.UserID, responseData.Status, time.Now(),
        )
        
        if err != nil {
            log.Printf("Error saving event response: %v", err)
            json.NewEncoder(w).Encode(map[string]interface{}{
                "success": false,
                "error": "Failed to save response",
            })
            return
        }
        
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": true,
            "message": "Response recorded successfully",
            "status": responseData.Status,
        })
    }

    log.Printf("User %d responded '%s' to event %d", session.UserID, responseData.Status, responseData.EventID)

    // Get updated counts for going and not going
    var goingCount, notGoingCount int
    err = db.QueryRow(
        "SELECT COUNT(*) FROM event_responses WHERE event_id = ? AND response_status = 'going'",
        responseData.EventID,
    ).Scan(&goingCount)
    if err != nil {
        log.Printf("Error getting going count: %v", err)
    }

    err = db.QueryRow(
        "SELECT COUNT(*) FROM event_responses WHERE event_id = ? AND response_status = 'not_going'",
        responseData.EventID,
    ).Scan(&notGoingCount)
    if err != nil {
        log.Printf("Error getting not going count: %v", err)
    }

    // Get user's nickname for the broadcast
    var userNickname string
    err = db.QueryRow("SELECT nickname FROM users WHERE user_id = ?", session.UserID).Scan(&userNickname)
    if err != nil {
        log.Printf("Error getting user nickname: %v", err)
        userNickname = "Unknown User"
    }

    // Broadcast the response update to all group members via WebSocket
    broadcastMsg := common.Message{
        Type: "groupEvent",
        Content: map[string]interface{}{
            "eventType": "eventResponse",
            "groupId":   responseData.GroupID,
            "eventId":   responseData.EventID,
            "userId":    session.UserID,
            "userName":  userNickname,
            "status":    newStatus,
            "goingCount": goingCount,
            "notGoingCount": notGoingCount,
        },
        SenderID:  session.UserID,
        CreatedAt: time.Now().Format(time.RFC3339),
    }

    // Broadcast to all connected clients who are members of this group
    events.BroadcastToGroupMembers(db, responseData.GroupID, broadcastMsg)
}

func GetGroupEvents(w http.ResponseWriter, r *http.Request, db *sql.DB) {
    w.Header().Set("Content-Type", "application/json")

    groupID := r.URL.Query().Get("groupId")
    if groupID == "" {
        log.Printf("No group ID provided for fetching events")
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error": "Group ID is required",
        })
        return
    }

    session, err := session.GetSession(r, db)
    if err != nil {
        log.Printf("Unauthorized attempt to view group events: %v", err)
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error": "Unauthorized",
        })
        return
    }

    // Check if user is a member of the group
    var isMember bool
    err = db.QueryRow(
        "SELECT EXISTS(SELECT 1 FROM group_memberships WHERE group_id = ? AND user_id = ? AND status = 'accepted')",
        groupID, session.UserID,
    ).Scan(&isMember)
    if err != nil {
        log.Printf("Error checking group membership: %v", err)
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error": "Error checking group membership",
        })
        return
    }

    // Only allow members to view events
    if !isMember {
        log.Printf("Non-member attempted to view events for group %s", groupID)
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error": "You must be a member of this group to view events",
            "events": []map[string]interface{}{},
        })
        return
    }

    rows, err := db.Query(`
        SELECT 
            e.event_id,
            e.title,
            e.description,
            e.event_date,
            e.created_at,
            u.nickname as creator_name,
            (SELECT COUNT(*) FROM event_responses WHERE event_id = e.event_id AND response_status = 'going') as going_count,
            (SELECT COUNT(*) FROM event_responses WHERE event_id = e.event_id AND response_status = 'not_going') as not_going_count,
            COALESCE(er.response_status, '') as user_response
        FROM group_events e
        JOIN users u ON e.creator_id = u.user_id
        LEFT JOIN event_responses er ON e.event_id = er.event_id AND er.user_id = ?
        WHERE e.group_id = ?
        ORDER BY e.event_date ASC`,
        session.UserID, groupID,
    )
    if err != nil {
        log.Printf("Error fetching group events: %v", err)
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error": "Failed to fetch events",
        })
        return
    }
    defer rows.Close()

    var events []map[string]interface{}
    for rows.Next() {
        var event struct {
            EventID      int
            Title       string
            Description string
            EventDate   time.Time
            CreatedAt   time.Time
            CreatorName string
            GoingCount  int
            NotGoingCount int
            UserResponse string
        }
        
        if err := rows.Scan(
            &event.EventID,
            &event.Title,
            &event.Description,
            &event.EventDate,
            &event.CreatedAt,
            &event.CreatorName,
            &event.GoingCount,
            &event.NotGoingCount,
            &event.UserResponse,
        ); err != nil {
            log.Printf("Error scanning event: %v", err)
            continue
        }

        events = append(events, map[string]interface{}{
            "eventId":      event.EventID,
            "title":       event.Title,
            "description": event.Description,
            "eventDate":   event.EventDate,
            "createdAt":   event.CreatedAt,
            "creatorName": event.CreatorName,
            "goingCount":  event.GoingCount,
            "notGoingCount": event.NotGoingCount,
            "userResponse": event.UserResponse,
        })
    }

    log.Printf("Fetched %d events for group %s", len(events), groupID)
    json.NewEncoder(w).Encode(map[string]interface{}{
        "success": true,
        "events":  events,
    })
}
