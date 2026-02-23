package group

import (
    "database/sql"
    "encoding/json"
    "log"
    "net/http"
    "strings"
    "time"
	// "forum/backend/pkg/session"
    "social-network/backend/pkg/session"


)

func CreateGroupComment(w http.ResponseWriter, r *http.Request, db *sql.DB) {
    w.Header().Set("Content-Type", "application/json")
    w.Header().Set("Access-Control-Allow-Origin", "http://localhost:3000")
    w.Header().Set("Access-Control-Allow-Methods", "POST, OPTIONS")
    w.Header().Set("Access-Control-Allow-Headers", "Content-Type")
    w.Header().Set("Access-Control-Allow-Credentials", "true")
    
    if r.Method == "OPTIONS" {
        return
    }

    if r.Method != http.MethodPost {
        log.Printf("Invalid method %s for create group comment", r.Method)
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error": "Method not allowed",
        })
        return
    }

    session, err := session.GetSession(r, db)
    if err != nil {
        log.Printf("Unauthorized attempt to create group comment: %v", err)
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error": "Unauthorized",
        })
        return
    }

    var commentData struct {
        PostID  int    `json:"postId"`
        Content string `json:"content"`
        GroupID int    `json:"groupId"`
    }

    if err := json.NewDecoder(r.Body).Decode(&commentData); err != nil {
        log.Printf("Error decoding group comment data: %v", err)
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error": "Invalid request format",
        })
        return
    }

    var isMember bool
    err = db.QueryRow(
        "SELECT EXISTS(SELECT 1 FROM group_memberships WHERE group_id = ? AND user_id = ? AND status = 'accepted')",
        commentData.GroupID, session.UserID,
    ).Scan(&isMember)

    if err != nil || !isMember {
        log.Printf("User %d attempted to comment in group %d without membership", session.UserID, commentData.GroupID)
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error": "You must be a member of this group to comment",
        })
        return
    }

    commentContent := strings.TrimSpace(commentData.Content)
    if commentContent == "" {
        log.Printf("Empty comment content attempted")
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error": "Comment content cannot be empty",
        })
        return
    }

    result, err := db.Exec(
        "INSERT INTO group_comments (post_id, user_id, content, created_at) VALUES (?, ?, ?, ?)",
        commentData.PostID, session.UserID, commentContent, time.Now(),
    )
    if err != nil {
        log.Printf("Error creating group comment: %v", err)
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error": "Failed to create comment",
        })
        return
    }

    commentID, _ := result.LastInsertId()
    log.Printf("New group comment created: ID %d on post %d by user %d", commentID, commentData.PostID, session.UserID)

    json.NewEncoder(w).Encode(map[string]interface{}{
        "success": true,
        "commentId": commentID,
        "message": "Comment created successfully",
    })
}

func GetGroupComments(w http.ResponseWriter, r *http.Request, db *sql.DB) {
    w.Header().Set("Content-Type", "application/json")
    w.Header().Set("Access-Control-Allow-Origin", "http://localhost:3000")
    w.Header().Set("Access-Control-Allow-Methods", "GET, OPTIONS")
    w.Header().Set("Access-Control-Allow-Headers", "Content-Type")
    w.Header().Set("Access-Control-Allow-Credentials", "true")

    if r.Method == "OPTIONS" {
        return
    }

    postID := r.URL.Query().Get("postId")
    if postID == "" {
        log.Printf("No post ID provided for fetching comments")
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error": "Post ID is required",
        })
        return
    }

    session, err := session.GetSession(r, db)
    if err != nil {
        log.Printf("Unauthorized attempt to fetch comments: %v", err)
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error": "Unauthorized",
        })
        return
    }

    // Get comments with user info and reactions
    rows, err := db.Query(`
        SELECT 
            gc.comment_id,
            gc.user_id,
            gc.content,
            gc.created_at,
            u.nickname,
            u.avatar,
            COALESCE(
                (SELECT COUNT(*) FROM group_comment_reactions 
                WHERE comment_id = gc.comment_id AND type = 'like'),
                0
            ) as likes,
            COALESCE(
                (SELECT COUNT(*) FROM group_comment_reactions 
                WHERE comment_id = gc.comment_id AND type = 'dislike'),
                0
            ) as dislikes,
            (SELECT type FROM group_comment_reactions 
            WHERE comment_id = gc.comment_id AND user_id = ?) as user_reaction
        FROM group_comments gc
        JOIN users u ON gc.user_id = u.user_id
        WHERE gc.post_id = ?
        ORDER BY gc.created_at DESC
    `, session.UserID, postID)

    if err != nil {
        log.Printf("Error fetching comments: %v", err)
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error": "Failed to fetch comments",
        })
        return
    }
    defer rows.Close()

    var comments []map[string]interface{}
    for rows.Next() {
        var comment struct {
            ID           int
            UserID      int
            Content     string
            CreatedAt   time.Time
            Nickname    string
            Avatar     *string
            Likes       int
            Dislikes    int
            UserReaction *string
        }

        err := rows.Scan(
            &comment.ID,
            &comment.UserID,
            &comment.Content,
            &comment.CreatedAt,
            &comment.Nickname,
            &comment.Avatar,
            &comment.Likes,
            &comment.Dislikes,
            &comment.UserReaction,
        )

        if err != nil {
            log.Printf("Error scanning comment row: %v", err)
            continue
        }

        comments = append(comments, map[string]interface{}{
            "id":           comment.ID,
            "userId":       comment.UserID,
            "content":      comment.Content,
            "createdAt":    comment.CreatedAt.Format(time.RFC3339),
            "nickname":     comment.Nickname,
            "avatar":       comment.Avatar,
            "likes":        comment.Likes,
            "dislikes":     comment.Dislikes,
            "userReaction": comment.UserReaction,
        })
    }

    json.NewEncoder(w).Encode(map[string]interface{}{
        "success": true,
        "comments": comments,
    })
}
