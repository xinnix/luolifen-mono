# 后台管理（Cool-Vue）静态文件镜像，由 CI 构建（见 .github/workflows/ci.yml）。
# 站点 nginx 配置不打进镜像，由部署目录挂载（见 deploy/staging/nginx.conf）。
#
# EPS（接口清单）来自仓库里提交的 build/cool/eps.json：CI 里没有后端，
# 改 server 接口后要先连后端跑一次 admin dev 刷新它并提交，否则构建出的管理端接口树为空。

FROM node:22-alpine AS builder
WORKDIR /build
# 国内源，与 server/Dockerfile 的约定一致
ENV npm_config_registry=https://registry.npmmirror.com
RUN npm install -g pnpm@10.12.4
COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile
COPY . .
# VITE_NAME 在依赖安装之后注入：改标题不会打掉依赖缓存层
ARG VITE_NAME
ENV VITE_NAME=$VITE_NAME
RUN pnpm build

FROM nginx:alpine
RUN mkdir /app
COPY --from=builder /build/dist /app
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
