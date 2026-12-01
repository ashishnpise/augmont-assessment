# ===================================================
# Angular 21 Development Image with Hot Reload (HMR)
# ===================================================
FROM node:24-alpine

WORKDIR /app

# Install dependencies first for layer caching
COPY frontend/package*.json frontend/.npmrc* ./
RUN npm install

# Provide Docker dev proxy configuration referenced by angular.json
COPY docker/proxy.conf.json ./proxy.conf.json

# Expose Angular CLI development server port
EXPOSE 4200

# Set environment for development
ENV NODE_ENV=development

# Run Angular dev server with host 0.0.0.0 and polling for cross-platform file watching
CMD ["npx", "ng", "serve", "--host", "0.0.0.0", "--port", "4200", "--poll", "1000"]
