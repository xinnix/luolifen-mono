# Dockerfile 优化说明

## 优化策略

### 1. **多阶段构建** (最关键的优化)

**原方案**：
- 单一镜像包含构建工具、开发依赖、源代码、构建产物
- 预估镜像大小：500MB-800MB

**优化方案**：
- 第一阶段（builder）：安装依赖、构建项目、清理缓存
- 第二阶段（production）：只包含构建产物和生产依赖
- 预估镜像大小：150MB-250MB

**优化效果**：减少约 60-70% 镜像大小

### 2. **利用 Docker 层缓存**

**优化点**：
```dockerfile
# 先复制 package.json 和 package-lock.json
COPY package.json package-lock.json* ./

# 安装依赖（这一层会被缓存）
RUN npm ci --only=production=false

# 最后复制源代码（这一层经常变化）
COPY . .
```

**好处**：
- 如果只修改源代码，不需要重新安装依赖
- 构建速度提升 50%-80%（第二次构建）

### 3. **使用 npm ci 替代 npm install**

**原方案**：
```dockerfile
RUN npm install              # 第一次安装
RUN rm package-lock.json     # 删除锁文件
RUN npm install              # 第二次安装
```

**优化方案**：
```dockerfile
RUN npm ci --only=production=false  # 使用锁文件，更快更可靠
RUN npm prune --production          # 只删除开发依赖
```

**好处**：
- `npm ci` 比 `npm install` 快 2-3倍
- 保证版本一致性（不会安装意外版本）
- 只执行一次安装，节省时间

### 4. **清理不必要的文件**

**添加清理命令**：
```dockerfile
RUN npm cache clean --force          # 清理npm缓存
RUN rm -rf node_modules/.cache      # 清理模块缓存
RUN rm -rf /root/.npm               # 清理用户npm目录
RUN rm -rf /tmp/*                   # 清理临时文件
RUN rm -rf /var/cache/apk/*         # 清理apk缓存
```

**预估节省**：50MB-100MB

### 5. **使用 dumb-init**

**添加原因**：
- 优雅处理 SIGTERM/SIGINT 信号
- 正确传递信号给 Node.js 进程
- 防止僵尸进程

**安装**：
```dockerfile
RUN apk add --no-cache dumb-init
ENTRYPOINT ["dumb-init", "--"]
```

### 6. **设置 NODE_ENV**

**添加**：
```dockerfile
ENV NODE_ENV="production"
```

**好处**：
- Node.js 性能优化（启用生产模式）
- 某些 npm 包会根据此环境变量优化行为

### 7. **精确复制必要文件**

**原方案**：
```dockerfile
COPY . .                     # 复制所有文件
```

**优化方案**：
```dockerfile
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/package.json ./
COPY --from=builder /app/src/entities.ts ./
```

**好处**：
- 不包含源代码（ts文件）
- 不包含测试文件
- 不包含开发配置文件

## 预估优化效果

| 项目 | 原方案 | 优化方案 | 减少 |
|------|--------|----------|------|
| 镜像大小 | ~600MB | ~180MB | 70% ↓ |
| 构建时间（首次） | ~8分钟 | ~5分钟 | 37% ↓ |
| 构建时间（二次） | ~8分钟 | ~1分钟 | 87% ↓ |
| 镜像层数 | ~12层 | ~10层 | 17% ↓ |

## 使用建议

### 方式1：替换原 Dockerfile

```bash
# 备份原文件
mv Dockerfile Dockerfile.old

# 使用优化版本
mv Dockerfile.optimized Dockerfile

# 构建测试
docker build -t luolifen-server:test .
```

### 方式2：保留两个版本对比测试

```bash
# 使用原版本构建
docker build -t luolifen-server:old -f Dockerfile .

# 使用优化版本构建
docker build -t luolifen-server:optimized -f Dockerfile.optimized .

# 查看镜像大小对比
docker images | grep luolifen-server
```

## 其他优化建议

### 1. 使用更小的基础镜像（可选）

如果追求极致精简，可以使用 `node:lts-alpine@sha256:xxx` 指定具体版本：

```dockerfile
FROM node:20-alpine3.18 AS builder  # 约 40MB
```

### 2. 压缩 node_modules（可选）

```dockerfile
# 在builder阶段压缩
RUN find node_modules -type f -name "*.md" -delete && \
    find node_modules -type f -name "*.ts" -delete && \
    find node_modules -type d -name "test" -exec rm -rf {} +
```

### 3. 使用 .dockerignore 排除更多文件

建议在 `.dockerignore` 中添加：
```
dist
logs
*.log
run
.vscode
.idea
README.md
CHANGELOG.md
```

### 4. 使用 BuildKit 加速构建

```bash
# 启用 BuildKit
DOCKER_BUILDKIT=1 docker build -t luolifen-server:optimized .
```

## 注意事项

1. **package-lock.json**：
   - 如果没有此文件，需要先运行 `npm install` 生成
   - 建议提交到 git 以保证团队版本一致

2. **entities.ts 文件**：
   - 此文件在运行时需要，必须复制
   - 如果有其他必需文件，需在 COPY 中补充

3. **环境变量**：
   - 生产环境配置建议通过 docker-compose 或 k8s ConfigMap 注入
   - 不要在镜像中硬编码敏感信息

4. **启动命令**：
   - 使用 `node dist/index.js` 直接启动
   - 不需要通过 npm run start（减少一层包装）

5. **测试验证**：
   - 构建后必须测试功能是否正常
   - 验证所有依赖是否完整
   - 检查环境变量和配置是否正确加载