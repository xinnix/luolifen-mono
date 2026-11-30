# inventory_transfer.scannedMetadata 数据结构说明

> 更新日期：2026-11-26。基于 `server` 8.x 分支与 `admin` 现行代码整理，所有结论均标注出处（`文件:行号`），便于核对。姊妹文档：`productStats-数据结构说明.md`（同表配套 json 列，由本字段派生）。

## 1. 字段定位

`inventory_transfer.scannedMetadata` 是流转单上的「扫码明细」列，JSON 类型、可空（`server/src/modules/inventory/entity/transfer.ts:71-72`；数据字典一行描述见 `数据字典.md:444`）。

**关键事实：服务端不清洗、不转换，前端传什么就存什么。** 出库 `outBound` 直接 `scannedMetadata: scannedItems` 原样落库（`server/src/modules/inventory/service/transfer.ts:1095`），快捷退货 `quickReturnInbound` 同样原样赋值（`transfer.ts:377`、`transfer.ts:648`）。因此该列的真实形状由 **admin 前端的扫码组件**决定，而非后端接口定义。

随 `/admin/inventory/transfer/page`、`info` 全列返回，无脱敏。

## 2. 顶层形状

正常情况是 **对象数组**，每个元素代表一次扫码记录：

- 一个**整箱** → 一条 `type:'box'` 条目（箱内产品码在 `productCodes` 快照里）；
- 一个**散件产品码** → 一条 `type:'product'` 条目；
- **已拆箱的箱不会以 `status:2` 的箱条目存在**——拆箱箱码扫码被拦截（`useScan.ts:191-194`），拆出的零件按独立散件条目扫入。

历史脏数据兜底：json 列理论上可能是字符串或 null，读取时先归一化（参考 `admin/src/modules/inventory/views/transferForAdmin.vue:1048-1059` 的 `normalizeScannedMetadata`：字符串尝试 `JSON.parse`，失败返回 `[]`，非数组过滤为空）。

## 3. 元素字段表

### 3.1 公共字段

| 字段 | 类型 | 说明 | 出处 |
|---|---|---|---|
| `code` | string | 码值（箱码或产品码本身） | `useScan.ts:348-360` |
| `type` | `'box' \| 'product'` | 码类型。**读取兼容别名 `codeType`**（见 §6） | `useScan.ts:139-150` |
| `productId` | number | 产品 ID；`productStats` 的键来源 | 同上 |
| `productName` | string | 产品名称；扫码异步加载期临时值为 `'加载中...'`，成功后回写 | `useScan.ts:143`、`useScan.ts:348` |
| `catNumber` | string | 产品货号。**历史单可能缺失**，读取需兜底（见 §6） | `useScan.ts:353` |
| `source` | `'normal' \| 'miduo'` | 码来源，`miduo` 为米多导入码 | `useScan.ts:85-127` |
| `brandId` / `brandName` | number / string | 码的品牌；`quickReturnInbound` 会从条目里兜底取单据品牌（`transfer.ts:629-633`） | `useScan.ts:356-357` |

### 3.2 箱条目（`type:'box'`）特有

| 字段 | 类型 | 说明 | 出处 |
|---|---|---|---|
| `status` | number | **见 §5 重载语义**。实际持久化值恒为 `1` | `useScan.ts:350`（`status: packlog.status`） |
| `productCodes` | string[] | **箱内产品码快照**——收货核验、缺箱判定、声称码展开都依赖它 | `useScan.ts:355` |
| `packlogId` | number | 收箱记录 ID（仅 UI/追溯用，后端统计不读） | `useScan.ts:349` |

`productCodes` 可能为空数组：miduo 占位箱无成员快照（服务端已有 0===0 误判防御注释，`transfer.ts:2516-2518`）。

### 3.3 散件条目（`type:'product'`）

无特有字段，仅公共字段。Excel 批量导入路径会给散件写一个**字符串脏值 `status:'loaded'`**（`OutboundPanel.vue:1101-1105` 的 `if (!item.status) item.status = 'loaded'`）；后端散件分支不读 `status`，无功能影响，但读取侧不要假设 `status` 一定是数字。

