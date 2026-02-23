package post

import (
	"database/sql"
	"encoding/json"
	"fmt"
	// "forum/backend/pkg/common"
	// "forum/backend/pkg/session"
	"io"
	"log"
	"net/http"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"time"
	// "forum/backend/pkg/events"
	// "forum/backend/pkg/auth"

	"social-network/backend/pkg/session"
	"social-network/backend/pkg/common"
	"social-network/backend/pkg/events"
	"social-network/backend/pkg/auth"

)

func CreatePost(w http.ResponseWriter, r *http.Request, db *sql.DB) {
	w.Header().Set("Content-Type", "application/json")

	if r.Method != http.MethodPost {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Method not allowed",
		})
		return
	}

	sessionObj, err := session.GetSession(r, db)
	if err != nil {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Unauthorized",
		})
		return
	}

	var postData struct {
		Content          string   `json:"content"`
		Categories       []string `json:"catCont"`
		PrivacyLevel     string   `json:"privacyLevel"`
		SelectedFollowers []int    `json:"selectedFollowers"`
	}

	if err := json.NewDecoder(r.Body).Decode(&postData); err != nil {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Invalid request format",
		})
		return
	}

	postContent := strings.TrimSpace(postData.Content)
	if postContent == "" {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "No post content",
		})
		return
	}

	// Validate privacy level
	if postData.PrivacyLevel == "private" && len(postData.SelectedFollowers) == 0 {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Private posts must have selected viewers",
		})
		return
	}

	// Set default privacy level to public if not provided
	if postData.PrivacyLevel == "" {
		postData.PrivacyLevel = "public"
	}

	post := &common.Post{
		UserID:       sessionObj.UserID,
		PostContent:  postContent,
		CreatedAt:    time.Now(),
		PrivacyLevel: postData.PrivacyLevel,
	}

	lastInsertID, err := InsertPost(post, db)
	if err != nil {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Error creating post",
		})
		return
	}

	// Handle private post viewers
	if postData.PrivacyLevel == "private" {
		for _, viewerID := range postData.SelectedFollowers {
			_, err := db.Exec(
				"INSERT INTO private_post_viewers (post_id, viewer_id) VALUES (?, ?)",
				lastInsertID,
				viewerID,
			)
			if err != nil {
				log.Printf("Error adding viewer %d to post %d: %v", viewerID, lastInsertID, err)
			}
		}
	}

	// Handle categories as before
	for _, category := range postData.Categories {
		postCategory := &common.PostCategory{
			PostID:     int(lastInsertID),
			CategoryID: getCategoryID(category, db),
		}
		err = InsertPostCategory(postCategory, db)
		if err != nil {
			log.Printf("Error inserting post category: %v", err)
		}
	}

	user, err := auth.GetUserByID(db, post.UserID)
	if err != nil {
		log.Printf("Error getting user info: %v", err)
	}

	newPostMessage := common.Message{
		Type: "new_post",
		Content: map[string]interface{}{
			"post": map[string]interface{}{
				"PostID":      lastInsertID,
				"UserID":      post.UserID,
				"PostContent": post.PostContent,
				"CreatedAt":   post.CreatedAt,
				"Username":    user.NickName,
				"Avatar":      user.Avatar,
			},
		},
	}

	events.BroadcastToAll(newPostMessage)

	json.NewEncoder(w).Encode(map[string]interface{}{
		"success": true,
		"message": "Post created successfully",
		"postId":  lastInsertID,
	})
}

func InsertPost(post *common.Post, db *sql.DB) (int64, error) {
	stmt, err := db.Prepare("INSERT INTO posts (user_id, post_content, post_created_at, privacy_level) VALUES (?, ?, ?, ?)")
	if err != nil {
		return 0, err
	}
	defer stmt.Close()

	result, err := stmt.Exec(post.UserID, post.PostContent, post.CreatedAt, post.PrivacyLevel)
	if err != nil {
		return 0, err
	}

	return result.LastInsertId()
}

