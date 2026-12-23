import { Body, Inject, Post, Provide } from '@midwayjs/core';
import { CoolController, BaseController } from '@cool-midway/core';
import { InventoryTransferEntity } from '../../entity/transfer';
import { InventoryReturnStatsService } from '../../service/returnStats';

/**
 * 退货统计(各级经销商退到总部:转运单 × 货品)
 * 纯统计页,不提供标准 CRUD
 */
@Provide()
@CoolController({
  api: [],
  entity: InventoryTransferEntity,
})
export class AdminInventoryReturnStatsController extends BaseController {
  @Inject()
  inventoryReturnStatsService: InventoryReturnStatsService;

  /**
   * 退货统计分页(按单号和货品计 / 按货品总计),含总计摘要
   * 方法名避开基类 page;EPS 按路由段生成前端方法 service.inventory.returnStats.page
   */
  @Post('/page')
  async statsPage(@Body() params: any) {
    return this.ok(await this.inventoryReturnStatsService.page(params));
  }

  /**
   * 退货明细导出(码级展开:一个整箱一行/一个散件码一行,均带产品码与箱码)
   * 筛选口径与 statsPage 完全一致,货号筛选落到码级
   */
  @Post('/exportDetail')
  async exportDetail(@Body() params: any) {
    return this.ok(
      await this.inventoryReturnStatsService.exportDetail(params)
    );
  }
}
