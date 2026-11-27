import { Inject, Post, Body } from '@midwayjs/core';
import { CoolController, BaseController } from '@cool-midway/core';
import { ItemCodePackLogEntity } from '../../entity/packlog';
import { ItemCodePackLogService } from '../../service/packlog';

import { ItemCodeMockService } from '../../service/mock';
/**
 * 码信息
 */
@CoolController({
  api: ['add', 'delete', 'update', 'info', 'list', 'page'],
  entity: ItemCodePackLogEntity,
  service: ItemCodePackLogService,
})
export class AppItemCodePacklogController extends BaseController {
  @Inject()
  itemCodePackLogService: ItemCodePackLogService;

  @Inject()
  itemCodeMockService: ItemCodeMockService;

  /**
   * 根据箱码获取箱内产品列表
   */
  @Post('/getInfoByBoxCode')
  async getInfoByBoxCode(@Body() params: any) {
    return this.ok(await this.itemCodePackLogService.getInfoByBoxCode(params));
  }
}
