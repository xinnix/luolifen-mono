import { Body, Inject, Post, Provide } from '@midwayjs/core';
import { CoolController, BaseController } from '@cool-midway/core';
import { InventorySoldRecordsEntity } from '../../entity/soldRecords';
import { InventorySoldRecordsService } from '../../service/soldRecords';

/**
 * 销售记录管理
 */
@Provide()
@CoolController({
  api: ['add', 'delete', 'update', 'info', 'list', 'page'],
  entity: InventorySoldRecordsEntity,
  pageQueryOp: {
    fieldEq: ['brandId', 'soldDealerId', 'productId'],
    keyWordLikeFields: ['productName', 'soldDealerName', 'codeValue'],
    addOrderBy: {
      soldTime: 'DESC',
    },
  },
})
export class AdminInventorySoldRecordsController extends BaseController {
  @Inject()
  inventorySoldRecordsService: InventorySoldRecordsService;

  /**
   * 获取销售汇总统计（按经销商和产品汇总）
   */
  @Post('/summary')
  async getSummary(@Body() params: any) {
    return this.ok(await this.inventorySoldRecordsService.getSummary(params));
  }

  /**
   * 退货记录分页（soldRecords 页退货明细）
   */
  @Post('/returnPage')
  async returnPage(@Body() params: any) {
    return this.ok(await this.inventorySoldRecordsService.returnPage(params));
  }

  /**
   * 销售流水分页（soldRecords 页下钻逐条售出记录）
   */
  @Post('/soldPage')
  async soldPage(@Body() params: any) {
    return this.ok(await this.inventorySoldRecordsService.soldPage(params));
  }
}
