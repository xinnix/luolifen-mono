# Change: 美导/美容师登录员工端——按手机号自动供给账号

## Why

设计变更:美导/美容师原在 userapp 仅做积分与业绩记录,现要在 staffapp 为其赋能(业绩登记、积分展示、后续顾客回访)。前提是她们能登录 staffapp,而现有登录链路已预留 SELF_GUID/SELF_EXPERT 范围(staff/service/scope.ts,拆分方案 §3.3),断点在**账号供给**:

- 链路要求 `staff_staff.phone → base_sys_user.phone → user_guide/user_expert.adminUserId`,但后台账号靠人工创建。lily-dev 抽样:43 个美容师仅 10 个手机号能对上 `base_sys_user`(23%),`adminUserId` 回填 0。
- 角色体系里只有「店长/经销商操作员」等货的角色,**没有美容师/美导角色**;逐个人工建号不可扩展,违背「顺利登录」目标。

方案(2026-12-02 讨论定稿):**以 `user_expert`/`user_guide` 为主数据源,把 `base_sys_user` 员工账号变成派生物**——登录时按手机号自动建号(主路径),新增/导入档案时同步预建(辅路径)。

本变更不迁移积分账(美容师销售积分迁美丽俱乐部为独立变更 `add-expert-points-mall-handover`),但为其提供身份锚:登录链路 + 员工票 `identities`(已实现)依赖本变更才能带上美容师外部 id。

## What Changes

### server

- **账号供给服务**:新增 `staff/service/provision.ts`——`provisionByPhone(phone)`:按手机号查启用的 `user_guide`(优先,判序与 scope 一致)/`user_expert`,命中则自动创建 `base_sys_user`(挂 `expert.dealerId`、随机密码不可后台登录、绑最小角色、回填 `adminUserId`,只填空不覆盖人工指认),未命中返回 null。幂等:已有同手机号账号直接返回。
- **幂等角色**:按 name 查找无则建——`self_guide`(label 美导)、`self_expert`(label 美容师),无后台菜单权限,纯小程序登录身份。
- **登录接入**:`staff/service/info.ts` 的 `listBindAdmins`/`bindAdmin` 查无可关联账号时先供给再查——前端零改动,原「未找到可关联的管理员账号」场景收敛为「档案里查无此人」。
- **档案变更同步供给**:`user/service/expert.ts`、`user/service/guide.ts` 的 `add` 与导入(`importExperts`/`importGuides`)逐行预建,失败静默记日志(登录时 provisioning 是权威兜底,导入侧失败不阻断业务)。
- **禁用语义贯通**:`staff/service/scope.ts` 反查 guide/expert 时加 `status=1` 过滤——业务身份被禁用后不再解析为 SELF_*(落 STORE 兜底),防止离职美容师仍带本人顾客范围。
- **后台人工指认**:expert/guide 管理列表联表展示「关联账号」状态;新增指认/解绑接口(校验手机号一致,清 scope 缓存),供回填 SQL 预留的人工修正通道。

### staffapp

- 登录页第三步失败文案调整:自动建号后,查无可关联账号只剩「手机号不在员工档案」场景,文案改为引导联系管理员补档案。
- EPS 重新生成(新增指认接口),随 server 变更一起提交。

## Impact

- Affected specs: `staff-provision`(新能力)
- Affected code:
  - server 新增:`modules/staff/service/provision.ts`、`test/provision.test.ts`
  - server 修改:`modules/staff/service/info.ts`(listBindAdmins/bindAdmin 接入)、`modules/staff/service/scope.ts`(status 过滤)、`modules/user/service/expert.ts`、`modules/user/service/guide.ts`(add/导入预建 + 指认/解绑方法)、`modules/user/controller/admin/expert.ts`、`modules/user/controller/admin/guide.ts`(列表联表 + 指认端点)
  - staffapp 修改:`pages/user/login.vue`(文案)、`build/cool/eps.json`、`build/cool/eps.d.ts`
- 复用不改:`staff/service/scope.ts` 解析链与判序、`staff/service/ticket.ts`、`mall_event_outbox`、现有登录分步流程、admin 后台 expert/guide 页面框架
- 不做(归属他仓或独立变更):积分账迁移(`add-expert-points-mall-handover`,依赖美丽俱乐部就绪)、userapp 改造与下线、业绩登记/积分余额页面、禁用美容师时自动禁用其管理员账号(挂账 design,后台人工处理)、user_expert 存量手机号补全(上线前数据核查)
