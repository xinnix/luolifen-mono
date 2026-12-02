## ADDED Requirements

### Requirement: 登录时自动账号供给

员工端登录链路(listBindAdmins/bindAdmin)按手机号查无可关联管理员账号时,系统 SHALL 按 `user_guide`(优先)/`user_expert`(次之)的启用档案(status=1)自动创建 `base_sys_user` 账号:挂档案归属经销商、绑对应最小角色、回填业务表 `adminUserId`(仅当原值为空)。查无档案时 SHALL 维持「查无此人」提示口径。

#### Scenario: 启用美容师首次登录自动建号

- **WHEN** 手机号仅存在于启用状态的 user_expert 档案,且无同手机号管理员账号
- **THEN** 自动创建挂该美容师归属门店的管理员账号并回填 adminUserId,登录第三步可直接关联

#### Scenario: 美导档案优先于美容师

- **WHEN** 同一手机号同时存在启用状态的 user_guide 与 user_expert
- **THEN** 按 user_guide 建号并回填 guide.adminUserId,与范围判序一致

#### Scenario: 非员工手机号不建号

- **WHEN** 手机号不存在于任何启用的 user_guide/user_expert 档案
- **THEN** 不创建账号,登录页提示联系管理员补员工档案

#### Scenario: 禁用档案不建号

- **WHEN** 手机号仅命中 status=0 的 user_expert
- **THEN** 不创建账号,返回查无档案

### Requirement: 供给幂等与安全

账号供给 SHALL 幂等:同手机号已有管理员账号时不重复建号、不覆盖已有属性与人工指认。自动创建的账号 SHALL 使用随机密码且绑定的角色无后台菜单权限,使其不能用于管理后台登录。

#### Scenario: 重复登录不重复建号

- **WHEN** 同一美容师退出后再次登录 staffapp
- **THEN** 命中已有管理员账号,不再新建,adminUserId 不变

#### Scenario: 人工指认不被覆盖

- **WHEN** 某 user_expert 的 adminUserId 已被后台人工指认为账号 A,该手机号再次触发供给
- **THEN** adminUserId 保持为 A,不被改写

### Requirement: 档案变更同步供给

user_expert/user_guide 的新增与批量导入 SHALL 逐行触发账号供给,单行供给失败 SHALL NOT 阻断档案写入(登录时供给为权威兜底)。范围解析反查业务身份 SHALL 过滤禁用档案,禁用后不再判定为 SELF_*。

#### Scenario: 导入即预建

- **WHEN** 批量导入 10 行启用美容师,其中 1 行建号失败
- **THEN** 10 行档案全部写入,9 行预建账号成功,失败行登录时可再次供给

#### Scenario: 禁用美容师收回本人范围

- **WHEN** 后台将某美容师档案置为禁用,其登录账号仍启用且挂门店
- **THEN** 范围解析不再返回 SELF_EXPERT,按其门店归属兜底

### Requirement: 后台人工指认

管理后台美容师/美导列表 SHALL 展示关联账号状态,并提供指认/解绑接口:指认 SHALL 校验管理员手机号与档案一致,变更 SHALL 清理范围解析缓存即时生效。人工指认优先于自动回填。

#### Scenario: 指错账号被拒绝

- **WHEN** 将手机号不一致的管理员账号指认给某美容师
- **THEN** 接口报错,adminUserId 不变

#### Scenario: 指认即时生效

- **WHEN** 后台将某管理员账号指认给某美导
- **THEN** 该美导下次登录签票即解析为 SELF_GUID,无需等待缓存过期