func GetPosts(w http.ResponseWriter, r *http.Request, db *sql.DB) {
	w.Header().Set("Content-Type", "application/json")

	requesterID := r.URL.Query().Get("requesterId")
	if requesterID == "" {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Requester ID is required",
		})
		return
	}

	// Simplified query to just get public posts and user's own posts for now
	query := `
		SELECT 
			p.post_id,
			p.user_id,
			p.post_content,
			COALESCE(pi.image_path, '') as image_path,
			p.post_created_at,
			p.privacy_level,
			u.nickname,
			COALESCE(u.avatar, '') as avatar,
			(SELECT COUNT(*) FROM post_likes WHERE post_id = p.post_id) as like_count,
			(SELECT COUNT(*) FROM post_dislikes WHERE post_id = p.post_id) as dislike_count,
			(SELECT COUNT(*) FROM comments WHERE post_id = p.post_id) as comment_count,
			CASE WHEN pl.post_id IS NOT NULL THEN 1 ELSE 0 END as is_liked,
			CASE WHEN pd.post_id IS NOT NULL THEN 1 ELSE 0 END as is_disliked
		FROM posts p
		INNER JOIN users u ON p.user_id = u.user_id
		LEFT JOIN post_images pi ON p.post_id = pi.post_id
		LEFT JOIN post_likes pl ON p.post_id = pl.post_id AND pl.user_id = ?
		LEFT JOIN post_dislikes pd ON p.post_id = pd.post_id AND pd.user_id = ?
		WHERE (
			p.privacy_level = 'public'
			OR p.user_id = ?  -- Viewing own profile, show all posts
			OR (
				p.privacy_level = 'almost-private'
				AND EXISTS (
					SELECT 1 FROM followers 
					WHERE follower_id = ? 
					AND followed_id = p.user_id 
					AND status = 'accepted'
				)
			)
			OR (
				p.privacy_level = 'private'
				AND EXISTS (
					SELECT 1 FROM private_post_viewers 
					WHERE post_id = p.post_id 
					AND viewer_id = ?
				)
			)
		)
		ORDER BY p.post_created_at DESC
	`

	rows, err := db.Query(query, requesterID, requesterID, requesterID, requesterID, requesterID)
	if err != nil {
		log.Printf("Error executing query: %v", err)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Error fetching posts: " + err.Error(),
		})
		return
	}
	defer rows.Close()

	var posts []map[string]interface{}

	for rows.Next() {
		var p common.Post
		var u common.User
		var imagePath, avatar sql.NullString
		var likeCount, dislikeCount, commentCount int
		var isLiked, isDisliked bool

		if err := rows.Scan(
			&p.PostID,
			&p.UserID,
			&p.PostContent,
			&imagePath,
			&p.CreatedAt,
			&p.PrivacyLevel,
			&u.NickName,
			&avatar,
			&likeCount,
			&dislikeCount,
			&commentCount,
			&isLiked,
			&isDisliked,
		); err != nil {
			log.Printf("Error scanning post: %v", err)
			continue
		}

		post := map[string]interface{}{
			"postId":       fmt.Sprintf("%d", p.PostID), // Convert to string as required by frontend
			"userId":       p.UserID,
			"content":      p.PostContent,
			"createdAt":    p.CreatedAt,
			"username":     u.NickName,
			"likeCount":    likeCount,
			"dislikeCount": dislikeCount,
			"commentCount": commentCount,
			"isLiked":     isLiked,
			"isDisliked":  isDisliked,
			"privacyLevel": p.PrivacyLevel,
			"comments":     []map[string]interface{}{}, // Initialize empty comments array
		}

		// Get comments for this post
		commentRows, err := db.Query(`
			SELECT 
				c.comment_id,
				c.content,
				c.created_at,
				u.nickname,
				(SELECT COUNT(*) FROM comment_likes WHERE comment_id = c.comment_id) as like_count,
				(SELECT COUNT(*) FROM comment_dislikes WHERE comment_id = c.comment_id) as dislike_count,
				CASE WHEN cl.comment_id IS NOT NULL THEN 1 ELSE 0 END as is_liked,
				CASE WHEN cd.comment_id IS NOT NULL THEN 1 ELSE 0 END as is_disliked
			FROM comments c
			INNER JOIN users u ON c.user_id = u.user_id
			LEFT JOIN comment_likes cl ON c.comment_id = cl.comment_id AND cl.user_id = ?
			LEFT JOIN comment_dislikes cd ON c.comment_id = cd.comment_id AND cd.user_id = ?
			WHERE c.post_id = ?
			ORDER BY c.created_at ASC
		`, requesterID, requesterID, p.PostID)

		if err != nil {
			log.Printf("Error fetching comments for post %d: %v", p.PostID, err)
		} else {
			defer commentRows.Close()
			var comments []map[string]interface{}

			for commentRows.Next() {
				var (
					commentID                                  int64
					content, username                         string
					createdAt                                time.Time
					likeCount, dislikeCount                  int
					isLiked, isDisliked                      bool
				)

				if err := commentRows.Scan(&commentID, &content, &createdAt, &username, &likeCount, &dislikeCount, &isLiked, &isDisliked); err != nil {
					log.Printf("Error scanning comment: %v", err)
					continue
				}

				comments = append(comments, map[string]interface{}{
					"commentId":    strconv.FormatInt(commentID, 10),
					"content":      content,
					"username":     username,
					"createdAt":    createdAt.Format(time.RFC3339),
					"likeCount":    likeCount,
					"dislikeCount": dislikeCount,
					"isLiked":      isLiked,
					"isDisliked":   isDisliked,
				})
			}

			post["comments"] = comments
		}

		if imagePath.Valid {
			post["imagePath"] = imagePath.String
		} else {
			post["imagePath"] = nil
		}

		if avatar.Valid {
			post["avatar"] = avatar.String
		} else {
			post["avatar"] = nil
		}

		posts = append(posts, post)
	}

	if err = rows.Err(); err != nil {
		log.Printf("Error iterating posts: %v", err)
	}

	json.NewEncoder(w).Encode(map[string]interface{}{
		"success": true,
		"posts":   posts,
	})
}

