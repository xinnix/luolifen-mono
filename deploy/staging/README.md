# 罗丽芬测试环境（staging）部署手册

测试环境给新功能开发和演示用，部署在测试机上（该机还跑着如故生产的容器），与罗丽芬的生产完全隔离：

- 数据库和缓存都不单起：MySQL 用 1Panel 共享实例（`1Panel-mysql-a31V`）里的**专用库**，Redis 用 1Panel 共享实例（`1Panel-redis-LXMb`）的**独立 DB 号**，不碰生产的 RDS 和 Redis（2026-11-30 拍板）。
- 后端和后台的镜像都来自新仓库 `xinnix/luolifen-mono` 的 `next` 分支（GHCR 的 `staging` 标签），和生产的 Docker Hub 镜像没有关系。
- 数据是生产库的脱敏副本，需要时手动同步（第 7 步），任何数据都不会回流到生产。

## 测试机端口分配（全机）

| 宿主机端口 | 归属                    | 绑定      | 容器内 | 说明                                                                     |
| ---------- | ----------------------- | --------- | ------ | ------------------------------------------------------------------------ |
| 3000       | wesale-api-prod         | 0.0.0.0   | 3000   | 如故 API（在跑，勿动）                                                   |
| 3001       | wesale-landing-prod     | 0.0.0.0   | 3001   | 如故 landing（在跑，勿动）                                               |
| 3005       | loom-landing            | 0.0.0.0   | 80     | loom 官网（在跑，勿动）                                                  |
| 8081       | wesale-admin-prod       | 0.0.0.0   | 80     | 如故后台（在跑，勿动）                                                   |
| 8011       | luolifen-staging-server | 127.0.0.1 | 8001   | 一物一码测试 API（本 compose）                                           |
| 8082       | luolifen-staging-admin  | 127.0.0.1 | 80     | 一物一码测试后台（本 compose；原 8081 撞如故后台，已改）                 |
| 3030       | meiliclub-test-api      | 127.0.0.1 | 3000   | 美丽俱乐部测试 API（meiliclub `deploy/test/`，与本地开发端口一致）       |
| 3031       | meiliclub-test-admin    | 127.0.0.1 | 80     | 美丽俱乐部测试后台                                                       |
| 3306       | 1Panel-mysql            | 127.0.0.1 | 3306   | 1Panel 的 MySQL（在跑；一物一码测试库是其中的专用库）                    |
| 5432       | 1Panel-postgresql       | 0.0.0.0   | 5432   | 1Panel 的 PostgreSQL（在跑；美丽俱乐部测试库是其中的专用库）             |
| 6379       | 1Panel-redis            | 127.0.0.1 | 6379   | 1Panel 的 Redis（在跑；美丽俱乐部和一物一码测试环境各用其中的独立 DB 号） |

规则：一个端口全机只属于一个服务；在跑的服务不动；新服务一律绑 127.0.0.1、由 1Panel 反代，取号先查这张表。预留 3020（kaiyan 若上机）、3032（meiliclub landing 若需要）。

> 这张表在 meiliclub 仓 `deploy/test/README.md` 有一份副本，改动时两边同步。

访问路径：浏览器或小程序 → 宿主机站点（HTTPS）→ `127.0.0.1:8082`（admin 容器里的 nginx）→ 后台页面，或 `/api/` 转给 server 容器。

## 文件一览

| 文件                 | 作用                                                                   |
| -------------------- | ---------------------------------------------------------------------- |
| `docker-compose.yml` | server、admin 两个常驻容器（数据库和缓存都用 1Panel 共享实例，不自带）   |
| `nginx.conf`         | admin 容器用的站点配置                                                 |
| `.env.example`       | 测试环境配置模板，复制为 `.env` 填写                                   |
| `sanitize.sql`       | 脱敏规则，手动同步数据后执行（第 7 步）                                |
| `rewrite-domain.sql` | 可选：把库里的上传地址改到测试域名，手动执行                           |

`.env`、`data/`、`logs/` 都不入库。

## 首次部署

以下命令都在服务器上的部署目录里执行（路径自定，下文用 `/opt/luolifen-staging`）。

