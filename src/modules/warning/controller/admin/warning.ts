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
    fieldLike: [
      'dealerName',
      'code',
      'name',
      'warningType',
      'detail',
      'remark',
    ],
    select: ['a.*'],
    join: [],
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