func GetUserPosts(w http.ResponseWriter, r *http.Request, db *sql.DB) {
	w.Header().Set("Content-Type", "application/json")

	if r.Method != http.MethodGet {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Method not allowed",
		})
		return
	}

	// Get user ID from URL path
	userID := r.URL.Query().Get("userId")
	if userID == "" {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "User ID is required",
		})
		return
	}

	// Get session to check if the requester is authorized
	session, err := session.GetSession(r, db)
	if err != nil {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Unauthorized",
		})
		return
	}

	// Check if the requester is viewing their own profile
	isOwnProfile := fmt.Sprintf("%d", session.UserID) == userID

	// Check follow status if not viewing own profile
	// var followStatus string
	if !isOwnProfile {
		var status sql.NullString
		err := db.QueryRow(`
            SELECT status 
            FROM followers 
            WHERE follower_id = ? AND followed_id = ?
        `, session.UserID, userID).Scan(&status)

		if err != nil && err != sql.ErrNoRows {
			log.Printf("Error checking follow status: %v", err)
			json.NewEncoder(w).Encode(map[string]interface{}{
				"success": false,
				"error":   "Failed to check follow status",
			})
			return
		}

		if status.Valid {
			// followStatus = status.String
		}
	}

	query := `
		SELECT 
			p.post_id,
			p.user_id,
			p.post_content,
			pi.image_path,
			p.post_created_at,
			p.privacy_level,
			u.nickname,
			u.avatar,
			(SELECT COUNT(*) FROM post_likes WHERE post_id = p.post_id) as like_count,
			(SELECT COUNT(*) FROM post_dislikes WHERE post_id = p.post_id) as dislike_count,
			(SELECT COUNT(*) FROM comments WHERE post_id = p.post_id) as comment_count,
			CASE WHEN pl.post_id IS NOT NULL THEN 1 ELSE 0 END as is_liked,
			CASE WHEN pd.post_id IS NOT NULL THEN 1 ELSE 0 END as is_disliked
		FROM posts p
		INNER JOIN users u ON p.user_id = u.user_id
		LEFT JOIN post_images pi ON p.post_id = pi.post_id
		LEFT JOIN post_likes pl ON p.post_id = pl.post_id AND pl.user_id = ?
		LEFT JOIN post_dislikes pd ON p.post_id = pd.post_id AND pd.user_id = ?
		WHERE p.user_id = ?
		AND (
			p.privacy_level = 'public'
			OR p.user_id = ?  -- Show all posts if viewing own profile
			OR (
				p.privacy_level = 'almost-private'
				AND EXISTS (
					SELECT 1 FROM followers 
					WHERE follower_id = ? 
					AND followed_id = p.user_id 
					AND status = 'accepted'
				)
			)
		)
		ORDER BY p.post_created_at DESC`

	rows, err := db.Query(query, session.UserID, session.UserID, userID, session.UserID, session.UserID)
	if err != nil {
		log.Printf("Error executing query: %v", err)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Error fetching posts: " + err.Error(),
		})
		return
	}
	defer rows.Close()

	var posts []map[string]interface{}
	for rows.Next() {
		var post struct {
			ID           int            `db:"post_id"`
			UserID       int            `db:"user_id"`
			Content      string         `db:"post_content"`
			ImageURL     sql.NullString `db:"image_path"`
			CreatedAt    time.Time      `db:"post_created_at"`
			PrivacyLevel string         `db:"privacy_level"`
			Username     string         `db:"nickname"`
			AvatarURL    sql.NullString `db:"avatar"`
			LikeCount    int            `db:"like_count"`
			DislikeCount int            `db:"dislike_count"`
			CommentCount int            `db:"comment_count"`
			IsLiked      bool           `db:"is_liked"`
			IsDisliked   bool           `db:"is_disliked"`
		}

		err := rows.Scan(
			&post.ID,
			&post.UserID,
			&post.Content,
			&post.ImageURL,
			&post.CreatedAt,
			&post.PrivacyLevel,
			&post.Username,
			&post.AvatarURL,
			&post.LikeCount,
			&post.DislikeCount,
			&post.CommentCount,
			&post.IsLiked,
			&post.IsDisliked,
		)
		if err != nil {
			log.Printf("Error scanning post: %v", err)
			continue
		}

		postMap := map[string]interface{}{
			"post_id":         post.ID,
			"user_id":         post.UserID,
			"post_content":    post.Content,
			"image_path":      post.ImageURL.String,
			"post_created_at": post.CreatedAt.Format(time.RFC3339),
			"privacy_level":   post.PrivacyLevel,
			"nickname":        post.Username,
			"avatar":          post.AvatarURL.String,
			"like_count":      post.LikeCount,
			"dislike_count":   post.DislikeCount,
			"comment_count":   post.CommentCount,
			"user_liked":      post.IsLiked,
			"user_disliked":   post.IsDisliked,
		}

		// Get post categories
		categories, err := GetCategoriesByPostID(int(post.ID), db)
		if err != nil {
			log.Printf("Error getting categories for post %d: %v", post.ID, err)
		}
		postMap["categories"] = categories

		posts = append(posts, postMap)
	}

	json.NewEncoder(w).Encode(map[string]interface{}{
		"success": true,
		"posts":   posts,
	})
}

