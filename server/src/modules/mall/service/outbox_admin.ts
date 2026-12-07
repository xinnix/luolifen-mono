import { Inject, Provide } from '@midwayjs/core';
import { BaseService, CoolCommException } from '@cool-midway/core';
import { MallOutboxService } from './outbox';

/**
 * 发件箱后台服务：只开放只读分页/详情与死信手工重发，
 * 不提供增删改，避免绕过业务事实直接改写事件行。
 */
@Provide()
export class MallOutboxAdminService extends BaseService {
  @Inject()
  mallOutboxService: MallOutboxService;

  async page(params?: any, pageQueryOp?: any, connectionName?: string) {
    const res = (await super.page(params, pageQueryOp, connectionName)) as {
      list: Record<string, any>[];
      pagination: { page: number; size: number; total: number };
    };
    (res?.list || []).forEach(row => this.normalizeJson(row));
    return res;
  }

  async info(id: any, ignoreProperty?: string[]) {
    const row = (await super.info(id, ignoreProperty)) as Record<string, any>;
    return this.normalizeJson(row);
  }

  async redeliver(params: { eventId?: string }) {
    const eventId = String(params?.eventId || '').trim();
    if (!eventId) {
      throw new CoolCommException('缺少事件 ID');
    }
    await this.mallOutboxService.redeliver(eventId);
    return { success: true };
  }

  /** getRawMany 返回的 JSON 列是字符串，归一成对象供后台表格展示 */
  private normalizeJson(row: Record<string, any>) {
    if (!row) return row;
    for (const key of ['payload', 'lastError']) {
      if (typeof row[key] === 'string') {
        try {
          row[key] = JSON.parse(row[key]);
        } catch {
          // 非法 JSON 保留原文，不阻断列表
        }
      }
    }
    return row;
  }
}
