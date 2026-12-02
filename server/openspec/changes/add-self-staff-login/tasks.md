## 1. OpenSpec

- [x] 1.1 提案文件(proposal/design/tasks/spec delta)就绪,`openspec validate add-self-staff-login --strict` 通过

## 2. server:供给服务

- [x] 2.1 新增 `staff/service/provision.ts`:`ensureRoles`(self_guide/self_expert 幂等)、`provisionByPhone`(查重→选档案→建号→绑角色→回填 adminUserId),口径见 design §1(缓存清除移至指认接口,供给侧无需清缓存,60s TTL 兜底)
- [x] 2.2 `staff/service/scope.ts`:guide/expert 反查加 `status=1`(design §3)

## 3. server:登录与档案接入

- [x] 3.1 `staff/service/info.ts`:`listBindAdmins` 查空先供给再查;`bindAdmin` 自动匹配路径同接入(`getInfoByPhone` 为 throw 语义,用 try/catch 接入)
- [x] 3.2 `user/service/expert.ts`、`user/service/guide.ts`:`add` 与 `importExperts`/`importGuides` 逐行预建(静默降级)

## 4. server:后台指认

- [x] 4.1 `user/service/expert.ts`、`user/service/guide.ts` 新增 `bindAdminUser`/`unbindAdminUser`(手机号校验 + 清缓存),另加 `bindCandidates`(指认弹窗数据源)
- [x] 4.2 admin expert/guide 列表展示「员工端账号」列,controller 暴露指认/解绑/候选端点,页面带指认弹窗

## 5. staffapp

- [x] 5.1 `pages/user/login.vue` 第三步失败文案(查无可关联账号 → 引导联系管理员补员工档案)
- [x] 5.2 EPS 核对:staff 端本轮无新增端点(登录接入全部复用既有接口),staffapp `build/cool/eps.*` 无需变更;`pnpm build:mp-weixin` 编译通过

## 6. 验证

- [x] 6.1 `test/provision_handcheck.cjs` 八组用例全过(23 项断言:命中建号/幂等/禁用不建/多档案取最小/guide 优先/人工指认不覆盖/指认校验与解绑/禁用后 scope 失效落 STORE)
- [x] 6.2 server `pnpm build`、`pnpm lint`(改动文件)、`npx tsc --noEmit` 通过;staffapp `pnpm build:mp-weixin` 通过
- [x] 6.3 admin EPS 从 mono 新代码 server(临时 8031 实例)刷新,新接口(bindCandidates/bindAdminUser/unbindAdminUser)进入 eps.json/eps.d.ts;proxy.ts 临时改端口后已还原