### 3.4 UI 伴随字段（同样会随 JSON 持久化）

| 字段 | 说明 |
|---|---|
| `isExpanded` | 列表展开状态，恒为 `false` |
| `loadError` / `errorMessage` | 加载失败标记；**提交门禁保证失败条目不会落库**（`OutboundPanel.vue:815` `hasIncompleteItems()`；暂存保存时也过滤 `loadError`/`status==='loading'`，`useAutoSave.ts:126-128`） |

因此读到 `loadError:true` 的条目即可判定为脏数据/历史遗留。

## 4. 示例

```jsonc
// inventory_transfer.scannedMetadata（正常为数组）
[
  {
    "code": "X241210AC0125",          // 箱码
    "type": "box",
    "packlogId": 1823,
    "status": 1,                       // 收箱成功=整箱（见 §5）
    "productName": "弹润紧致精华乳",
    "productId": 47,
    "catNumber": "LLF2001",
    "productCodes": ["A20001K1", "A20001K2", "A20001K3"],  // 箱内码快照
    "brandId": 2,
    "brandName": "罗丽芬",
    "isExpanded": false,
    "loadError": false,
    "errorMessage": "",
    "source": "normal"
  },
  {
    "code": "B30012X5",                // 散件产品码
    "type": "product",
    "productName": "焕采洁面膏",
    "productId": 51,
    "catNumber": "LLF2007",
    "brandId": 2,
    "loadError": false,
    "errorMessage": "",
    "source": "normal",
    "status": "loaded"                 // Excel 导入路径留下的字符串脏值（§3.3）
  }
]
```

## 5. `status` 字段的重载语义（已治理，2026-11-25）

箱条目的 `status` 存在**两套取值口径的巧合重叠**：

- **写入侧（已显式化）**：4 处生产点（`useScan.ts` 扫码成功回写、品牌超范围确认路径、Excel 导入 `validateCodeForImport`、`ReturnInboundPanel.vue`）曾透传 `packlog.status`（收箱状态 0/1/2/3），现已全部改为显式写 `1`（整箱），注释标明「勿透传 packlog.status 原值」。行为无变化——校验本来就只放行 `packlog.status === 1` 的箱（`useScan.ts:178-188`、`:555-557` 及 ReturnInboundPanel 同款）。
- **读取侧（已兜底）**：服务端 `processScannedItems` 原为 `PACKED`/`UNPACKED` 严格双分支，两分支都不匹配的箱条目会被**静默丢箱**（不进 `boxCodes`、`productStats` 少算）。2026-11-25 已反转为「非拆箱即整箱」：`status === UNPACKED(2)` 走拆箱，其余（含缺失/脏值）一律按整箱处理并打 WARN 日志（`transfer.ts` `processScannedItems`），与前端 `flattenTransferGoods` 口径对齐。

`status:2`（拆箱箱条目）的服务端分支和前端导出分支（`transferForAdmin.vue:1106-1112`）都是**防御性保留**，真实数据中不出现（对 lily-dev 真实数据验证：箱条目 status 100% 为 1）。

**注意**：「非拆箱即整箱」兜底的前提是扫码/导入校验继续只放行收箱成功的箱。若未来放宽箱准入（如允许未确认收箱的箱出库），须先引入显式 BoxStatus 写入再放行，否则无效箱会被兜底误判为整箱。

## 6. 读取兼容规则清单

写任何按码展平/统计/展示的逻辑时，建议遵守：

