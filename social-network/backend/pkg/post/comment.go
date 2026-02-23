package post

import (
	"net/http"
	"strconv"
	"strings"

	// "html"
	"database/sql"
	"encoding/json"
	"fmt"
	// "forum/backend/pkg/session"
	// "forum/backend/pkg/auth"
	"social-network/backend/pkg/session"
	"social-network/backend/pkg/auth"



)

func CreateComment(w http.ResponseWriter, r *http.Request, db *sql.DB) error {
	w.Header().Set("Content-Type", "application/json")

	if r.Method != http.MethodPost {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Invalid request method",
		})
		return fmt.Errorf("Invalid request method")
	}

	// Get user from session
	session, err := session.GetSession(r, db)
	if err != nil {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Unauthorized",
		})
		return fmt.Errorf("Unauthorized: %v", err)
	}

	var data struct {
		PostID  int    `json:"postId"`
		Content string `json:"content"`
	}

	if err := json.NewDecoder(r.Body).Decode(&data); err != nil {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Invalid request format",
		})
		return fmt.Errorf("Invalid request format: %v", err)
	}

	content := strings.TrimSpace(data.Content)
	if content == "" {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Comment content cannot be empty",
		})
		return fmt.Errorf("Comment content cannot be empty")
	}

	// Get user info
	_, err = auth.GetUserByID(db, session.UserID)
	if err != nil {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Failed to get user info",
		})
		return fmt.Errorf("Failed to get user info: %v", err)
	}

	// Insert comment
	result, err := db.Exec(`
        INSERT INTO comments (post_id, user_id, content, created_at)
        VALUES (?, ?, ?, CURRENT_TIMESTAMP)
    `, data.PostID, session.UserID, content)
	if err != nil {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Failed to create comment",
		})
		return fmt.Errorf("Failed to create comment: %v", err)
	}

	commentID, _ := result.LastInsertId()

	// Get the newly created comment with user info
	var comment struct {
		CommentID int    `json:"commentId"`
		UserID    int    `json:"userId"`
		Content   string `json:"content"`
		CreatedAt string `json:"createdAt"`
		Username  string `json:"username"`
		Avatar    string `json:"avatar"`
	}

	err = db.QueryRow(`
        SELECT c.comment_id, c.user_id, c.content, c.created_at, u.nickname as username, u.avatar
        FROM comments c
        JOIN users u ON c.user_id = u.user_id
        WHERE c.comment_id = ?
    `, commentID).Scan(&comment.CommentID, &comment.UserID, &comment.Content, &comment.CreatedAt, &comment.Username, &comment.Avatar)
	if err != nil {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Failed to fetch created comment",
		})
		return fmt.Errorf("Failed to fetch created comment: %v", err)
	}

	json.NewEncoder(w).Encode(map[string]interface{}{
		"success": true,
		"comment": comment,
	})
	return nil
}

func GetCommentsByPostID(postID int, db *sql.DB) ([]map[string]interface{}, error) {
	rows, err := db.Query(`
        SELECT 
            c.comment_id, 
            c.user_id, 
            c.content, 
            c.created_at, 
            u.nickname as username, 
            u.avatar,
            (SELECT COUNT(*) FROM comment_likes WHERE comment_id = c.comment_id AND is_like = true) as like_count,
            (SELECT COUNT(*) FROM comment_likes WHERE comment_id = c.comment_id AND is_like = false) as dislike_count
        FROM comments c
        JOIN users u ON c.user_id = u.user_id
        WHERE c.post_id = ?
        ORDER BY c.created_at DESC
    `, postID)
	if err != nil {
		return nil, fmt.Errorf("Failed to get comments: %v", err)
	}
	defer rows.Close()

	var comments []map[string]interface{}
	for rows.Next() {
		var comment struct {
			CommentID    int    `json:"commentId"`
			UserID       int    `json:"userId"`
			Content      string `json:"content"`
			CreatedAt    string `json:"createdAt"`
			Username     string `json:"username"`
			Avatar       string `json:"avatar"`
			LikeCount    int    `json:"likeCount"`
			DislikeCount int    `json:"dislikeCount"`
		}

		err := rows.Scan(
			&comment.CommentID,
			&comment.UserID,
			&comment.Content,
			&comment.CreatedAt,
			&comment.Username,
			&comment.Avatar,
			&comment.LikeCount,
			&comment.DislikeCount,
		)
		if err != nil {
			return nil, fmt.Errorf("Failed to scan comment: %v", err)
		}

		comments = append(comments, map[string]interface{}{
			"commentId":    comment.CommentID,
			"userId":       comment.UserID,
			"content":      comment.Content,
			"createdAt":    comment.CreatedAt,
			"username":     comment.Username,
			"avatar":       comment.Avatar,
			"likeCount":    comment.LikeCount,
			"dislikeCount": comment.DislikeCount,
		})
	}

	return comments, nil
}

func GetComments(w http.ResponseWriter, r *http.Request, db *sql.DB) {
	w.Header().Set("Content-Type", "application/json")

	if r.Method != http.MethodGet {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Invalid request method",
		})
		return
	}

	postIDStr := r.URL.Query().Get("postId")
	if postIDStr == "" {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Post ID is required",
		})
		return
	}

	postID, err := strconv.Atoi(postIDStr)
	if err != nil {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Invalid post ID",
		})
		return
	}

	comments, err := GetCommentsByPostID(postID, db)
	if err != nil {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   err.Error(),
		})
		return
	}

	json.NewEncoder(w).Encode(map[string]interface{}{
		"success":  true,
		"comments": comments,
	})
}
