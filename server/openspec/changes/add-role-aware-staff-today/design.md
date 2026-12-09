# Design: 角色化今天页速览与工具页(P1)

## 1. 形态推导:scope × identities,不解析中文标签

P1 覆盖四形态。推导只用票带来的结构化字段(scope / identities),**不用 `roles[]` 里的字符串**——标签 label 是运营可改的文案,拿它当枚举是脆弱耦合;`dealer_keeper` 标签在 P3 引入时 roles 才参与推导。

| 形态 | 判定 | 对应角色 |
| --- | --- | --- |
| `trainer` | scope=SELF 且 identities 含 guide | 经销商美导 |
| `beautician` | scope=SELF 且 identities 只有 expert | 门店美容师 |
| `manager` | scope=STORE | 门店店长 |
| `owner` | scope=DEALER | 经销商负责人 |
| (不形态化) | scope=HQ | 总部,维持现状四计数 |

- guide 优先于 expert:与 mono 范围解析判定顺序一致(scope.ts:155-169,SELF_GUID 先于 SELF_EXPERT),脏数据两者并存时行为可预期。
- 身份互斥(同一手机号不能既是美导又是美容师,`user/service/guide.ts:447`)保证 SELF 下二选一。
- 推导落在 meiliclub `staff-today.service.ts` 私有方法 `resolveForma(staff)`;staffapp 工具页用同规则的前端镜像(基于会话 `staff.scope` + `staff.identities`)。

## 2. glance v2 契约

`GET /api/staff/today` 响应:

```json
{
  "briefing": "…", "degraded": false, "cached": false,
  "todos": ["…"],
  "glance": {
    "counts": { "pendingCount": 5, "doneTodayCount": 2, "overdueCount": 1, "urgentCount": 0 },
    "metrics": [
      { "key": "soldToday", "label": "今日售出", "value": "12", "delta": "", "tone": "" }
    ]
  }
}
```

- metrics 元素 `{key, label, value, delta?, tone?}`;value 是展示串(服务端格式化,客户端不计算);tone 取 `'' | 'up' | 'warn'`;key 供后续跳转数据页用,P1 只透传。
- `counts` 保留:任务页汇总与老客户端兜底都靠它。
- staffapp `normalizeToday` 优先级:`glance.metrics` → `body.metrics` → counts 四计数转固定 metric(现状逻辑,`mall.ts:988-994`)→ 空;上限 4 条(与今天页 metric 格数一致)。
- 缓存:metrics 随 view 进当日缓存(cacheKey 仍为 accountId:date,`staff-today.service.ts:81`),形态推导结果同缓存,无额外键、无额外失效问题。

## 3. P1 指标-数据源映射

全部指标的数据源已存在,无新表、无新端点(overview 扩展除外):

| 形态 | metrics(P1) | 来源 |
| --- | --- | --- |
| beautician | 我的销售积分余额 | mono overview.`mySalePoints`(本变更新增) |
| | 本店今日售出 | mono overview.`soldToday`(SELF 范围=仅本级,即本店,`query.ts` visibleDealerIds) |
| | 今日待办回访 | 本地 CopilotTask:PENDING 且 taskType ∈ {follow, after, repurchase} 计数 |
| trainer | 本月登记业绩 | mono overview.`myPerformanceMonth`(本变更新增) |
| | 今日待办 | 本地 CopilotTask PENDING 计数 |
| manager | 本店今日售出 / 在途单 / 低库存品种 | mono overview.`soldToday` / `transfersInFlight` / `warningCount` |
| | 店内任务完成率 | 本地:今日 done ÷ (今日 done + PENDING),百分比展示 |
| owner | 辖区今日售出 / 辖区库存预警 / 在途单 | mono overview 同上三字段(DEALER 范围=本级+子树) |
| | 辖区任务完成率 | 本地同 manager,范围=账号范围 |

后续阶段按主设计文档增补(沉睡顾客 P2、业绩登记窗口 P2、巡店完成率 P4 等),本表随阶段维护。

**mono overview 扩展**(本仓 `mall/service/open/query.ts` overview(),:397):追加两个聚合字段——

- `myPerformanceMonth`:`scope.scopeType === 'SELF_GUID'` 时对 `user_guide_performance_record` 按 guideId + 当月(UTC+8)COUNT,否则 null;
- `mySalePoints`:`scope.scopeType === 'SELF_EXPERT'` 时取 `user_expert`(adminUserId=操作人)→ `user_account`(userId=expert 对应用户,brandId 生效品牌,accountType=1)的 `salePoints` 余额,否则 null;
- null 表示「当前操作人不适用」,客户端不渲染该格;两字段仍走既有品牌交集与范围解析,fail-closed 不变。