### 1. 预检

```bash
free -h                                    # 与美丽俱乐部测试实例同机，注意内存余量
df -h                                      # 磁盘：测试库的大小约等于生产库，落在共享 MySQL 的数据目录上
ss -lntp | grep -E ':(8011|8082)\b'        # 两个端口没被占用；占用了就改 .env 里的 SERVER_PORT / ADMIN_PORT
docker network ls | grep 1panel-network    # 1Panel 的共享网络在（MySQL、Redis 容器都在里面）
```

### 2. 登录镜像仓库

镜像仓库是私有的。在 GitHub 创建一个只读令牌（classic token，勾 `read:packages`），然后在服务器上：

```bash
docker login ghcr.io
```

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

> **转发头要求**：外层 1Panel 站点（负责 HTTPS）反代到 `127.0.0.1:8082` 时必须带 `X-Forwarded-Proto $scheme`（外层是 HTTPS 时应为 `https`）和 `Host $host`；容器里的 `nginx.conf` 会优先透传外层的 `X-Forwarded-Proto` / `X-Forwarded-Host`，只有外层没带时才回落本层的 `$scheme` / `$host`。后端 `resolvePublicBaseUrl` 按 `STAFF_OAUTH_PUBLIC_URL → APP_BASE_URL → x-forwarded-proto / x-forwarded-host / host` 的顺序拼对外基址，外层漏传会把企微 OAuth 回调地址拼成 `http://`。

### 5. 在共享实例里建专用库、选 Redis DB 号

MySQL：建专用库和专用账号。root 密码在 1Panel 数据库界面可查，也可以直接在那个界面里建（库名、账号同下，主机要允许 `%`——server 容器是从别的容器连过来的）：

```bash
docker exec -it 1Panel-mysql-a31V mysql -uroot -p
```

```sql
CREATE DATABASE `lily-staging` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER 'luolifen_staging'@'%' IDENTIFIED BY '换成强密码';
GRANT ALL PRIVILEGES ON `lily-staging`.* TO 'luolifen_staging'@'%';
```

Redis：看哪些 DB 号被占用，选一个空的填到 `.env` 的 `REDIS_DB`（5 已给美丽俱乐部测试实例）：

```bash
docker exec 1Panel-redis-LXMb redis-cli info keyspace
```

**账号、库、DB 号都是新的**：不要复用其它系统的账号和密码，不要动别的库，Redis 不要和别的系统用同一个 DB 号；共享实例本身的配置要改也是在 1Panel 里改。

> 版本提醒：这个实例是 MySQL 8.4，生产 RDS 是 8.0，大版本不一致。生产库的导出方向是 8.0 → 8.4，一般可以直接灌入，但测试环境的数据库行为和生产不完全一样，只在测试环境出现的问题要先想到这一条。

### 6. 同步部署目录并准备配置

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

- `MYSQL_PASSWORD`：第 5 步建号时设的
- `REDIS_DB`：第 5 步选的空号
- `JWT_SECRET_BASE`、`JWT_SECRET_STAFF`、`JWT_SECRET_USER`：三个各自生成，缺一个后端就拒绝启动
- `WX_STAFF_MINI_APPID`、`WX_STAFF_MINI_SECRET`：员工端小程序的 AppID 和 AppSecret，登录用。代码里没有这两项，缺了后端拒绝启动；测试版是同一个小程序的体验版，值与生产相同
- `STAGING_ADMIN_PASSWORD`：同步后所有后台账号都用这个密码登录
- `STAGING_DOMAIN`：和第 3 步的站点地址一致，上传的文件通过它访问

启用企微 OAuth2 授权登录时还要检查（缺失不阻断启动，但回调地址会错）：

