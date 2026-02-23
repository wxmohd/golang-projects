package reactions

import (
    "database/sql"
    "encoding/json"
    "log"
    "net/http"
    // "forum/backend/pkg/session"
    // "forum/backend/pkg/events"
	// "forum/backend/pkg/common"

    "social-network/backend/pkg/session"
	"social-network/backend/pkg/events"
	"social-network/backend/pkg/common"
)

// HandleDislikeComment toggles a dislike on a comment for the logged-in user
func HandleDislikeComment(w http.ResponseWriter, r *http.Request, db *sql.DB) {
    w.Header().Set("Content-Type", "application/json")

    // Verify user session
    session, err := session.GetSession(r, db)
    if err != nil {
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error":   "Unauthorized",
        })
        return
    }

    // Parse commentId from JSON body
    var requestData struct {
        CommentID int `json:"commentId"`
    }

    if err := json.NewDecoder(r.Body).Decode(&requestData); err != nil {
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error":   "Invalid request format",
        })
        return
    }

    commentID := requestData.CommentID
    if commentID <= 0 {
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error":   "Invalid comment ID",
        })
        return
    }

    // Check if the comment exists
    var exists bool
    err = db.QueryRow("SELECT EXISTS(SELECT 1 FROM comments WHERE comment_id = ?)", commentID).Scan(&exists)
    if err != nil {
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error":   "Database error",
        })
        return
    }
    if !exists {
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error":   "Comment not found",
        })
        return
    }

    // Start a transaction
    tx, err := db.Begin()
    if err != nil {
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error":   "Database error",
        })
        return
    }
    defer tx.Rollback()

    // Check if user already disliked the comment
    var isDisliked bool
    err = tx.QueryRow(`
        SELECT EXISTS(
            SELECT 1 FROM comment_likes 
            WHERE comment_id = ? AND user_id = ? AND is_like = false
        )
    `, commentID, session.UserID).Scan(&isDisliked)
    if err != nil {
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error":   "Database error",
        })
        return
    }

    if isDisliked {
        // If already disliked, remove the dislike
        _, err = tx.Exec(`
            DELETE FROM comment_likes 
            WHERE comment_id = ? AND user_id = ?
        `, commentID, session.UserID)
    } else {
        // Remove any existing like first
        _, err = tx.Exec(`
            DELETE FROM comment_likes 
            WHERE comment_id = ? AND user_id = ? AND is_like = true
        `, commentID, session.UserID)
        
        if err != nil {
            json.NewEncoder(w).Encode(map[string]interface{}{
                "success": false,
                "error":   "Database error",
            })
            return
        }

        // Add new dislike
        _, err = tx.Exec(`
            INSERT INTO comment_likes (comment_id, user_id, is_like)
            VALUES (?, ?, false)
        `, commentID, session.UserID)
    }

    if err != nil {
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error":   "Failed to update dislike status",
        })
        return
    }

    // Commit the transaction
    err = tx.Commit()
    if err != nil {
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error":   "Failed to commit transaction",
        })
        return
    }

    // Get updated like and dislike counts
    var likeCount, dislikeCount int
    err = db.QueryRow(`
        SELECT 
            (SELECT COUNT(*) FROM comment_likes WHERE comment_id = ? AND is_like = true),
            (SELECT COUNT(*) FROM comment_likes WHERE comment_id = ? AND is_like = false)
    `, commentID, commentID).Scan(&likeCount, &dislikeCount)

    if err != nil {
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error":   "Failed to get like count",
        })
        return
    }

    // Check if user has liked or disliked after the operation
    var userLiked, userDisliked bool
    err = db.QueryRow(`
        SELECT 
            EXISTS(SELECT 1 FROM comment_likes WHERE comment_id = ? AND user_id = ? AND is_like = true),
            EXISTS(SELECT 1 FROM comment_likes WHERE comment_id = ? AND user_id = ? AND is_like = false)
    `, commentID, session.UserID, commentID, session.UserID).Scan(&userLiked, &userDisliked)

    if err != nil {
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error":   "Failed to get user like status",
        })
        return
    }

    json.NewEncoder(w).Encode(map[string]interface{}{
        "success":      true,
        "likeCount":    likeCount,
        "dislikeCount": dislikeCount,
        "isLiked":      userLiked,
        "isDisliked":   userDisliked,
    })
}

// HandleDislikePost toggles a dislike on a post for the logged-in user
func HandleDislikePost(w http.ResponseWriter, r *http.Request, db *sql.DB) {
    w.Header().Set("Content-Type", "application/json")

    // Verify user session
    session, err := session.GetSession(r, db)
    if err != nil {
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error":   "Unauthorized",
        })
        return
    }

    // Parse postID from JSON body
    var requestData struct {
        PostID int `json:"postID"`
    }

    if err := json.NewDecoder(r.Body).Decode(&requestData); err != nil {
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error":   "Invalid request format",
        })
        return
    }

    postID := requestData.PostID
    if postID <= 0 {
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error":   "Invalid post ID",
        })
        return
    }

    log.Printf("User %d is attempting to dislike post %d", session.UserID, postID)

    // Remove any existing like for this post by the user
    _, err = db.Exec("DELETE FROM post_likes WHERE user_id = ? AND post_id = ?", session.UserID, postID)
    if err != nil {
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error":   "Error removing like",
        })
        return
    }

    // Toggle the dislike status
    postDislike := &common.PostDislike{
        UserID:    session.UserID,
        PostID:    postID,
        IsDislike: true,
    }
    err = InsertPostDislike(db, postDislike)
    if err != nil {
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error":   "Error processing dislike",
        })
        return
    }

    // Count the updated like and dislike totals for the post
    var likeCount, dislikeCount int
    err = db.QueryRow("SELECT COUNT(*) FROM post_likes WHERE post_id = ?", postID).Scan(&likeCount)
    if err != nil {
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error":   "Error counting likes",
        })
        return
    }

    err = db.QueryRow("SELECT COUNT(*) FROM post_dislikes WHERE post_id = ?", postID).Scan(&dislikeCount)
    if err != nil {
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error":   "Error counting dislikes",
        })
        return
    }

    // Send a success response with like and dislike counts
    json.NewEncoder(w).Encode(map[string]interface{}{
        "success":     true,
        "likeCount":   likeCount,
        "dislikeCount": dislikeCount,
    })

    // Broadcast the updated like/dislike count
    newPostDislikeMessage := common.Message{
        Type: "post_dislike_update",
        Content: map[string]interface{}{
            "postID":       postID,
            "likeCount":    likeCount,
            "dislikeCount": dislikeCount,
        },
    }
    events.BroadcastToAll(newPostDislikeMessage)
}