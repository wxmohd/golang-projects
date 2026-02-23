package routes

import (
	"database/sql"
	"encoding/json"
	// "fmt"
	"log"
	"net/http"
	// "os"
	"strings"
	"social-network/backend/pkg/auth"
	"social-network/backend/pkg/session"
	"social-network/backend/pkg/post"
	"social-network/backend/pkg/reactions"
	"social-network/backend/websocket"
	"social-network/backend/pkg/chat"
	"social-network/backend/pkg/follow"
	"social-network/backend/pkg/user"
	"social-network/backend/pkg/profile"
	"social-network/backend/pkg/group"




)

// SetupRoutes configures all HTTP routes for the application
func SetupRoutes(database *sql.DB) {
	// Serve static files
	http.Handle("/main.css", http.FileServer(http.Dir("temp")))

	// Serve avatar files from uploads directory
	http.Handle("/uploads/", http.StripPrefix("/uploads/", http.FileServer(http.Dir("./uploads"))))

	// Main page handler
	http.HandleFunc("/", ServeMainPage)

	// API Routes
	http.HandleFunc("/api/register", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		auth.HandleReg(w, r, database)
	})))

	http.HandleFunc("/api/check-email", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		auth.CheckEmailExists(w, r, database)
	})))

	http.HandleFunc("/api/check-nickname", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		auth.CheckNicknameExists(w, r, database)
	})))

	http.HandleFunc("/api/login", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		auth.HandleLogin(w, r, database)
	})))

	http.HandleFunc("/api/session", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		session.CheckSession(w, r, database)
	})))

	http.HandleFunc("/api/logout", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		session.HandleLogout(w, r, database)
	})))


	http.HandleFunc("/api/user/liked-posts", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		post.GetLikedPosts(w, r, database)
	})))

	
	http.HandleFunc("/api/posts", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		post.GetPosts(w, r, database)
	})))

	http.HandleFunc("/api/user/posts", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		post.GetUserPosts(w, r, database)
	})))

	http.HandleFunc("/api/posts/user/", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		userId := strings.TrimPrefix(r.URL.Path, "/api/posts/user/")
		q := r.URL.Query()
		q.Set("userId", userId)
		r.URL.RawQuery = q.Encode()
		post.GetUserPosts(w, r, database)
	})))

	http.HandleFunc("/api/posts/liked/", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		userId := strings.TrimPrefix(r.URL.Path, "/api/posts/liked/")
		q := r.URL.Query()
		q.Set("userId", userId)
		r.URL.RawQuery = q.Encode()
		reactions.HandleLikePost(w, r, database)
	})))

	http.HandleFunc("/api/posts/create", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		post.CreatePost(w, r, database)
	})))

	http.HandleFunc("/api/posts/upload-image", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		post.HandlePostImageUpload(w, r, database)
	})))

	http.HandleFunc("/api/comments", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		post.GetComments(w, r, database)
	})))

	http.HandleFunc("/api/comments/create", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		err := post.CreateComment(w, r, database)
		if err != nil {
			log.Printf("Error creating comment: %v", err)
		}
	})))

	http.HandleFunc("/api/feedback", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		reactions.FeedbackHandler(w, r, database)
	})))

	http.HandleFunc("/api/posts/like", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		reactions.HandleLikePost(w, r, database)
	})))

	http.HandleFunc("/api/posts/dislike", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		reactions.HandleDislikePost(w, r, database)
	})))

	http.HandleFunc("/api/comments/like", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		reactions.HandleLikeComment(w, r, database)
	})))

	http.HandleFunc("/api/comments/dislike", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		reactions.HandleDislikeComment(w, r, database)
	})))

	http.HandleFunc("/ws", func(w http.ResponseWriter, r *http.Request) {
		websocket.HandleWebSocket(w, r, database)
	})

	http.HandleFunc("/ws/chat", func(w http.ResponseWriter, r *http.Request) {
		websocket.HandleWebSocket(w, r, database)
	})

	http.HandleFunc("/ws/profile", func(w http.ResponseWriter, r *http.Request) {
		websocket.HandleProfileWebSocket(w, r, database)
	})

	http.HandleFunc("/api/notifications", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		chat.GetNotifications(w, r, database)
	})))

	http.HandleFunc("/api/notifications/read", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		chat.MarkNotificationAsRead(w, r, database)
	})))

	http.HandleFunc("/api/notifications/delete", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		chat.DeleteNotification(w, r, database)
	})))

	http.HandleFunc("/api/notifications/clear-by-sender", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		chat.ClearNotificationsBySender(w, r, database)
	})))

	http.HandleFunc("/api/notifications/sync-follow-requests", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		follow.SyncFollowRequestsHandler(w, r, database)
	})))

	http.HandleFunc("/api/user", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		session, err := session.GetSession(r, database)
		if err != nil {
			http.Error(w, "Unauthorized", http.StatusUnauthorized)
			return
		}
		json.NewEncoder(w).Encode(map[string]interface{}{
			"userId": session.UserID,
		})
	})))

	http.HandleFunc("/api/user/online", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		user.HandleSetUserOnline(w, r, database)
	})))

	http.HandleFunc("/api/user/offline", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		user.HandleSetUserOffline(w, r, database)
	})))

	http.HandleFunc("/api/messages/send", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		chat.HandleSendMessage(w, r, database)
	})))

	http.HandleFunc("/api/messages", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		chat.HandleGetMessages(w, r, database)
	})))

	http.HandleFunc("/api/messages/can-message", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		chat.CanMessageHandler(w, r, database)
	})))

	http.HandleFunc("/api/follow", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		follow.HandleFollow(w, r, database)
	})))

	http.HandleFunc("/api/follow/request", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		follow.HandleFollowRequest(w, r, database)
	})))

	http.HandleFunc("/api/follow/accept", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		follow.HandleAcceptFollowRequest(w, r, database)
	})))

	http.HandleFunc("/api/follow/reject", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		follow.HandleRejectFollowRequest(w, r, database)
	})))

	http.HandleFunc("/api/unfollow", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		follow.HandleUnfollow(w, r, database)
	})))

	http.HandleFunc("/api/follow/status", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		follow.GetFollowStatus(w, r, database)
	})))

	http.HandleFunc("/api/follow-requests", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		follow.GetFollowRequests(w, r, database)
	})))

	http.HandleFunc("/api/follow-requests/cancel", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		follow.CancelFollowRequest(w, r, database)
	})))

	http.HandleFunc("/api/follow-request/", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		// Extract action from URL path
		action := strings.TrimPrefix(r.URL.Path, "/api/follow-request/")
		if action != "accept" && action != "reject" {
			http.Error(w, "Invalid action", http.StatusBadRequest)
			return
		}
		follow.HandleFollowRequestResponse(w, r, database)
	})))

	http.HandleFunc("/api/followers", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		follow.GetUserFollowers(w, r, database)
	})))


	http.HandleFunc("/api/following", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		follow.GetFollowing(w, r, database)
	})))

	http.HandleFunc("/api/profile/visibility", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		profile.GetProfileVisibility(w, r, database)
	})))

	http.HandleFunc("/api/userlist", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		auth.GetUserList(w, r, database)
	})))

	http.HandleFunc("/api/users/", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		if strings.HasSuffix(r.URL.Path, "/followers") {
			username := strings.TrimSuffix(strings.TrimPrefix(r.URL.Path, "/api/users/"), "/followers")
			r.URL.Query().Set("username", username)
			follow.GetUserFollowers(w, r, database)
			return
		}
		// Handle other user routes...
	})))

	http.HandleFunc("/api/profile", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		if r.Method == "GET" {
			auth.GetUserProfile(w, r, database)
		} else if r.Method == "PUT" {
			profile.UpdateProfile(w, r, database)
		}
	})))

	http.HandleFunc("/api/user/profile", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		auth.GetUserProfile(w, r, database)
	})))

	http.HandleFunc("/api/user/update-profile", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		profile.UpdateProfile(w, r, database)
	})))

	http.HandleFunc("/api/users/search", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		auth.SearchUsers(w, r, database)
	})))

	http.HandleFunc("/api/group/events", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		group.GetGroupEvents(w, r, database)
	})))

	http.HandleFunc("/api/group/events/create", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		group.CreateGroupEvent(w, r, database)
	})))

	http.HandleFunc("/api/group/events/respond", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		group.RespondToEvent(w, r, database)
	})))

	// Group routes
	http.HandleFunc("/api/groups", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		if r.Method == http.MethodPost {
			group.CreateGroup(w, r, database)
			return
		}
		group.GetGroups(w, r, database)
	})))

	// Add endpoint for deleting a group
	http.HandleFunc("/api/groups/delete", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		group.DeleteGroup(w, r, database)
	})))

	// Add endpoint for kicking a member from a group
	http.HandleFunc("/api/groups/kick-member", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		group.KickGroupMember(w, r, database)
	})))

	http.HandleFunc("/api/groups/", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		path := strings.TrimPrefix(r.URL.Path, "/api/groups/")
		parts := strings.Split(path, "/")

		if len(parts) >= 2 && parts[1] == "members" {
			group.GetGroupMembers(w, r, database)
			return
		}

		// Handle group details request (single group by ID)
		if len(parts) == 1 && parts[0] != "" {
			// This is a request for a specific group by ID
			group.GetGroupDetails(w, r, database)
			return
		}

		// Handle other group-specific routes here if needed
		http.NotFound(w, r)
	})))

	http.HandleFunc("/api/groups/join", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		group.RequestToJoinGroup(w, r, database)
	})))

	http.HandleFunc("/api/groups/requests", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		if r.Method == http.MethodGet {
			group.GetGroupJoinRequests(w, r, database)
			return
		}
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
	})))

	http.HandleFunc("/api/groups/requests/accept", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		group.AcceptJoinRequest(w, r, database)
	})))

	http.HandleFunc("/api/groups/requests/reject", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		group.RejectJoinRequest(w, r, database)
	})))

	http.HandleFunc("/api/groups/invite", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		group.InviteToGroup(w, r, database)
	})))

	http.HandleFunc("/api/groups/invitations", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		group.GetUserInvitations(w, r, database)
	})))

	http.HandleFunc("/api/groups/invitations/respond", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		group.RespondToInvitation(w, r, database)
	})))

	// Add endpoint for leaving a group
	http.HandleFunc("/api/groups/leave", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		group.LeaveGroup(w, r, database)
	})))

	// Group post routes
	http.HandleFunc("/api/groups/posts/create", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		group.CreateGroupPost(w, r, database)
	})))

	http.HandleFunc("/api/groups/posts/react", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		reactions.HandleGroupPostReaction(w, r, database)
	})))

	http.HandleFunc("/api/groups/posts", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		group.GetGroupPosts(w, r, database)
	})))

	// Group comments routes - simplified
	http.HandleFunc("/api/groups/comments/create", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		group.CreateGroupComment(w, r, database)
	})))

	http.HandleFunc("/api/groups/comments/react", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		reactions.HandleGroupCommentReaction(w, r, database)
	})))

	http.HandleFunc("/api/groups/comments/", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		// Extract post ID from the URL
		postId := strings.TrimPrefix(r.URL.Path, "/api/groups/comments/")
		if postId != "" {
			q := r.URL.Query()
			q.Set("postId", postId)
			r.URL.RawQuery = q.Encode()
		}
		group.GetGroupComments(w, r, database)
	})))

	// Group events routes
	http.HandleFunc("/api/groups/events/create", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		group.CreateGroupEvent(w, r, database)
	})))

	http.HandleFunc("/api/groups/events/respond", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		group.RespondToEvent(w, r, database)
	})))

	http.HandleFunc("/api/groups/events", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		group.GetGroupEvents(w, r, database)
	})))

	// Group chat endpoints
	http.HandleFunc("/api/chat/group/", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		log.Printf("Group chat request received: %s %s", r.Method, r.URL.Path)

		// Extract group ID and check if it's a messages endpoint
		pathParts := strings.Split(strings.TrimPrefix(r.URL.Path, "/api/chat/group/"), "/")
		log.Printf("Path parts after trim: %v", pathParts)

		if len(pathParts) >= 2 && pathParts[1] == "messages" {
			if r.Method == "GET" {
				group.GetGroupMessages(w, r, database)
			} else if r.Method == "POST" {
				group.SendGroupMessage(w, r, database)
			} else {
				w.WriteHeader(http.StatusMethodNotAllowed)
			}
		} else {
			log.Printf("Invalid group chat path: %s", r.URL.Path)
			http.NotFound(w, r)
		}
	})))
}

// ServeMainPage serves the main HTML page
func ServeMainPage(w http.ResponseWriter, r *http.Request) {
	http.ServeFile(w, r, "temp/index.html")
}

// corsHandler adds CORS headers to responses
func corsHandler(handler http.HandlerFunc) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Access-Control-Allow-Origin", "http://localhost:3000")
		w.Header().Set("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS")
		w.Header().Set("Access-Control-Allow-Headers", "Content-Type, Authorization, Cookie")
		w.Header().Set("Access-Control-Allow-Credentials", "true")

		if r.Method == "OPTIONS" {
			w.WriteHeader(http.StatusOK)
			return
		}

		handler(w, r)
	}
}

// logRequest logs HTTP requests
func logRequest(handler http.HandlerFunc) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		log.Printf("%s %s", r.Method, r.URL.Path)
		handler(w, r)
	}
}

// enableCors adds CORS headers to a response writer
func enableCors(w *http.ResponseWriter) {
	(*w).Header().Set("Access-Control-Allow-Origin", "*")
}