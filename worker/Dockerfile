# Use Alpine Linux as base image for minimal footprint
FROM node:24-alpine

# Set working directory
WORKDIR /app

# Install system dependencies including FFmpeg and Bun
RUN apk update && apk add --no-cache \
    ffmpeg \
    curl \
    bash \
    && rm -rf /var/cache/apk/*

# Install Bun
RUN curl -fsSL https://bun.sh/install | bash

# Add Bun to PATH
ENV PATH="/root/.bun/bin:$PATH"

# Copy package files first for better layer caching
COPY package*.json bun.lock ./

# Install Node.js dependencies using Bun
RUN bun install --production && bun cache clean

# Create a non-root user for security
RUN addgroup -g 1001 -S nodejs && \
    adduser -S worker -u 1001 -G nodejs

# Copy application code
COPY . .

# Change ownership of the app directory to the nodejs user
RUN chown -R worker:nodejs /app

# Switch to non-root user
USER worker

# For Fargate: single task execution, no persistent ports needed
# CMD will be overridden by Fargate task definition
CMD ["node", "index.js"]