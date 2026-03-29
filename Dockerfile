# Build stage
FROM oven/bun:1-alpine AS builder

WORKDIR /app

# Install dependencies first (cache layer)
COPY package.json bun.lock* ./
RUN bun install --frozen-lockfile

# Copy source code (certs excluded via .dockerignore)
COPY . .

# Build client and server
RUN bun run build

# Production stage
FROM oven/bun:1-alpine

WORKDIR /app

# Copy built artifacts
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/package.json ./

# certs/ will be mounted as a volume by Dokploy
# No COPY certs here — they come from the host via volume mount

ENV NODE_ENV=production
ENV PORT=3002
ENV HOST=0.0.0.0
ENV NO_OPEN=1

EXPOSE 3002

CMD ["bun", "run", "dist/server/index.js"]
