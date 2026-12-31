import { Context } from '@midwayjs/koa';
import { ILogger } from '@midwayjs/logger';
import { ZodType } from 'zod';
import { QUERY_SCOPES, STAFF_TICKET_SCOPE } from './open_mall_contract';

/**
 * 开放通道错误：携带 HTTP 状态与契约错误码。
 * 必须由 open controller 捕获后直写 ctx.status + {error:{code,message}}，
 * 不能抛给全局异常过滤器（会被改写成 {code,message} + HTTP 200，破坏契约错误语义）
 */
export class OpenChannelError extends Error {
  status: number;
  code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

/**
 * 构造开放通道错误
 */
export function openError(
  status: number,
  code: string,
  message: string
): OpenChannelError {
  return new OpenChannelError(status, code, message);
}

/**
 * open controller 统一错误出口：直写响应，绕开 cool 全局异常过滤器
 */
export function respondOpenError(
  ctx: Context,
  err: unknown,
  logger?: ILogger
): void {
  if (err instanceof OpenChannelError) {
    ctx.status = err.status;
    ctx.body = { error: { code: err.code, message: err.message } };
    return;
  }
  if (logger) {
    logger.error(`[开放通道] 未预期异常: ${(err as Error)?.message}`, err);
  }
  ctx.status = 500;
  ctx.body = {
    error: { code: 'INTERNAL_ERROR', message: '内部错误，请稍后重试' },
  };
}

/**
 * 中间件验签失败时的契约错误体写法（与 respondOpenError 同形状）
 */
export function writeOpenErrorBody(
  ctx: Context,
  status: number,
  code: string,
  message: string
): void {
  ctx.status = status;
  ctx.body = { error: { code, message } };
}

/**
 * 签名通过后挂在 ctx 上的凭据信息。
 * 授权 fail-closed：brandIds 含 '*' 才是全部品牌，空集合无任何品牌；scopes 同理
 */
export interface OpenCredential {
  appId: string;
  brandIds: string[];
  scopes: string[];
  credentialId: number;
}

/**
 * 可调用接口 scope（凭据 scopes 字段的合法取值，simple-array 存储；
 * 字典/码四项 + 员工端只读查询十项 + 员工票 + 美导下辖关系写入一项 + 企微身份绑定写回一项,
 * 与 open_mall_contract 同源）
 *
 * 契约约定：
 *   - 新增写接口请单建 scope（write:*），不复用 write:guide_stores（该 scope 只授权
 *     美导下辖门店/下辖美导调整接口，避免一处授权顺带放开其它写接口）；
 *   - 改 OPEN_SCOPES 须同步 meiliclub 的 infra/shared/src/itemcode/open-mall-contract.ts
 *     黄金清单（两仓测试各自断言同一份全量清单）。
 */
export const OPEN_SCOPES = [
  'dict:read',
  'code:inspect',
  'code:verify',
  'code:claim',
  ...Object.values(QUERY_SCOPES),
  STAFF_TICKET_SCOPE,
  // 员工端下钻改造（item 113）：美导下辖门店/下辖美导调整
  'write:guide_stores',
  // 员工企微身份绑定写回（meiliclub 匹配后写回 mono 人员主档）
  'write:person_bind',
  // 员工企微通知推送（各品牌商城经中台集团企微应用统一发员工消息）
  'write:staff_notify',
] as const;

export type OpenScope = (typeof OPEN_SCOPES)[number];

/**
 * 作用域中文标签：Record<OpenScope, string> 由编译器强制覆盖 OPEN_SCOPES 全部项，
 * 新增作用域漏写标签会编译报错（避免管理端手写字典再次漂移）
 */
export const OPEN_SCOPE_LABELS: Record<OpenScope, string> = {
  'dict:read': '字典数据',
  'code:inspect': '品牌识别',
  'code:verify': '码验真',
  'code:claim': '积分核销',
  'query:inventory': '只读查询·库存',
  'query:transfers': '只读查询·流转',
  'query:performance': '只读查询·业绩',
  'query:overview': '只读查询·总览',
  'query:products': '只读查询·商品',
  'query:customer_activity': '只读查询·顾客活动',
  'query:store_metrics': '只读查询·门店指标',
  'query:guide_overview': '只读查询·美导巡店',
  'query:guide_stores': '只读查询·美导服务门店',
  'query:person_map': '只读查询·人员主档映射',
  'staff:ticket': '员工票签发',
  'write:guide_stores': '美导下辖门店调整',
  'write:person_bind': '企微身份绑定写回',
  'write:staff_notify': '员工企微通知推送',
};

/** 作用域分组（管理端凭据页按组分区展示；由 scope 前缀派生，不手写第二份清单） */
export type OpenScopeGroup = 'basic' | 'query' | 'write' | 'staff';

/** 作用域分组中文名（Record 约束漏写组名编译报错） */
export const OPEN_SCOPE_GROUP_LABELS: Record<OpenScopeGroup, string> = {
  basic: '基础接口',
  query: '只读查询',
  write: '写入',
  staff: '员工票',
};

/**
 * 由 scope 值派生分组：query:* → 只读查询、write:* → 写入、staff:* → 员工票、
 * 其余（dict:* / code:* 等）→ 基础接口
 */
export function deriveOpenScopeGroup(scope: string): OpenScopeGroup {
  if (scope.startsWith('query:')) return 'query';
  if (scope.startsWith('write:')) return 'write';
  if (scope.startsWith('staff:')) return 'staff';
  return 'basic';
}

export interface OpenScopeOption {
  value: OpenScope;
  label: string;
  /** 分组键：basic/query/write/staff */
  group: OpenScopeGroup;
  /** 分组中文名 */
  groupLabel: string;
}

/**
 * 管理端作用域选项字典：value 完全由 OPEN_SCOPES 派生（顺序一致），
 * group/groupLabel 由 value 前缀派生，供 /admin/mall/credential/scopes 返回给管理端凭据页。
 * value/label 为既有字段，保持兼容不删
 */
export const OPEN_SCOPE_OPTIONS: OpenScopeOption[] = OPEN_SCOPES.map(value => {
  const group = deriveOpenScopeGroup(value);
  return {
    value,
    label: OPEN_SCOPE_LABELS[value],
    group,
    groupLabel: OPEN_SCOPE_GROUP_LABELS[group],
  };
});

/**
 * 凭据是否授权某接口；未授权抛 403 SCOPE_DENIED（契约外附加错误码，design.md 已备案）
 */
export function requireScope(
  credential: OpenCredential,
  scope: OpenScope
): void {
  if (!credential.scopes?.includes(scope)) {
    throw openError(403, 'SCOPE_DENIED', '凭据无此接口权限');
  }
}

/**
 * 凭据品牌集合是否授权某品牌（'*' 通配全部品牌）
 */
export function brandAllowed(
  brandIds: string[] | undefined | null,
  brandId: number
): boolean {
  return (
    !!brandIds && (brandIds.includes('*') || brandIds.includes(String(brandId)))
  );
}

/**
 * 契约入参校验：失败抛 422 INVALID_PARAM（body 结构仍为契约错误体）
 */
export function parseOpenInput<T>(schema: ZodType<T>, data: unknown): T {
  const result = schema.safeParse(data);
  if (!result.success) {
    throw openError(
      422,
      'INVALID_PARAM',
      result.error.issues[0]?.message || '参数不合法'
    );
  }
  return result.data;
}
