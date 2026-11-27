## Context

出货统计需要"单 × 货号"粒度的行与"货号"粒度的聚合,而转运单货品明细存于 `inventory_transfer.productStats` JSON(`{"<productId>": {catNumber, productName, packedBoxCount, unpackedProductCount, totalProductCount}}`),无独立明细表。

## Goals / Non-Goals

- Goals: 固定口径下的出货查询稳定准确;两种统计模式一份实现;前端零后端新增即可看明细、导出全量
- Non-Goals: 不做仓库维度(实体无仓库字段);不做后端异步导出任务;不改既有流转单行为

## Decisions

- **Decision: SQL 筛选命中单 → JS 展开 productStats → 内存分页/聚合**
  - MySQL JSON_TABLE 无法对动态 key 的对象展开(通配仅支持数组),纯 SQL 做"单×货号"行不可行
  - 量级依据(本地库实测):口径命中 163 单、每单平均 2.44 货品、最多 13 → 展开约 400 行,内存分页毫秒级;导出全量也仅数百行
  - 量级到数万单时需改为后端聚合(JSON 逐 key 展开/汇总表),service 注释已标注
- **Decision: 单接口 `/page` + `mode` 参数(order/product),不做两个接口**:两种模式共用同一筛选与展开逻辑,仅末段"行构造+排序"不同;总计(summary)两种口径天然一致
- **Decision: 状态显式排除,不能只靠时间字段**:实测撤销单(status=3,14 条)`transferStartTime` 不置空、暂存单(status=2)2 条非空——原口径会混入 4 单。固定 `status IN (0,1)` + `transferStartTime IS NOT NULL`
- **Decision: 货号筛选 SQL 侧 `JSON_SEARCH(productStats,'all',?,NULL,'$.*.catNumber') IS NOT NULL`(MySQL 9.2 实测可用),JS 侧 `String(item.catNumber)` 严格相等对齐**;NULL productStats 不会被该条件误命中(实测)
- **Decision: 明细弹窗复用既有 `inventory/transfer/info`**(返回完整实体含 productStats),后端零新增;表体复用 `OutboundStatisticsTable.vue`(列正是货号/名称/整箱/散件/总计)
- **Decision: 导出走同接口 `size: 100000` 一次拉取**(内存方案天然支持),前端 XLSX 生成,仿 soldRecords.handleExport
- **Decision: controller 文件名 `outboundStats.ts` 驼峰**:CLAUDE.md 字面要求下划线,但 inventory 模块现状(soldRecords/returnRecords)与菜单 router 风格均为驼峰,保持模块一致性

## Risks / Trade-offs

- 撤销/暂存单时间字段不置空 → 显式 `status IN (0,1)`(最重要,已在口径固化)
- productStats NULL/非对象旧单 → `typeof` 守卫 + `|| []`;order 模式无明细单仍出一行(数量 0)保证单据可见性
- 分页正确性 → 分页前完成全量排序:SQL `ORDER BY transferStartTime DESC, id DESC`(id 次序键防同秒乱序),order 模式展开保序;product 模式 quantity DESC + catNumber 二级键
- 时间边界 → daterange 的 endTime 补 `23:59:59`,否则最后一天数据丢失
- 收货人编号 join → LEFT JOIN dealer_dealer,软删/缺行展示 '-',不丢单
- 权限 → 明细弹窗依赖 `inventory:transfer:info`,菜单 SQL 按钮权限串一并携带,避免角色未授权 403
- EPS 刷新 → 新 controller 需后端重启后前端才生成 `service.inventory.outboundStats`
