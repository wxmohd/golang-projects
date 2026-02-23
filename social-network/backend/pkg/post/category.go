package post		

import (
    "database/sql"
	"log"
    // "forum/backend/pkg/common"
    "social-network/backend/pkg/common"


)

func InsertPostCategory(postCategory *common.PostCategory, db *sql.DB) error {
    stmt, err := db.Prepare("INSERT INTO post_categories (post_id, category_id) VALUES (?, ?)")
    if err != nil {
        return err
    }
    defer stmt.Close()

    _, err = stmt.Exec(postCategory.PostID, postCategory.CategoryID)
    return err
}

func getCategoryID(categoryName string, db *sql.DB) int {
    if categoryName == "" {
        categoryName = "General" // Set default category name
    }
    var categoryID int
    err := db.QueryRow("SELECT cat_id FROM categories WHERE cat_name = ?", categoryName).Scan(&categoryID)
    if err != nil {
        if err == sql.ErrNoRows {
            // Category doesn't exist, create it
            stmt, err := db.Prepare("INSERT INTO categories (cat_name) VALUES (?)")
            if err != nil {
                log.Printf("Error preparing category insert statement: %v", err)
                return 0
            }
            defer stmt.Close()

            result, err := stmt.Exec(categoryName)
            if err != nil {
                log.Printf("Error inserting new category: %v", err)
                return 0
            }

            lastInsertID, err := result.LastInsertId()
            if err != nil {
                log.Printf("Error getting last insert ID for category: %v", err)
                return 0
            }

            return int(lastInsertID)
        }
        log.Printf("Error querying category: %v", err)
        return 0
    }
    return categoryID
}

func GetCategoriesByPostID(postID int, db *sql.DB) ([]common.Category, error) {
    query := `
        SELECT c.cat_id, c.cat_name
        FROM categories c
        JOIN post_categories pc ON c.cat_id = pc.category_id
        WHERE pc.post_id = ?
    `
    rows, err := db.Query(query, postID)
    if err != nil {
        return nil, err
    }
    defer rows.Close()

    var categories []common.Category
    for rows.Next() {
        var c common.Category
        if err := rows.Scan(&c.CatID, &c.CatName); err != nil {
            return nil, err
        }
        c.PostID = postID
        categories = append(categories, c)
    }

    if err := rows.Err(); err != nil {
        return nil, err
    }

    return categories, nil
}
