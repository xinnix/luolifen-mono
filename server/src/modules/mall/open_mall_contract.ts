import { z } from 'zod';

/**
 * 罗丽芬一物一码中台开放通道（/open/mall/*）接口契约 —— 单一真理源。
 *
 * 消费方：
 *   - meiliclub（本仓）：签名客户端与字典同步的运行时校验、测试替身
 *   - luolifen-mono（~/code/luolifen-mono，另一会话）：开放接口实现的服务端校验
 *
 * 本文件只依赖 zod，可整文件拷贝到对方仓。改动契约必须两边同步提交
 * （开发总纲 §7.3「契约先行」）。设计出处：docs/itemcode-mall-plan.md §6.1/§6.2。
 *
 * 协议要点：
 *   - 服务端对服务端，唯一通道（铁律 2）
 *   - HMAC 签名：X-Sign = HMAC_SHA256(secret, appId + "\n" + timestamp + "\n"
 *     + nonce + "\n" + SHA256(rawBody))，hex 小写；无 body（GET）时对空串取 SHA256
 *   - 时间窗 ±5 分钟；nonce 10 分钟内不可重复
 *   - HTTP 状态码表达成败；错误 body 为 { error: { code, message } }
 *   - 凭据一品牌一套并绑定品牌：所有响应范围恒等于凭据品牌
 *   - updateTime 为中台 varchar 时间（'YYYY-MM-DD HH:mm:ss'），字典序即时间序
 */

// ============================================
// 签名协议常量
// ============================================

export const ITEMCODE_SIGN_HEADERS = {
  appId: 'X-App-Id',
  timestamp: 'X-Timestamp',
  nonce: 'X-Nonce',
  sign: 'X-Sign',
  /** 仅链路追踪用，不参与签名 */
  requestId: 'X-Request-Id',
} as const;

/** 时间戳允许偏差（秒），±5 分钟 */
export const SIGN_TIMESTAMP_WINDOW_SECONDS = 300;
/** nonce 防重放窗口（秒），10 分钟 */
export const SIGN_NONCE_TTL_SECONDS = 600;

/** 签名串拼接（域分隔用 \n）：appId + "\n" + timestamp + "\n" + nonce + "\n" + sha256Hex(rawBody) */
export function buildSignaturePayload(
  appId: string,
  timestamp: string,
  nonce: string,
  bodySha256Hex: string,
): string {
  return `${appId}\n${timestamp}\n${nonce}\n${bodySha256Hex}`;
}

// ============================================
// 通用错误码
// ============================================

/** 401 签名/凭据类错误码 */
export const AUTH_ERROR_CODES = ['SIGN_INVALID', 'SIGN_EXPIRED', 'NONCE_REUSED', 'UNKNOWN_APP_ID'] as const;
/** 409 业务冲突码（code.claim） */
export const CLAIM_CONFLICT_CODES = ['CLAIMED_BY_OTHER', 'ALREADY_SOLD', 'EXPIRED', 'QUALITY_ISSUE'] as const;
/** 403 品牌不匹配：凭据品牌 ≠ 码的品牌 */
export const BRAND_MISMATCH_CODE = 'BRAND_MISMATCH';

export const ErrorBodySchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
  }),
});
export type ErrorBody = z.infer<typeof ErrorBodySchema>;

// ============================================
// 字典条目（dict.dealers / dict.experts / dict.products）
//
// 真理源在一物一码；本仓只做缓存。字段名与中台实体对齐，坐标在契约层
// 归一为 lat/lng（中台存储是 [lat, lng] simple-array，由实现方解析）。
// ============================================

/** 中台 updateTime 的固定格式（varchar，字典序可比） */
export const SOURCE_TIME_PATTERN = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/;
export const sourceTimeSchema = z.string().regex(SOURCE_TIME_PATTERN);

export const DealerDictSchema = z.object({
  /** 一物一码 dealer_dealer.id（自增主键，同步键） */
  externalId: z.number().int().positive(),
  dealerCode: z.string().nullable(),
  name: z.string(),
  /** 总部 / 地区 / 门店（外部字典，不枚举化） */
  level: z.string(),
  /** 代理品牌 id 列表 */
  brandIds: z.array(z.number().int()),
  /** 是否门店（true → 商城侧映射为 Store；false → Dealer） */
  isStore: z.boolean(),
  parentExternalId: z.number().int().nullable(),
  phone: z.string().nullable(),
  contact: z.string().nullable(),
  province: z.string().nullable(),
  city: z.string().nullable(),
  district: z.string().nullable(),
  latitude: z.number().nullable(),
  longitude: z.number().nullable(),
  /** 启用状态（中台 status：1 启用 / 0 停用，以实现方枚举为准透传） */
  status: z.string(),
  /** 企微部门 id（wecom_org_dept_map 持久化映射；无映射时不带，向后兼容） */
  wecomDeptId: z.string().optional(),
  updateTime: sourceTimeSchema,
});
export type DealerDict = z.infer<typeof DealerDictSchema>;

export const ExpertDictSchema = z.object({
  /** 一物一码 user_expert.id */
  externalId: z.number().int().positive(),
  /** 美容师编号（中台唯一） */
  salerCode: z.string().nullable(),
  name: z.string(),
  phone: z.string().nullable(),
  /** 所属门店（中台 dealerId，指向 isStore=true 的经销商行） */
  dealerExternalId: z.number().int().nullable(),
  storeName: z.string().nullable(),
  /** 人员主档ID（= user_expert.personId；为空/未回填时不带，向后兼容） */
  personExtId: z.number().int().positive().optional(),
  /** 企微成员 userid（base_person_identity wecom_userid，缺失按人员主档/staff_staff 关联兜底；确定不了不带） */
  wecomUserid: z.string().optional(),
  status: z.string(),
  updateTime: sourceTimeSchema,
});
export type ExpertDict = z.infer<typeof ExpertDictSchema>;

export const ProductDictSchema = z.object({
  /** 一物一码 product_product.id */
  externalId: z.number().int().positive(),
  /** 货号（券规则按货号配的关键字，可空） */
  catNumber: z.string().nullable(),
  /** 正品码与产线关联号 */
  productno: z.string().nullable(),
  name: z.string(),
  brandId: z.number().int(),
  brandName: z.string().nullable(),
  status: z.string(),
  /** 售价（元；product_product.price，2026-12-01 契约补字段——商城积分按售价×倍率计算） */
  price: z.number(),
  buyPoint: z.number().int(),
  salePoint: z.number().int(),
  isEcommerce: z.boolean(),
  mainImage: z.string().nullable(),
  updateTime: sourceTimeSchema,
});
export type ProductDict = z.infer<typeof ProductDictSchema>;

// ============================================
// 字典分页（增量游标协议）
//
// 排序恒为 (updateTime asc, id asc)；过滤条件：
//   updateTime > updatedSince OR (updateTime = updatedSince AND id > cursorId)
// 客户端以最后一行的 (updateTime, id) 作为下一页游标，hasMore=false 结束。
// 不带 updatedSince 即全量遍历（每晚校对用），排序不变。
// ============================================

export const DictQuerySchema = z.object({
  /** 增量起点（含平手-break 语义见上），全量遍历时省略 */
  updatedSince: sourceTimeSchema.optional(),
  cursorId: z.number().int().optional(),
  pageSize: z.number().int().min(1).max(500).optional(),
});
export type DictQuery = z.infer<typeof DictQuerySchema>;

export function makeDictPageSchema<T extends z.ZodTypeAny>(item: T) {
  return z.object({
    items: z.array(item),
    hasMore: z.boolean(),
  });
}

export const DealersPageSchema = makeDictPageSchema(DealerDictSchema);
export const ExpertsPageSchema = makeDictPageSchema(ExpertDictSchema);
export const ProductsPageSchema = makeDictPageSchema(ProductDictSchema);
export type DealersPage = z.infer<typeof DealersPageSchema>;
export type ExpertsPage = z.infer<typeof ExpertsPageSchema>;
export type ProductsPage = z.infer<typeof ProductsPageSchema>;

/** 字典端点路径（相对 /open/mall 前缀） */
export const DICT_ENDPOINTS = {
  dealers: '/open/mall/dict/dealers',
  experts: '/open/mall/dict/experts',
  products: '/open/mall/dict/products',
} as const;
export type DictType = keyof typeof DICT_ENDPOINTS;
export const DICT_TYPES: DictType[] = ['dealers', 'experts', 'products'];

// ============================================
// 码相关（code.inspect / code.verify / code.claim / code.claim.get）
//
// inspect 只解密查品牌，不写验真流水（枢纽品牌路由用）；
// verify 写验真流水并触发窜货预警；claim 核销（先核销后发分，铁律 3）。
// ============================================

export const InspectRequestSchema = z.object({ code: z.string().min(1) });
export type InspectRequest = z.infer<typeof InspectRequestSchema>;

