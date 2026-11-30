# inventory_transfer.productStats 数据结构说明

> 更新日期：2026-11-26。基于 `server` 8.x 分支现行代码整理，所有结论标注出处（`文件:行号`）。姊妹文档：`scannedMetadata-数据结构说明.md`（本字段由它派生）。

## 1. 字段定位

`inventory_transfer.productStats` 是流转单上的「产品数据统计」列，JSON 类型、可空（`server/src/modules/inventory/entity/transfer.ts:96-97`；数据字典一行描述见 `数据字典.md:451`）。

它是由同表 `scannedMetadata`（扫码明细，对象数组）**派生的按产品聚合统计**：`scannedMetadata` 记录「扫了哪些码」，`productStats` 记录「每个产品共多少件」。两者同源生成、同批落库，但**生命周期语义完全不同**——`productStats` 不只是展示统计，它直接驱动库存增减（§4）。

**关键事实：统计已统一为单一来源 `processScannedItems`**（2026-11-26 统一，此前 `quickReturnInbound` 持有一份无去重、catNumber 可能缺键的独立复制块，已删除）。

## 2. 顶层结构

JSON **对象**（不是数组），键为 `productId.toString()`；接口定义见 `server/src/modules/inventory/service/transfer.ts:116-129`：

```ts
interface ProductStat {
  productName: string;
  packedBoxCount: number;        // 整箱数（每箱计 1）
  unpackedProductCount: number;  // 散件数（散件计 1，拆箱箱内每件计 1）
  totalProductCount: number;     // 总件数 = 整箱内件数 + 拆箱件数 + 散件数
  catNumber: string;
}
interface ProductStats {
  [productId: string]: ProductStat;  // 键 = productId.toString()
}
```

示例（E2E 实测落库值，2026-11-26）：

```jsonc
{
  "56":  { "productName": "葛林若净颜焕采套",     "packedBoxCount": 0,
           "unpackedProductCount": 1, "totalProductCount": 1, "catNumber": "JYT-045" },
  "353": { "productName": "葛林若水凝柔肤精华液", "packedBoxCount": 0,
           "unpackedProductCount": 2, "totalProductCount": 2, "catNumber": "JY4-003" },
  "354": { "productName": "圣迪妮尔驻颜晚霜",     "packedBoxCount": 0,
           "unpackedProductCount": 1, "totalProductCount": 1, "catNumber": "S1-005-2" }
}
```

### 2.1 `unknown` 特殊桶

`productId` 缺失的扫码条目聚合进 `'unknown'` 键（`transfer.ts` `processScannedItems`：`item.productId?.toString() || 'unknown'`）。

**所有库存消费点都跳过 `unknown` 桶和 `totalProductCount <= 0` 的桶**（四处同款守卫：`transfer.ts:731`、`:921`、`:1150`、`:2686`）——即缺 productId 的货**码状态会正常流转，但库存不动**。排查库存差异时先查这个。

## 3. 生成

### 3.1 统一生成器：`processScannedItems`

`transfer.ts:1417+`，纯函数（不碰 DB、不依赖事务 manager），输入 `scannedItems`，输出 `{ packedBoxCodes, unpackedBoxCodes, productCodes, itemCodes, productStats }`。两条业务路径共用：

| 路径 | 场景 | 落库时机 |
|---|---|---|
| `outBound` | 正常出库/调拨/退货出库（status=0 流转中） | 出库落库时 |
| `quickReturnInbound` | 快捷退货（type=1、isQuickReturn=1、status=1 落库即已完成） | 入库落库时（`transfer.ts` 统一调用处） |

聚合规则：

- 整箱条目：`packedBoxCount += 1`，`totalProductCount += productCodes.length`；
- 拆箱箱条目（status=2，实际数据不存在，防御分支）：`unpackedProductCount += productCodes.length`；
- 散件条目：`unpackedProductCount += 1`、`totalProductCount += 1`；
- **去重**：重复箱码只计一次（`seenPackedBoxCodes`），箱内码与散件重叠时交叉去重（`seenProductCodes`）；
- **catNumber 键必存在**：`catNumber || ''` 兜底（2026-11-26 统一后保证；统一前的旧快捷退货单可能缺键，读取侧需兜底）；
- **首见初值**：某 productId 的 productName/catNumber 取**首见条目**、后续条目不覆盖——同产品多条目 catNumber 不一致时落库值取决于首见条目。

