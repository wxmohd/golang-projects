package reactions

import (
	"database/sql"
	"log"
	// "forum/backend/pkg/common"
	"social-network/backend/pkg/common"



)

func InsertCommentDislike(db *sql.DB, commentDislike *common.CommentDislike) error {
	var existingDislike bool
	err := db.QueryRow("SELECT EXISTS(SELECT 1 FROM comment_dislikes WHERE user_id = ? AND comment_id = ?)", commentDislike.UserID, commentDislike.CommentID).Scan(&existingDislike)
	if err != nil {
		return err
	}

	if existingDislike {
		_, err = db.Exec("DELETE FROM comment_dislikes WHERE user_id = ? AND comment_id = ?", commentDislike.UserID, commentDislike.CommentID)
		if err != nil {
			return err
		}
		return nil
	}

	var existingLike bool
	err = db.QueryRow("SELECT EXISTS(SELECT 1 FROM comment_likes WHERE user_id = ? AND comment_id = ?)", commentDislike.UserID, commentDislike.CommentID).Scan(&existingLike)
	if err != nil {
		return err
	}

	if existingLike {
		_, err = db.Exec("DELETE FROM comment_likes WHERE user_id = ? AND comment_id = ?", commentDislike.UserID, commentDislike.CommentID)
		if err != nil {
			return err
		}
	}

	insertCommentDislikeSQL := `INSERT INTO comment_dislikes(user_id, comment_id, comment_is_dislike) VALUES (?, ?, ?)`
	statement, err := db.Prepare(insertCommentDislikeSQL)
	if err != nil {
		log.Printf("Error preparing statement: %v", err)
		return err
	}
	defer statement.Close()

	_, err = statement.Exec(commentDislike.UserID, commentDislike.CommentID, commentDislike.IsDislike)
	if err != nil {
		log.Printf("Error executing statement: %v", err)
		return err
	}

	return nil
}

func InsertPostDislike(db *sql.DB, postDislike *common.PostDislike) error {
	var existingDislike bool
	err := db.QueryRow("SELECT EXISTS(SELECT 1 FROM post_dislikes WHERE user_id = ? AND post_id = ?)", postDislike.UserID, postDislike.PostID).Scan(&existingDislike)
	if err != nil {
		return err
	}

	if existingDislike {
		_, err = db.Exec("DELETE FROM post_dislikes WHERE user_id = ? AND post_id = ?", postDislike.UserID, postDislike.PostID)
		if err != nil {
			return err
		}
		return nil
	}

	var existingLike bool
	err = db.QueryRow("SELECT EXISTS(SELECT 1 FROM post_likes WHERE user_id = ? AND post_id = ?)", postDislike.UserID, postDislike.PostID).Scan(&existingLike)
	if err != nil {
		return err
	}

	if existingLike {
		_, err = db.Exec("DELETE FROM post_likes WHERE user_id = ? AND post_id = ?", postDislike.UserID, postDislike.PostID)
		if err != nil {
			return err
		}
	}

	insertPostDislikeSQL := `INSERT INTO post_dislikes(user_id, post_id, post_is_dislike) VALUES (?, ?, ?)`
	statement, err := db.Prepare(insertPostDislikeSQL)
	if err != nil {
		log.Printf("Error preparing statement: %v", err)
		return err
	}
	defer statement.Close()

	_, err = statement.Exec(postDislike.UserID, postDislike.PostID, postDislike.IsDislike)
	if err != nil {
		log.Printf("Error executing statement: %v", err)
		return err
	}

	return nil
}
