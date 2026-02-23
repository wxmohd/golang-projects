package reactions

import (
    "database/sql"
    "encoding/json"
    "net/http"
    // "forum/backend/pkg/group"
    "social-network/backend/pkg/group"



)

// HandleGroupPostReaction handles likes and dislikes for group posts
func HandleGroupPostReaction(w http.ResponseWriter, r *http.Request, db *sql.DB) {
    w.Header().Set("Content-Type", "application/json")
    if r.Method == "OPTIONS" {
        return
    }

    // Get user ID from session
    userID := group.GetUserIDFromSession(r, db)
    if userID == 0 {
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error":   "Unauthorized",
        })
        return
    }

    var req struct {
        PostID int    `json:"postId"`
        Type   string `json:"type"` // "like" or "dislike"
    }
    if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error":   "Invalid request format",
        })
        return
    }

    // Validate reaction type
    if req.Type != "like" && req.Type != "dislike" {
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error":   "Invalid reaction type",
        })
        return
    }

    // Start transaction
    tx, err := db.Begin()
    if err != nil {
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error":   "Internal server error",
        })
        return
    }
    defer tx.Rollback()

    // Check if user has already reacted
    var existingType string
    err = tx.QueryRow(`
        SELECT type 
        FROM group_post_reactions 
        WHERE post_id = ? AND user_id = ?`,
        req.PostID, userID).Scan(&existingType)

    if err == nil {
        // User has already reacted
        if existingType == req.Type {
            // Remove reaction if clicking the same type
            _, err = tx.Exec(`
                DELETE FROM group_post_reactions 
                WHERE post_id = ? AND user_id = ?`,
                req.PostID, userID)
        } else {
            // Update reaction type if different
            _, err = tx.Exec(`
                UPDATE group_post_reactions 
                SET type = ? 
                WHERE post_id = ? AND user_id = ?`,
                req.Type, req.PostID, userID)
        }
    } else if err == sql.ErrNoRows {
        // Add new reaction
        _, err = tx.Exec(`
            INSERT INTO group_post_reactions (post_id, user_id, type)
            VALUES (?, ?, ?)`,
            req.PostID, userID, req.Type)
    }

    if err != nil {
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error":   "Failed to update reaction",
        })
        return
    }

    // Get updated reaction counts
    var likes, dislikes int
    err = tx.QueryRow(`
        SELECT 
            COUNT(CASE WHEN type = 'like' THEN 1 END) as likes,
            COUNT(CASE WHEN type = 'dislike' THEN 1 END) as dislikes
        FROM group_post_reactions 
        WHERE post_id = ?`,
        req.PostID).Scan(&likes, &dislikes)
    if err != nil {
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error":   "Failed to get reaction counts",
        })
        return
    }

    // Commit transaction
    if err = tx.Commit(); err != nil {
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error":   "Failed to commit changes",
        })
        return
    }

    json.NewEncoder(w).Encode(map[string]interface{}{
        "success":  true,
        "likes":    likes,
        "dislikes": dislikes,
    })
}

// HandleGroupCommentReaction handles likes and dislikes for group comments
func HandleGroupCommentReaction(w http.ResponseWriter, r *http.Request, db *sql.DB) {
    w.Header().Set("Content-Type", "application/json")
    if r.Method == "OPTIONS" {
        return
    }

    // Get user ID from session
    userID := group.GetUserIDFromSession(r, db)
    if userID == 0 {
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error":   "Unauthorized",
        })
        return
    }

    var req struct {
        CommentID int    `json:"commentId"`
        Type      string `json:"type"` // "like" or "dislike"
    }
    if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error":   "Invalid request format",
        })
        return
    }

    // Validate reaction type
    if req.Type != "like" && req.Type != "dislike" {
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error":   "Invalid reaction type",
        })
        return
    }

    // Start transaction
    tx, err := db.Begin()
    if err != nil {
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error":   "Internal server error",
        })
        return
    }
    defer tx.Rollback()

    // Check if user has already reacted
    var existingType string
    err = tx.QueryRow(`
        SELECT type 
        FROM group_comment_reactions 
        WHERE comment_id = ? AND user_id = ?`,
        req.CommentID, userID).Scan(&existingType)

    if err == nil {
        // User has already reacted
        if existingType == req.Type {
            // Remove reaction if clicking the same type
            _, err = tx.Exec(`
                DELETE FROM group_comment_reactions 
                WHERE comment_id = ? AND user_id = ?`,
                req.CommentID, userID)
        } else {
            // Update reaction type if different
            _, err = tx.Exec(`
                UPDATE group_comment_reactions 
                SET type = ? 
                WHERE comment_id = ? AND user_id = ?`,
                req.Type, req.CommentID, userID)
        }
    } else if err == sql.ErrNoRows {
        // Add new reaction
        _, err = tx.Exec(`
            INSERT INTO group_comment_reactions (comment_id, user_id, type)
            VALUES (?, ?, ?)`,
            req.CommentID, userID, req.Type)
    }

    if err != nil {
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error":   "Failed to update reaction",
        })
        return
    }

    // Get updated reaction counts
    var likes, dislikes int
    err = tx.QueryRow(`
        SELECT 
            COUNT(CASE WHEN type = 'like' THEN 1 END) as likes,
            COUNT(CASE WHEN type = 'dislike' THEN 1 END) as dislikes
        FROM group_comment_reactions 
        WHERE comment_id = ?`,
        req.CommentID).Scan(&likes, &dislikes)
    if err != nil {
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error":   "Failed to get reaction counts",
        })
        return
    }

    // Commit transaction
    if err = tx.Commit(); err != nil {
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error":   "Failed to commit changes",
        })
        return
    }

    json.NewEncoder(w).Encode(map[string]interface{}{
        "success":  true,
        "likes":    likes,
        "dislikes": dislikes,
    })
}