- `STAFF_QYWX_OAUTH_ENABLED`：设为 `true` 才开启员工端未绑定企微的 OAuth2 授权入口，默认关闭
- `STAFF_OAUTH_PUBLIC_URL`：OAuth2 回调对外基址，格式 `https://<mono对外域>/api`（必须带 `/api`，因为 /api/ 由 nginx 剥掉前缀再转给后端，例如 `https://staging-yima.luolifen.cn/api`）；填了它就不依赖转发头
- `APP_BASE_URL`：可选兜底基址（同上需带 `/api` 路径前缀时以实际反代规则为准），仅在未填 `STAFF_OAUTH_PUBLIC_URL` 时生效；两者都没填才回落到 `X-Forwarded-Proto` / `X-Forwarded-Host` / `Host` 请求头，此时务必确认第 4 步的外层反代透传了 `X-Forwarded-Proto`

`MYSQL_HOST`、`REDIS_HOST` 默认填的是共享实例的容器名，和第 5 步实际的对一下（`docker network inspect 1panel-network` 可查）。

### 7. 同步数据（手动）

数据同步不做成服务，需要时手动做一次：把生产库复制到测试库，再脱敏。对生产库只做导出（只读账号），不会写它。它会替换掉测试库里的全部数据，包括测试期间新增的。

**建只读账号**。在 RDS 控制台建一个账号，只给生产库的查询权限，白名单里要有这台服务器：

```sql
CREATE USER 'lily_ro'@'%' IDENTIFIED BY '换成强密码';
GRANT SELECT ON `lily-prod`.* TO 'lily_ro'@'%';
```

**停掉 server 和 admin**，脱敏完成之前不对外提供数据：

```bash
docker compose stop admin server
```

**进一个带 mysql 客户端的 shell**。用共享实例同一个镜像起的临时容器，退出即销毁；部署目录挂在 `/work`，密码都按提示输入，不出现在命令行里：

```bash
docker run --rm -it --network 1panel-network -v "$PWD":/work -w /work mysql:8.4.13 sh
```

**导出生产库、灌入测试库**。流式执行、不落盘，库大时需要几分钟到几十分钟：

```bash
mysqldump -h <生产库地址> -u lily_ro -p \
  --single-transaction --quick --skip-lock-tables \
  --set-gtid-purged=OFF --no-tablespaces --column-statistics=0 \
  lily-prod \
| sed -E 's/ DEFINER=`[^`]*`@`[^`]*`//g' \
| mysql -h 1Panel-mysql-a31V -u luolifen_staging -p --default-character-set=utf8mb4 \
  --init-command="SET SESSION sql_mode='NO_AUTO_VALUE_ON_ZERO'" \
  lily-staging
```

- `--single-transaction`：一致性快照，不锁表，对生产无影响。
- `sed` 去掉 `DEFINER`：触发器、视图的 DEFINER 若指向生产账号，专用账号无权照建。
- `NO_AUTO_VALUE_ON_ZERO`：id 为 0 的行照原样灌入，不被改成自增 id。

**脱敏并核对**：

```bash
mysql -h 1Panel-mysql-a31V -u luolifen_staging -p --default-character-set=utf8mb4 lily-staging
```

```sql
-- sanitize.sql 靠这个会话变量设置后台的测试密码，为空时它会自己报错停下
SET @staging_admin_pwd = '<STAGING_ADMIN_PASSWORD>';
SOURCE sanitize.sql;

-- 核对脱敏结果
SELECT '企微凭证（应为 0）' AS 检查项, COUNT(*) AS 值 FROM conf_conf WHERE corpSecret IS NOT NULL AND corpSecret <> ''
UNION ALL SELECT '企微收件人（应为 0）', COUNT(*) FROM base_sys_user WHERE qywxUserId IS NOT NULL AND qywxUserId <> ''
UNION ALL SELECT '操作日志（应为 0）', COUNT(*) FROM base_sys_log
UNION ALL SELECT '回收站（应为 0）', COUNT(*) FROM recycle_data
UNION ALL SELECT '带详细地址的收货地址（应为 0）', COUNT(*) FROM user_address WHERE address <> ''
UNION ALL SELECT '后台账号数', COUNT(*) FROM base_sys_user
UNION ALL SELECT '顾客账号数', COUNT(*) FROM user_info;
SELECT id, name, service, cron, every, status FROM task_info WHERE status = 1;   -- 启用的定时任务
SELECT id, keyName, name, hook, status FROM plugin_info WHERE status = 1 ORDER BY id;   -- 启用的插件
```

