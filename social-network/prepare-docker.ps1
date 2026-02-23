# Prepare Docker environment script

# Check if forum.db exists, create it if not
if (-not (Test-Path -Path ".\forum.db")) {
    Write-Host "Creating empty forum.db file..."
    New-Item -ItemType File -Path ".\forum.db" | Out-Null
    Write-Host "Created forum.db file."
} else {
    Write-Host "forum.db file already exists."
}

# Make sure uploads directory exists
if (-not (Test-Path -Path ".\uploads")) {
    Write-Host "Creating uploads directory..."
    New-Item -ItemType Directory -Path ".\uploads" | Out-Null
    New-Item -ItemType Directory -Path ".\uploads\avatars" | Out-Null
    Write-Host "Created uploads directory."
} else {
    Write-Host "uploads directory already exists."
}

# Stop any running containers
Write-Host "Stopping any running containers..."
docker-compose down

# Build and start containers
Write-Host "Building and starting containers..."
docker-compose up -d --build

Write-Host "Done! Your containers should now be running."
Write-Host "Access the frontend at: http://localhost:3000"
Write-Host "Access the backend at: http://localhost:8080"
