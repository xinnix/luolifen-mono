## 1. OpenSpec

- [x] 1.1 提案文件(proposal/design/tasks/spec delta)就绪,`openspec validate add-outbound-stats --strict` 通过

## 2. 后端

- [x] 2.1 新增 `server/src/modules/inventory/service/outboundStats.ts`:page 方法(SQL 筛选 + setSql 参数化 + JS 展开 + 内存分页 + summary)
- [x] 2.2 新增 `server/src/modules/inventory/controller/admin/outboundStats.ts`:薄 controller,`@Post('/page')` 委托 service(方法名 statsPage 避开基类 page 签名冲突)

## 3. 菜单 SQL

- [x] 3.1 新增 `server/sql/outbound_stats_menu.sql`(幂等:页面菜单 + 按钮权限,含 `inventory:transfer:info`)
- [x] 3.2 本地执行两遍验证幂等(第二次 affected 0;菜单 id=517 挂「产品流转」orderNum=8)

## 4. 前端

- [x] 4.1 新增 `admin/src/modules/inventory/views/outboundStats.vue`:筛选区(时间段/货号+选择/单号/收货人编号/收货人名称/模式单选)
- [x] 4.2 总计条 + 双模式表格列(order/product)
- [x] 4.3 查看明细弹窗(transfer.info + OutboundStatisticsTable 复用)
- [x] 4.4 货品选择弹窗(product.page 货号/名称并行搜索合并去重——fieldLike 为 AND 组合,单请求无法"或"匹配)
- [x] 4.5 导出(XLSX 当前筛选全量,双模式列映射)

## 5. 验证(2026-11-03 本地 e2e 全部通过)

- [x] 5.1 后端 curl 直调:空筛选 order 模式 orderCount=163(total=404 行,totalQuantity=7893)、撤销单零泄漏;product 模式 totalQuantity 与 order 相等(7893)、total=141 货号;货号 JYT-045 筛选 6 单与手工 JSON_SEARCH 一致、抽样单 id=363 数量 5 正确;时间边界 2026-09-24 当天 5 单一致;收货人名称模糊正常;导出场景 size=100000 一次拉回 404 行
- [x] 5.2 菜单可见:重新登录 admin「产品流转」下出现「出货统计」
- [x] 5.3 前端 Playwright 截图:初载(总计条+表格)/货号筛选(JYT-045 6 单)/按货品总计(1 行聚合)/明细弹窗(GSA-073+JYT-045 与 DB productStats 一致)/货品选择弹窗(JK16 命中 8 个)/选择回填自动查询(JK16-002-1 单)/导出 xlsx(405 行=表头+404)
- [x] 5.4 `pnpm type-check`(admin)通过——新文件零错误(存量 50 个错误均为 points 等历史遗留,与本次无关);后端 mwts check 通过