**看结果**，有两处需要确认：

1. **启用的插件**。库里带 `hook=upload` 的云存储插件（如 `upload-oss`）已被停用并清空配置，改用本地存储。已有图片仍然从原来的云存储地址读取（只读）。如果生产用的本来就是本地上传，需要把生产的上传文件目录拷到 `data/cool/<一串字符>/upload/` 下，再在同一个 mysql 会话里执行 `rewrite-domain.sql`（先 `SET @prod_domain = 'https://yima.luolifen.cn', @staging_domain = '<测试域名>';`），把库里的上传地址改到测试域名。
2. **启用的定时任务**（`task_info`）。确认它们在测试环境里也适用。

**重新标记录迁移表（重新同步生产 dump 后必须做）**。整库灌入会覆盖测试库里的 `schema_migrations` 表（迁移记录），不补记录的话下次启动会把已发布的迁移当新迁移重跑。在脱敏完成后、启动新容器前，在部署目录执行：

```bash
docker compose run --rm server node scripts/migrate.js --baseline all
```

它只把当前镜像里已有的迁移版本标记为已应用，不执行 SQL。若镜像拉不下来，`RUN_MIGRATIONS=false docker compose up -d server` 可先跳过迁移启动（逃生开关，见下文“数据库迁移”）。

**启动**（`exit` 退出临时容器后，在部署目录里）：

```bash
docker compose up -d
docker compose logs -f server
```

### 8. 后台镜像

后台不再本地构建上传：推送 `next` 分支后 CI 出 `ghcr.io/xinnix/luolifen-mono/admin:staging`，compose 直接拉取，日常更新和后端一样 `pull` + `up`。

**改了 server 接口必须先刷新 EPS。** 后台的接口清单 `admin/build/cool/eps.json` 由后端生成、随仓库提交（构建期注入，CI 里没有后端）。在本地连着后端跑一次 `cd admin && pnpm dev`，把刷新后的 eps 和 server 改动一起提交。EPS 过期的话，镜像里的管理端接口树是空的，页面调用全部失败。

测试版后台的标题带标识（`VITE_NAME` 由 CI 按 `next` 分支注入），标签页上一眼能分清。

### 9. 小程序体验版

在 `staffapp/` 目录放一个不入库的 `.env.production.local`，两行：

```
VITE_APP_ENV=staging
VITE_APP_HOST=https://staging-yima.luolifen.cn
```

HBuilderX 发行得到的就是测试版：接口连测试环境，底部有橙色“测试环境 · 非正式数据”标识。在小程序后台把测试域名加进 request 合法域名，上传后设为体验版。发正式版之前把这个文件删掉。

## 数据库迁移（自动）

server 镜像启动时会先执行 `server/migrations/` 下的新迁移，再启动后端（入口脚本 `server/docker-entrypoint.sh` → `node scripts/migrate.js`）。规范与开关详见 `server/migrations/README.md`。

- **新数据库变更怎么加**：在 `server/migrations/` 新建 `<14位时间戳>_<snake_case 描述>.sql`（如 `20261228120000_add_dealer_remark_column.sql`），一文件一变更，只写新变更、幂等/可重复执行，禁止 `DELIMITER`/存储过程/破坏性脚本/数据回填（那些走 `server/sql/` 人工流程），不要修改已发布迁移文件。本地用 `node server/scripts/check-migrations.js` 自检，与代码一起提 PR 到 `next`。合并后 CI 出新的 `staging` 镜像，`docker compose pull server && docker compose up -d server` 时自动执行并记入 `schema_migrations` 表。
- **失败即阻止启动**：迁移 SQL 报错、已应用文件 checksum 不一致、拿不到互斥锁（默认等 60 秒）或连不上库时，容器以非 0 退出、后端不会启动，原因直接看 `docker compose logs server`。修好 SQL 后 push 新提交并重新 `pull && up -d`（forward-fix）。
- **回滚 = forward-fix**：不改已发布迁移文件；需要回退就新增一个版本文件。回滚旧镜像前先确认旧代码与新 schema 兼容（加列/加表一般兼容）。
- **数据重新同步后要 baseline**：第 7 步的整库灌入会冲掉 `schema_migrations`，灌入脱敏后执行 `docker compose run --rm server node scripts/migrate.js --baseline all` 把镜像内已有版本标记为已应用（不执行 SQL）。首次上线现有 staging 库不需要补历史记录：历史 `server/sql/` 脚本已冻结、不进自动目录，首次启动只会建一张空的 `schema_migrations` 表。
- **逃生开关**：`RUN_MIGRATIONS=false docker compose up -d server`（或 `.env` 设 `RUN_MIGRATIONS=false`）跳过迁移直接启动，仅在确认 schema 兼容、需要临时绕过时使用。
- **只读预演**：`docker compose run --rm server node scripts/migrate.js --dry-run` 列出待执行迁移，不建表、不改库。