export const InspectResultSchema = z.object({
  brandId: z.number().int(),
  brandName: z.string(),
});
export type InspectResult = z.infer<typeof InspectResultSchema>;

export const VerifyRequestSchema = z.object({
  code: z.string().min(1),
  /** 验真坐标（可空，窜货预警用） */
  latitude: z.number().nullable().optional(),
  longitude: z.number().nullable().optional(),
});
export type VerifyRequest = z.infer<typeof VerifyRequestSchema>;

/** 验真结果（核心字段钉死；实现方可附加字段，客户端忽略未知字段） */
export const VerifyResultSchema = z.object({
  code: z.string(),
  productId: z.number().int().nullable(),
  productName: z.string().nullable(),
  brandId: z.number().int(),
  brandName: z.string().nullable(),
  verifyTime: sourceTimeSchema,
  /** 是否可领取与不可领取原因（冲突码，可空） */
  canClaim: z.boolean(),
  claimBlockReason: z.string().nullable(),
  buyPoint: z.number().int(),
  salePoint: z.number().int(),
  activeBuyPoint: z.number().int(),
  activeSalePoint: z.number().int(),
  isInActive: z.boolean(),
  isSold: z.boolean(),
  isQualityIssue: z.boolean(),
  isEcommerce: z.boolean(),
  currentDealerId: z.number().int().nullable(),
  currentDealerName: z.string().nullable(),
  batchNo: z.string().nullable(),
  /** 批次检测报告（验真页展示） */
  inspectionReports: z.array(z.string()),
});
export type VerifyResult = z.infer<typeof VerifyResultSchema>;

/** 核销请求。claimRequestId 是幂等键：同码重复请求返回同一 claimId */
export const ClaimRequestSchema = z.object({
  code: z.string().min(1),
  /** 商城生成的幂等键（uuid），重试时复用 */
  claimRequestId: z.string().min(8),
  /** 商城用户的不透明 id */
  memberRef: z.string().min(1),
  phone: z.string().min(1),
  /** 顾客绑定美容师在中台的外部 id（可空） */
  boundExpertExternalId: z.number().int().nullable().optional(),
});
export type ClaimRequest = z.infer<typeof ClaimRequestSchema>;

/** 美容师销售积分应发明细（随核销结果带回，商城按凭证入账） */
export const ExpertBonusSchema = z.object({
  expertExternalId: z.number().int(),
  phone: z.string(),
  amount: z.number().int(),
  voucherId: z.string(),
});
export type ExpertBonus = z.infer<typeof ExpertBonusSchema>;

export const ClaimResultSchema = z.object({
  claimId: z.string(),
  brandId: z.number().int(),
  /** 本次入账积分（商城仅存档对账，入账以商城按售价×倍率的计算为准） */
  points: z.number().int(),
  /** 码关联产品 id（2026-12-01 契约补字段，商城据此算积分） */
  productId: z.number().int().nullable(),
  soldAt: sourceTimeSchema.nullable(),
  expertBonus: ExpertBonusSchema.nullable(),
  /** 码当前所在经销商/门店（mono dealer_dealer.id；商城作扫码绑店解析，不入账口径） */
  currentDealerId: z.number().int().nullable(),
  /** 货是否已进店（false=在经销商/转运中，商城不绑店） */
  isInStore: z.boolean(),
});
export type ClaimResult = z.infer<typeof ClaimResultSchema>;

export const ClaimQuerySchema = z
  .object({
    claimRequestId: z.string().optional(),
    claimId: z.string().optional(),
  })
  .refine((v) => Boolean(v.claimRequestId || v.claimId), 'claimRequestId 与 claimId 至少一个');

export const ClaimStatusSchema = z.object({
  claimId: z.string(),
  /** 已核销 / 已撤销（退货回收） */
  status: z.enum(['CLAIMED', 'REVOKED']),
  points: z.number().int(),
  /** 码关联产品 id（2026-12-01 契约补字段，补发路径按它算商城侧积分） */
  productId: z.number().int().nullable(),
  claimRequestId: z.string().nullable(),
  memberRef: z.string().nullable(),
  phone: z.string().nullable(),
  claimedAt: sourceTimeSchema.nullable(),
  revokedAt: sourceTimeSchema.nullable(),
  revokeReason: z.string().nullable(),
});
export type ClaimStatus = z.infer<typeof ClaimStatusSchema>;

/** 码端点路径 */
export const CODE_ENDPOINTS = {
  inspect: '/open/mall/code/inspect',
  verify: '/open/mall/code/verify',
  claim: '/open/mall/code/claim',
  claimGet: '/open/mall/code/claim.get',
} as const;

// ============================================
// 示例数据（测试替身 / 契约测试 / 对方仓实现参考）
// 由 admin-nav.spec 同款思路守护：open-mall-contract.spec 校验示例恒过 schema。
// ============================================

export const EXAMPLE_DEALERS_PAGE: DealersPage = {
  items: [
    {
      externalId: 12,
      dealerCode: 'D0012',
      name: '罗丽芬华东总部',
      level: '总部',
      brandIds: [1],
      isStore: false,
      parentExternalId: null,
      phone: '0571-88888888',
      contact: '陈经理',
      province: '浙江省',
      city: '杭州市',
      district: '滨江区',
      latitude: 30.2084,
      longitude: 120.21079,
      status: '1',
      updateTime: '2026-11-28 10:00:00',
    },
    {
      externalId: 88,
      dealerCode: 'S0088',
      name: '罗丽芬滨江银泰店',
      level: '门店',
      brandIds: [1],
      isStore: true,
      parentExternalId: 12,
      phone: '0571-66666666',
      contact: null,
      province: '浙江省',
      city: '杭州市',
      district: '滨江区',
      latitude: 30.195,
      longitude: 120.211,
      status: '1',
      updateTime: '2026-11-28 10:00:00',
    },
  ],
  hasMore: false,
};

export const EXAMPLE_EXPERTS_PAGE: ExpertsPage = {
  items: [
    {
      externalId: 301,
      salerCode: 'MD0301',
      name: '王小丽',
      phone: '13800000001',
      dealerExternalId: 88,
      storeName: '罗丽芬滨江银泰店',
      status: '1',
      updateTime: '2026-11-28 10:05:00',
    },
  ],
  hasMore: false,
};

export const EXAMPLE_PRODUCTS_PAGE: ProductsPage = {
  items: [
    {
      externalId: 501,
      catNumber: 'LLF-2026-001',
      productno: 'P2026001',
      name: '罗丽芬焕颜精华液 30ml',
      brandId: 1,
      brandName: '罗丽芬',
      status: '1',
      price: 299,
      buyPoint: 100,
      salePoint: 20,
      isEcommerce: true,
      mainImage: 'https://cdn.example.com/p501.jpg',
      updateTime: '2026-11-28 10:10:00',
    },
  ],
  hasMore: false,
};

export const EXAMPLE_INSPECT_RESULT: InspectResult = { brandId: 1, brandName: '罗丽芬' };

export const EXAMPLE_VERIFY_RESULT: VerifyResult = {
  code: 'LLF2026000100123456',
  productId: 501,
  productName: '罗丽芬焕颜精华液 30ml',
  brandId: 1,
  brandName: '罗丽芬',
  verifyTime: '2026-11-28 12:00:00',
  canClaim: true,
  claimBlockReason: null,
  buyPoint: 100,
  salePoint: 20,
  activeBuyPoint: 100,
  activeSalePoint: 20,
  isInActive: false,
  isSold: false,
  isQualityIssue: false,
  isEcommerce: true,
  currentDealerId: 88,
  currentDealerName: '罗丽芬滨江银泰店',
  batchNo: 'B20261101',
  inspectionReports: ['https://report.example.com/b20261101.pdf'],
};

export const EXAMPLE_CLAIM_REQUEST: ClaimRequest = {
  code: 'LLF2026000100123456',
  claimRequestId: '9f1c2a34-5b6d-4e7f-8a90-1b2c3d4e5f60',
  memberRef: 'usr_01HXQ8P3ZK',
  phone: '13800000000',
  boundExpertExternalId: 301,
};

export const EXAMPLE_CLAIM_RESULT: ClaimResult = {
  claimId: 'claim_0001a',
  brandId: 1,
  points: 100,
  productId: 501,
  soldAt: '2026-11-28 12:00:05',
  expertBonus: {
    expertExternalId: 301,
    phone: '13800000001',
    amount: 20,
    voucherId: 'v_9901',
  },
  currentDealerId: 88,
  isInStore: true,
};

export const EXAMPLE_CLAIM_CONFLICT: ErrorBody = {
  error: { code: 'CLAIMED_BY_OTHER', message: '该码已被其他会员领取' },
};

