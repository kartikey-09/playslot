FROM node:24-alpine AS web-build
ENV NEXT_TELEMETRY_DISABLED=1
WORKDIR /web
COPY web/package.json web/package-lock.json ./
RUN npm ci
COPY web/ ./
RUN npm run build

# Next.js compiler and image tools are optional packages that only the build needs.
FROM node:24-alpine AS web-packages
WORKDIR /web
COPY web/package.json web/package-lock.json ./
RUN npm ci --omit=dev --omit=optional

FROM node:24-alpine AS api-packages
WORKDIR /api
COPY api/package.json api/package-lock.json ./
RUN npm ci --omit=dev

FROM node:24-alpine
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 WEB_DIR=/app/web
WORKDIR /app
COPY --from=web-packages /web/node_modules ./web/node_modules
COPY --from=web-build /web/.next ./web/.next
COPY web/package.json web/next.config.mjs ./web/
COPY web/public ./web/public
COPY --from=api-packages /api/node_modules ./api/node_modules
COPY api/package.json ./api/
COPY api/migrations ./api/migrations
COPY api/src ./api/src
USER node
EXPOSE 3000
HEALTHCHECK --interval=10s --timeout=3s --start-period=20s --retries=5 \
  CMD wget -qO- "http://127.0.0.1:${PORT}/api/health" || exit 1
CMD ["node", "api/src/main.js"]
