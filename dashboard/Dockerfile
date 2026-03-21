# ── Dashboard (Frontend + Backend API) ──
FROM node:20-alpine AS builder

WORKDIR /app

# Install dependencies
COPY package.json package-lock.json* ./
RUN npm install

# Copy source and build frontend
COPY . .
RUN npm run build

# ── Production image ──
FROM node:20-alpine

WORKDIR /app

# Copy only production deps
COPY package.json package-lock.json* ./
RUN npm install --omit=dev

# Copy built frontend + server
COPY --from=builder /app/dist ./dist
COPY server ./server
COPY .env* ./

EXPOSE 3001

CMD ["node", "server/index.js"]
