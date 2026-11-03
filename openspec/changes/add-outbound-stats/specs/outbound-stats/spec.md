## ADDED Requirements

### Requirement: 出货统计固定口径

出货统计接口 SHALL 只统计总部出货单:`fromDealerId = 1`、`type IN (0, 2)`(正常+调拨)、`transferStartTime IS NOT NULL` 且 `status IN (0, 1)`(已发出且未撤销/未暂存)。出货时间取 `transferStartTime`,出货数量取 `productStats[productId].totalProductCount`。

#### Scenario: 撤销单与暂存单不得计入

- **WHEN** 某转运单状态为已撤销(status=3)或暂存中(status=2),即使其 `transferStartTime` 非空
- **THEN** 该单不出现在任何筛选条件的出货统计结果中

#### Scenario: 口径总量对账

- **WHEN** 以空筛选条件调用出货统计接口
- **THEN** 返回的单据数与 `SELECT COUNT(*) FROM inventory_transfer WHERE fromDealerId=1 AND type IN (0,2) AND status IN (0,1) AND transferStartTime IS NOT NULL` 的结果一致

### Requirement: 筛选条件与分页

出货统计接口 SHALL 支持出货时间段(startTime/endTime,含首尾当天)、货号(精确匹配,经 `JSON_SEARCH` 命中)、出货单号、收货人编号、收货人名称(后三者模糊匹配)筛选,并返回分页数据与总计摘要(总出货数量/单据数/货品种类数);动态条件 MUST 参数化构建,禁止字符串拼接。

#### Scenario: 按货号筛选

- **WHEN** 传入货号 JKS-049-2 查询
- **THEN** 返回行均为该货号,且命中的转运单集合与 `JSON_SEARCH(productStats,'all','JKS-049-2',NULL,'$.*.catNumber')` 的手工查询一致

#### Scenario: 时间边界含首尾当天

- **WHEN** 时间段选择 2026-10-01 至 2026-10-31
- **THEN** 出货时间为 2026-10-31 当天(23:59:59 前)的单据计入结果

### Requirement: 两种统计模式

出货统计接口 SHALL 以 `mode` 参数支持两种行粒度:`order` 按单号和货品计(行 = 转运单 × 货号,含出货单号/收货人编号/收货人名称/货号/货品名称/出货数量/出货时间/操作人);`product` 按货品总计(行 = 货号聚合,含出货单数/出货数量)。两种模式的总出货数量 SHALL 相等。

#### Scenario: 单×货号展开

- **WHEN** 某转运单包含多个货品且未筛选货号,mode=order
- **THEN** 该单按其 productStats 展开为多行,每行对应一个货号的出货数量

#### Scenario: 货品总计聚合

- **WHEN** mode=product 查询
- **THEN** 返回行按货号聚合,每行出货数量等于该货号在各命中单中 totalProductCount 之和,出货单数为涉及转运单数

### Requirement: 查看明细

前端出货统计页 SHALL 提供「查看明细」操作:调既有流转单详情接口展示该转运单全部货品明细(货号/名称/整箱/散件/总计)与单据头信息,后端零新增接口。

#### Scenario: 打开明细弹窗

- **WHEN** 用户点击某行的「查看明细」
- **THEN** 弹窗展示该单全部货品的整箱/散件/总计数量,与其 productStats 内容一致

### Requirement: 前端导出

出货统计页 SHALL 支持按当前筛选条件导出全部结果(不限于当前页)为 XLSX 文件,列随统计模式对应变化。

#### Scenario: 导出全量

- **WHEN** 筛选结果超过当前页容量时点击导出
- **THEN** 导出文件包含该筛选条件下的全部行,而非仅当前页
