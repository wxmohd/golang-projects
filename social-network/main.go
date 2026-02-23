package main

import (
	"database/sql"
	// "encoding/json"
	"fmt"
	"log"
	"net/http"
	"os"
	"path/filepath"
	// "strings"
	"time"

	// "forum/functions"
	"social-network/backend/pkg/db/sqlite"
	"social-network/backend/pkg/follow"
	"social-network/backend/pkg/session"
	"social-network/backend/pkg/user"
	"social-network/backend/routes"




	_ "github.com/mattn/go-sqlite3"
)

var database *sql.DB

func main() {
	var err error
	// Use environment variable for database path if available, otherwise use local path
	dbPath := os.Getenv("DB_PATH")
	if dbPath == "" {
		dbPath = "./forum.db"
	}
	
	// Ensure the database directory exists
	dbDir := filepath.Dir(dbPath)
	if _, err := os.Stat(dbDir); os.IsNotExist(err) {
		err = os.MkdirAll(dbDir, 0755)
		if err != nil {
			log.Fatalf("Error creating database directory: %v", err)
		}
		log.Printf("Created database directory: %s", dbDir)
	}
	
	log.Printf("Using database at: %s", dbPath)
	database, err = sql.Open("sqlite3", dbPath)
	if err != nil {
		log.Fatal(err)
	}
	defer database.Close()

	// Run database migrations
	migrationsDir := filepath.Join("backend", "pkg", "db", "migrations", "sqlite")
	err = sqlite.RunMigrations(database, migrationsDir)
	if err != nil {
		log.Fatalf("Error running migrations: %v", err)
	}

	// Check if status column exists in users table, add it if not
	// This is done separately because SQLite doesn't support IF NOT EXISTS in ALTER TABLE
	err = addStatusColumnIfNotExists(database)
	if err != nil {
		log.Printf("Error adding status column: %v", err)
	}

	// Initialize scheduled syncing of follow requests to notifications
	follow.ScheduleSyncFollowRequestsToNotifications(database)
	log.Println("Initialized scheduled syncing of follow requests to notifications")

	// Set up periodic cleanup of expired sessions
	go func() {
		for {
			// Run cleanup immediately on startup
			err := session.CleanupExpiredSessions(database)
			if err != nil {
				log.Printf("Error cleaning up expired sessions: %v", err)
			}

			// Run cleanup every hour
			time.Sleep(1 * time.Hour)
		}
	}()

	// Start the user status monitor to keep online status in sync with active sessions
	user.StartUserStatusMonitor(database)
	// Run an initial update to set correct statuses
	user.UpdateUserStatuses(database)

	logFile, err := os.OpenFile("log.txt", os.O_APPEND|os.O_CREATE|os.O_WRONLY, 0o644)
	if err != nil {
		log.Fatal("Error opening log file:", err)
	}
	defer logFile.Close()
	log.SetOutput(logFile)

	// Set up all routes
	routes.SetupRoutes(database)

	fmt.Println("Server is running on http://localhost:8080")
	if err := http.ListenAndServe(":8080", nil); err != nil {
		log.Fatal(err)
	}
}



// addStatusColumnIfNotExists checks if the status column exists in the users table
// and adds it if it doesn't exist
func addStatusColumnIfNotExists(db *sql.DB) error {
	// Check if status column exists
	var hasStatusColumn bool
	rows, err := db.Query("PRAGMA table_info(users)")
	if err != nil {
		return fmt.Errorf("error checking table info: %v", err)
	}
	defer rows.Close()

	for rows.Next() {
		var cid int
		var name string
		var dataType string
		var notNull int
		var dfltValue interface{}
		var pk int

		if err := rows.Scan(&cid, &name, &dataType, &notNull, &dfltValue, &pk); err != nil {
			return fmt.Errorf("error scanning column info: %v", err)
		}

		if name == "status" {
			hasStatusColumn = true
			break
		}
	}

	// Add status column if it doesn't exist
	if !hasStatusColumn {
		log.Println("Adding status column to users table")
		_, err := db.Exec("ALTER TABLE users ADD COLUMN status TEXT DEFAULT 'offline'")
		if err != nil {
			return fmt.Errorf("error adding status column: %v", err)
		}
		log.Println("Status column added successfully")
	} else {
		log.Println("Status column already exists")
	}

	return nil
}
