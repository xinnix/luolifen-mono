import { Body, Inject, Post, Provide } from '@midwayjs/core';
import { CoolController, BaseController } from '@cool-midway/core';
import { InventoryTransferEntity } from '../../entity/transfer';
import { InventoryOutboundStatsService } from '../../service/outboundStats';

/**
 * 出货统计(按出货方:转运单 × 货品,缺省总部出货)
 * 纯统计页,不提供标准 CRUD
 */
@Provide()
@CoolController({
  api: [],
  entity: InventoryTransferEntity,
})
export class AdminInventoryOutboundStatsController extends BaseController {
  @Inject()
  inventoryOutboundStatsService: InventoryOutboundStatsService;

  /**
   * 出货统计分页(按单号和货品计 / 按货品总计),含总计摘要
   * 方法名避开基类 page;EPS 按路由段生成前端方法 service.inventory.outboundStats.page
   */
  @Post('/page')
  async statsPage(@Body() params: any) {
    return this.ok(await this.inventoryOutboundStatsService.page(params));
  }

  /**
   * 省份筛选项(总部出货收货经销商省份去重,带出货单数)
   */
  @Post('/provinceOptions')
  async provinceOptions(@Body() params: any) {
    return this.ok(
      await this.inventoryOutboundStatsService.provinceOptions(params)
    );
  }
}