export const EXAMPLE_CLAIM_STATUS: ClaimStatus = {
  claimId: 'claim_0001a',
  status: 'CLAIMED',
  points: 100,
  productId: 501,
  claimRequestId: '9f1c2a34-5b6d-4e7f-8a90-1b2c3d4e5f60',
  memberRef: 'usr_01HXQ8P3ZK',
  phone: '13800000000',
  claimedAt: '2026-11-28 12:00:05',
  revokedAt: null,
  revokeReason: null,
};

// ============================================
// 员工端 M1 追加契约(2026-12-01,拆分方案 §3/§5)
//   - 只读查询端点 /open/mall/query/*(操作人 staffUserId 必填,范围由服务端解析)
//   - 员工票 /app/staff/ticket(员工 token,非签名通道;验签方为美丽俱乐部)
//   - 一物一码 → 商城的事件类型(发件箱投递到 /api/open/itemcode/events)
// ============================================

/** 403 范围类错误码:操作人范围外查询或凭据作用域未授权 */
export const QUERY_ERROR_CODES = ['SCOPE_DENIED', 'SCOPE_NOT_FOUND'] as const;

/** 只读查询端点路径（完整路径，与 DICT/CODE 端点同惯例；调用方 baseUrl + path 直接拼） */
export const QUERY_ENDPOINTS = {
  inventory: '/open/mall/query/inventory',
  transfers: '/open/mall/query/transfers',
  performance: '/open/mall/query/performance',
  overview: '/open/mall/query/overview',
  products: '/open/mall/query/products',
  /** M3-C 顾客活动（按手机号查扫码/售出/业绩摘要；与商城侧 shared open-mall-contract 同步维护） */
  customer_activity: '/open/mall/query/customer_activity',
  /**
   * H2a 门店健康度·mono 域指标聚合（2026-12-10；服务端对服务端批量查询，
   * 无员工操作人——鉴权恒等于签名凭据 scope+品牌，入参 dealerExternalIds
   * 仅作查询过滤。schema 见 StoreMetricsQuery/ResponseSchema，与 meiliclub
   * shared 同步维护）
   */
  store_metrics: '/open/mall/query/store_metrics',
  /** 美导巡店与下辖门店总览（2026-12-20；与 meiliclub shared 同步维护） */
  guide_overview: '/open/mall/query/guide_overview',
  /** 美导服务门店只读查询（item 124，2026-12-23；与 meiliclub shared 同步维护） */
  guide_stores: '/open/mall/query/guide_stores',
  /**
   * 人员主档映射增量查询（item 232，2026-12-31；服务端对服务端只读，
   * 取代人工导出文件，与 meiliclub shared 同步维护；schema 见 PersonMap*）
   */
  person_map: '/open/mall/query/person_map',
} as const;
export type QueryType = keyof typeof QUERY_ENDPOINTS;

/**
 * overview 响应（单对象，2026-12-09 角色化今天页 P1 扩展，见 mono
 * openspec add-role-aware-staff-today design §3）：
 *   - 恒返回：stockTotal / warningCount / transfersInFlight / soldTotal / soldToday
 *   - myPerformanceMonth：仅操作人 scope=SELF_GUID（美导本人）返回
 *     user_guide_performance_record 当月(UTC+8)条数；其余形态为 null（不适用）
 *   - mySalePoints：仅操作人 scope=SELF_EXPERT（美容师本人）返回其
 *     user_account(accountType=1, brandId∈生效品牌) 的 salePoints 合计；
 *     其余形态为 null（不适用）
 * null 表示「当前操作人不适用」，客户端不渲染该格；两字段只读，
 * 范围与品牌口径沿用既有 fail-closed 规则。改这两字段须与 meiliclub 同步提交。
 */

/** 只读查询端点对应的作用域值(open_app_credential.scopes) */
export const QUERY_SCOPES: Record<QueryType, string> = {
  inventory: 'query:inventory',
  transfers: 'query:transfers',
  performance: 'query:performance',
  overview: 'query:overview',
  products: 'query:products',
  customer_activity: 'query:customer_activity',
  store_metrics: 'query:store_metrics',
  guide_overview: 'query:guide_overview',
  guide_stores: 'query:guide_stores',
  person_map: 'query:person_map',
};

/** 员工票作用域与签名域分离前缀(验签密钥 = appSecret + '|' + STAFF_TICKET_KEY_SUFFIX) */
export const STAFF_TICKET_SCOPE = 'staff:ticket';
export const STAFF_TICKET_KEY_SUFFIX = 'staff-ticket:v1';
export const STAFF_TICKET_TTL_SECONDS = 120;

// ============================================
// 员工票换会话 401 错误码(2026-12-11 生产加固)
// 401 body = { message, errorCode };errorCode 供员工端区分重试/降级与运维诊断
// ============================================

/** 员工票换会话 401 错误码 */
export const STAFF_TICKET_ERROR_CODES = [
  /** 商城侧未配置 ITEMCODE 凭据设置 */
  'EXCHANGE_NOT_CONFIGURED',
  /** 票已过期(含跨机时钟偏移超窗) */
  'TICKET_EXPIRED',
  /** 签名/载荷不合法或 aud 不符 */
  'TICKET_INVALID',
  /** jti 已使用(单次票重复兑换) */
  'TICKET_REUSED',
  /** 员工已停用(中台侧标停) */
  'ACCOUNT_DISABLED',
] as const;
export type StaffTicketErrorCode = (typeof STAFF_TICKET_ERROR_CODES)[number];

/** 一物一码 → 商城事件类型(M1 货事件 8 条 + M3-R 顾客类事件 5 条) */
export const OUTBOX_EVENT_TYPES = {
  TRANSFER_DISPATCHED: 'transfer.dispatched',
  TRANSFER_CONFIRMED: 'transfer.confirmed',
  TRANSFER_NEAR_AUTO_CONFIRM: 'transfer.near_auto_confirm',
  TRANSFER_REVOKED: 'transfer.revoked',
  TRANSFER_EXCEPTION_REPORTED: 'transfer.exception_reported',
  TRANSFER_EXCEPTION_RESOLVED: 'transfer.exception_resolved',
  RETURN_REGISTERED: 'return.registered',
  STOCK_WARNING_CREATED: 'stock.warning_created',
  // ─── M3-R 顾客类事件(2026-12-08;契约键表见 OUTBOX_PAYLOAD_CONTRACT)───
  CUSTOMER_POINTS_CLAIMED: 'customer.points_claimed',
  CUSTOMER_POINTS_CLAIMED_FIRST: 'customer.points_claimed_first',
  PERFORMANCE_REGISTERED: 'performance.registered',
  PERFORMANCE_WINDOW_EXPIRING: 'performance.window_expiring',
  STAFF_DEACTIVATED: 'staff.deactivated',
  // ─── D5-A 员工积分事件(2026-12-09;契约键表见 OUTBOX_PAYLOAD_CONTRACT)───
  STAFF_POINTS_CHANGED: 'staff.points_changed',
  // ─── item 232 P1 组织/人员投影事件(2026-12-31;契约键表见 OUTBOX_PAYLOAD_CONTRACT)───
  ORG_PROJECTION: 'org.projection',
} as const;
export type OutboxEventType =
  (typeof OUTBOX_EVENT_TYPES)[keyof typeof OUTBOX_EVENT_TYPES];

// ─────────────────────────────────────────────────────────────────────────────
// M3-P0 事件载荷契约（与美丽商城 infra/shared staff-tasks.ts ItemcodeEventPayloadSchema
// 声明键逐一对齐；两仓各持一份拷贝，改动必须两边同步提交——开发总纲 §7.3 契约先行）
//
// 商城侧 id 类键收 z.union([string, number]) 宽松解析 + 收件箱归一化成 string，
// 但 mono 侧仍统一 String() 化（契约主形态），warningKind 映射见 WARNING_KIND_MAP。
// ─────────────────────────────────────────────────────────────────────────────

/** mono warningType → 商城 warningKind 值域映射。
 * SLOW_MOVING（滞销预警）商城无对应值且当前无生产者，不映射——
 * 原样透传会被商城 warningKind enum 拒收进死信并在 processError 留值（响亮暴露新类型）。 */
export const WARNING_KIND_MAP: Record<string, 'LOW' | 'HIGH' | 'MIXED_SELL'> = {
  STOCK_LOW: 'LOW',
  STOCK_HIGH: 'HIGH',
  CROSS_AREA: 'MIXED_SELL',
};

/** staff.deactivated 身份键全集：payload 至少携带其中一项（staffExtId 可选，
 * 无 staff_staff 行的 person/admin 级事件省略 staffExtId，走 personExtId/expertExtIds/wecomUserids） */
export const STAFF_DEACTIVATED_IDENTITY_KEYS = [
  'staffExtId',
  'personExtId',
  'expertExtIds',
  'wecomUserids',
] as const;

