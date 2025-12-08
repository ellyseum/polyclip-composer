# =============================================================================
# PolyClip Composer - Production Dockerfile
# Multi-stage build for GCP Cloud Run (linux/amd64)
# =============================================================================

ARG TARGETPLATFORM=linux/amd64

# -----------------------------------------------------------------------------
# Stage 1: Builder - Install dependencies and build the application
# -----------------------------------------------------------------------------
FROM node:20-alpine AS builder

WORKDIR /app

# Install build dependencies
RUN apk add --no-cache python3 make g++

# Copy package files first for better layer caching
COPY package*.json ./

# Install all dependencies (including devDependencies for build)
# Use npm install since package-lock.json may not exist
RUN npm install --legacy-peer-deps

# Copy source files
COPY . .

# Build the Vite application for production
# Note: GEMINI_API_KEY is baked in at build time via Vite's define
ARG GEMINI_API_KEY
ENV GEMINI_API_KEY=${GEMINI_API_KEY}

RUN npm run build

# -----------------------------------------------------------------------------
# Stage 2: Runner - Minimal production image with web server
# -----------------------------------------------------------------------------
FROM node:20-alpine AS runner

WORKDIR /app

# Install a lightweight, production-ready static file server
RUN npm install -g serve@14

# Create non-root user for security
RUN addgroup --system --gid 1001 nodejs && \
    adduser --system --uid 1001 polyclip
    
# Copy built assets from builder
COPY --from=builder --chown=polyclip:nodejs /app/dist ./dist

# Switch to non-root user
USER polyclip

# Cloud Run uses PORT env var (default 3000)
ENV PORT=3000
ENV HOST=0.0.0.0

# Expose the port
EXPOSE 3000

# Health check for container orchestration
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD wget --no-verbose --tries=1 --spider http://localhost:${PORT}/ || exit 1

# Serve the static files
# -s: Single-page application mode (rewrites to index.html)
# -l: Listen on specific port
# -n: No clipboard (for headless environments)
CMD ["serve", "-s", "dist", "-l", "3000", "-n"]