**调用侧**:meiliclub `StaffMonoClientService.query('overview', { staffUserId })` 已具备(`staff-mono.tools.ts:20` 注释确认 mono 端点就绪),today service 直调 client,不经 agent 工具注册。调用失败(超时/5xx)降级:metrics 仅含本地任务计数,不阻塞 today 响应;`degraded` 不因此置真(它只表达 AI 文本降级)。

## 4. 早报人设按形态

staff_today 场景 systemPrompt 现写死「你是门店店长的工作助手」(`staff-today.service.ts:134`)。P1 改为按形态选版(service 内常量表,场景配置后续接管):

- beautician:美容师视角——今天先回访谁、顾客要点、积分到账;
- trainer:美导视角——业绩登记、哪几家店要重点看;
- manager:店长视角(现文案保留);
- owner:经销商负责人视角——辖区哪些店要盯、库存与预警;
- HQ 与未知形态:现文案兜底。

生成输入(userContent)追加 `forma` 与 `metrics`,让早报可引用速览数字;fallbackText 模板不变(含 N 件待办与首条),降级路径不受影响。

## 5. 工具页过滤矩阵(staffapp)

产线三段宫格(`tools.vue:110-135` primaryTools / storeTools / legacyTools)按形态过滤:

| 条目 | beautician | trainer | manager | owner | HQ / 未知 |
| --- | --- | --- | --- | --- | --- |
| 到店核销 | ✓ | — | ✓ | — | ✓ |
| 业绩登记(bx performance) | — | ✓ | ✓ | — | ✓ |
| 激活积分(bx points) | ✓ | — | ✓ | — | ✓ |
| 存量券核销(bx coupon) | ✓ | — | ✓ | — | ✓ |
| 美容师注册(bx expert) | — | — | ✓ | — | ✓ |
| 产品手册(bx manual) | ✓ | ✓ | ✓ | — | ✓ |
| 收货管理 / 发货管理 / 扫码 | — | — | ✓ | — | ✓ |
| 用户退货 | — | — | ✓ | ✓(只读) | ✓ |
| 库存数据 | — | — | ✓ | ✓(只读) | ✓ |
| 美容师管理 | — | — | ✓ | — | ✓ |
| 商户进件 | — | — | ✓ | ✓ | ✓ |
| 我的账户 | ✓ | ✓ | ✓ | ✓ | ✓ |

规则:**形态未知(会话缺失、identities 缺省、新客户端未升级)一律全量展示**——过滤失败必须是「多看」而不是「少看」,避免角色数据未就绪时把功能藏没。owner 的用户退货/库存数据沿用现有页面(查询本就按登录人 dealerId 过滤)。B-X 五项的可见性与 `staff-bx.ts` 的服务端身份校验互补:前端藏入口是体验,服务端范围校验是安全,两者独立成立。

## 6. user_expert.storeId 落库与回填

- 实体:`storeId`(int, nullable, index,注释「所属门店ID(dealer_dealer.id,isStore=1)」);本地 synchronize 自动加列,生产走 SQL。
- `sql/expert_store_backfill.sql`:幂等加列;回填按 `storeName` 精确匹配 `dealer_dealer.name` 且 `isStore=1`;同名多匹配不自动猜,末尾附核对 SELECT 列出「storeName 非空但 storeId 仍为空」的行,供管理端人工指认。
- 管理端:`expertForAdmin.vue` / `expert.vue` 的新增与编辑表单加「所属门店」下拉(isStore=1 的 dealer),列表加门店列。
- EPS:expert 实体变更后,admin 与 staffapp 各跑一次 dev 重新生成 `build/cool/eps.*`,随本次变更一起 commit(仓规约)。
- `pages/user/expert.vue`(店长管理美容师)P1 不改行为,storeId 的消费方在 P2(巡店名单)与店长按门店过滤。

## 7. 验证与回滚

- server:`pnpm build`、`pnpm lint`;回填 SQL 在本地 yima-dev 演练,记录匹配/未匹配统计;overview 扩展按 `test/staff_m1_handcheck.cjs` 同款手测,美导/美容师/店长三种身份各验一次字段正确性。
- meiliclub(该仓):`staff-today.service.spec.ts` 更新——四形态 metrics 快照、overview 失败降级、counts 保留;真会话四形态联调。
- staffapp:`pnpm build:mp-weixin` 编译通过;EPS 重生成 diff 仅含 expert.storeId 相关;四种身份实测今天页与工具页。
- 回滚:契约向后兼容——meiliclub 回滚后 staffapp 走 counts 兜底渲染,无破坏;storeId 列 nullable,不回填不影响现有读写;工具页在形态未知时全量展示,回滚即恢复全量。
