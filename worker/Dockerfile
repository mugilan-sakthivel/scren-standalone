# Minimal Node.js image with musl (Alpine) and FFmpeg for audio extraction
FROM node:24-alpine

# Set working directory
WORKDIR /app

# Install system dependencies (ffmpeg for fluent-ffmpeg)
RUN apk add --no-cache \
    ffmpeg \
    bash \
    curl

# Copy dependency manifests first to leverage Docker layer caching
COPY package.json ./

# Install production dependencies only
RUN npm install --omit=dev && npm cache clean --force

# Prisma needs the schema to generate the client at build time
COPY prisma ./prisma

# Generate Prisma client (targets linux-musl automatically on Alpine)
RUN npx prisma generate

# Copy the rest of the application source
COPY . .

# Create runtime directories used by the app and set permissions
RUN mkdir -p /app/temp /app/output && \
    chown -R node:node /app

# Run as non-root user from the Node image
USER node

# The worker is a single-run process (no ports exposed)
ENV NODE_ENV=production
CMD ["node", "index.js"]