### 3.2 暂存单为 null

`useAutoSave` 的 draftData 不含 productStats（`admin/src/modules/inventory/composables/useAutoSave.ts:131-146`），暂存单此列为 null，出库落库时才生成。读暂存单时不要假设它有值。

## 4. 生命周期语义（重点）：库存事务的直接输入

`totalProductCount` 直接驱动 `inventoryStockService` 的库存增减（均在业务事务内同步执行）：

| 业务动作 | 库存操作 | 统计来源 | 出处 |
|---|---|---|---|
| 出库 `outBound` | 发货方按桶扣减 | `transfer.productStats` | `applyOutboundStock`，`transfer.ts:1123`、`:1138-1178` |
| 撤销出库（撤回流转中单） | 发货方还原性回补（不累加 totalProductionQuantity） | `transfer.productStats` | `transfer.ts:2069-2095` |
| 收货·全量人工确认（manual-confirm） | 收货方正向入账（累加累计存量） | `transfer.productStats` | `transfer.ts:2261-2264` |
| 收货·扫码核验 | 收货方正向入账 | **`receivedStats`（非本字段！）** | `applyInboundStock`，`transfer.ts:2660` |
| 快捷退货入库 | 发货方减、收货方还原性加 | `transfer.productStats` | `transfer.ts:723-760` |
| 快捷退货撤销冲正 | 收货方减、发货方还原性加 | `transfer.productStats` | `transfer.ts:914-950` |

### 4.1 扫码核验的 `receivedStats`

扫码核验收货**不用** `transfer.productStats` 入账，而是按实际收到的码逐码计 1 现算（`transfer.ts:2580-2593`），结构是 ProductStat 的**子集**：仅 `{ productName, catNumber, totalProductCount }`，键同样是 productId 字符串。

**对账公式**：正常出库单「应入账」= `productStats[*].totalProductCount` 合计；扫码核验单「实入账」= `receivedStats` 合计（等价于 `receiptMeta.receivedCodes` 逐码计数）。有缺失/多出异常的单，两者差额 = 异常货量。

## 5. 前端消费点

| 消费点 | 代码位置 | 用途 |
|---|---|---|
| 详情面板产品明细 | `admin/.../components/TransferDetailPanel.vue:1124-1125`、`views/transferForAdmin.vue:785-786` | `Object.values(productStats)` 渲染产品行 |
| 出货/退货统计页详情 | `views/outboundStats.vue:587-588`、`views/returnStats.vue:612-613` | `transfer.info` 后 `Object.values` 展示 |
| 导出兜底 | `views/transferForAdmin.vue:1078-1087` | `productStats[String(productId)]` 兜底 catNumber/productName |
| 库存对账脚本 | `server/scripts-debug/inv-audit.mjs` | 撤销回冲丢失事故的对账工具 |

**同名陷阱**：`admin/src/modules/itemcode/views/destorylog.vue:294` 也有个 `productStats`，是页面本地 computed（按销毁码明细分组），与流转单字段**无关**。

## 6. 读取兼容清单

1. **null/非对象兜底**：暂存单、异常数据可能为 null；消费点统一模式 `if (!productStats || typeof productStats !== 'object') return`。
2. **键遍历用 `hasOwnProperty`**（服务端四处守卫同款）或 `Object.entries`，防原型链键。
3. **过滤 `unknown` 桶**：做库存相关对账时必须跳过；展示场景可保留。
4. **catNumber 缺键兜底**：统一前的旧快捷退货单可能没有 catNumber 键，读取用 `stats[pid]?.catNumber || '-'`。
5. **数量权威口径**：库存与出库数量以 `totalProductCount` 为准；与 scannedMetadata 的对账关系：按「箱=productCodes.length、散件=1」展平后合计 === 各桶 totalProductCount 合计（真实单实测 74=74、150=150）。
6. **撤销/冲正不改写 productStats**：原始快照随单永久保留，回冲只动库存不动单据。
