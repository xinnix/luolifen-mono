# Multi-stage Dockerfile for Server (MidwayJS + Cool-Admin)
# 参考 meiliclub/Dockerfile.api：拆分构建依赖与纯生产依赖，利用 BuildKit 缓存加速

# --- Stage 1: Base (环境准备) ---
FROM node:22-alpine AS base
ARG NPM_REGISTRY
ENV PNPM_STORE_DIR=/pnpm/store
RUN corepack enable && corepack prepare pnpm@10.12.4 --activate && \
    if [ -n "$NPM_REGISTRY" ]; then pnpm config set registry "$NPM_REGISTRY"; fi
WORKDIR /app

# --- Stage 2: Dependencies (全量依赖，用于编译) ---
FROM base AS deps
COPY package.json pnpm-lock.yaml ./
RUN --mount=type=cache,id=pnpm-luolifen-server,target=/pnpm/store \
    pnpm install --frozen-lockfile --store-dir=/pnpm/store

# --- Stage 3: Builder (源码编译) ---
FROM deps AS builder
COPY . .
# 生成实体索引、Midway bundle 并编译（关闭 inlineSourceMap 减小 dist 体积）
RUN pnpm exec cool entity && \
    pnpm exec bundle && \
    pnpm exec mwtsc --cleanOutDir --inlineSourceMap false && \
    rm -rf /app/public/uploads /app/public/Thumbs.db /app/public/swagger/*.map

# --- Stage 4: Production Dependencies (仅安装生产依赖) ---
FROM base AS prod-deps
COPY package.json pnpm-lock.yaml ./
RUN --mount=type=cache,id=pnpm-luolifen-server,target=/pnpm/store \
    pnpm install --prod --frozen-lockfile --store-dir=/pnpm/store

# --- Stage 5: Production (最终运行镜像) ---
FROM node:22-alpine AS production
WORKDIR /app

# 时区配置（仅保留 Asia/Shanghai 单文件并移除 tzdata 包，确保 musl 与 Node 均生效）+ dumb-init 信号处理
ENV TZ=Asia/Shanghai
ENV NODE_ENV=production
RUN apk add --no-cache tzdata dumb-init && \
    cp /usr/share/zoneinfo/Asia/Shanghai /etc/localtime && \
    echo "Asia/Shanghai" > /etc/timezone && \
    apk del tzdata && \
    mkdir -p /usr/share/zoneinfo/Asia && \
    cp /etc/localtime /usr/share/zoneinfo/Asia/Shanghai

# 仅复制运行时必需的产物与生产依赖
COPY --from=prod-deps /app/node_modules ./node_modules
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/package.json ./package.json
COPY --from=builder /app/bootstrap.js ./bootstrap.js
COPY --from=builder /app/public ./public
# 数据库自动迁移：版本化 SQL 目录 + runner（mysql2 已在生产依赖里）+ 启动入口脚本
# 见 migrations/README.md；容器启动时先跑迁移，失败则不启动后端
COPY migrations ./migrations
COPY scripts/migrate.js scripts/migrate-lib.js ./scripts/
COPY docker-entrypoint.sh ./docker-entrypoint.sh
RUN chmod +x ./docker-entrypoint.sh

EXPOSE 8001

ENTRYPOINT ["dumb-init", "--"]
CMD ["./docker-entrypoint.sh"]
