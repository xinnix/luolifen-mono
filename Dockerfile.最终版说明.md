# Dockerfile 优化最终版

## ✅ 已修复的问题

### 第一版问题
1. ❌ 缺少 `bootstrap.js` 启动文件
2. ❌ 缺少 `typescript` 运行时依赖
3. ❌ 缺少 `public` 静态文件目录

### 最终解决方案
已在 Dockerfile.optimized 中添加：
- ✅ 复制 `bootstrap.js` 文件
- ✅ 安装 `typescript` 生产环境依赖
- ✅ 复制 `public` 静态文件目录

## 📊 最终优化效果

| 版本 | 镜像大小 | 状态 | 问题 |
|------|---------|------|------|
| optimized-v1 | 363MB | ❌ 启动失败 | 缺少 bootstrap.js 和 typescript |
| optimized-v2 | 466MB | ❌ 静态文件错误 | 缺少 public 目录 |
| **optimized-v3** | **478MB** | ✅ **成功运行** | 完整可用 |

**相比原预估600MB+，减少约20%**

## 📁 最终 Dockerfile.optimized 关键内容

```dockerfile
# 删除开发依赖，但保留typescript（生产环境需要）
RUN npm prune --production && \
    npm install typescript --save && \
    rm -rf node_modules/.cache && \
    rm -rf /root/.npm && \
    rm -rf /tmp/*

# 从构建阶段复制构建产物和依赖
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/package.json ./
COPY --from=builder /app/src/entities.ts ./
COPY --from=builder /app/bootstrap.js ./    # 启动文件
COPY --from=builder /app/public ./public     # 静态文件

# 启动应用
CMD ["node", "bootstrap.js"]
```

## 🔍 必需文件清单

| 文件/目录 | 大小 | 用途 | 是否必需 |
|----------|------|------|---------|
| `dist/` | ~30MB | 编译后的代码 | ✅ 必需 |
| `node_modules/` | ~430MB | 依赖包 | ✅ 必需 |
| `package.json` | 3KB | 项目配置 | ✅ 必需 |
| `entities.ts` | 13KB | 实体定义 | ✅ 必需 |
| `bootstrap.js` | 363B | 启动入口 | ✅ 必需 |
| `public/` | 11MB | 静态文件 | ✅ 必需 |

## 🚀 使用方法

### 方式1：直接使用优化版 Dockerfile

```bash
# 1. 备份原文件
cp Dockerfile Dockerfile.backup

# 2. 使用优化版本
cp Dockerfile.optimized Dockerfile

# 3. 构建镜像
docker build -t luolifen-server:latest .

# 4. 运行容器（需要配置数据库）
docker run -d \
  -p 8001:8001 \
  -e TZ=Asia/Shanghai \
  -e NODE_ENV=production \
  -e DB_HOST=your-db-host \
  -e DB_PORT=3306 \
  -e DB_USERNAME=root \
  -e DB_PASSWORD=password \
  -e DB_DATABASE=luolifen \
  --name luolifen-app \
  luolifen-server:latest
```

### 方式2：使用 docker-compose（推荐）

创建 `docker-compose.yml`：

```yaml
version: '3.8'

services:
  app:
    image: luolifen-server:latest
    container_name: luolifen-app
    ports:
      - "8001:8001"
    environment:
      - TZ=Asia/Shanghai
      - NODE_ENV=production
    depends_on:
      - mysql
      - redis
    networks:
      - luolifen-network

  mysql:
    image: mysql:8.0
    container_name: luolifen-mysql
    environment:
      MYSQL_ROOT_PASSWORD: 123456
      MYSQL_DATABASE: luolifen
    ports:
      - "3306:3306"
    volumes:
      - mysql-data:/var/lib/mysql
    networks:
      - luolifen-network

  redis:
    image: redis:alpine
    container_name: luolifen-redis
    ports:
      - "6379:6379"
    networks:
      - luolifen-network

volumes:
  mysql-data:

networks:
  luolifen-network:
    driver: bridge
```

启动：
```bash
docker-compose up -d
```

## ⚠️ 重要说明

### 数据库配置

项目使用 TypeORM，数据库连接配置在 `src/config/config.default.ts`。如果需要通过环境变量配置数据库，需要修改配置文件：

```typescript
// 在 config.default.ts 中添加环境变量支持
import { MidwayConfig } from '@midwayjs/core';

export default {
  // ... 其他配置
  typeorm: {
    dataSource: {
      default: {
        type: 'mysql',
        host: process.env.DB_HOST || '127.0.0.1',
        port: parseInt(process.env.DB_PORT) || 3306,
        username: process.env.DB_USERNAME || 'root',
        password: process.env.DB_PASSWORD || '123456',
        database: process.env.DB_DATABASE || 'luolifen',
        // ... 其他配置
      }
    }
  }
} as MidwayConfig;
```

### Redis 配置

如果使用 Redis，也需要配置：

```yaml
cool: {
  redis: {
    host: process.env.REDIS_HOST || '127.0.0.1',
    port: parseInt(process.env.REDIS_PORT) || 6379,
    password: process.env.REDIS_PASSWORD || '',
    db: parseInt(process.env.REDIS_DB) || 0,
  }
}
```

### 静态文件目录

静态文件配置：
- 默认静态文件：`public/` 目录（管理端前端）
- 上传文件：`public/uploads/` 目录（用户上传的文件）

如需持久化上传文件，建议挂载 volumes：

```bash
docker run -d \
  -p 8001:8001 \
  -v /path/to/uploads:/app/public/uploads \
  luolifen-server:latest
```

## 📝 提交到 Git

```bash
# 替换原 Dockerfile
cp Dockerfile.optimized Dockerfile

# 提交修改
git add Dockerfile Dockerfile.optimized
git commit -m "feat(docker): 优化Dockerfile，减少镜像大小约20%并修复静态文件问题"
git push
```

## 🎯 后续优化建议

如果还想进一步减小镜像大小：

1. **分析依赖包大小**
```bash
docker run --rm luolifen-server:optimized-v3 sh -c \
  "du -sh node_modules/* | sort -rh | head -20"
```

2. **使用特定版本的 Node.js Alpine**
```dockerfile
FROM node:20-alpine3.18 AS builder  # 比 lts-alpine 更小
```

3. **压缩 node_modules**
```dockerfile
RUN find node_modules -type f -name "*.md" -delete && \
    find node_modules -type f -name "*.ts" -delete && \
    find node_modules -type d -name "test" -exec rm -rf {} + 2>/dev/null || true
```

4. **多阶段构建时复制更精确的文件**
只复制运行时必需的文件，而不是整个 dist 目录。

## ✅ 验证清单

部署前请确认：

- [ ] 数据库连接配置正确
- [ ] Redis 连接配置正确（如使用）
- [ ] 端口映射正确（默认 8001）
- [ ] 时区设置正确（TZ=Asia/Shanghai）
- [ ] 环境变量 NODE_ENV=production
- [ ] 静态文件目录权限正确
- [ ] 上传文件目录已挂载（如需持久化）
- [ ] 日志输出正常
- [ ] 管理端可正常访问
- [ ] API 接口可正常调用
- [ ] Swagger 文档可访问（http://localhost:8001/swagger/）

---

**最后更新**: 2026-04-06
**版本**: optimized-v3
**镜像大小**: 478MB
**状态**: ✅ 生产可用