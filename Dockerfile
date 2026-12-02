# syntax=docker/dockerfile:1

FROM node:22-slim

WORKDIR /app

# pnpm is pinned by the packageManager field in package.json.
RUN corepack enable

# Copy the workspace, then install and build inside the image.
COPY . .

RUN pnpm install --frozen-lockfile \
  && pnpm build

ENV NODE_ENV=production
ENV PORT=3001
EXPOSE 3001

# The server bundles the engine/AI and serves apps/web/dist from the same origin.
CMD ["node", "apps/server/dist/server.js"]
