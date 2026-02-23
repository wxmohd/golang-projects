package auth

import (
	"database/sql"
	"errors"
	"fmt"
	"log"
	"strings"
	// "forum/backend/pkg/common"
	"social-network/backend/pkg/common"

)

// InsertUser inserts a new user into the database
func InsertUser(db *sql.DB, user *common.User) error {
	log.Printf("Attempting to insert user: %+v", user)

	// Set default values
	if user.Gender == "" {
		user.Gender = "Not specified"
	} else {
		// Validate gender value
		switch strings.ToLower(user.Gender) {
		case "male", "female", "other":
			// Valid values, keep as is but ensure consistent casing
			user.Gender = strings.ToLower(user.Gender)
		default:
			user.Gender = "Not specified"
		}
	}
	if user.ProfileVisibility == "" {
		user.ProfileVisibility = "public" // Default to public profile only if not specified
	} else {
		// Validate profile visibility value
		switch user.ProfileVisibility {
		case "public", "private":
			// Valid values, do nothing
		default:
			user.ProfileVisibility = "public" // Default to public if invalid value
		}
	}
	if user.NickName == "" {
		// Use the full email as the nickname
		user.NickName = user.Email
	}

	// Check if email or username already exists
	existingUser, err := ValByEmailOrUsername(db, user.Email)
	if err != nil {
		log.Printf("Error checking existing user by email: %v", err)
		return err
	}
	if existingUser != nil {
		log.Printf("User with email %s already exists", user.Email)
		return errors.New("user with this email already exists")
	}

	existingUser, err = ValByEmailOrUsername(db, user.NickName)
	if err != nil {
		log.Printf("Error checking existing user by nickname: %v", err)
		return err
	}
	if existingUser != nil {
		log.Printf("User with nickname %s already exists", user.NickName)
		return errors.New("user with this username already exists")
	}

	// Prepare SQL statement for user insertion
	insertUserSQL := `
		INSERT INTO users (
			nickname, date_of_birth, gender, firstname, lastname, 
			email, password, avatar, about_me, profile_visibility, status
		) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
	`
	statement, err := db.Prepare(insertUserSQL)
	if err != nil {
		log.Printf("Error preparing SQL statement: %v", err)
		return fmt.Errorf("error preparing SQL statement: %w", err)
	}
	defer statement.Close()

	// Execute SQL statement
	result, err := statement.Exec(
		user.NickName,
		user.DateOfBirth,
		user.Gender,
		user.FirstName,
		user.LastName,
		user.Email,
		user.Password,
		user.Avatar,
		user.AboutMe,
		user.ProfileVisibility,
		"offline", // Set the user's status to 'online' by default
	)
	if err != nil {
		log.Printf("Error executing SQL statement: %v", err)
		return fmt.Errorf("error executing SQL statement: %w", err)
	}

	// Get the inserted user ID
	userID, err := result.LastInsertId()
	if err != nil {
		log.Printf("Error getting last insert ID: %v", err)
		return fmt.Errorf("error getting last insert ID: %w", err)
	}

	user.UserID = int(userID)
	log.Printf("New user registered with ID: %d", user.UserID)

	return nil
}

func ValByEmailOrUsername(db *sql.DB, input string) (*common.User, error) {
	user := &common.User{}
	query := `
		SELECT user_id, nickname, email, password, firstname, lastname, avatar, about_me, profile_visibility 
		FROM users 
		WHERE email = ? OR nickname = ?
	`

	log.Printf("Attempting to find user by email or username: %s", input)

	err := db.QueryRow(query, input, input).Scan(
		&user.UserID,
		&user.NickName,
		&user.Email,
		&user.Password,
		&user.FirstName,
		&user.LastName,
		&user.Avatar,
		&user.AboutMe,
		&user.ProfileVisibility,
	)
	if err != nil {
		if err == sql.ErrNoRows {
			log.Printf("No user found with email or username: %s", input)
			return nil, nil // Return nil if no user was found
		}
		log.Printf("Error querying user by email or username: %v", err)
		return nil, err
	}

	log.Printf("User found with ID: %d, Email: %s", user.UserID, user.Email)
	return user, nil
}