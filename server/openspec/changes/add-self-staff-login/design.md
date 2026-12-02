# Design: 美导/美容师按手机号自动供给账号

## 1. 供给服务(staff/service/provision.ts)

唯一入口 `provisionByPhone(phone: string): Promise<{ adminId; created: boolean; source: 'guide' | 'expert' } | null>`:

```
1. base_sys_user 按 phone 查(isDeleted=0)→ 已有账号直接返回(不建,不覆盖)
2. user_guide 按 phone 查(status=1, isDeleted=0)→ 取 id 最小一条;无则同口径查 user_expert
   (guide 优先,与 scope 判序 SELF_GUID > SELF_EXPERT 一致;
    档案 isDeleted 无默认值、存量为 NULL,查询 OR 兼容 isDeleted IS NULL)
3. 都无 → 返回 null(调用方维持原「查无此人」口径)
4. 建号:
   username = `guide_{guideCode}` / `expert_{salerCode}`;编号缺失用 `guide_p{phone}` / `expert_p{phone}`
   (username 语义唯一,建号后同手机号重复触发先命中第 1 步;极端冲突加 `_{id}` 后缀)
   password = md5(uuid())   —— 随机不可登录后台
   name/nickName = 档案姓名; phone; dealerId/dealerName = 档案归属; status = 1
   remark = `员工端自动建号 来源:${表}#${id}`   —— 审计锚,后台可识别
5. 绑角色: self_guide / self_expert(按 name 幂等建,label 美导/美容师,menuIds 空)
6. 回填业务表 adminUserId = admin.id —— 仅当原值为空(不覆盖人工指认,同回填 SQL 口径)
```

并发口径:先查后建,不引锁。同手机号并发登录的重复建号靠「第 1 步先命中」+ username 语义唯一兜底;建号异常时 catch 后重查一次,仍无则返回 null(登录侧下次再触发)。

实现澄清:supply 场景不清 scope 缓存——供给新建的账号此前不可能已被 scope 缓存引用(60s TTL 兜底);缓存清除移至指认/解绑接口(bindAdminUser/unbindAdminUser,全清)。

> 环境注意:本机 8001 端口常被旧仓库 `~/code/luolifen/server/dist` 的服务占用,本地验证/EPS 刷新须另起端口(如 `NODE_ENV=local MIDWAY_HTTP_PORT=8031 node bootstrap.js`)并临时改 admin `src/config/proxy.ts` 指向,用完还原。

## 2. 接入点(三个,均幂等)

| 触发点 | 行为 | 失败口径 |
| --- | --- | --- |
| `staff/service/info.ts listBindAdmins` | 现查手机号账号为空 → provision → 重查返回 | 供给失败返回原空列表(文案提示补档案) |
| `staff/service/info.ts bindAdmin` 自动匹配路径 | `getInfoByPhone` 空 → provision → 再绑 | 维持现报错 |
| `user/service/expert|guide.ts` add 与导入 | 每行成功后 provision(批量导入逐行) | 静默 catch 记 warn——登录时 provisioning 是权威兜底 |

前端(staffapp login.vue 第三步)零改动:`listBindAdmins` 返回非空即走原「选择/自动关联」分支。

## 3. 禁用语义

- scope.ts 反查 guide/expert 加 `status=1`:禁用后 SELF_GUID/SELF_EXPERT 不生效,账号仍挂门店 dealer → 落 STORE(看本店货的事),本人顾客范围收回。
- **已知边界(挂账不做)**:禁用 `user_expert` 不自动禁用其自动建的 `base_sys_user`——联动有误伤风险(账号可能被人工指认复用),第一版靠 admin 后台「关联账号」列人工禁用。上线后若离职场景高频,再补联动。

## 4. 后台指认

- expert/guide 的 admin 列表 `pageQueryOp` 联表 `base_sys_user`(username/name)输出「关联账号/关联状态」列;沿用该 controller 现有 extend 内联口径(不引入参数化占位符,见 expert.ts 头注释)。
- 指认接口(service 方法 + serviceApis 暴露,controller 薄):`bindAdminUser(id, adminUserId)` / `unbindAdminUser(id)`——指认校验该 admin 手机号与档案一致;解绑置 0;两者都清 scope 缓存。批量回填仍走 `sql/staff_account_mapping.sql`(幂等),接口只做单条修正。

## 5. 与积分迁移的衔接(add-expert-points-mall-handover)

- 员工票 `identities`(staff/service/ticket.ts:224-229)依赖 scope 的 guideId/expertId——本变更打通 adminUserId 后,票才带得上美容师外部 id,美丽俱乐部才能「认 id 建员工积分账户」。
- 美丽俱乐部员工积分钱包按手机号关联顾客身份——本变更保证 `base_sys_user.phone = user_expert.phone`,即登录手机号 = 档案手机号,兑换关联链路一致。
- 存量销售积分的账(`user_account` accountType=1 + `user_account_record`)不动,归独立变更。

## 6. 验证

- 单测 `test/provision.test.ts`:命中建号(含角色/回填/挂店)/幂等(已有账号不重建)/禁用不建/同手机号多档案取 id 最小/guide 优先/username 编号缺失回退。
- 手测(curl 或 staffapp dev):非员工手机号登录第三步查空;导入一条美容师后同手机号登录自动关联;后台禁用该美容师后 scope 不再解析 SELF_EXPERT。
- `pnpm build`、`pnpm lint`;staffapp EPS 重生成随代码提交。