## 日常操作

```bash
docker compose pull server admin && docker compose up -d server admin   # 更新后端与后台（CI 每次推送 next 都会出新的 staging 标签）
docker compose logs -f server                       # 启动日志（含 [migrate] 迁移日志）
docker compose run --rm server node scripts/migrate.js --dry-run   # 预演：列出待执行迁移
tail -f logs/server/cool-admin/common-error.log     # 请求报错只写这个文件，不进 docker logs
docker exec -it 1Panel-mysql-a31V mysql -u luolifen_staging -p lily-staging   # 进测试库
docker compose ps                                   # 状态
```

重新同步数据：见第 7 步（会替换测试库全部数据）。

临时验证某个提交：把 `.env` 里的 `SERVER_TAG`（后台同理 `ADMIN_TAG`）改成 `next-<短提交号>`，再 `docker compose up -d server admin`。

## 红线

- `.env` 里有密钥，不要提交、不要外发。
- 生产库只能用只读账号导出。
- 共享实例里的东西都是**专用**的：MySQL 用专用库和专用账号，Redis 用独立 DB 号。不要复用其它系统的账号密码、库和 DB 号，不要改共享实例本身的配置（要改在 1Panel 里改）。
- `SERVER_TAG` 不要指向 `latest`，那是 `main` 分支的镜像。
- 测试环境不能连生产的数据库和 Redis：MySQL 用专用库（2026-12-03 起库名不再强制 `-staging` 后缀，后端只打警告；反向守卫仍在——生产模式连 `-staging` 库会拒绝启动）。
- 测试环境的登录凭证不能拿到生产上用：两边的 jwt 密钥不同，生产会直接拒绝。
- 员工端小程序的 AppID 和 AppSecret 只放在 `.env` 里，不要写回代码，也不要提交、外发。

## 附：先在本机演练一遍

本机没有 1Panel，MySQL 和 Redis 用本机的；compose 要挂的外部网络得先建一个同名空网络：

```bash
cd deploy/staging
cp .env.example .env                 # 按注释填写
docker network create 1panel-network
```

- `.env`：端口换成不冲突的（如 `18011`、`18081`），`STAGING_DOMAIN` 写 `http://127.0.0.1:18081`。
- MySQL：`MYSQL_HOST=host.docker.internal`（容器访问宿主机），`MYSQL_PORT`、`MYSQL_USERNAME`、`MYSQL_PASSWORD` 填本机的，`MYSQL_DATABASE=lily-dev-staging`（专用演练库，先在本机建好）。
- Redis：`REDIS_HOST=host.docker.internal`，`REDIS_PASSWORD` 填本机的，`REDIS_DB` 选一个本机没人用的号。
- 拉不到 GHCR 时，先本地构建：`docker build -t luolifen-admin-local admin/`，`.env` 里设 `ADMIN_IMAGE=luolifen-admin-local`（server 的 `SERVER_IMAGE` 同理）。

```bash
docker compose up -d --wait && docker compose logs -f server
```

数据同步按第 7 步的做法：两个库的地址都换成 `host.docker.internal`（第 7 步命令里的 `1Panel-mysql-a31V` 也要换），来源库名换成 `lily-dev`。演练完 `docker compose down && docker network rm 1panel-network`，再删掉 `data/`、`logs/`、`.env`。
