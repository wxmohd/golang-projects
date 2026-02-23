FROM node:18-alpine

WORKDIR /app

# Copy package.json and package-lock.json
COPY package*.json ./

# Install dependencies with legacy peer deps flag to handle conflicts
RUN npm install --legacy-peer-deps

# Update eslint-config-next to match Next.js version
RUN npm install eslint-config-next@15.3.0 --legacy-peer-deps

# Install emoji-mart dependencies explicitly
RUN npm install emoji-mart @emoji-mart/data @emoji-mart/react --legacy-peer-deps

# Copy the rest of the application
COPY . .

# Create .next directory with proper permissions
RUN mkdir -p .next && chmod -R 777 .next

# Expose the port the app will run on
EXPOSE 3000

# Start the application in development mode
CMD ["npm", "run", "dev"]
