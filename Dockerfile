# syntax=docker/dockerfile:1

# Build stage
FROM node:22-alpine AS builder

# Set working directory
WORKDIR /app

# Copy package files and install dependencies
COPY package*.json ./
RUN npm ci --legacy-peer-deps

# Copy the rest of the application
COPY . .

# Build the application (Vite + esbuild)
RUN npm run build

# Production stage
FROM node:22-alpine

# Set working directory
WORKDIR /app

# Set production environment
ENV NODE_ENV=production

# Copy package files
COPY package*.json ./

# Install only production dependencies
RUN npm ci --omit=dev --legacy-peer-deps

# Copy the built assets from the builder stage
COPY --from=builder /app/dist ./dist

# Expose the default Cloud Run port
EXPOSE 8080

# Start the application using the compiled dist/server.cjs
CMD ["npm", "start"]