/** 各事件载荷的声明键全集（= 商城 ItemcodeEventPayloadSchema 声明键的子集；键名以商城字典为准）。
 * 发件箱运行时据此告警键漂移，jest 守护测试据此断言。 */
export const OUTBOX_PAYLOAD_CONTRACT: Record<OutboxEventType, readonly string[]> = {
  [OUTBOX_EVENT_TYPES.TRANSFER_DISPATCHED]: [
    'brandId', 'transferId', 'transferNo', 'fromDealerId', 'fromDealerName',
    'toDealerId', 'toDealerName', 'dealerExternalId', 'dealerPath',
    'productCount', 'boxCount', 'senderName',
  ],
  [OUTBOX_EVENT_TYPES.TRANSFER_CONFIRMED]: [
    'brandId', 'transferId', 'transferNo', 'toDealerId', 'toDealerName',
    'dealerExternalId', 'dealerPath', 'receiptMode', 'receiverName',
  ],
  [OUTBOX_EVENT_TYPES.TRANSFER_NEAR_AUTO_CONFIRM]: [
    'brandId', 'transferId', 'transferNo', 'toDealerId', 'toDealerName',
    'dealerExternalId', 'dealerPath', 'expectedConfirmDays', 'startTime',
  ],
  [OUTBOX_EVENT_TYPES.TRANSFER_REVOKED]: [
    'brandId', 'transferId', 'transferNo', 'fromDealerId', 'toDealerId',
    'dealerExternalId', 'dealerPath', 'revokeName',
  ],
  [OUTBOX_EVENT_TYPES.TRANSFER_EXCEPTION_REPORTED]: [
    'brandId', 'transferId', 'transferNo', 'toDealerId', 'toDealerName',
    'dealerExternalId', 'dealerPath', 'reporterName', 'description',
    'underScannedCount', 'extraCodesCount',
  ],
  [OUTBOX_EVENT_TYPES.TRANSFER_EXCEPTION_RESOLVED]: [
    'brandId', 'transferId', 'transferNo', 'toDealerId', 'toDealerName',
    'dealerExternalId', 'dealerPath', 'resolverName', 'resolvedAll', 'resolvedCount',
  ],
  [OUTBOX_EVENT_TYPES.RETURN_REGISTERED]: [
    'brandId', 'returnId', 'returnNo', 'codeValue', 'productId', 'productName',
    'soldDealerId', 'soldDealerName', 'dealerExternalId', 'dealerPath',
    'qualityIssue', 'operatorName',
  ],
  [OUTBOX_EVENT_TYPES.STOCK_WARNING_CREATED]: [
    'brandId', 'warningId', 'dealerExternalId', 'dealerPath', 'dealerName',
    'warningType', 'warningKind', 'productName', 'detail', 'level',
  ],
  // ─── M3-R 顾客类事件(契约键表为两仓 SSOT,一字不差;商城 ItemcodeEventPayloadSchema
  //      同键声明。顾客事件不带 userId——商城按 phone 唯一解析 User,任务 payload 剥明文手机号)───
  [OUTBOX_EVENT_TYPES.CUSTOMER_POINTS_CLAIMED]: [
    'brandId', 'phone', 'isFirst', 'productId', 'productName',
    'dealerExternalId', 'dealerPath',
  ],
  [OUTBOX_EVENT_TYPES.CUSTOMER_POINTS_CLAIMED_FIRST]: [
    'brandId', 'phone', 'isFirst', 'productId', 'productName',
    'dealerExternalId', 'dealerPath',
  ],
  [OUTBOX_EVENT_TYPES.PERFORMANCE_REGISTERED]: [
    'brandId', 'guidePhone', 'guideExtId', 'productId', 'productName',
    'amountFen', 'periodLabel', 'dealerExternalId', 'dealerPath',
  ],
  [OUTBOX_EVENT_TYPES.PERFORMANCE_WINDOW_EXPIRING]: [
    'brandId', 'guidePhone', 'guideExtId', 'productId', 'productName',
    'amountFen', 'periodLabel', 'dealerExternalId', 'dealerPath', 'expiryDate',
    // M4-C：码值随事件进商城任务 payload，staffapp 任务详情跳业绩登记页预填
    'codeValue',
  ],
  // 离职/停用事件（2026-12-31 P1 补身份键；2027-01 补无 staff_staff 行场景）：
  // 旧三键 brandId/phone 保留；身份键 staffExtId/personExtId/expertExtIds/wecomUserids
  // 四者至少携带一项（见 STAFF_DEACTIVATED_IDENTITY_KEYS）：
  // - staffExtId：员工端 staff_staff.id（有 staff_staff 行时逐行携带；无行时
  //   person/admin 级事件省略该键，不伪造员工 id）
  // - personExtId：人员主档 base_person.id（明确对应人员时携带，否则省略/不传）
  // - expertExtIds：该人员名下未删除的一物一码美容师 user_expert.id，去重升序（无则 []）
  // - wecomUserids：staff_staff.qywxUserId 与对应 base_sys_user.qywxUserId 的非空去重值（无则 []）
  [OUTBOX_EVENT_TYPES.STAFF_DEACTIVATED]: [
    'brandId', 'staffExtId', 'phone',
    'personExtId', 'expertExtIds', 'wecomUserids',
  ],
  // ─── D5-A 员工积分(契约键表为两仓 SSOT,一字不差;商城 ItemcodeEventPayloadSchema
  //      同键声明。销售积分判定→美丽俱乐部入账/扣回,幂等键=credentialId 凭证 id。
  //      sourceType 值域: CLAIM 直领到账(awardUserPointsInTx 单点覆盖三支路+派发,
  //      凭证=流水行 id) | ACTIVATE 挂起激活(凭证=挂起记录 id) | RETURN 退货扣回
  //      (凭证=负流水行 id) | VERIFY 券核销(生产者待券侧积分方案,当前无)───
  [OUTBOX_EVENT_TYPES.STAFF_POINTS_CHANGED]: [
    'brandId', 'identityType', 'identityExtId', 'credentialId', 'amount',
    'sourceType', 'sourceId', 'dealerExternalId', 'dealerPath',
  ],
  // ─── item 232 P1 组织/人员投影（mono 是组织/人员唯一真理源；集团级跨品牌数据，
  //      载荷不带 brandId。与 meiliclub shared 同步维护，字段名不可改：
  //      revision 单调版本（'YYYY-MM-DD HH:mm:ss#seq'），meiliclub 丢弃 <= 已应用版本；
  //      full=true 全量快照 / false 自上次水位以来的增量成员；
  //      单批成员 >200 时分片为多个事件（同 revision，eventId=org-proj:<revision>:<chunk>）。───
  [OUTBOX_EVENT_TYPES.ORG_PROJECTION]: [
    'revision', 'generatedAt', 'full', 'members',
  ],
};

/** 员工票载荷(拆分方案 §3.2;商城侧验签后换会话) */
export const StaffTicketPayloadSchema = z.object({
  v: z.literal(1),
  iss: z.string(),
  aud: z.string(),
  jti: z.string(),
  iat: z.number().int(),
  exp: z.number().int(),
  brand: z.object({ id: z.number().int(), name: z.string() }),
  staff: z.object({
    extId: z.number().int(),
    adminExtId: z.number().int().nullable(),
    name: z.string(),
    phone: z.string().nullable(),
    /** 企业微信成员 userid（员工端企微登录绑定后带出；两仓一字不差） */
    qywxUserId: z.string().min(1).optional(),
    /** 人员主档ID（= staff_staff.personId；为空/未回填时不带，向后兼容） */
    personExtId: z.number().int().positive().optional(),
  }),
  org: z.object({
    dealerId: z.number().int(),
    name: z.string(),
    isStore: z.boolean(),
    path: z.array(z.number().int()),
  }),
  roles: z.array(z.string()),
  identities: z.array(
    z.object({ type: z.enum(['guide', 'expert']), extId: z.number().int() })
  ),
  scope: z.enum(['HQ', 'DEALER', 'STORE', 'SELF']),
});
export type StaffTicketPayload = z.infer<typeof StaffTicketPayloadSchema>;

// ─────────────────────────────────────────────────────────────────────────────
// 统一员工企微通知推送（2026-12-28，企微 1+N 分层架构）：
// 各品牌商城经开放通道签名调用 mono POST /open/mall/notify/staff-wecom，
// 由中台集团员工自建应用统一发送 template_card / text 消息（支持按品牌标识
// source.desc 区分来源品牌，点击跳转唯一员工端 staffapp）。
// 鉴权：开放通道 HMAC 签名 + 凭据 scope 须含 write:staff_notify；
// 若传 brandId 且凭据 brandIds 不含 '*' 则校验 brandAllowed。
// 字段名与 meiliclub shared 逐字同步维护，改动须两边同步提交。
// ─────────────────────────────────────────────────────────────────────────────

