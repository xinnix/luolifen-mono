# 罗丽芬测试环境（staging）部署手册

测试环境给新功能开发和演示用，部署在测试机上（该机还跑着如故生产的容器），与罗丽芬的生产完全隔离：

- 自带 MySQL 和 Redis 容器，不碰生产的 RDS 和 Redis。
- 后端和后台的镜像都来自新仓库 `xinnix/luolifen-mono` 的 `next` 分支（GHCR 的 `staging` 标签），和生产的 Docker Hub 镜像没有关系。
- 数据是生产库的一次性脱敏副本，任何数据都不会回流到生产。

## 测试机端口分配（全机）

| 宿主机端口 | 归属                    | 绑定      | 容器内 | 说明                                                               |
| ---------- | ----------------------- | --------- | ------ | ------------------------------------------------------------------ |
| 3000       | wesale-api-prod         | 0.0.0.0   | 3000   | 如故 API（在跑，勿动）                                             |
| 3001       | wesale-landing-prod     | 0.0.0.0   | 3001   | 如故 landing（在跑，勿动）                                         |
| 3005       | loom-landing            | 0.0.0.0   | 80     | loom 官网（在跑，勿动）                                            |
| 8081       | wesale-admin-prod       | 0.0.0.0   | 80     | 如故后台（在跑，勿动）                                             |
| 8011       | luolifen-staging-server | 127.0.0.1 | 8001   | 一物一码测试 API（本 compose）                                     |
| 8082       | luolifen-staging-admin  | 127.0.0.1 | 80     | 一物一码测试后台（本 compose；原 8081 撞如故后台，已改）           |
| 3030       | meiliclub-test-api      | 127.0.0.1 | 3000   | 美丽俱乐部测试 API（meiliclub `deploy/test/`，与本地开发端口一致） |
| 3031       | meiliclub-test-admin    | 127.0.0.1 | 80     | 美丽俱乐部测试后台                                                 |
| 5432       | 1Panel-postgresql       | 0.0.0.0   | 5432   | 1Panel 的 PostgreSQL（在跑；美丽俱乐部测试库是其中的专用库）       |
| 6379       | 1Panel-redis            | 127.0.0.1 | 6379   | 1Panel 的 Redis（在跑；美丽俱乐部用其中的独立 DB 号）              |

规则：一个端口全机只属于一个服务；在跑的服务不动；新服务一律绑 127.0.0.1、由 1Panel 反代，取号先查这张表。预留 3020（kaiyan 若上机）、3032（meiliclub landing 若需要）。

> 这张表在 meiliclub 仓 `deploy/test/README.md` 有一份副本，改动时两边同步。

访问路径：浏览器或小程序 → 宿主机站点（HTTPS）→ `127.0.0.1:8082`（admin 容器里的 nginx）→ 后台页面，或 `/api/` 转给 server 容器。

## 文件一览

| 文件                          | 作用                                                                    |
| ----------------------------- | ----------------------------------------------------------------------- |
| `docker-compose.yml`          | db、redis、server、admin 四个常驻容器，外加一个只在同步时用到的 db-sync |
| `nginx.conf`                  | admin 容器用的站点配置                                                  |
| `.env.example`                | 测试环境配置模板，复制为 `.env` 填写                                    |
| `.env.prod-read.example`      | 生产库只读账号模板，复制为 `.env.prod-read` 填写                        |
| `sync-db.sh`、`sync-inner.sh` | 导出生产库、灌入测试库、脱敏、核对                                      |
| `sanitize.sql`                | 脱敏规则                                                                |
| `rewrite-domain.sql`          | 可选：把库里的上传地址改到测试域名                                      |

`.env`、`.env.prod-read`、`data/`、`logs/` 都不入库。

## 首次部署

以下命令都在服务器上的部署目录里执行（路径自定，下文用 `/opt/luolifen-staging`）。

### 1. 预检

```bash
free -h                               # 可用内存建议 4G 以上
df -h                                 # 磁盘：测试库的大小约等于生产库
ss -lntp | grep -E ':(8011|8082)\b'   # 两个端口没被占用；占用了就改 .env 里的 SERVER_PORT / ADMIN_PORT
```

### 2. 登录镜像仓库

镜像仓库是私有的。在 GitHub 创建一个只读令牌（classic token，勾 `read:packages`），然后在服务器上：

```bash
docker login ghcr.io
```

拉不到 `redis`、`nginx` 等公共镜像时，把 `.env` 里对应的 `*_IMAGE` 换成能访问的镜像源地址。

### 3. 域名与站点

1. DNS：把测试域名（暂定 `staging-yima.luolifen.cn`）解析到这台服务器。
2. 1Panel：网站 → 创建网站 → 反向代理，目标 `http://127.0.0.1:8082`。
3. 给站点申请并开启 HTTPS 证书。

### 4. 给后台接口加访问限制

小程序只走 `/api/app/`，后台走 `/api/admin/`。给 `/api/admin/` 加一层密码访问，后台不会被外人打开。

```bash
# 生成密码文件（用户名 demo，自行替换密码和路径）
echo "demo:$(openssl passwd -apr1 '换成你的密码')" > /opt/luolifen-staging/.htpasswd
chmod 644 /opt/luolifen-staging/.htpasswd
```

在 1Panel 的站点配置文件里，加上这一段（放在已有的 `location /` 之前）：

```nginx
location ^~ /api/admin/ {
    auth_basic "staging";
    auth_basic_user_file /opt/luolifen-staging/.htpasswd;
    proxy_pass http://127.0.0.1:8082;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_read_timeout 300s;
}
```

保存后验证：浏览器打开 `https://<测试域名>/api/admin/base/open/captcha` 应当先要密码。

### 5. 同步部署目录并准备配置

