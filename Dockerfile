# Multi-stage Dockerfile for Teachers Pride Backend (Render / Railway / Cloud Run)
FROM node:22-slim AS builder

WORKDIR /app

# Install build essentials for sharp / native bindings
RUN apt-get update && apt-get install -y --no-install-recommends \
    python3 \
    make \
    g++ \
    && rm -rf /var/lib/apt/lists/*

# Install root dependencies
COPY package*.json ./
RUN npm install

# Copy application sources
COPY . .

# Optional build of frontend static bundle if available
RUN npm run build || true

# Production runner image
FROM node:22-slim AS runner

WORKDIR /app

ENV NODE_ENV=production
ENV NODE_OPTIONS="--max-old-space-size=384"

# Install sharp runtime dependencies
RUN apt-get update && apt-get install -y --no-install-recommends \
    ca-certificates \
    curl \
    && rm -rf /var/lib/apt/lists/*

COPY --from=builder /app /app

EXPOSE 10000 3000 8080

# Healthcheck for orchestrator monitoring
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD curl -f http://127.0.0.1:${PORT:-10000}/api/health || exit 1

# Start the optimized production service with V8 memory cap
CMD ["node", "--max-old-space-size=384", "dist/server.cjs"]
