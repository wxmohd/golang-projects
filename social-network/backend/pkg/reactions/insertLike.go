package reactions

import (
	"database/sql"
	"log"
	// "forum/backend/pkg/common"
	"social-network/backend/pkg/common"

)

func InsertCommentLike(db *sql.DB, commentLike *common.CommentLike) error {
	var existingLike bool
	err := db.QueryRow("SELECT EXISTS(SELECT 1 FROM comment_likes WHERE user_id = ? AND comment_id = ?)", commentLike.UserID, commentLike.CommentID).Scan(&existingLike)
	if err != nil {
		return err
	}

	if existingLike {
		_, err = db.Exec("DELETE FROM comment_likes WHERE user_id = ? AND comment_id = ?", commentLike.UserID, commentLike.CommentID)
		if err != nil {
			return err
		}
		return nil
	}

	var existingDislike bool
	err = db.QueryRow("SELECT EXISTS(SELECT 1 FROM comment_dislikes WHERE user_id = ? AND comment_id = ?)", commentLike.UserID, commentLike.CommentID).Scan(&existingDislike)
	if err != nil {
		return err
	}

	if existingDislike {
		_, err = db.Exec("DELETE FROM comment_dislikes WHERE user_id = ? AND comment_id = ?", commentLike.UserID, commentLike.CommentID)
		if err != nil {
			return err
		}
	}

	insertCommentLikeSQL := `INSERT INTO comment_likes(user_id, comment_id, comment_is_like) VALUES (?, ?, ?)`
	statement, err := db.Prepare(insertCommentLikeSQL)
	if err != nil {
		log.Printf("Error preparing statement: %v", err)
		return err
	}
	defer statement.Close()

	_, err = statement.Exec(commentLike.UserID, commentLike.CommentID, commentLike.IsLike)
	if err != nil {
		log.Printf("Error executing statement: %v", err)
		return err
	}

	return nil
}

func InsertPostLike(db *sql.DB, postLike *common.PostLike) error {
	var existingLike bool
	err := db.QueryRow("SELECT EXISTS(SELECT 1 FROM post_likes WHERE user_id = ? AND post_id = ?)", postLike.UserID, postLike.PostID).Scan(&existingLike)
	if err != nil {
		return err
	}

	if existingLike {
		_, err = db.Exec("DELETE FROM post_likes WHERE user_id = ? AND post_id = ?", postLike.UserID, postLike.PostID)
		if err != nil {
			return err
		}
		return nil
	}

	var existingDislike bool
	err = db.QueryRow("SELECT EXISTS(SELECT 1 FROM post_dislikes WHERE user_id = ? AND post_id = ?)", postLike.UserID, postLike.PostID).Scan(&existingDislike)
	if err != nil {
		return err
	}

	if existingDislike {
		_, err = db.Exec("DELETE FROM post_dislikes WHERE user_id = ? AND post_id = ?", postLike.UserID, postLike.PostID)
		if err != nil {
			return err
		}
	}

	insertPostLikeSQL := `INSERT INTO post_likes(user_id, post_id, post_is_like) VALUES (?, ?, ?)`
	statement, err := db.Prepare(insertPostLikeSQL)
	if err != nil {
		log.Printf("Error preparing statement: %v", err)
		return err
	}
	defer statement.Close()

	_, err = statement.Exec(postLike.UserID, postLike.PostID, postLike.IsLike)
	if err != nil {
		log.Printf("Error executing statement: %v", err)
		return err
	}

	return nil
}
