# Stage 1: Build Angular 21 Application
FROM node:24-alpine AS builder

WORKDIR /app

# Install dependencies
COPY frontend/package*.json frontend/.npmrc* ./
RUN npm install

# Copy application source and build production bundle
COPY frontend/ ./
RUN npm run build -- --configuration production

# Stage 2: Serve with Nginx Alpine
FROM nginx:alpine

# Remove default nginx index page
RUN rm -rf /usr/share/nginx/html/*

# Copy custom Nginx configuration
COPY docker/nginx.conf /etc/nginx/conf.d/default.conf

# Copy compiled application artifacts from builder stage
COPY --from=builder /app/dist/frontend/browser /usr/share/nginx/html

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]
