# 后台管理（Cool-Vue）静态文件镜像，由 CI 构建（见 .github/workflows/ci.yml）。
# 站点 nginx 配置不打进镜像，由部署目录挂载（见 deploy/staging/nginx.conf）。
#
# EPS（接口清单）来自仓库里提交的 build/cool/eps.json：CI 里没有后端，
# 改 server 接口后要先连后端跑一次 admin dev 刷新它并提交，否则构建出的管理端接口树为空。

# --- Stage 1: Base ---
FROM node:22-alpine AS base
ARG NPM_REGISTRY
ENV PNPM_STORE_DIR=/pnpm/store
RUN corepack enable && corepack prepare pnpm@10.12.4 --activate && \
    if [ -n "$NPM_REGISTRY" ]; then pnpm config set registry "$NPM_REGISTRY"; fi
WORKDIR /build

# --- Stage 2: Dependencies ---
FROM base AS deps
COPY package.json pnpm-lock.yaml ./
RUN --mount=type=cache,id=pnpm-luolifen-admin,target=/pnpm/store \
    pnpm install --frozen-lockfile --store-dir=/pnpm/store

# --- Stage 3: Builder ---
FROM deps AS builder
COPY . .
# VITE_NAME 在依赖安装之后注入：改标题不会打掉依赖缓存层
ARG VITE_NAME
ENV VITE_NAME=$VITE_NAME
RUN pnpm build

# --- Stage 4: Production (Nginx) ---
FROM nginx:alpine AS production
ENV TZ=Asia/Shanghai
RUN apk add --no-cache tzdata && \
    cp /usr/share/zoneinfo/Asia/Shanghai /etc/localtime && \
    echo "Asia/Shanghai" > /etc/timezone && \
    apk del tzdata && \
    mkdir -p /usr/share/zoneinfo/Asia /app && \
    cp /etc/localtime /usr/share/zoneinfo/Asia/Shanghai

COPY --from=builder /build/dist /app

EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
