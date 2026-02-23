package notifications

import (
	"fmt"
	"net/http"
	"sync"
	"time"

	"social-network/backend/websocket"
	"social-network/backend/pkg/common"

	gorillawebsocket "github.com/gorilla/websocket"
)

type NotificationType string

const (
	LikeNotification      NotificationType = "like"
	DislikeNotification   NotificationType = "dislike"
	CommentNotification   NotificationType = "comment"
	FollowNotification    NotificationType = "follow"
	UnfollowNotification  NotificationType = "unfollow"
	FollowRequestNotification NotificationType = "follow_request"
)


type NotificationData struct {
	ID        string           `json:"id"`
	Type      NotificationType `json:"type"`
	FromUser  string          `json:"fromUser"`
	ToUser    string          `json:"toUser"`
	PostID    string          `json:"postId,omitempty"`
	CommentID string          `json:"commentId,omitempty"`
	Message   string          `json:"message"`
	Timestamp int64           `json:"timestamp"`
	IsRead    bool            `json:"isRead"`
}

// SendNotification sends a real-time notification via WebSocket
func SendNotification(notification NotificationData) {
	wsNotification := websocket.Notification{
		Type:      websocket.NotificationType(notification.Type),
		FromUser:  notification.FromUser,
		ToUser:    notification.ToUser,
		PostID:    notification.PostID,
		CommentID: notification.CommentID,
		Message:   notification.Message,
		Timestamp: time.Now().Unix(),
	}

	websocket.GlobalHub.SendNotificationToUser(wsNotification)
}

func SendFollowNotification(fromUser, toUser string, isFollow bool) {
	notificationType := FollowNotification
	if !isFollow {
		notificationType = UnfollowNotification
	}

	notification := NotificationData{
		Type:      notificationType,
		FromUser:  fromUser,
		ToUser:    toUser,
		Message:   fmt.Sprintf("%s %s you", fromUser, map[bool]string{true: "followed", false: "unfollowed"}[isFollow]),
		Timestamp: time.Now().Unix(),
	}

	SendNotification(notification)
}

var upgrader = gorillawebsocket.Upgrader{
	ReadBufferSize:  1024,
	WriteBufferSize: 1024,
	CheckOrigin: func(r *http.Request) bool {
		return true // In production, implement proper origin checking
	},
}

func HandleWebSocketConnection(w http.ResponseWriter, r *http.Request) {
	conn, err := upgrader.Upgrade(w, r, nil)
	if err != nil {
		http.Error(w, "Could not upgrade connection", http.StatusInternalServerError)
		return
	}

	username := r.URL.Query().Get("username")
	if username == "" {
		conn.Close()
		return
	}

	client := &common.Client{
		UserID:     0, // Using 0 as placeholder, similar to original ID
		Connection: conn,
		SessionID:  username,
		Groups:     make(map[int]bool),
		Mu:         sync.RWMutex{},
	}

	websocket.GlobalHub.Register <- client

	// Keep connection alive and handle incoming messages
	for {
		_, _, err := conn.ReadMessage()
		if err != nil {
			websocket.GlobalHub.Unregister <- client
			break
		}
	}
}