func HandlePostImageUpload(w http.ResponseWriter, r *http.Request, db *sql.DB) {
	w.Header().Set("Content-Type", "application/json")

	if r.Method != http.MethodPost {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Method not allowed",
		})
		return
	}

	// Check session
	_, err := session.GetSession(r, db)
	if err != nil {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Unauthorized",
		})
		return
	}

	// Parse multipart form
	err = r.ParseMultipartForm(10 << 20) // 10 MB max
	if err != nil {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Failed to parse form: " + err.Error(),
		})
		return
	}

	// Get post ID
	postIDStr := r.FormValue("postId")
	if postIDStr == "" {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Post ID is required",
		})
		return
	}

	// Get the file from form data
	file, handler, err := r.FormFile("image")
	if err != nil {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Failed to get file: " + err.Error(),
		})
		return
	}
	defer file.Close()

	// Validate file type
	if !strings.HasPrefix(handler.Header.Get("Content-Type"), "image/") {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "File must be an image",
		})
		return
	}

	// Get current working directory
	currentDir, err := os.Getwd()
	if err != nil {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Failed to get working directory: " + err.Error(),
		})
		return
	}

	// Create uploads directory relative to current directory
	uploadDir := filepath.Join(currentDir, "uploads", "posts")
	err = os.MkdirAll(uploadDir, 0o755)
	if err != nil {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Failed to create upload directory: " + err.Error(),
		})
		return
	}

	// Create unique filename with timestamp and random string
	timestamp := time.Now().UnixNano()
	randomStr := fmt.Sprintf("%d", timestamp)
	ext := filepath.Ext(handler.Filename)
	filename := fmt.Sprintf("%s%s", randomStr, ext)

	// Use relative path for database storage
	relativePath := filepath.Join("uploads", "posts", filename)
	// Use absolute path for file operations
	absolutePath := filepath.Join(currentDir, relativePath)

	// Create the file
	dst, err := os.Create(absolutePath)
	if err != nil {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Failed to create file: " + err.Error(),
		})
		return
	}
	defer dst.Close()

	// Copy the uploaded file to the created file on the filesystem
	if _, err := io.Copy(dst, file); err != nil {
		// Clean up the file if copy fails
		os.Remove(absolutePath)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Failed to save file: " + err.Error(),
		})
		return
	}

	// Save image info to database using relative path
	_, err = db.Exec(`
        INSERT INTO post_images (post_id, image_path)
        VALUES (?, ?)
    `, postIDStr, relativePath)
	if err != nil {
		// Clean up the file if database insert fails
		os.Remove(absolutePath)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Failed to save image info to database: " + err.Error(),
		})
		return
	}

	json.NewEncoder(w).Encode(map[string]interface{}{
		"success":  true,
		"filepath": relativePath,
	})
}

