package main

import (
	"database/sql"
	"fmt"
	"io/ioutil"
	"log"
	"net/http"
	"strings"

	_ "github.com/mattn/go-sqlite3"

	rtf "rtf/server/routes"
)

func main() {
	var err error
	rtf.DB, err = sql.Open("sqlite3", "./forum.db")
	if err != nil {
		log.Fatal(err)
	}
	defer rtf.DB.Close()

	// Initialize the database
	InitializeDatabase(rtf.DB)

	// Serve static files from the /static folder
	// Ensure the /static path works correctly with files located in the ./static directory
	http.Handle("/static/", http.StripPrefix("/static", http.FileServer(http.Dir("./static"))))

	// Define routes for your application
	http.HandleFunc("/register", rtf.RegisterHandler)
	http.HandleFunc("/login", rtf.LoginHandler)
	http.HandleFunc("/logout", rtf.LogoutHandler)
	http.HandleFunc("/create_post", rtf.CreatePostHandler)
	http.HandleFunc("/comment_post", rtf.CommentPostHandler)
	http.HandleFunc("/fetch_posts", rtf.FetchPostsHandler)
	http.HandleFunc("/fetch_comments", rtf.FetchCommentsHandler)
	http.HandleFunc("/is_logged_in", rtf.IsUserLoggedInHandler)
	http.HandleFunc("/fetch_users", rtf.FetchUsersHandler)
	http.HandleFunc("/fetch_user_data", rtf.FetchUserDetails)
	http.HandleFunc("/get_messages", rtf.GetMessages)
	http.HandleFunc("/last_message", rtf.GetLastUserMessage)
	http.HandleFunc("/chat", rtf.ChatHandler)
	http.HandleFunc("/ws", rtf.WsHandler)

	// Catch-all handler for invalid paths and home page redirection
	http.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) {
		// Serve the home page for '/'
		if r.URL.Path == "/" || r.URL.Path == "/ws"{
			http.ServeFile(w, r, "./static/index.html")
			return
		}

		// List of valid paths
		validPaths := []string{
			"/register", "/login", "/logout", "/create_post", "/comment_post",
			"/fetch_posts", "/fetch_comments", "/is_logged_in", "/fetch_users",
			"/fetch_user_data", "/get_messages", "/last_message", "/chat",
		}

		// Check if the path is not valid, redirect to home page
		if !isValidPath(r.URL.Path, validPaths) {
			http.Redirect(w, r, "/", http.StatusFound)
			return
		}
	})

	// Start the server
	fmt.Println("Server started at http://localhost:8080")
	log.Fatal(http.ListenAndServe(":8080", nil))
}

// InitializeDatabase reads and executes the schema.sql file for the database
func InitializeDatabase(db *sql.DB) error {
	schemaSQL, err := ioutil.ReadFile("schema.sql")
	if err != nil {
		return fmt.Errorf("error reading schema file: %v", err)
	}
	_, err = db.Exec(string(schemaSQL))
	if err != nil {
		return fmt.Errorf("error executing schema SQL: %v", err)
	}
	return nil
}

// Helper function to check if the path is valid
func isValidPath(path string, validPaths []string) bool {
	for _, validPath := range validPaths {
		if strings.HasPrefix(path, validPath) {
			return true
		}
	}
	return false
}
