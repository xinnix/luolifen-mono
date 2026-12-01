# Change: 员工端 AI 原生改造——P0 地基 + P1「一天能用」

## Why

《员工端AI原生系统方案》(仓库根目录)已获确认:把 staffapp 从工具型 App 升级为 AI 原生的经营助手。按方案的实施路线,P0(地基)与 P1(一天能用)是后续所有阶段的前提,且两者交付物互相咬合——「今天」首页依赖 ai 早报与任务系统,对话条依赖 ai 模块,单独交付 P0 只有对话条、价值不完整。本变更一次性落地 P0+P1:

- 现状缺口:`user_guide`/`user_expert` 无指向登录账号的字段,任务派不到美导本人;员工端无统一数据范围解析;无 agent 运行时;无任务系统。
- 模型供应商与 key 尚未确定(方案「待确认」第 1 条),但方案原则 7 明确「AI 不可用时一切照常、早报退化为模板」,允许无 key 先行:ai 模块提供模板路由降级,key 后配即启用真实 LLM。

## What Changes

### server

- **staff 数据范围(P0)**:新增 `staff/service/scope.ts`——按登录身份解析统一数据范围:staff_staff.adminId → base_sys_user → dealer(`isStore`/`level`)→ `user_guide`/`user_expert`(按新增的 adminUserId 反查),返回 `{ type: hq|dealer|store|guide|expert, adminId, dealerId, guideId?, expertId? }`。所有 ai 工具经它注入范围,模型拿不到范围参数。
- **账号映射(P0 前提)**:`user_guide`、`user_expert` 实体新增 `adminUserId`(nullable + index),配套 `server/sql/` 幂等加列 SQL。
- **ai 模块(P0)**:新增 `src/modules/ai/`——
  - 表:`ai_provider`(模型接入,apiKey 优先从环境变量读取)、`ai_scene`(场景:今日/问数/回访,含人设、工具白名单、预算、欢迎语、推荐问题)、`ai_session`/`ai_message`(会话,按 staff_staff.id 归属,服务端保留 30 天)、`ai_run`(运行审计:工具调用链/耗时/用量)、`ai_action`(待确认动作,预留 P3,本轮建表不启用)
  - 运行时:`AgentRunner`(轮数/总时限/单轮超时三道闸门 + 审计落档)、`ToolRegistry`(白名单 + 入参校验 + 每次调用留痕)、`LlmClient`(OpenAI 兼容 /chat/completions,axios 实现)
  - **模板路由降级**:provider 未配置或调用失败时,按关键词意图路由到对应只读工具并格式化输出(text/card 消息块),回答标注「AI 暂未接入,当前为模板问答」;早报同样降级为模板
  - 只读工具(L0):`query_transfer`(流转)、`query_inventory`(库存与预警)、`query_performance`(业绩汇总)、`query_task_stats`(任务统计)、`search_customers`(顾客白名单检索,不返回手机号)
  - app 端接口:`POST /app/ai/chat/chat`(对话,消息块协议:text/card/script/action/link/stage)、`POST /app/ai/chat/brief`(早报,当天缓存)
- **worktask 模块(P1)**:新增 `src/modules/worktask/`——
  - 表:`worktask_rule`(规则,后台可配)、`worktask_task`(任务,状态:待办/已完成/已过期)、`worktask_log`(执行记录)
  - 两条规则:售后回访(售出 2 天后,派推荐人/门店)、复购提醒(售出 45 天,同上);事件 `inventory.sold.created` 由 inventory 模块在售出记录落库后发出,worktask 事件消费按规则生成任务(同一事件+规则幂等),延时由 schedule 到期扫描落任务
  - app 端接口:任务分页(按登录人范围)、完成任务(结果登记)、改期;话术接口:点开任务卡时生成(AI 可用时 `generate_script`,否则模板话术),生成后缓存

### staffapp

- **底部导航改 4 tab**:今天(`pages/index/work` 改造)/ 任务(`pages/task/index` 新增)/ 工具(`pages/index/tools` 新增)/ 我的(现有 `pages/index/my`);素材 tab 按 P4 路线暂不引入;「库存」从 tab 降级为工具页入口(方案「待确认」第 2 条,按方案推荐处理)
- **今天页**:早报卡(调 ai brief 接口,含降级模板)、今日待办(真实任务,替代上一轮的 mock 待办)、数据速览(保留)、底部常驻对话条
- **对话条 + 抽屉组件**:底部常驻输入条,上滑半屏抽屉可全屏;按消息块类型渲染;带场景欢迎语与推荐问题;AI 标注
- **任务页**:待办/已完成列表 + 任务卡展开回访面板(顾客要点/话术可复制/拨号 `uni.makePhoneCall`/结果登记);店长与经销商可见按员工汇总(简版)
- **工具页**:收货/发货/退货/美容师管理原入口 + 库存、数据面板入口 + 用户卡(切换账号/退出)
- 角标:任务 tab 显示待办数(真实接口);mock.ts 收缩为公告与库存预警数兜底

## Impact

- Affected specs: `staff-scope`(新能力)、`ai-assistant`(新能力)、`worktask`(新能力)
- Affected code:
  - server 新增:`src/modules/ai/`(config/entity/service/controller/app/db.json)、`src/modules/worktask/`(同构)、`src/modules/staff/service/scope.ts`、`sql/ai_worktask_*.sql`
  - server 修改:`user/entity/guide.ts`、`user/entity/expert.ts`(加 adminUserId)、`inventory` 售出落库处发事件
  - staffapp 新增:`pages/task/index.vue`、`pages/index/tools.vue`、`components/ai-chat.vue`
  - staffapp 修改:`pages.json`(tabBar)、`pages/index/work.vue`(改「今天」)、`pages/index/components/tabbar.vue`(4 tab + 角标)、`pages/index/mock.ts`(收缩)、`config/index.ts` 如需新 tab 图标
- 复用不改:`inventory` 既有查询 service(工具直接调用)、`datapanel` admin 接口、`msg` 模块、transfer 全部页面、登录链路
- 不做(P2-P4 路线):其余任务规则、顾客记忆、日报、订阅消息、口述登记、对话内建任务/改期(L3 分级确认)、内容工厂、素材 tab
