FROM golang:1.22-alpine

WORKDIR /app

# Install SQLite and build dependencies
RUN apk add --no-cache gcc musl-dev sqlite-dev

# Copy the entire project
COPY . .

# Create uploads directory and ensure it's writable
RUN mkdir -p /app/uploads/avatars && chmod -R 777 /app/uploads

# Build the Go application
RUN go build -o main .

# Expose the port the app will run on
EXPOSE 8080

# Run the application
CMD ["./main"]
