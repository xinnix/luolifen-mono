import { CoolController, BaseController } from '@cool-midway/core';
import { ItemCodeBindLogEntity } from '../../entity/bindlog';
import { ItemcodeBindLogService } from '../../service/bindlog';
import { Inject, Post, Body } from '@midwayjs/core';
import { BaseSysUserService } from '../../../base/service/sys/user';

/**
 * 绑定日志
 */
@CoolController({
  api: ['add', 'delete', 'update', 'info', 'list', 'page'],
  entity: ItemCodeBindLogEntity,
  service: ItemcodeBindLogService,
})
export class AdminItemCodeBindlogController extends BaseController {
  @Inject()
  itemcodeBindLogService: ItemcodeBindLogService;

  @Inject()
  baseSysUserService: BaseSysUserService;

  @Inject()
  ctx;

  /**
   * 获取码信息
   */
  @Post('/getCodeInfo')
  async getCodeInfo(@Body('code') code: string) {
    return this.ok(await this.itemcodeBindLogService.getCodeInfo(code));
  }

  /**
   * 绑定码到套盒
   */
  @Post('/bindCodes')
  async bindCodes(@Body() body: any) {
    const { bindDatas, remark } = body;
    const userId = this.ctx.admin.userId;
    return this.ok(
      await this.itemcodeBindLogService.bindCodes(userId, bindDatas, remark)
    );
  }

  /**
   * 解绑码
   */
  @Post('/unbindCodes')
  async unbindCodes(@Body() body: any) {
    const { bindLogId } = body;
    const userId = this.ctx.admin.userId;
    return this.ok(
      await this.itemcodeBindLogService.unbindCodes(userId, bindLogId)
    );
  }

  /**
   * 获取绑定详情
   */
  @Post('/getBindDetail')
  async getBindDetail(@Body('id') id: number) {
    return this.ok(await this.itemcodeBindLogService.getBindDetail(id));
  }
}
