package reactions

import (
	"database/sql"
	"encoding/json"
	"net/http"
)

func DeletePostLike(db *sql.DB, userID, postID int) error {
	result, err := db.Exec("DELETE FROM post_likes WHERE user_id = ? AND post_id = ?", userID, postID)
	if err != nil {
		return err
	}
	
	rowsAffected, _ := result.RowsAffected()
	if rowsAffected == 0 {
		return nil
	}
	
	return nil
}

func DeletePostDislike(db *sql.DB, userID, postID int) error {
	result, err := db.Exec("DELETE FROM post_dislikes WHERE user_id = ? AND post_id = ?", userID, postID)
	if err != nil {
		return err
	}

	rowsAffected, _ := result.RowsAffected()
	if rowsAffected == 0 {
		return nil
	}

	return nil
}

func DeleteCommentLike(db *sql.DB, userID, commentID int) error {
	result, err := db.Exec("DELETE FROM comment_likes WHERE user_id = ? AND comment_id = ?", userID, commentID)
	if err != nil {
		return err
	}

	rowsAffected, _ := result.RowsAffected()
	if rowsAffected == 0 {
		return nil
	}

	return nil
}

func DeleteCommentDislike(db *sql.DB, userID, commentID int) error {
	result, err := db.Exec("DELETE FROM comment_dislikes WHERE user_id = ? AND comment_id = ?", userID, commentID)
	if err != nil {
		return err
	}

	rowsAffected, _ := result.RowsAffected()
	if rowsAffected == 0 {
		return nil
	}

	return nil
}

func SendDeleteResponse(w http.ResponseWriter, success bool, message string) {
	w.Header().Set("Content-Type", "application/json")
	response := map[string]interface{}{
		"success": success,
		"message": message,
	}
	json.NewEncoder(w).Encode(response)
}
