import { Inject, Post, Body } from '@midwayjs/core';
import { CoolController, BaseController } from '@cool-midway/core';
import { ItemCodeCodeEntity } from '../../entity/code';
import { ItemCodeCodeService } from '../../service/code';

/**
 * 码信息
 */
@CoolController({
  api: ['add', 'delete', 'update', 'info', 'list', 'page'],
  entity: ItemCodeCodeEntity,
  service: ItemCodeCodeService,
  pageQueryOp: {
    fieldEq: ['productId', 'batchId', 'codeValue'],
  },
})
export class AppItemCodeCodeController extends BaseController {
  @Inject()
  itemCodeCodeService: ItemCodeCodeService;

  /**
   * 获取码信息
   * @param code
   */
  @Post('/getInfoByCode')
  async getInfoByCode(@Body('code') code: string) {
    return this.ok(await this.itemCodeCodeService.getInfoByCode(code));
  }
}