export const NOTIFY_STAFF_WECOM_ENDPOINT = '/open/mall/notify/staff-wecom';
export const NOTIFY_STAFF_WECOM_SCOPE = 'write:staff_notify';

export const NotifyStaffWecomRequestSchema = z.object({
  wecomUserId: z.string().trim().min(1).max(128),
  msgType: z.enum(['template_card', 'text']).default('template_card'),
  title: z.string().trim().min(1).max(128),
  body: z.string().trim().min(1).max(1024),
  appid: z.string().trim().min(1).max(64).optional(),
  page: z.string().trim().max(256).optional(),
  brandId: z.number().int().positive().optional(),
  brandName: z.string().trim().max(32).optional(),
  avatarUrl: z.string().trim().url().max(1024).optional(),
  dedupeKey: z.string().trim().max(128).optional(),
});
export type NotifyStaffWecomRequest = z.infer<
  typeof NotifyStaffWecomRequestSchema
>;

export const NotifyStaffWecomResponseSchema = z.object({
  status: z.enum(['SENT', 'SKIPPED', 'FAILED']),
  error: z.string().max(500).optional(),
});
export type NotifyStaffWecomResponse = z.infer<
  typeof NotifyStaffWecomResponseSchema
>;

export const EXAMPLE_NOTIFY_STAFF_WECOM_REQUEST: NotifyStaffWecomRequest = {
  wecomUserId: 'zhangsan',
  msgType: 'template_card',
  title: '您有新的待跟进任务',
  body: '滨江银泰店顾客王女士刚刚领取了首单积分，请及时跟进回访。',
  page: 'pages/task/detail?id=1001',
  brandId: 1,
  brandName: '美丽俱乐部',
  avatarUrl: 'https://cdn.example.com/avatar/1.png',
  dedupeKey: 'task-notify-1001',
};

export const EXAMPLE_NOTIFY_STAFF_WECOM_RESPONSE: NotifyStaffWecomResponse = {
  status: 'SENT',
};

// ─────────────────────────────────────────────────────────────────────────────
// 员工企微身份绑定写回（2026-12-27）：
// 企微 OAuth2 授权与本地匹配统一在 meiliclub 完成；匹配后由 meiliclub 经开放
// 通道签名调用 mono POST /open/mall/staff/bind_wecom_identity，把 wecom userid +
// 手机号（及可选的专家/美导线索）落到 mono 人员主档并绑定员工账号。
// 鉴权：开放通道签名 + 凭据 scope 必须含 write:person_bind。
// 幂等：同一 wecomUserId 重复调用返回同一 person/staff；唯一性校验不覆盖他人。
// 字段名与 meiliclub shared 同步维护，改动两边同步提交。
// ─────────────────────────────────────────────────────────────────────────────

/** 员工企微身份绑定写回作用域（open_app_credential.scopes） */
export const STAFF_BIND_WECOM_SCOPE = 'write:person_bind';

/** 员工企微身份绑定写回端点路径（完整路径，与 QUERY_ENDPOINTS 同惯例） */
export const STAFF_ENDPOINTS = {
  bind_wecom_identity: '/open/mall/staff/bind_wecom_identity',
} as const;
export type StaffEndpointType = keyof typeof STAFF_ENDPOINTS;

/** 绑定失败原因枚举（与 meiliclub 侧文案映射对齐） */
export const WECOM_BIND_REASONS = [
  'INVALID_INPUT',
  'NO_PERSON_MATCH',
  'MULTIPLE_PERSON',
  'SHARED_PHONE',
  'WECOM_BOUND_OTHER',
  'STAFF_DISABLED',
  'CONFLICT',
] as const;
export type WecomBindReason = (typeof WECOM_BIND_REASONS)[number];

/** 绑定匹配方式：wecom=企微身份已绑定幂等命中 / expert=专家线索 / guide=美导线索 / phone=手机号唯一命中 */
export const WECOM_BIND_MATCHED_BY = ['wecom', 'expert', 'guide', 'phone'] as const;
export type WecomBindMatchedBy = (typeof WECOM_BIND_MATCHED_BY)[number];

/** bind_wecom_identity 入参 */
export const StaffBindWecomIdentityRequestSchema = z.object({
  /** 企业微信成员 userid（非空） */
  wecomUserId: z.string().trim().min(1).max(128),
  /** 企微通讯录手机号（规范化 11 位，严格校验） */
  mobile: z.string().regex(/^1[3-9]\d{9}$/, 'mobile 须为规范化 11 位手机号'),
  /** 商城匹配到的专家档案 id（user_expert.id，可选） */
  matchedExpertId: z.number().int().positive().optional(),
  /** 商城匹配到的美导档案 id（user_guide.id，可选） */
  matchedGuideId: z.number().int().positive().optional(),
});
export type StaffBindWecomIdentityRequest = z.infer<
  typeof StaffBindWecomIdentityRequestSchema
>;

/** bind_wecom_identity 出参（成功带 personId/staffId/matchedBy；失败带 reason） */
export const StaffBindWecomIdentityResponseSchema = z.object({
  ok: z.boolean(),
  /** 绑定到的人员主档 id（base_person.id，成功时返回） */
  personId: z.number().int().positive().optional(),
  /** 绑定到的员工行 id（staff_staff.id，成功时返回） */
  staffId: z.number().int().positive().optional(),
  /** 匹配方式（成功时返回） */
  matchedBy: z.enum(WECOM_BIND_MATCHED_BY).optional(),
  /** 失败原因（失败时返回） */
  reason: z.enum(WECOM_BIND_REASONS).optional(),
});
export type StaffBindWecomIdentityResponse = z.infer<
  typeof StaffBindWecomIdentityResponseSchema
>;

export const EXAMPLE_BIND_WECOM_IDENTITY_REQUEST: StaffBindWecomIdentityRequest = {
  wecomUserId: 'zhangsan',
  mobile: '13800138000',
  matchedExpertId: 301,
};

export const EXAMPLE_BIND_WECOM_IDENTITY_RESPONSE: StaffBindWecomIdentityResponse = {
  ok: true,
  personId: 88,
  staffId: 9,
  matchedBy: 'expert',
};

/** 员工范围类只读查询入参(GET query 归一后走此 schema;范围类参数一律忽略,服务端解析) */
export const StaffQuerySchema = z.object({
  /** 操作人小程序用户ID(staff_staff.id,必填) */
  staffUserId: z.coerce.number().int().positive(),
  /** 可选:指定范围内经销商(仅 HQ/DEALER 可看下级,越权报 SCOPE_DENIED) */
  dealerId: z.coerce.number().int().positive().optional(),
  page: z.coerce.number().int().min(1).default(1),
  /** 分页上限 200 */
  size: z.coerce.number().int().min(1).max(200).default(20),
  /** 时间窗(含头含尾,ISO 字符串;performance 用) */
  timeFrom: z.string().optional(),
  timeTo: z.string().optional(),
  /** 关键字(产品名/货号/单号模糊) */
  keyword: z.string().max(64).optional(),
});
export type StaffQuery = z.infer<typeof StaffQuerySchema>;

/**
 * M3-C 顾客活动查询入参（GET /open/mall/query/customer_activity）：
 * 操作人 staffUserId + 顾客手机号（真实号码，签名通道传输，不进 LLM 上下文——
 * 商城侧由服务端按 customerId 解析后调用）。与商城侧 shared 同名 schema 一字不差。
 */
export const CustomerActivityQuerySchema = StaffQuerySchema.extend({
  /** 顾客手机号（必填；商城服务端解析注入，模型侧永不可见） */
  phone: z.string().min(7).max(20),
});
export type CustomerActivityQuery = z.infer<typeof CustomerActivityQuerySchema>;

/** 顾客活动行（扫码/售出/业绩三源并轨，时间倒序分页；与商城侧 shared 一字不差） */
export const CustomerActivityRowSchema = z.object({
  /** scan=扫码领分（会员端）/ sold=售出核销 / performance=美导业绩登记 */
  kind: z.enum(['scan', 'sold', 'performance']),
  /** 码值明文（签名通道可带；商城出口打码为尾 4 位） */
  codeValue: z.string().nullable(),
  productName: z.string().nullable(),
  dealerName: z.string().nullable(),
  /** 扫码入账积分（scan 行有值，其余 null） */
  points: z.number().int().nullable(),
  /** 事件时间（scan=领取时刻 / sold=售出时刻 / performance=登记时刻） */
  soldAt: z.string().nullable(),
  /** 核销渠道 mall=商城 member=会员端（scan 行有值，其余 null） */
  channel: z.string().nullable(),
  /** 退货标记（sold 行有值：1=已退） */
  returnStatus: z.number().int().nullable(),
});
export type CustomerActivityRow = z.infer<typeof CustomerActivityRowSchema>;

