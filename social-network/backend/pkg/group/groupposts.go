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

func CreateGroupPost(w http.ResponseWriter, r *http.Request, db *sql.DB) {
    w.Header().Set("Content-Type", "application/json")
    
    if r.Method != http.MethodPost {
        log.Printf("Invalid method %s for create group post", r.Method)
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error": "Method not allowed",
        })
        return
    }

    session, err := session.GetSession(r, db)
    if err != nil {
        log.Printf("Unauthorized attempt to create group post: %v", err)
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error": "Unauthorized",
        })
        return
    }

    var postData struct {
        GroupID int    `json:"groupId"`
        Content string `json:"content"`
    }

    if err := json.NewDecoder(r.Body).Decode(&postData); err != nil {
        log.Printf("Error decoding group post data: %v", err)
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error": "Invalid request format",
        })
        return
    }

    var isMember bool
    err = db.QueryRow(
        "SELECT EXISTS(SELECT 1 FROM group_memberships WHERE group_id = ? AND user_id = ? AND status = 'accepted')",
        postData.GroupID, session.UserID,
    ).Scan(&isMember)

    if err != nil || !isMember {
        log.Printf("User %d attempted to post in group %d without membership", session.UserID, postData.GroupID)
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error": "You must be a member of this group to post",
        })
        return
    }

    postContent := strings.TrimSpace(postData.Content)
    if postContent == "" {
        log.Printf("Empty post content attempted")
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error": "Post content cannot be empty",
        })
        return
    }

    result, err := db.Exec(
        "INSERT INTO group_posts (group_id, user_id, content, created_at) VALUES (?, ?, ?, ?)",
        postData.GroupID, session.UserID, postContent, time.Now(),
    )
    if err != nil {
        log.Printf("Error creating group post: %v", err)
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error": "Failed to create post",
        })
        return
    }

    postID, _ := result.LastInsertId()
    log.Printf("New group post created: ID %d in group %d by user %d", postID, postData.GroupID, session.UserID)

    json.NewEncoder(w).Encode(map[string]interface{}{
        "success": true,
        "postId": postID,
        "message": "Post created successfully",
    })
}

func GetGroupPosts(w http.ResponseWriter, r *http.Request, db *sql.DB) {
    w.Header().Set("Content-Type", "application/json")

    groupID := r.URL.Query().Get("groupId")
    if groupID == "" {
        log.Printf("No group ID provided for fetching posts")
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error": "Group ID is required",
        })
        return
    }

    // Get user session
    session, err := session.GetSession(r, db)
    if err != nil {
        log.Printf("Unauthorized attempt to view group posts: %v", err)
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

    // Only allow members to view posts
    if !isMember {
        log.Printf("Non-member attempted to view posts for group %s", groupID)
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error": "You must be a member of this group to view posts",
            "posts": []map[string]interface{}{},
        })
        return
    }

    // Get posts with user info and reaction counts
    rows, err := db.Query(`
        SELECT 
            p.post_id,
            p.content,
            p.created_at,
            p.user_id,
            u.nickname,
            u.avatar,
            (SELECT COUNT(*) FROM group_post_reactions WHERE post_id = p.post_id AND type = 'like') as likes,
            (SELECT COUNT(*) FROM group_post_reactions WHERE post_id = p.post_id AND type = 'dislike') as dislikes,
            (SELECT type FROM group_post_reactions WHERE post_id = p.post_id AND user_id = ?) as user_reaction
        FROM group_posts p
        JOIN users u ON p.user_id = u.user_id
        WHERE p.group_id = ?
        ORDER BY p.created_at DESC`,
        session.UserID, groupID)
    if err != nil {
        log.Printf("Error fetching group posts: %v", err)
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error": "Failed to fetch posts",
        })
        return
    }
    defer rows.Close()

    var posts []map[string]interface{}
    for rows.Next() {
        var post struct {
            ID           int
            Content      string
            CreatedAt    time.Time
            UserID       int
            Nickname     string
            Avatar      sql.NullString
            Likes       int
            Dislikes    int
            UserReaction sql.NullString
        }
        if err := rows.Scan(&post.ID, &post.Content, &post.CreatedAt, &post.UserID, 
            &post.Nickname, &post.Avatar, &post.Likes, &post.Dislikes, &post.UserReaction); err != nil {
            log.Printf("Error scanning post row: %v", err)
            continue
        }

        // Fetch comments for this post
        commentRows, err := db.Query(`
            SELECT 
                c.comment_id,
                c.content,
                c.created_at,
                c.user_id,
                u.nickname,
                u.avatar,
                (SELECT COUNT(*) FROM group_comment_reactions WHERE comment_id = c.comment_id AND type = 'like') as likes,
                (SELECT COUNT(*) FROM group_comment_reactions WHERE comment_id = c.comment_id AND type = 'dislike') as dislikes,
                (SELECT type FROM group_comment_reactions WHERE comment_id = c.comment_id AND user_id = ?) as user_reaction
            FROM group_comments c
            JOIN users u ON c.user_id = u.user_id
            WHERE c.post_id = ?
            ORDER BY c.created_at ASC`,
            session.UserID, post.ID)
        if err != nil {
            log.Printf("Error fetching comments for post %d: %v", post.ID, err)
            continue
        }

        var comments []map[string]interface{}
        for commentRows.Next() {
            var comment struct {
                ID           int
                Content      string
                CreatedAt    time.Time
                UserID       int
                Nickname     string
                Avatar      sql.NullString
                Likes       int
                Dislikes    int
                UserReaction sql.NullString
            }
            if err := commentRows.Scan(&comment.ID, &comment.Content, &comment.CreatedAt, &comment.UserID,
                &comment.Nickname, &comment.Avatar, &comment.Likes, &comment.Dislikes, &comment.UserReaction); err != nil {
                log.Printf("Error scanning comment row: %v", err)
                continue
            }

            comments = append(comments, map[string]interface{}{
                "id":           comment.ID,
                "content":      comment.Content,
                "createdAt":    comment.CreatedAt.Format(time.RFC3339),
                "userId":       comment.UserID,
                "nickname":     comment.Nickname,
                "avatar":       comment.Avatar.String,
                "likes":        comment.Likes,
                "dislikes":     comment.Dislikes,
                "userReaction": comment.UserReaction.String,
            })
        }
        commentRows.Close()

        postMap := map[string]interface{}{
            "id":           post.ID,
            "content":      post.Content,
            "createdAt":    post.CreatedAt.Format(time.RFC3339),
            "userId":       post.UserID,
            "nickname":     post.Nickname,
            "avatar":       post.Avatar.String,
            "likes":        post.Likes,
            "dislikes":     post.Dislikes,
            "userReaction": post.UserReaction.String,
            "comments":     comments,
        }
        posts = append(posts, postMap)
    }

    if err := rows.Err(); err != nil {
        log.Printf("Error iterating over rows: %v", err)
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error": "Error processing posts",
        })
        return
    }

    json.NewEncoder(w).Encode(map[string]interface{}{
        "success": true,
        "posts":   posts,
    })
}