func HandleAddComment(w http.ResponseWriter, r *http.Request, db *sql.DB) {
	w.Header().Set("Content-Type", "application/json")

	if r.Method != http.MethodPost {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Method not allowed",
		})
		return
	}

	// Get user from session
	session, err := session.GetSession(r, db)
	if err != nil {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Unauthorized",
		})
		return
	}

	var data struct {
		PostID  string `json:"postId"`
		Content string `json:"content"`
	}

	if err := json.NewDecoder(r.Body).Decode(&data); err != nil {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Invalid request format",
		})
		return
	}

	// Convert postId to int
	postID, err := strconv.Atoi(data.PostID)
	if err != nil {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Invalid post ID format",
		})
		return
	}

	// Check if post exists and is accessible to the user
	var postExists bool
	err = db.QueryRow(`
		SELECT EXISTS (
			SELECT 1 FROM posts p
			WHERE p.post_id = ? AND (
				p.privacy_level = 'public'
				OR p.user_id = ?
				OR (
					p.privacy_level = 'almost-private'
					AND EXISTS (
						SELECT 1 FROM followers 
						WHERE follower_id = ? 
						AND followed_id = p.user_id 
						AND status = 'accepted'
					)
				)
				OR (
					p.privacy_level = 'private'
					AND EXISTS (
						SELECT 1 FROM private_post_viewers
						WHERE post_id = p.post_id
						AND viewer_id = ?
					)
				)
			)
		)
	`, postID, session.UserID, session.UserID, session.UserID).Scan(&postExists)

	if err != nil {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Failed to check post access",
		})
		return
	}

	if !postExists {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Post not found or not accessible",
		})
		return
	}

	// Validate content
	if strings.TrimSpace(data.Content) == "" {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Comment content cannot be empty",
		})
		return
	}

	// Insert comment
	stmt, err := db.Prepare(`
		INSERT INTO comments (post_id, user_id, content, created_at)
		VALUES (?, ?, ?, CURRENT_TIMESTAMP)
	`)
	if err != nil {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Failed to prepare comment insertion",
		})
		return
	}
	defer stmt.Close()

	result, err := stmt.Exec(postID, session.UserID, data.Content)
	if err != nil {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Failed to insert comment",
		})
		return
	}

	commentID, err := result.LastInsertId()
	if err != nil {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Failed to get comment ID",
		})
		return
	}

	// Get user info for response
	var username string
	err = db.QueryRow("SELECT nickname FROM users WHERE user_id = ?", session.UserID).Scan(&username)
	if err != nil {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Failed to get user info",
		})
		return
	}

	// Return success with comment data
	json.NewEncoder(w).Encode(map[string]interface{}{
		"success": true,
		"comment": map[string]interface{}{
			"commentId":    strconv.FormatInt(commentID, 10),
			"content":      data.Content,
			"username":     username,
			"createdAt":    time.Now().Format(time.RFC3339),
			"likeCount":    0,
			"dislikeCount": 0,
			"isLiked":      false,
			"isDisliked":   false,
		},
	})
}


