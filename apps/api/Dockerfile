# WishMD API — build from the repository root:
#   docker build -f apps/api/Dockerfile -t wishmd-api .
FROM node:22-alpine AS base
RUN corepack enable && corepack prepare pnpm@10.28.0 --activate
WORKDIR /repo

FROM base AS build
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json ./
COPY apps/api/package.json apps/api/
RUN pnpm install --frozen-lockfile --filter @wishmd/api...
COPY apps/api apps/api
RUN pnpm --filter @wishmd/api build \
 && pnpm --filter @wishmd/api deploy --legacy --prod /out

FROM node:22-alpine AS run
ENV NODE_ENV=production
WORKDIR /app
# ffmpeg converts uploaded videos to web MP4 and makes thumbnails
RUN apk add --no-cache ffmpeg && addgroup -S app && adduser -S app -G app \
 && mkdir -p /app/uploads && chown app:app /app/uploads
COPY --from=build /out/node_modules ./node_modules
COPY --from=build /out/package.json ./package.json
COPY --from=build /repo/apps/api/dist ./dist
COPY --from=build /repo/apps/api/drizzle ./drizzle
USER app
EXPOSE 4000
# Apply migrations and reference data on every start (both are safe to repeat), then serve.
CMD ["sh", "-c", "node dist/src/db/migrate.js && node dist/src/db/seed.js && node dist/src/main.js"]