在本机：

```bash
rsync -av deploy/staging/ user@server:/opt/luolifen-staging/
```

在服务器上：

```bash
cd /opt/luolifen-staging
cp .env.example .env && chmod 600 .env
```

按 `.env` 里的注释填写。必填项：

- `MYSQL_ROOT_PASSWORD`、`MYSQL_PASSWORD`
- `JWT_SECRET_BASE`、`JWT_SECRET_STAFF`、`JWT_SECRET_USER`：三个各自生成，缺一个后端就拒绝启动
- `STAGING_ADMIN_PASSWORD`：同步后所有后台账号都用这个密码登录
- `STAGING_DOMAIN`：和第 3 步的站点地址一致，上传的文件通过它访问

### 6. 同步数据

**建只读账号**。在 RDS 控制台建一个账号，只给生产库的查询权限，白名单里要有这台服务器：

```sql
CREATE USER 'lily_ro'@'%' IDENTIFIED BY '换成强密码';
GRANT SELECT ON `lily-prod`.* TO 'lily_ro'@'%';
```

**填写来源**：

```bash
cp .env.prod-read.example .env.prod-read && chmod 600 .env.prod-read
```

**执行**。它会把测试库里的现有数据整个替换掉，脱敏完成之前 server 和 admin 是停着的：

```bash
docker compose up -d --wait db     # 首次需要先初始化数据库
./sync-db.sh
```

**看报告**，有三处需要确认：

1. **版本**。脚本会打印生产库的版本。如果和 `MYSQL_IMAGE` 的大版本不一致，它会停下来：把 `MYSQL_IMAGE` 改成同一个大版本，`docker compose down` 后删掉 `data/mysql`，重新执行。
2. **启用的插件**。库里带 `hook=upload` 的云存储插件（如 `upload-oss`）在测试环境会被停用并清空配置，改用本地存储。已有图片仍然从原来的云存储地址读取（只读）。如果生产用的本来就是本地上传，需要把生产的上传文件目录拷到 `data/cool/<一串字符>/upload/` 下，再把 `.env` 里 `REWRITE_UPLOAD_DOMAIN` 设为 `1` 重新同步。
3. **启用的定时任务**（`task_info`）。确认它们在测试环境里也适用。

### 7. 后台镜像

后台不再本地构建上传：推送 `next` 分支后 CI 出 `ghcr.io/xinnix/luolifen-mono/admin:staging`，compose 直接拉取，日常更新和后端一样 `pull` + `up`。

**改了 server 接口必须先刷新 EPS。** 后台的接口清单 `admin/build/cool/eps.json` 由后端生成、随仓库提交（构建期注入，CI 里没有后端）。在本地连着后端跑一次 `cd admin && pnpm dev`，把刷新后的 eps 和 server 改动一起提交。EPS 过期的话，镜像里的管理端接口树是空的，页面调用全部失败。

测试版后台的标题带标识（`VITE_NAME` 由 CI 按 `next` 分支注入），标签页上一眼能分清。

### 8. 小程序体验版

在 `staffapp/` 目录放一个不入库的 `.env.production.local`，两行：

```
VITE_APP_ENV=staging
VITE_APP_HOST=https://staging-yima.luolifen.cn
```

HBuilderX 发行得到的就是测试版：接口连测试环境，底部有橙色“测试环境 · 非正式数据”标识。在小程序后台把测试域名加进 request 合法域名，上传后设为体验版。发正式版之前把这个文件删掉。

## 日常操作

```bash
docker compose pull server admin && docker compose up -d server admin   # 更新后端与后台（CI 每次推送 next 都会出新的 staging 标签）
./sync-db.sh                                                # 重新同步数据（替换测试库全部数据）
docker compose logs -f server                               # 启动日志
tail -f logs/server/cool-admin/common-error.log             # 请求报错只写这个文件，不进 docker logs
docker compose exec db mysql -uroot -p lily-staging         # 进测试库
docker compose ps                                           # 状态
```

临时验证某个提交：把 `.env` 里的 `SERVER_TAG`（后台同理 `ADMIN_TAG`）改成 `next-<短提交号>`，再 `docker compose up -d server admin`。

## 红线

- `.env` 和 `.env.prod-read` 里有密钥，不要提交、不要外发。
- 生产库只能用只读账号导出。脚本检测到写权限会拒绝执行。
- `SERVER_TAG` 不要指向 `latest`，那是 `main` 分支的镜像。
- 测试环境不能连生产的数据库和 Redis：库名不以 `-staging` 结尾时后端会拒绝启动。
- 测试环境的登录凭证不能拿到生产上用：两边的 jwt 密钥不同，生产会直接拒绝。

## 附：先在本机演练一遍

可以把本机的 `lily-dev` 库当成“生产库”，在本机走完整个流程：

```bash
cd deploy/staging
cp .env.example .env && cp .env.prod-read.example .env.prod-read   # 按注释填写
```

- `.env`：端口换成不冲突的（如 `18011`、`18081`），`STAGING_DOMAIN` 写 `http://127.0.0.1:18081`。
- `.env.prod-read`：`PROD_DB_HOST=host.docker.internal`，库名 `lily-dev`，本机账号，并加一行 `PROD_DB_ALLOW_WRITABLE=1`。
- 拉不到 GHCR 时，后台镜像先本地构建：`docker build -t luolifen-admin-local admin/`，`.env` 里设 `ADMIN_IMAGE=luolifen-admin-local`（server 的 `SERVER_IMAGE` 同理）。`MYSQL_IMAGE`、`REDIS_IMAGE` 拉不到时换成能访问的镜像源地址。

```bash
docker compose up -d --wait db && ./sync-db.sh
docker compose down -v            # 演练完，再删掉 data/、logs/、.env*
```
