# 第一阶段：构建阶段
FROM node:lts-alpine AS builder

WORKDIR /app

# 配置alpine国内镜像加速
RUN sed -i "s@http://dl-cdn.alpinelinux.org/@https://repo.huaweicloud.com/@g" /etc/apk/repositories

# 安装tzdata和构建工具
RUN apk add --no-cache tzdata

# 设置时区为中国东八区
ENV TZ="Asia/Shanghai"

# 配置npm镜像源
RUN npm config set registry https://registry.npmmirror.com

# 先复制依赖配置文件，利用Docker层缓存
COPY package.json ./

# 安装所有依赖（包括开发依赖，用于构建）
RUN npm install && \
    npm cache clean --force

# 复制源代码
COPY . .

# 构建项目
RUN npm run build

# 删除开发依赖，但保留typescript（生产环境需要）
RUN npm prune --production && \
    npm install typescript --save && \
    rm -rf node_modules/.cache && \
    rm -rf /root/.npm && \
    rm -rf /tmp/*

# 第二阶段：生产阶段（最终镜像）
FROM node:lts-alpine AS production

WORKDIR /app

# 配置alpine国内镜像加速
RUN sed -i "s@http://dl-cdn.alpinelinux.org/@https://repo.huaweicloud.com/@g" /etc/apk/repositories

# 只安装运行时必需的tzdata
RUN apk add --no-cache tzdata dumb-init && \
    rm -rf /var/cache/apk/*

# 设置时区
ENV TZ="Asia/Shanghai"
ENV NODE_ENV="production"

# 从构建阶段复制构建产物和依赖
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/package.json ./
COPY --from=builder /app/src/entities.ts ./
COPY --from=builder /app/bootstrap.js ./
COPY --from=builder /app/public ./public

# 如果端口更换，这边可以更新一下
EXPOSE 8001

# 使用dumb-init作为入口点，优雅处理信号
ENTRYPOINT ["dumb-init", "--"]

# 启动应用（使用 bootstrap.js）
CMD ["node", "bootstrap.js"]