// ─────────────────────────────────────────────────────────────────────────────
// H2a 门店健康度·mono 域指标查询（2026-12-10；GET /open/mall/query/store_metrics，
// 与 meiliclub shared 消费端同步维护，两端按本冻结形状各写一份、合并后联调——
// M3-P0 教训：两端测试用对方真实载荷做夹具）
//
// 按门店（= mono dealer_dealer.isStore=1 行，dealerExternalId 即其 id）批量聚合。
//   入参：dateStart/dateEnd（'YYYY-MM-DD'，本地时区自然日，窗口含头含尾）、
//         dealerExternalIds（可选；GET 传输为逗号分隔字符串如 '12,88'，服务端归一；
//         缺省/空 = 全部 isStore=1 门店；未知或非门店 id 静默忽略，不报错）。
//   出参：items[].dealerExternalId 恒为 string（跨仓 id 形态）。
//         逐指标可空——数据源缺失恒 null 并登记进 meta.missingMetrics，
//         绝不编造 0；有数据源的指标空窗口是真 0 不是 null。
//   当前实现口径（mono 侧数据源事实，改口径须两边同步提交）：
//     - performanceAmountFen：mono 业绩登记（user_guide_performance_record）无金额列，
//       恒 null；
//     - soldAmountFen：mono 售出流水（inventory_sold_records）无金额列，恒 null；
//     - stockCouponRedeemedCount：user_coupon.verifyDealerId + usedAt（status=1），
//       存量券无品牌维度，不受凭据品牌过滤；
//     - soldCount：inventory_sold_records.soldDealerId + soldTime（含已退，
//       口径对齐 overview 先例）；
//     - pointsBalanceTotal：user_expert.storeId → user_info(identity='expert')
//       → user_account(accountType=1) 的 salePoints 合计（余额指标，与窗口无关）；
//     - scanCount：员工扫码数（item_code_verify_flow identity 快照：expert 经
//       user_expert.storeId、guide 经 user_guide.dealerId 归店；顾客扫码/未登录
//       无门店锚点，不计入）。
// ─────────────────────────────────────────────────────────────────────────────

export const StoreMetricsQuerySchema = z
  .object({
    dateStart: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'dateStart 须为 YYYY-MM-DD'),
    dateEnd: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'dateEnd 须为 YYYY-MM-DD'),
    /** mono dealer_dealer.id 白名单；GET 逗号分隔串由服务端归一成数组 */
    dealerExternalIds: z.array(z.coerce.number().int().positive()).optional(),
  })
  .refine((v) => v.dateStart <= v.dateEnd, 'dateStart 不能晚于 dateEnd');
export type StoreMetricsQuery = z.infer<typeof StoreMetricsQuerySchema>;

export const StoreMetricsItemSchema = z.object({
  dealerExternalId: z.string(),
  metrics: z.object({
    performanceAmountFen: z.number().int().nullable(),
    stockCouponRedeemedCount: z.number().int().nullable(),
    soldCount: z.number().int().nullable(),
    soldAmountFen: z.number().int().nullable(),
    pointsBalanceTotal: z.number().int().nullable(),
    scanCount: z.number().int().nullable(),
  }),
});
export type StoreMetricsItem = z.infer<typeof StoreMetricsItemSchema>;

export const StoreMetricsResponseSchema = z.object({
  items: z.array(StoreMetricsItemSchema),
  meta: z.object({ missingMetrics: z.array(z.string()) }).optional(),
});
export type StoreMetricsResponse = z.infer<typeof StoreMetricsResponseSchema>;

/** 门店指标响应示例（契约测试守护恒过 StoreMetricsResponseSchema） */
export const EXAMPLE_STORE_METRICS_RESPONSE: StoreMetricsResponse = {
  items: [
    {
      dealerExternalId: '88',
      metrics: {
        performanceAmountFen: null,
        stockCouponRedeemedCount: 2,
        soldCount: 7,
        soldAmountFen: null,
        pointsBalanceTotal: 3500,
        scanCount: 12,
      },
    },
    {
      dealerExternalId: '89',
      metrics: {
        performanceAmountFen: null,
        stockCouponRedeemedCount: 0,
        soldCount: 0,
        soldAmountFen: null,
        pointsBalanceTotal: 0,
        scanCount: 0,
      },
    },
  ],
  meta: {
    missingMetrics: ['performanceAmountFen', 'soldAmountFen'],
  },
};

// ─────────────────────────────────────────────────────────────────────────────
// 美导巡店与下辖门店总览查询（2026-12-20；GET /open/mall/query/guide_overview，
// 与 meiliclub 侧 infra/shared/src/itemcode/open-mall-contract.ts 一字不差同步）
// ─────────────────────────────────────────────────────────────────────────────

/**
 * 布尔入参归一（GET query 传字符串，POST 传布尔）：
 * 显式接受 true/false 布尔或 'true'/'false' 字符串，其余值交由 z.boolean 校验拒绝。
 * 不用 z.coerce.boolean：'false' 会被 coerce 成 true（经典坑）
 */
const strictBooleanInput = z.preprocess(value => {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'string') {
    const s = value.trim().toLowerCase();
    if (s === 'true') return true;
    if (s === 'false') return false;
  }
  return value;
}, z.boolean());

export const GuideOverviewQuerySchema = z.object({
  staffUserId: z.coerce.number().int().positive(),
  days: z.coerce.number().int().min(1).max(90).default(30),
  /** 仅 HQ 可用：下钻到某个经销商子树；DEALER 传范围外 dealerId 报 SCOPE_DENIED */
  dealerId: z.coerce.number().int().positive().optional(),
  /**
   * 是否包含辖区全部有效门店（含未被任何美导绑定的门店），缺省 false 保持原口径。
   * 接受 true/false 布尔或 'true'/'false' 字符串（GET query 为字符串）
   */
  includeUnbound: strictBooleanInput.optional().default(false),
});

export const GuideOverviewGuideSchema = z.object({
  guideExtId: z.number().int(),          // user_guide.id
  name: z.string(),
  guideCode: z.string().nullable(),
  phoneTail: z.string().nullable(),      // 手机号后 4 位（脱敏）
  status: z.number().int().nullable(),
  ownerType: z.enum(['DEALER', 'HQ']),   // dealerId=总部行 → HQ
  dealerId: z.number().int().nullable(),
  dealerName: z.string().nullable(),
  storeCount: z.number().int(),          // 当前下辖门店数（有效 isStore=1 未删）
  visitedStoreCount: z.number().int(),   // 窗口内本人签到过的下辖门店数
  visitRate: z.number().nullable(),      // visitedStoreCount/storeCount，0..1 保留 4 位小数；分母 0 → null
  lastVisitAt: z.string().nullable(),    // 窗口内本人最近签到时间 ISO；无 → null
});

export const GuideOverviewManagingGuideSchema = z.object({
  guideExtId: z.number().int(),
  name: z.string(),
  ownerType: z.enum(['DEALER', 'HQ']),
  visited: z.boolean(),                  // 窗口内该美导在该店有签到
  lastVisitAt: z.string().nullable(),
});

export const GuideOverviewStoreSchema = z.object({
  storeExtId: z.number().int(),          // dealer_dealer.id (isStore=1)
  name: z.string(),
  dealerId: z.number().int().nullable(), // 门店上级经销商 id（parentId 对应非门店行，缺失可 null）
  dealerName: z.string().nullable(),
  managingGuides: z.array(GuideOverviewManagingGuideSchema),
  visitCount: z.number().int(),          // 窗口内该店签到记录条数（全部美导）
  visited: z.boolean(),                  // visitCount > 0
  lastVisitAt: z.string().nullable(),    // 窗口内该店最近签到时间 ISO
});

export const GuideOverviewResponseSchema = z.object({
  days: z.number().int(),
  generatedAt: z.string(),               // ISO
  summary: z.object({
    guideCount: z.number().int(),            // 归属本范围的美导数（不含门店）
    activeGuideCount: z.number().int(),      // 窗口内有签到的美导数
    storeCount: z.number().int(),            // 被任意美导下辖的本辖区门店数（includeUnbound=true 时仍按被绑定门店集合计算，≠stores.length）
    visitedStoreCount: z.number().int(),     // 窗口内被签到过的门店数
    visitRate: z.number().nullable(),        // visitedStoreCount/storeCount，0..1 4 位小数；分母 0 → null
  }),
  guides: z.array(GuideOverviewGuideSchema),
  stores: z.array(GuideOverviewStoreSchema),
});
export type GuideOverviewResponse = z.infer<typeof GuideOverviewResponseSchema>;

