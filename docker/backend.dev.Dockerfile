# ========================================================
# Node.js / Express Development Image with Live Reloading
# ========================================================
FROM node:24-alpine

WORKDIR /app

# Install native build tools if required by dependencies
RUN apk add --no-cache python3 make g++

# Install dependencies
COPY backend/package*.json ./
RUN npm install

# Copy configuration files
COPY backend/tsconfig.json ./
COPY backend/.sequelizerc ./

# Expose backend service port
EXPOSE 3000

ENV NODE_ENV=development
ENV PORT=3000

# Run database migrations & seeders, then start ts-node-dev with hot reload
CMD ["sh", "-c", "npx sequelize-cli db:migrate && npx sequelize-cli db:seed:all && exec npm run dev"]