func GetLikedPosts(w http.ResponseWriter, r *http.Request, db *sql.DB) {
	w.Header().Set("Content-Type", "application/json")

	if r.Method != http.MethodGet {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Method not allowed",
		})
		return
	}

	// Get user ID from URL path
	userID := r.URL.Query().Get("userId")
	if userID == "" {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "User ID is required",
		})
		return
	}

	// Get session to check if the requester is authorized
	session, err := session.GetSession(r, db)
	if err != nil {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Unauthorized",
		})
		return
	}

	// Check if the requester is viewing their own profile
	isOwnProfile := fmt.Sprintf("%d", session.UserID) == userID

	// Check follow status if not viewing own profile
	if !isOwnProfile {
		var status sql.NullString
		err := db.QueryRow(`
            SELECT status 
            FROM followers 
            WHERE follower_id = ? AND followed_id = ?
        `, session.UserID, userID).Scan(&status)

		if err != nil && err != sql.ErrNoRows {
			log.Printf("Error checking follow status: %v", err)
			json.NewEncoder(w).Encode(map[string]interface{}{
				"success": false,
				"error":   "Failed to check follow status",
			})
			return
		}
	}

	// Query to get all posts that the user has liked
	query := `
		SELECT 
			p.post_id,
			p.user_id,
			p.post_content,
			pi.image_path,
			p.post_created_at,
			p.privacy_level,
			u.nickname,
			u.avatar,
			(SELECT COUNT(*) FROM post_likes WHERE post_id = p.post_id) as like_count,
			(SELECT COUNT(*) FROM post_dislikes WHERE post_id = p.post_id) as dislike_count,
			(SELECT COUNT(*) FROM comments WHERE post_id = p.post_id) as comment_count,
			1 as is_liked, -- These are all liked posts
			CASE WHEN pd.post_id IS NOT NULL THEN 1 ELSE 0 END as is_disliked
		FROM posts p
		INNER JOIN post_likes pl ON p.post_id = pl.post_id
		INNER JOIN users u ON p.user_id = u.user_id
		LEFT JOIN post_images pi ON p.post_id = pi.post_id
		LEFT JOIN post_dislikes pd ON p.post_id = pd.post_id AND pd.user_id = ?
		WHERE pl.user_id = ?
		AND (
			p.privacy_level = 'public'
			OR p.user_id = ?  -- Show all posts if viewing own profile
			OR (
				p.privacy_level = 'almost-private'
				AND EXISTS (
					SELECT 1 FROM followers 
					WHERE follower_id = ? 
					AND followed_id = p.user_id 
					AND status = 'accepted'
				)
			)
		)
		ORDER BY p.post_created_at DESC`

	rows, err := db.Query(query, session.UserID, userID, session.UserID, session.UserID)
	if err != nil {
		log.Printf("Error executing query: %v", err)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Error fetching liked posts: " + err.Error(),
		})
		return
	}
	defer rows.Close()

	var posts []map[string]interface{}
	for rows.Next() {
		var post struct {
			ID           int            `db:"post_id"`
			UserID       int            `db:"user_id"`
			Content      string         `db:"post_content"`
			ImageURL     sql.NullString `db:"image_path"`
			CreatedAt    time.Time      `db:"post_created_at"`
			PrivacyLevel string         `db:"privacy_level"`
			Username     string         `db:"nickname"`
			AvatarURL    sql.NullString `db:"avatar"`
			LikeCount    int            `db:"like_count"`
			DislikeCount int            `db:"dislike_count"`
			CommentCount int            `db:"comment_count"`
			IsLiked      bool           `db:"is_liked"`
			IsDisliked   bool           `db:"is_disliked"`
		}

		err := rows.Scan(
			&post.ID,
			&post.UserID,
			&post.Content,
			&post.ImageURL,
			&post.CreatedAt,
			&post.PrivacyLevel,
			&post.Username,
			&post.AvatarURL,
			&post.LikeCount,
			&post.DislikeCount,
			&post.CommentCount,
			&post.IsLiked,
			&post.IsDisliked,
		)
		if err != nil {
			log.Printf("Error scanning post: %v", err)
			continue
		}

		postMap := map[string]interface{}{
			"post_id":         post.ID,
			"user_id":         post.UserID,
			"post_content":    post.Content,
			"image_path":      post.ImageURL.String,
			"post_created_at": post.CreatedAt.Format(time.RFC3339),
			"privacy_level":   post.PrivacyLevel,
			"nickname":        post.Username,
			"avatar":          post.AvatarURL.String,
			"like_count":      post.LikeCount,
			"dislike_count":   post.DislikeCount,
			"comment_count":   post.CommentCount,
			"user_liked":      post.IsLiked,
			"user_disliked":   post.IsDisliked,
		}

		// Get post categories
		categories, err := GetCategoriesByPostID(int(post.ID), db)
		if err != nil {
			log.Printf("Error getting categories for post %d: %v", post.ID, err)
		}
		postMap["categories"] = categories

		posts = append(posts, postMap)
	}

	json.NewEncoder(w).Encode(map[string]interface{}{
		"success": true,
		"posts":   posts,
	})
}