/** 美导巡店总览响应示例（契约测试守护恒过 GuideOverviewResponseSchema） */
export const EXAMPLE_GUIDE_OVERVIEW_RESPONSE: GuideOverviewResponse = {
  days: 30,
  generatedAt: '2026-12-20T02:00:00.000Z',
  summary: {
    guideCount: 2,
    activeGuideCount: 1,
    storeCount: 2,
    visitedStoreCount: 1,
    visitRate: 0.5,
  },
  guides: [
    {
      guideExtId: 11,
      name: '张美导',
      guideCode: 'G0001',
      phoneTail: '8000',
      status: 1,
      ownerType: 'DEALER',
      dealerId: 25,
      dealerName: '杭州地区经销',
      storeCount: 2,
      visitedStoreCount: 1,
      visitRate: 0.5,
      lastVisitAt: '2026-12-19T03:20:00.000Z',
    },
    {
      guideExtId: 12,
      name: '李美导',
      guideCode: null,
      phoneTail: null,
      status: 1,
      ownerType: 'HQ',
      dealerId: 1,
      dealerName: '总部',
      storeCount: 0,
      visitedStoreCount: 0,
      visitRate: null,
      lastVisitAt: null,
    },
  ],
  stores: [
    {
      storeExtId: 88,
      name: '滨江银泰店',
      dealerId: 25,
      dealerName: '杭州地区经销',
      managingGuides: [
        {
          guideExtId: 11,
          name: '张美导',
          ownerType: 'DEALER',
          visited: true,
          lastVisitAt: '2026-12-19T03:20:00.000Z',
        },
      ],
      visitCount: 1,
      visited: true,
      lastVisitAt: '2026-12-19T03:20:00.000Z',
    },
    {
      storeExtId: 89,
      name: '西湖文化广场店',
      dealerId: 25,
      dealerName: '杭州地区经销',
      managingGuides: [
        {
          guideExtId: 11,
          name: '张美导',
          ownerType: 'DEALER',
          visited: false,
          lastVisitAt: null,
        },
      ],
      visitCount: 0,
      visited: false,
      lastVisitAt: null,
    },
  ],
};

// ─────────────────────────────────────────────────────────────────────────────
// 美导服务门店只读查询（item 124，2026-12-23；GET /open/mall/query/guide_stores，
// 与 meiliclub 侧 infra/shared/src/itemcode/open-mall-contract.ts 一字不差同步）
//
// 管理端只读（Admin 无员工 staff 票）：凭据 scope=query:guide_stores 即授权，
// 不要求 staffUserId，按 HQ 视角返回全量：存活美导（未删除）与其有效下辖门店
// （isStore=1 未删除）；无绑定门店的美导仍返回且 storeCount=0。
// 过滤：
//   - dealerId：按美导归属经销商子树过滤（口径同 guide_overview 的
//     resolveOwnerDealerId：归属指向门店行时向上取非门店经销商；总部行 ownerType=HQ），
//     不存在的 dealerId → 403 SCOPE_DENIED；
//   - keyword：模糊匹配美导姓名/编号或下辖门店名（命中门店名时保留该美导完整下辖列表）。
// ─────────────────────────────────────────────────────────────────────────────

export const GuideStoresQuerySchema = z.object({
  /** 可选：按美导归属经销商子树过滤（HQ 视角下钻，口径同 GuideOverviewQuerySchema 的 dealerId） */
  dealerId: z.coerce.number().int().positive().optional(),
  /** 可选：美导姓名/编号/门店名模糊 */
  keyword: z.string().max(64).optional(),
});
export type GuideStoresQuery = z.infer<typeof GuideStoresQuerySchema>;

export const GuideStoresStoreSchema = z.object({
  storeExtId: z.number().int(),          // dealer_dealer.id (isStore=1 未删)
  name: z.string(),
  dealerId: z.number().int().nullable(), // 门店上级经销商 id（parentId 对应非门店行，缺失可 null）
  dealerName: z.string().nullable(),
});

export const GuideStoresGuideSchema = z.object({
  guideExtId: z.number().int(),          // user_guide.id
  name: z.string(),
  guideCode: z.string().nullable(),
  phoneTail: z.string().nullable(),      // 手机号后 4 位（脱敏）
  status: z.number().int().nullable(),
  ownerType: z.enum(['DEALER', 'HQ']),   // dealerId=总部行 → HQ
  dealerId: z.number().int().nullable(),
  dealerName: z.string().nullable(),
  storeCount: z.number().int(),
  stores: z.array(GuideStoresStoreSchema),
});

export const GuideStoresResponseSchema = z.object({
  generatedAt: z.string(),               // ISO
  guides: z.array(GuideStoresGuideSchema),
});
export type GuideStoresResponse = z.infer<typeof GuideStoresResponseSchema>;

/** 美导服务门店响应示例（契约测试守护恒过 GuideStoresResponseSchema） */
export const EXAMPLE_GUIDE_STORES_RESPONSE: GuideStoresResponse = {
  generatedAt: '2026-12-23T02:00:00.000Z',
  guides: [
    {
      guideExtId: 11,
      name: '张美导',
      guideCode: 'G0001',
      phoneTail: '8000',
      status: 1,
      ownerType: 'DEALER',
      dealerId: 25,
      dealerName: '杭州地区经销',
      storeCount: 2,
      stores: [
        {
          storeExtId: 88,
          name: '滨江银泰店',
          dealerId: 25,
          dealerName: '杭州地区经销',
        },
        {
          storeExtId: 89,
          name: '西湖文化广场店',
          dealerId: 25,
          dealerName: '杭州地区经销',
        },
      ],
    },
    {
      guideExtId: 12,
      name: '总部美导',
      guideCode: null,
      phoneTail: null,
      status: 1,
      ownerType: 'HQ',
      dealerId: 1,
      dealerName: '总部',
      storeCount: 0,
      stores: [],
    },
  ],
};

// ─────────────────────────────────────────────────────────────────────────────
// 美导下辖门店/下辖美导调整（item 113，2026-12-22；POST /open/mall/guide/*，
// 与 meiliclub 侧 infra/shared/src/itemcode/open-mall-contract.ts 一字不差同步）
//
// 权限：凭据 scopes 必须含 write:guide_stores；操作人 scopeType 必须为 HQ 或 DEALER。
//   - DEALER：只能操作 dealerSubtree(scope.dealerId) 子树内的门店与美导；
//     越权 → 403 SCOPE_DENIED；无效实体 → 422 INVALID_PARAM。
//   - HQ：范围为全部有效门店与存活美导。
// 写操作 id 均去重，返回升序数组。
// ─────────────────────────────────────────────────────────────────────────────

/** 美导下辖关系写接口作用域（open_app_credential.scopes） */
export const GUIDE_WRITE_SCOPE = 'write:guide_stores';

/** 美导下辖关系写端点路径（完整路径，与 QUERY_ENDPOINTS 同惯例） */
export const GUIDE_ENDPOINTS = {
  /** 替换某美导的下辖门店 */
  set_stores: '/open/mall/guide/set_stores',
  /** 替换某门店在本操作人可见美导集合内的绑定美导 */
  set_guides: '/open/mall/guide/set_guides',
} as const;
export type GuideEndpointType = keyof typeof GUIDE_ENDPOINTS;

/** set_stores 入参：staffUserId 操作人（staff_staff.id），guideExtId 美导 id，storeExtIds 门店 id 列表（去重；空数组=清空） */
export const GuideSetStoresRequestSchema = z.object({
  staffUserId: z.number().int().positive(),
  guideExtId: z.number().int().positive(),
  storeExtIds: z.array(z.number().int().positive()),
});
export type GuideSetStoresRequest = z.infer<typeof GuideSetStoresRequestSchema>;

/** set_stores 出参：保存后的该美导下辖门店 id 升序去重 */
export const GuideSetStoresResponseSchema = z.object({
  ok: z.literal(true),
  guideExtId: z.number().int(),
  storeExtIds: z.array(z.number().int()),
});
export type GuideSetStoresResponse = z.infer<typeof GuideSetStoresResponseSchema>;

/** set_guides 入参：staffUserId 操作人，storeExtId 门店 id，guideExtIds 美导 id 列表（去重；空数组=清空可见美导绑定） */
export const GuideSetGuidesRequestSchema = z.object({
  staffUserId: z.number().int().positive(),
  storeExtId: z.number().int().positive(),
  guideExtIds: z.array(z.number().int().positive()),
});
export type GuideSetGuidesRequest = z.infer<typeof GuideSetGuidesRequestSchema>;

/** set_guides 出参：保存后该门店的全部绑定美导 id 升序去重（含操作人不可见而保留的绑定） */
export const GuideSetGuidesResponseSchema = z.object({
  ok: z.literal(true),
  storeExtId: z.number().int(),
  guideExtIds: z.array(z.number().int()),
});
export type GuideSetGuidesResponse = z.infer<typeof GuideSetGuidesResponseSchema>;

export const EXAMPLE_GUIDE_SET_STORES_RESPONSE: GuideSetStoresResponse = {
  ok: true,
  guideExtId: 11,
  storeExtIds: [88, 89],
};

