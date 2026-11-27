import { Provide, Inject, Post, Body } from '@midwayjs/core';
import { CoolController, BaseController } from '@cool-midway/core';
import { WarningWarningEntity } from '../../entity/warning';
import { WarningWarningService } from '../../service/warning';
import { BaseSysUserEntity } from '../../../base/entity/sys/user';
import { ProductProductEntity } from '../../../product/entity/product';

/**
 * 库存预警
 */
@Provide()
@CoolController({
  api: ['add', 'delete', 'update', 'info', 'list', 'page'],
  entity: WarningWarningEntity,
  service: WarningWarningService,
  pageQueryOp: {
    fieldEq: ['dealerId', 'status', 'handlerId', 'level'],
    // 注意：code/name 不是本实体列（历史遗留配置已清理）；经销商名称匹配
    // 由 keyWord 在 where 中智能路由（码格式 → 匹配 detail 中的码，否则 → 经销商名称）
    fieldLike: ['warningType', 'detail', 'remark'],
    select: ['a.*'],
    join: [],
    where: async ctx => {
      const { keyWord } = ctx.request.body;
      const conditions: [string, any][] = [];

      // 关键字智能路由：码格式 → 匹配报警详情中的码；其他 → 责任经销商名称模糊查询
      if (keyWord != null && String(keyWord).trim() !== '') {
        const warningService = await ctx.requestContext.getAsync(
          WarningWarningService
        );
        const kwCond = await warningService.buildKeyWordCondition(
          String(keyWord)
        );
        if (kwCond) {
          conditions.push(kwCond);
        }
      }

      return conditions;
    },
  },
})
export class AdminWarningWarningController extends BaseController {
  @Inject()
  ctx;

  @Inject()
  warningWarningService: WarningWarningService;

  /**
   * 处理预警
   */
  @Post('/handle')
  async handleWarning(@Body() body: { id: number; remark?: string }) {
    const { id, remark } = body;
    const user = this.ctx.admin;

    return this.ok(
      await this.warningWarningService.handleWarning(id, remark, user)
    );
  }
}
