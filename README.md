# Welcome to Golang Projects

This repository contains a collection of Go projects showcasing various web development and data manipulation techniques.

## Projects Overview

### 1. ASCII Art
This project focuses on creating ASCII art representations of text and images. It provides various tools and functions to manipulate and generate art in different styles.

**Location**: scii-art/

### 2. ASCII Art Web
This project generates ASCII art from text and provides a web interface for users to create and share their art. It includes various fonts and styles for customization.

**Location**: scii-art-web/

### 3. Forum
This project serves as a platform for users to discuss and share information about music groups. It includes features for posting comments, liking posts, and managing user sessions. Containerized with Docker for easy deployment.

**Location**: orum/

**Features**:
- User authentication and sessions
- Post creation and comments
- Like/dislike functionality
- Persistent data with SQLite

### 4. Groupie Tracker Geolocalization
This project allows users to find and track their favorite music groups based on geographical locations. It fetches data from various APIs to provide real-time information about group locations and events.

**Location**: groupie-tracker-geolocalization/

### 5. Groupie Tracker Visualization
This project visualizes data related to music groups, providing insights into their popularity and geographical distribution. It uses various data visualization techniques to present the information in an engaging manner.

**Location**: groupie-tracker-visualization/

### 6. Real-Time Forum with Typing Indicator
A full-stack real-time forum application built with Go and vanilla JavaScript, featuring live chat with typing indicators, user authentication, posts, and comments.

**Location**: eal-time-forum-typing-in-progress/

**Features**:
- Real-time chat with WebSocket
- Typing indicators
- User authentication
- Posts & comments system
- Private messaging

### 7. Social Network
A comprehensive social network application with a Go backend and Next.js frontend, containerized using Docker. Includes real-time features, user profiles, and social interactions.

**Location**: social-network/

**Tech Stack**:
- **Backend**: Go with WebSocket support
- **Frontend**: Next.js with TypeScript and Tailwind CSS
- **Database**: SQLite
- **Deployment**: Docker & Docker Compose

**Features**:
- User authentication and profiles
- Post creation and interactions
- Real-time notifications via WebSocket
- Responsive design with Tailwind CSS

## Project Dependencies

- Go 1.18+
- Node.js 18+ (for frontend projects with Next.js)
- Docker & Docker Compose (for containerized projects)
- SQLite3 (for database)

## Getting Started

Each project has its own \README.md\ file with specific installation and setup instructions. Navigate to the project folder and follow the instructions provided.

\\\ash
# Example: Running the Social Network project
cd social-network
docker-compose up -d
\\\

## Contributing

Feel free to contribute to any of these projects by submitting pull requests or reporting issues.