export const EXAMPLE_GUIDE_SET_GUIDES_RESPONSE: GuideSetGuidesResponse = {
  ok: true,
  storeExtId: 88,
  guideExtIds: [11, 12],
};

// ─────────────────────────────────────────────────────────────────────────────
// 人员主档映射增量查询（item 232，2026-12-31；GET /open/mall/query/person_map，
// 与 meiliclub 侧 infra/shared/src/itemcode/open-mall-contract.ts 同步维护）
//
// 服务端对服务端只读：凭据 scope=query:person_map 即授权，不要求 staffUserId，
// 不按品牌过滤（人员主档是跨系统唯一真理源）。字段口径对齐
// base/person_backfill.ts#buildPersonExport：wecomUserid 优先
// staff_staff.qywxUserId（staffIds 升序首个非空）→ base_sys_user.qywxUserId
// （baseUserIds 升序首个非空）→ base_person_identity.identityType=wecom_userid。
// 增量语义：
//   - 排序恒为 (updatedAt asc, personId asc)，updatedAt 取人员及其绑定来源行/
//     身份键的最大更新时间（'YYYY-MM-DD HH:mm:ss'，字典序即时间序）；
//   - since 支持 ISO 时间或 'YYYY-MM-DD HH:mm:ss'，含边界（>=），可重复拉取幂等；
//   - cursor 为不透明分页游标（携带 updatedAt + personId 平手-break），优先于 since；
//   - 返回含离职/已合并人员（status/mergedIntoId 透出，由消费方决定处理）。
// ─────────────────────────────────────────────────────────────────────────────

export const PERSON_MAP_SCOPE = 'query:person_map';

export const PersonMapQuerySchema = z.object({
  /** 增量起点（ISO 时间或 'YYYY-MM-DD HH:mm:ss'，含边界）；全量遍历时省略 */
  since: z.string().trim().min(1).optional(),
  /** 不透明分页游标（上一页 nextCursor；优先于 since） */
  cursor: z.string().trim().min(1).optional(),
  /** 每页条数，默认 200，上限 500 */
  limit: z.coerce.number().int().min(1).max(500).default(200),
});
export type PersonMapQuery = z.infer<typeof PersonMapQuerySchema>;

export const PersonMapItemSchema = z.object({
  /** 人员主档ID（base_person.id） */
  personId: z.number().int().positive(),
  /** 姓名（空串表示无姓名） */
  personName: z.string(),
  /** 主手机号（规范化 11 位；无则为 null） */
  phone: z.string().nullable(),
  /** 首选企微成员 userid（口径见上）；无则为 null */
  wecomUserid: z.string().nullable(),
  /** 该人员已知的全部企微 userid（去重、升序，含首选；无已知值时不带） */
  wecomUserids: z.array(z.string()).optional(),
  expertIds: z.array(z.number().int()),
  guideIds: z.array(z.number().int()),
  staffIds: z.array(z.number().int()),
  baseUserIds: z.array(z.number().int()),
  /** 人员状态：1在职 0离职 2已合并 */
  status: z.number().int(),
  /** 已合并时指向保留的 base_person.id */
  mergedIntoId: z.number().int().nullable(),
  /** 该人员条目的有效更新时间（'YYYY-MM-DD HH:mm:ss'） */
  updatedAt: sourceTimeSchema,
});
export type PersonMapItem = z.infer<typeof PersonMapItemSchema>;

export const PersonMapResponseSchema = z.object({
  /** 响应结构版本（增量语义/字段兼容变更时递增） */
  version: z.literal(1),
  items: z.array(PersonMapItemSchema),
  /** 下一页游标（items 为空时为 null；hasMore=false 时无需继续翻页） */
  nextCursor: z.string().nullable(),
  hasMore: z.boolean(),
  /** 服务端当前时间（ISO 8601；可作为下次 since 起点） */
  serverTime: z.string(),
});
export type PersonMapResponse = z.infer<typeof PersonMapResponseSchema>;

export const EXAMPLE_PERSON_MAP_RESPONSE: PersonMapResponse = {
  version: 1,
  items: [
    {
      personId: 500,
      personName: '张三',
      phone: '13800138000',
      wecomUserid: 'u10',
      wecomUserids: ['u10'],
      expertIds: [],
      guideIds: [],
      staffIds: [1, 2],
      baseUserIds: [10, 11],
      status: 1,
      mergedIntoId: null,
      updatedAt: '2026-12-31 10:00:00',
    },
  ],
  nextCursor: 'MjAyNi0xMi0zMSAxMDowMDowMHw1MDA',
  hasMore: false,
  serverTime: '2026-12-31T02:00:00.000Z',
};

// ─────────────────────────────────────────────────────────────────────────────
// 组织/人员投影事件（item 232 P1，2026-12-31；事件类型 org.projection）
//
// mono 是组织/人员唯一真理源；每次生成一份投影批次经 open_notify_outbox
// 推到美丽俱乐部 /api/open/itemcode/events（HMAC 同 itemcode 凭据）。
// 字段名与 meiliclub shared 逐字一致，不可改：
// - revision：单调版本（'YYYY-MM-DD HH:mm:ss#seq' 或等价单调串），消费方丢弃
//   <= 已应用版本的旧事件；
// - full：true=全量快照（首次/人工全量），false=自上次水位变更的成员增量；
// - members：成员聚合以 base_person 为主，把 user_expert / user_guide /
//   staff_staff / base_sys_user / base_person_identity 按 personId 归并；
//   无主档来源行按手机号/企微 userid 归并或 personExtId=null 单独成条（不丢人）。
// - roles 值域：'admin' | 'expert' | 'guide'（可多身份）；
// - status：1 在职，0 离职/停用/已合并；
// - wecomDeptIds：来自 wecom_org_dept_map 映射（字符串数组，无则 []）。
// ─────────────────────────────────────────────────────────────────────────────

export const OrgProjectionMemberSchema = z.object({
  /** 人员主档ID（base_person.id）；无主档时为 null */
  personExtId: z.number().int().positive().nullable(),
  /** 姓名（空串表示无姓名） */
  name: z.string(),
  /** 规范化手机号（无则 null） */
  phone: z.string().nullable(),
  /** 首选企微 userid（staff_staff → base_sys_user → 身份键）；无则 null */
  wecomUserid: z.string().nullable(),
  /** 岗位/角色中文名（美容师/美导/管理员/员工） */
  title: z.string().nullable(),
  /** 角色：'admin' | 'expert' | 'guide'（可多身份） */
  roles: z.array(z.enum(['admin', 'expert', 'guide'])),
  /** 1 在职，0 离职/停用 */
  status: z.union([z.literal(0), z.literal(1)]),
  /** 美容师 user_expert.id（去重升序） */
  expertExtIds: z.array(z.number().int()),
  /** 美导 user_guide.id（去重升序） */
  guideExtIds: z.array(z.number().int()),
  /** 员工端账号 staff_staff.id（去重升序） */
  staffExtIds: z.array(z.number().int()),
  /** 后台账号 base_sys_user.id（去重升序） */
  baseUserIds: z.array(z.number().int()),
  /** 归属门店 dealer_dealer.id（去重升序） */
  storeExternalIds: z.array(z.number().int()),
  /** 归属经销商 dealer_dealer.id（去重升序） */
  dealerExternalIds: z.array(z.number().int()),
  /** 对应企微部门 id（wecom_org_dept_map 映射，字符串数组，无则 []） */
  wecomDeptIds: z.array(z.string()),
});
export type OrgProjectionMember = z.infer<typeof OrgProjectionMemberSchema>;

export const OrgProjectionPayloadSchema = z.object({
  /** 单调版本（'YYYY-MM-DD HH:mm:ss#seq'） */
  revision: z.string().min(1),
  /** 生成时间（ISO 8601） */
  generatedAt: z.string().min(1),
  /** true=全量快照；false=增量 */
  full: z.boolean(),
  members: z.array(OrgProjectionMemberSchema),
});
export type OrgProjectionPayload = z.infer<typeof OrgProjectionPayloadSchema>;

export const EXAMPLE_ORG_PROJECTION_PAYLOAD: OrgProjectionPayload = {
  revision: '2026-12-31 10:00:00#1',
  generatedAt: '2026-12-31T02:00:00.000Z',
  full: true,
  members: [
    {
      personExtId: 500,
      name: '张三',
      phone: '13800138000',
      wecomUserid: 'u10',
      title: '美容师',
      roles: ['expert', 'guide'],
      status: 1,
      expertExtIds: [30, 31],
      guideExtIds: [40],
      staffExtIds: [1, 2],
      baseUserIds: [10],
      storeExternalIds: [88],
      dealerExternalIds: [25, 88],
      wecomDeptIds: ['88'],
    },
  ],
};
