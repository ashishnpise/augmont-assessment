# Stage 1: Build TypeScript Application
FROM node:24-alpine AS builder

WORKDIR /app

# Install build dependencies for native compilation if required
RUN apk add --no-cache python3 make g++

# Install package dependencies
COPY backend/package*.json ./
RUN npm install

# Copy source files and configuration
COPY backend/tsconfig.json ./
COPY backend/src/ ./src/

# Compile TypeScript to JavaScript in dist/
RUN npm run build

# Stage 2: Lean Production Runner
FROM node:24-alpine AS runner

WORKDIR /app

# Install production dependencies and local sequelize-cli for migrations & seeders
COPY backend/package*.json ./
RUN npm install --omit=dev && npm install --no-save sequelize-cli

# Copy compiled JavaScript output from builder
COPY --from=builder /app/dist ./dist

# Copy migrations, seeders, database config, and .sequelizerc
COPY --from=builder /app/src/database ./src/database
COPY backend/.sequelizerc ./

# Create directories for models resolution and persistent uploads
RUN mkdir -p /app/src/models /app/uploads

# Expose backend service port
EXPOSE 3000

# Default environment configuration
ENV NODE_ENV=production
ENV PORT=3000

# Execute database migrations and seeders, then launch the production server as PID 1
CMD ["sh", "-c", "npx sequelize-cli db:migrate && npx sequelize-cli db:seed:all && exec node dist/server.js"]
