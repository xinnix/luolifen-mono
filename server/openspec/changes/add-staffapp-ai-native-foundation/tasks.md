## 1. OpenSpec

- [ ] 1.1 提案文件(proposal/design/tasks/spec delta)就绪,`openspec validate add-staffapp-ai-native-foundation --strict` 通过

## 2. server:P0 地基

- [ ] 2.1 `user/entity/guide.ts`、`user/entity/expert.ts` 新增 `adminUserId`(nullable + index);`sql/` 新增幂等加列 SQL 并在本地执行
- [ ] 2.2 新增 `staff/service/scope.ts`:按 staff_staff.id 解析统一数据范围(判定顺序 hq→guide→expert→store→dealer),60s 进程内缓存
- [ ] 2.3 新增 `src/modules/ai/`:entity(provider/scene/session/message/run/action)+ config.ts + db.json(场景 seed:today/ask/visit)
- [ ] 2.4 ai `service/llm.ts`:OpenAI 兼容 client(axios),`isReady()` 判定(env `AI_API_KEY` + enabled provider),30s 预算、单轮 20s、≤5 轮
- [ ] 2.5 ai `service/registry.ts`:工具登记(名称/描述/白名单/入参校验/调用留痕)
- [ ] 2.6 ai `service/tools/*` 五个只读工具:query_transfer、query_inventory、query_performance、query_task_stats、search_customers——范围一律取 scope service,忽略入参范围字段
- [ ] 2.7 ai `service/agent.ts`:AgentRunner(LLM 循环 + 模板路由降级 + 消息块输出 + ai_run 审计)、brief 早报(当天缓存)
- [ ] 2.8 ai `controller/app/chat.ts`:`POST /app/ai/chat/chat`、`POST /app/ai/chat/brief`(ctx.staff 鉴权,登录失效 401)

## 3. server:P1 任务系统

- [ ] 3.1 新增 `src/modules/worktask/`:entity(rule/task/log)+ config.ts
- [ ] 3.2 inventory 售出落库处发 `inventory.sold.created` 事件(先盘点落库点,收敛到唯一出口)
- [ ] 3.3 worktask 事件消费:按 enabled 规则生成任务(assignType=guide/store 归属解析,查不到归门店;ruleId+relatedType+relatedId 幂等)
- [ ] 3.4 worktask schedule:超期未完成置已过期(dueTime+24h)
- [ ] 3.5 worktask app 接口:分页(按登录人范围)/ 完成(结果登记)/ 改期 / 待办数;话术生成(AI 可用 generate_script,否则模板,缓存 scriptCache)
- [ ] 3.6 `db.json` seed:售后回访(2 天)、复购提醒(45 天)两条规则

## 4. staffapp

- [ ] 4.1 `pages.json`:tabBar 扩为 今天/任务/工具/我的;注册 `pages/task/index`、`pages/index/tools`
- [ ] 4.2 新增 `components/ai-chat.vue`:底部常驻条 + 半屏抽屉、消息块渲染(text/card/script/link)、发送与推荐问题、AI 标注
- [ ] 4.3 `pages/index/work.vue` 改「今天」:早报卡(brief 接口)+ 今日待办(worktask 前 3)+ 数据速览(保留)+ 挂载 ai-chat;移除 mock 待办
- [ ] 4.4 新增 `pages/task/index.vue`:待办/已完成分段 + 分页列表 + 任务卡展开回访面板(顾客要点/话术复制/拨号/结果登记)
- [ ] 4.5 新增 `pages/index/tools.vue`:原功能入口(收货/发货/退货/美容师,保留权限判断)+ 库存入口 + 用户卡(切换账号/退出)
- [ ] 4.6 `tabbar.vue`:渲染 4 tab,角标接 worktask 待办数;`mock.ts` 收缩为公告与库存预警兜底

## 5. 验证

- [ ] 5.1 server `pnpm build` 通过(自动生成 entities.ts 不手改);`pnpm lint` 通过
- [ ] 5.2 scope 单测式验证:四类账号(总部/经销商/门店/美导)各调 chat 问数,工具入参范围字段被忽略,零越界
- [ ] 5.3 无 key 降级验证:不配 AI_API_KEY,chat 按意图路由返回工具真实数据并带「模板问答」标注;brief 返回模板早报;ai_run 有完整 trace
- [ ] 5.4 任务链路验证:造一条售出记录 → 任务按规则生成 → 改期/完成 → 今天页待办与角标同步;任务卡话术返回
- [ ] 5.5 staffapp HBuilderX 编译通过 + H5 实测截图:今天页/任务页(含回访面板)/工具页/对话抽屉