1. **先归一化**：null / JSON 字符串 → 数组，参考 `normalizeScannedMetadata`（`transferForAdmin.vue:1048-1059`）。
2. **类型别名兼容**：`const kind = item.type || item.codeType`（`transferForAdmin.vue:1102`）。当前主流程只写 `type`，`codeType`/`packStatus` 是 OutboundPanel 早期版本的理论别名，真实数据零命中，但读取侧保留兜底成本极低。
3. **数值化比较 status**：`Number(item.status) === 2 || Number(item.packStatus) === 2`，因为存在 `'loaded'` 这类字符串脏值（§3.3）。
4. **catNumber 兜底链**：`item.catNumber → productStats[String(item.productId)].catNumber → '-'`（`transferForAdmin.vue:1081-1087`）。扫码主流程回写不带 catNumber 的历史路径存在（`fetchCodeDetails`），真实数据 catNumber 普遍存在但不可假设。
5. **箱条目必看 `productCodes`**：收货差异判定（`boxProductMap`，`transfer.ts:2505-2513`、`transfer.ts:3806-3813`）、缺箱产品信息（`metaByBox`，`transfer.ts:3444-3448`）均取自此快照；空数组是合法状态（miduo 占位箱）。
6. **数量口径**：箱条目 = `productCodes.length` 件，散件条目 = 1 件；展平合计与 `productStats[*].totalProductCount` 完全一致（真实单实测 74=74、150=150）。**出库数量以 `productStats` 为权威对账口径**（结构详见 `productStats-数据结构说明.md`）。

## 7. 生产者一览

| 场景 | 代码位置 | 说明 |
|---|---|---|
| 出库/调拨扫码 | `admin/src/modules/inventory/composables/useScan.ts:139-163`（先占位）→ `useScan.ts:348-360`（箱成功回写）、`useScan.ts:479-493`（散件成功回写） | 先推 `'loading'` 占位，异步取详情后整体替换 |
| Excel 批量导入 | `useScan.ts:544-652` `validateCodeForImport` + `OutboundPanel.vue:1100-1106` | 先全量校验，全过才加入；散件会带 `status:'loaded'` |
| 快捷退货 | `admin/src/modules/inventory/components/ReturnInboundPanel.vue:1156-1170`（箱）、`:1213-1223`（散件） | 形状与出库一致，另有退货期限校验 |
| 暂存单 | `admin/src/modules/inventory/composables/useAutoSave.ts:126-146`、`:285` | 过滤 `loadError`/`loading` 后原样存入 `scannedMetadata` |

小程序端（staffapp/userapp）不产生该数据。

## 8. 服务端消费者一览

| 消费点 | 代码位置 | 用途 |
|---|---|---|
| `processScannedItems` | `server/src/modules/inventory/service/transfer.ts:1417-1510` | 出库时派生 `boxCodes`/`productCodes`/`unpackedBoxCodes`/`productStats`（同表 `productStats` json 列的生成源） |
| `expandClaimedCodes` | `transfer.ts:2100-2113` | 箱展开为箱内码+散件码，得「声称发货码集合」，用于收货差异比对（`transfer.ts:225`、`:2198`） |
| 收货缺箱判定 | `transfer.ts:2505-2513` | `type:'box' && status !== 2` 的条目构建 `boxCode → productCodes` 映射 |
| 缺箱产品信息 | `transfer.ts:3444-3448` | 异常处理时按箱码回查 productName/productId |
| 全缺箱修复 | `transfer.ts:3806-3813` | 撤销/异常结案时恢复箱的归属 |

## 9. 前端消费者一览

| 消费点 | 代码位置 | 用途 |
|---|---|---|
| 详情面板码值列表 | `admin/src/modules/inventory/components/TransferDetailPanel.vue:1131-1143` | 逐条展示 code/type/productName/catNumber/status/source |
| 流转单导出 | `admin/src/modules/inventory/views/transferForAdmin.vue:1076-1123` `flattenTransferGoods` | 按箱展开/散件一行的口径展平成 Excel 行 |
| 草稿回填 | `OutboundPanel.vue:1149-1150` | 暂存单恢复时整组回填 `scannedItems` |


## 10. 配套字段 productStats

`inventory_transfer.productStats`（JSON、可空，「产品数据统计」，`entity/transfer.ts:96-97`）是由本字段**派生的按产品聚合统计**：`scannedMetadata` 记录「扫了哪些码」，`productStats` 记录「每个产品共多少件」，且它直接驱动库存增减（库存事务的直接输入）。

完整结构、生成规则、生命周期语义与读取兼容清单已独立成文：**`productStats-数据结构说明.md`**（与本文件同在 `docs/dev/`）。
