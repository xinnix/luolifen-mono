# Change: 新增出货统计页面——总部出货的转运单×货品维度统计

## Why

总部管理员缺少货品维度的出货统计视角:现有「全局流转」列表只能按单查看,无法回答"某段时间内某货号从总部发出了多少、发给了谁"这类对账与追溯问题。转运单的货品明细存储于 `productStats` JSON 字段(无独立明细表),此前没有任何按货号跨单聚合的入口。

## What Changes

- 新增后端统计接口 `POST /admin/inventory/outboundStats/page`(inventory 模块新 service + 薄 controller):固定口径筛选命中转运单 → JS 展开 `productStats` → 内存分页/聚合,返回行数据 + 总计摘要
- **统计口径(含实测修正)**:仅总部出货(`fromDealerId=1`)、正常+调拨(`type IN (0,2)`)、已发出未撤销(`transferStartTime IS NOT NULL` **且** `status IN (0,1)`)——实测撤销单(status=3,14 条)与暂存单(status=2,2 条)的 `transferStartTime` 不会置空,仅靠时间字段会混入 4 单,必须显式排除状态
- 支持两种统计模式:`order` 按单号和货品计(行 = 单×货号)/ `product` 按货品总计(行 = 货号聚合);筛选条件:出货时间段、货号(JSON_SEARCH 精确匹配)、出货单号、收货人编号/名称(模糊)
- 新增 admin 前端页面 `outboundStats.vue`:筛选区 + 总计条 + 双模式表格 + 查看明细弹窗(复用 `OutboundStatisticsTable.vue`,数据走既有 `transfer.info`)+ 货品选择弹窗 + 前端 XLSX 导出(当前筛选全量)
- 新增菜单幂等 SQL(挂「产品流转」目录,含按钮权限串,明细弹窗依赖的 `inventory:transfer:info` 一并携带)
- 提供 design.md 记录"SQL 筛选 + JS 展开"方案、口径实测数据与风险对策;更新数据字典不做(无表结构变更)

## Impact

- Affected specs: outbound-stats(新能力)
- Affected code:
  - `server/src/modules/inventory/service/outboundStats.ts`(新增)
  - `server/src/modules/inventory/controller/admin/outboundStats.ts`(新增)
  - `server/sql/outbound_stats_menu.sql`(新增)
  - `admin/src/modules/inventory/views/outboundStats.vue`(新增)
- 复用不改:`OutboundStatisticsTable.vue`、`inventory/transfer/info` 接口、`product/product/page` 接口
- 无表结构变更、无既有行为改动,纯增量只读统计能力
