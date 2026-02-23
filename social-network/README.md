# Social Network Application with Docker

This project consists of a social network application with a Go backend and Next.js frontend, containerized using Docker.

## Docker Setup

The application is containerized using Docker with two main components:

1. **Backend Container**: Go application that handles server-side logic, database interactions, and WebSocket connections
2. **Frontend Container**: Next.js application that serves the client-side interface

## Prerequisites

- [Docker](https://www.docker.com/products/docker-desktop/) installed on your machine
- [Docker Compose](https://docs.docker.com/compose/install/) (usually included with Docker Desktop)

## Running the Application

1. Clone the repository
2. Navigate to the project root directory
3. Run the following command to build and start the containers:

\\\ash
docker-compose up -d
\\\

This will:
- Build the backend and frontend Docker images
- Start both containers
- Set up the necessary network between them
- Mount volumes for persistent data (database and uploads)

4. Access the application:
   - Frontend: http://localhost:3000
   - Backend API: http://localhost:8080

## Container Details

### Backend Container

- Based on Golang Alpine image
- Exposes port 8080
- Persists SQLite database and uploads through volume mounts
- Handles API requests, WebSocket connections, and database operations

### Frontend Container

- Based on Node.js Alpine image
- Exposes port 3000
- Serves the Next.js application
- Communicates with the backend via HTTP requests

## Stopping the Application

To stop the containers, run:

\\\ash
docker-compose down
\\\

## Rebuilding After Changes

If you make changes to the code, rebuild the containers with:

\\\ash
docker-compose up -d --build
\\\

## Viewing Logs

To view logs from the containers:

\\\ash
# All logs
docker-compose logs

# Backend logs
docker-compose logs backend

# Frontend logs
docker-compose logs frontend

# Follow logs in real-time
docker-compose logs -f
\\\

## Project Structure

### Backend (\ackend/\)
- \Dockerfile\: Container configuration for the Go backend
- \pkg/\: Core packages and business logic
- \outes/\: API route handlers and endpoint definitions
- \websocket/\: WebSocket connection handling for real-time features

### Frontend (\rontend/\)
- \Dockerfile\: Container configuration for the Next.js application
- \pp/\: Next.js app directory with pages and layouts
- \components/\: Reusable React components
- \contexts/\: React context providers for state management
- \lib/\: Utility functions and helper modules
- \	ypes/\: TypeScript type definitions
- \utils/\: Frontend utility functions
- Configuration files: \	ailwind.config.js\, \	sconfig.json\, \eslint.config.mjs\, etc.

### Data (\uploads/\)
- \vatars/\: User profile pictures and avatar storage
- \posts/\: User-generated content and post media storage

### Root Files
- \docker-compose.yml\: Docker Compose configuration for orchestrating backend and frontend containers
- \go.mod\: Go module definition for dependencies
- \main.go\: Main entry point for the application
- \prepare-docker.ps1\: PowerShell script to prepare Docker environment
