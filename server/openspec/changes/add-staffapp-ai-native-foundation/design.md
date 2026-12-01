# Design: 员工端 AI 原生改造——P0 地基 + P1「一天能用」

## 1. 身份与数据范围(最关键前提)

staffapp 登录身份是 `staff_staff`(小程序用户),经 `adminId` 关联 `base_sys_user`(员工账号),后者挂 `dealerId`(经销商/门店)。解析链:

```
ctx.staff.id (staff_staff)
  → staff_staff.adminId → base_sys_user
    → dealer_dealer(admin.dealerId):isStore=1 为门店,level=0 为总部
    → user_guide.adminUserId / user_expert.adminUserId 反查(新增字段)
```

`staff/service/scope.ts` 输出统一结构,进程内短缓存(60s)避免每次对话重复连表:

```ts
{
  adminId,          // base_sys_user.id
  staffUserId,      // staff_staff.id
  type: 'hq' | 'dealer' | 'store' | 'guide' | 'expert',
  dealerId,         // 所属经销商/门店 id;总部为 1
  guideId?,         // user_guide.id(美导身份时)
  expertId?,        // user_expert.id(美容师身份时)
}
```

判定顺序:dealer.level===0 → hq;guide 关联存在 → guide;expert 关联存在 → expert;dealer.isStore===1 → store;否则 dealer。工具实现 MUST 只接收 scope 对象作为范围来源,接口入参中的 dealerId 等范围参数一律忽略(防越权)。

## 2. LLM 未配置的降级(方案原则 7)

`ai_provider` 表存 `{ name, baseUrl, model, enabled }`;apiKey 从环境变量 `AI_API_KEY` 读取(表内不落 key)。`LlmClient.isReady()` = 存在 enabled 的 provider 且 env key 非空。

对话请求流程:

1. 解析场景(ai_scene,按 code,缓存)→ 工具白名单 + 预算
2. provider ready?
   - **是**:组装 system prompt(人设+今天日期+身份范围描述)→ OpenAI 兼容 tools 循环(≤5 轮,总 60s,单轮 20s)→ 输出消息块
   - **否(降级)**:模板路由——对问题做关键词意图匹配(库存/流转|收货|发货/业绩|卖了多少/任务|待办/顾客|客户),命中则调对应工具,把结果格式化为 text + card 消息块,附 `link` 块(查看明细跳转),并在 text 首句标注「AI 暂未接入,以下为模板问答」;未命中任何意图则返回能力说明
3. 写 ai_run 审计(含 toolTrace:每次工具名/耗时/参数摘要),降级运行也留档(route 命中记录)

早报 `brief` 同理:有 LLM 时把工具聚合结果交给模型组织成一段话 + top3 待办;无 LLM 时模板拼装(「今天有 N 条待办:先处理 X,因为 Y」按 dueTime 排序取前 3)。当天缓存:同一 staffUserId 当天首次生成后存 ai_run.resultBrief,当天内直接取。

## 3. 消息块协议(前后端契约)

请求:`{ sessionId?, text, context? }`,sessionId 空则新建会话;context 由前端带 `{ page, taskId? }`。

响应(assistant 消息的 blocks 数组,前端按 type 渲染):

| type | 结构 | 说明 |
| --- | --- | --- |
| text | `{ content }` | 一句话结论 |
| card | `{ title, metrics: [{label, value}], items?: [{title, desc, path}] }` | 数据卡/名单 |
| script | `{ content }` | 话术,前端可编辑/复制/重新生成 |
| action | `{ summary, actionId }` | 待确认动作(P3 启用,本轮协议保留) |
| link | `{ label, path }` | 查看明细跳转 |
| stage | `{ content }` | 阶段提示(流式前的"正在查询…",本轮同步接口下少用) |

## 4. worktask 规则引擎

- 触发:inventory 模块在售出记录落库后 `coolEventManager.emit('inventory.sold.created', { soldRecordId, dealerId, guideId?, customerId, customerName, customerPhone, productId, productName })`;worktask 的 `@CoolEvent()` 消费,按 enabled 规则创建 `worktask_task`(status=待办,dueTime=now+delayMinutes)。
- **两段式**:事件发生即建「计划任务」(dueTime 在未来),schedule(每分钟)扫描 `dueTime <= now 且 status=0` 的任务推给执行人。简化:任务建出即待办,但 `dueTime` 未到时前端排序置后、角标不计——避免扫描器复杂化。两者择一,**取后者**(任务即建,dueTime 控制展示与提醒),schedule 本轮只负责把超期未完成的置为已过期(dueTime+24h)。
- 派给谁:规则配置 `assignType`——`guide`(售出记录的推荐人美导,经 user_guide.adminUserId 找 adminId)、`store`(售出门店的店长角色账号,dealerId 匹配 isStore=1 的 dealer 的 admin 账号);查不到归属人时归门店 dealer 的主账号。
- 幂等:同一 `ruleId + relatedType + relatedId` 只生成一条(建任务前查重,再加联合索引兜底)。
- 话术:任务卡接口返回 `script`(点开时生成并缓存到 task.scriptCache);AI 可用→`generate_script`(读顾客要点拼 prompt,不落业务表);不可用→模板话术(顾客名+产品名+购买天数拼装)。

## 5. staffapp 结构

- `pages.json` tabBar(均 `visible:false`,自定义 tabbar 渲染):今天 `pages/index/work`、任务 `pages/task/index`、工具 `pages/index/tools`、我的 `pages/index/my`;图标复用 `static/icon/tabbar/`(home/cool/admin/my 四组)。
- `pages/index/work.vue`(今天页):早报卡 + 今日待办(worktask 接口,前 3 条)+ 数据速览(保留) + 公告(保留 mock)+ ai-chat 对话条。上一轮 mock 待办移除。
- `components/ai-chat.vue`:底部常驻条(fixed,避让 tabbar 高度);上滑/点击展开半屏抽屉(cl-popup);消息列表(text/card/script/link 渲染)、输入框、发送、推荐问题 chips、会话内历史。挂载在今天页。
- `pages/task/index.vue`:状态分段(待办/已完成)+ 列表(分页)+ 卡片展开回访面板(顾客要点/话术/拨号/结果登记四选一+备注)。登录人范围由服务端解析,前端不传范围。
- `pages/index/tools.vue`:功能入口列表(收货/发货/退货/美容师)+ 库存入口(datapanel)+ 用户卡。原 work.vue 的入口逻辑整体迁移至此。
- tabbar 角标:任务 tab = worktask 待办数(app 接口);其余 0。mock.ts 收缩为公告 + 库存预警兜底。

## 6. 风险与对策

- **风险**:ai 对话接口是同步长请求,LLM 预算 60s 可能超小程序请求超时 → 预算默认收紧到 30s;模板路由路径毫秒级,不受影响。
- **风险**:售出事件在 inventory 的落库点不唯一(发货自动生成/手工登记)→ 事件只挂在唯一的 service 落库方法内,若存在多处落库则收敛到一个私有方法再发事件;实施时先盘点落库点。
- **风险**:guide/expert 的 adminUserId 回填为空(存量数据)→ 任务派给门店兜底;字段nullable,不阻塞。
- **风险**:无 LLM 时模板路由的理解力有限 → 文案明确引导可问的意图清单,方案允许此降级,key 配置后自然升级。
