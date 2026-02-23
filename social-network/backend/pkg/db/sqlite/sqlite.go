package sqlite

import (
    "database/sql"
    "log"
    "path/filepath"

    "github.com/golang-migrate/migrate/v4"
    "github.com/golang-migrate/migrate/v4/database/sqlite3"
    _ "github.com/golang-migrate/migrate/v4/source/file"
)

// RunMigrations applies all migrations located in the specified directory.
func RunMigrations(db *sql.DB, migrationsDir string) error {
    driver, err := sqlite3.WithInstance(db, &sqlite3.Config{})
    if err != nil {
        return err
    }

    // Convert the provided migrations directory path to a proper file:// URL
    sourceURL := "file://" + filepath.ToSlash(migrationsDir)
    m, err := migrate.NewWithDatabaseInstance(
        sourceURL,
        "sqlite3", driver)
    if err != nil {
        return err
    }

    if err := m.Up(); err != nil && err != migrate.ErrNoChange {
        log.Printf("Error applying migrations: %v\n", err)
        return err
    }

    log.Printf("Migrations applied successfully from: %s\n", migrationsDir)
    return nil
}