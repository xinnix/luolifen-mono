import { Inject, Post, Body } from '@midwayjs/core';
import { CoolController, BaseController } from '@cool-midway/core';
import { ItemCodeDestoryLogEntity } from '../../entity/destorylog';
import { ItemCodeDestoryLogService } from '../../service/destorylog';

/**
 * 销毁日志
 */
@CoolController({
  api: ['add', 'delete', 'update', 'info', 'list', 'page'],
  entity: ItemCodeDestoryLogEntity,
})
export class AdminItemCodeDestoryLogController extends BaseController {
  @Inject()
  itemCodeDestoryLogService: ItemCodeDestoryLogService;
  @Inject()
  ctx;

  @Post('/batchDestory')
  async batchDestory(@Body() params: any) {
    const user = await this.ctx.admin.userId;
    return this.ok(
      await this.itemCodeDestoryLogService.batchDestory(user, params)
    );
  }
  @Post('/revertDestory')
  async revertDestory(@Body() params: any) {
    const user = await this.ctx.admin.userId;
    const { destoryLogId } = params;
    return this.ok(
      await this.itemCodeDestoryLogService.revertDestory(user, destoryLogId)
    );
  }
}
