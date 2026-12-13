FROM node:20-alpine

WORKDIR /app

# Copy package files
COPY package*.json ./

# Install production dependencies only
RUN npm ci --omit=dev

# Copy source code
COPY . .

# Expose port
EXPOSE 3000

USER node

# Migrations are a separate step (npm run migrate) so cold starts stay fast
CMD ["node", "src/server.js"]
