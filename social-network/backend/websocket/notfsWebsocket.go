package websocket

import (
	"encoding/json"
	"log"
	"sync"

	"github.com/gorilla/websocket"
	// "forum/backend/pkg/common"
	"social-network/backend/pkg/common"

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

type Notification struct {
	Type      NotificationType `json:"type"`
	FromUser  string          `json:"fromUser"`
	ToUser    string          `json:"toUser"`
	PostID    string          `json:"postId,omitempty"`
	CommentID string          `json:"commentId,omitempty"`
	Message   string          `json:"message"`
	Timestamp int64           `json:"timestamp"`
}

type Hub struct {
	Clients    map[*common.Client]bool
	Broadcast  chan []byte
	Register   chan *common.Client
	Unregister chan *common.Client
	Mu         sync.Mutex
}

func NewHub() *Hub {
	return &Hub{
		Clients:    make(map[*common.Client]bool),
		Broadcast:  make(chan []byte),
		Register:   make(chan *common.Client),
		Unregister: make(chan *common.Client),
	}
}

func (h *Hub) Run() {
	for {
		select {
		case client := <-h.Register:
			h.Mu.Lock()
			h.Clients[client] = true
			log.Printf("Client registered: %d", client.UserID)
			h.Mu.Unlock()

		case client := <-h.Unregister:
			h.Mu.Lock()
			if _, ok := h.Clients[client]; ok {
				delete(h.Clients, client)
				client.Connection.Close()
				log.Printf("Client unregistered: %d", client.UserID)
			}
			h.Mu.Unlock()

		case message := <-h.Broadcast:
			h.Mu.Lock()
			for client := range h.Clients {
				select {
				case err := <-h.writeMessage(client, message):
					if err != nil {
						log.Printf("Error broadcasting to client %d: %v", client.UserID, err)
						client.Connection.Close()
						delete(h.Clients, client)
					}
				default:
					// Non-blocking send
				}
			}
			h.Mu.Unlock()
		}
	}
}

func (h *Hub) writeMessage(client *common.Client, message []byte) chan error {
	done := make(chan error, 1)
	go func() {
		done <- client.Connection.WriteMessage(websocket.TextMessage, message)
	}()
	return done
}

func (h *Hub) SendNotificationToUser(notification Notification) {
	h.Mu.Lock()
	defer h.Mu.Unlock()

	message, err := json.Marshal(notification)
	if err != nil {
		log.Printf("Error marshaling notification: %v", err)
		return
	}

	log.Printf("Sending notification type %s from %s to %s", notification.Type, notification.FromUser, notification.ToUser)

	// Send to both the sender and receiver for follow/unfollow notifications
	if notification.Type == FollowNotification || notification.Type == UnfollowNotification {
		for client := range h.Clients {
			// Note: We need to update this logic to use UserID instead of Username
			// This is a placeholder and needs to be adjusted based on how usernames are stored
			// You may need to look up the username from the UserID
			select {
			case err := <-h.writeMessage(client, message):
				if err != nil {
					log.Printf("Error sending notification to user %d: %v", client.UserID, err)
					client.Connection.Close()
					delete(h.Clients, client)
				}
			default:
				// Non-blocking send
			}
		}
	} else {
		// For other notifications, send only to the target user
		for client := range h.Clients {
			// Note: We need to update this logic to use UserID instead of Username
			// This is a placeholder and needs to be adjusted based on how usernames are stored
			select {
			case err := <-h.writeMessage(client, message):
				if err != nil {
					log.Printf("Error sending notification to user %d: %v", client.UserID, err)
					client.Connection.Close()
					delete(h.Clients, client)
				}
			default:
				// Non-blocking send
			}
		}
	}
}

var GlobalHub = NewHub()

func init() {
	go GlobalHub.Run()
}