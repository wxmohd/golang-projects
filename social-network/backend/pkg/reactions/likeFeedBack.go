package reactions

import (
	"encoding/json"
	"net/http"
	"database/sql"
	// "forum/backend/pkg/common"
	"social-network/backend/pkg/common"

)

type Feedback struct {
	FeedbackType string `json:"forum"`
}

func FeedbackHandler(w http.ResponseWriter, r *http.Request, db *sql.DB) {
	w.Header().Set("Content-Type", "application/json")

	if r.Method == http.MethodPost {
		var feedback struct {
			Type   string `json:"type"`
			ID     int    `json:"id"`
			IsPost bool   `json:"isPost"`
			UserID int    `json:"userID"`
		}
		err := json.NewDecoder(r.Body).Decode(&feedback)
		if err != nil {
			json.NewEncoder(w).Encode(map[string]interface{}{
				"success": false,
				"error":   "Invalid request format",
			})
			return
		}

		var result error
		switch feedback.Type {
		case "like":
			if feedback.IsPost {
				postLike := &common.PostLike{
					UserID: feedback.UserID,
					PostID: feedback.ID,
					IsLike: true,
				}
				result = InsertPostLike(db, postLike)
			} else {
				commentLike := &common.CommentLike{
					UserID:    feedback.UserID,
					CommentID: feedback.ID,
					IsLike:    true,
				}
				result = InsertCommentLike(db, commentLike)
			}
		case "dislike":
			if feedback.IsPost {
				postdisLike := &common.PostDislike{
					UserID:    feedback.UserID,
					PostID:    feedback.ID,
					IsDislike: true,
				}
				result = InsertPostDislike(db, postdisLike)
			} else {
				commentDisLike := &common.CommentDislike{
					UserID:    feedback.UserID,
					CommentID: feedback.ID,
					IsDislike: true,
				}
				result = InsertCommentDislike(db, commentDisLike)
			}
		}

		if result != nil {
			json.NewEncoder(w).Encode(map[string]interface{}{
				"success": false,
				"error":   result.Error(),
			})
			return
		}

		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": true,
			"message": "Feedback processed successfully",
		})
	} else {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Method not allowed",
		})
	}
}
