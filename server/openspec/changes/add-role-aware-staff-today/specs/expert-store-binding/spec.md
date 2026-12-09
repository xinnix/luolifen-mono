## ADDED Requirements

### Requirement: 美容师档案门店归属字段

`user_expert` SHALL 新增 `storeId`(int,nullable,索引),含义为所属门店的 `dealer_dealer.id`(该行 isStore=1)。现有 `storeName` 字段保留不动;`storeId` 为空表示门店归属未确认,不参与按门店过滤。

#### Scenario: 归属未确认不误伤

- **WHEN** 一条 user_expert 记录的 storeId 为 null
- **THEN** 按门店查美容师的查询不返回该行,该行的其他读写不受影响

### Requirement: 按名称回填与人工指认

仓库 SHALL 提供一次性 SQL(`sql/expert_store_backfill.sql`):幂等加列,并按 `storeName` 与 `dealer_dealer.name`(isStore=1)精确匹配回填 storeId。同名匹配到多行的情形 SHALL NOT 自动猜测;SQL SHALL 附核对查询,列出 storeName 非空但 storeId 仍为空的行供人工处理。管理端美容师新增/编辑表单 SHALL 提供「所属门店」选择(isStore=1 的经销商),可修正回填不中的行。

#### Scenario: 唯一匹配自动回填

- **WHEN** user_expert.storeName = "西湖店" 且库中恰有一个 isStore=1、name="西湖店" 的 dealer
- **THEN** 回填后该行 storeId 指向该 dealer

#### Scenario: 同名门店不自动猜

- **WHEN** 存在两个同名门店且某 user_expert.storeName 与之相等
- **THEN** 该行 storeId 保持 null,出现在核对查询结果中

### Requirement: 查询能力供给后续阶段

美容师列表查询 SHALL 支持按 storeId 过滤(管理端列表与后续员工端巡店名单共用同一字段口径);P1 内不改变员工端美容师管理页的行为,该页继续按现有逻辑工作。

#### Scenario: 按门店过滤

- **WHEN** 管理端按门店 X 过滤美容师列表
- **THEN** 仅返回 storeId=X 的行
