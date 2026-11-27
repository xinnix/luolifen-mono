import { Body, Inject, Post, Provide } from '@midwayjs/core';
import { CoolController, BaseController } from '@cool-midway/core';
import { InventoryStockEntity } from '../../entity/stock';
import { InventoryStockService } from '../../service/stock';
import { ProductProductEntity } from '../../../product/entity/product';
import { DealerDealerEntity } from '../../../dealer/entity/dealer';

/**
 * 库存管理
 */
@Provide()
@CoolController({
  api: ['add', 'delete', 'update', 'info', 'list', 'page'],
  entity: InventoryStockEntity,
  service: InventoryStockService,
  pageQueryOp: {
    fieldEq: [
      {
        column: 'b.brandId',
        requestParam: 'brandId',
      },
      {
        column: 'a.dealerId',
        requestParam: 'dealerId',
      },
      {
        column: 'a.productId',
        requestParam: 'productId',
      },
    ],
    fieldLike: [
      {
        column: 'a.productName',
        requestParam: 'productName',
      },
      {
        column: 'b.catNumber',
        requestParam: 'catNumber',
      },
    ],
    select: [
      'a.*',
      'b.brandName',
      'b.brandId',
      'catNumber',
      'price',
      'c.level as dealerLevel',
    ],
    join: [
      {
        entity: ProductProductEntity,
        alias: 'b',
        condition: 'a.productId = b.id',
      },
      {
        entity: DealerDealerEntity,
        alias: 'c',
        condition: 'a.dealerId = c.id',
      },
    ],
    addOrderBy: {
      dealerId: 'ASC',
    },
  },
})
export class AdminInventoryStockController extends BaseController {
  @Inject()
  inventoryStockService: InventoryStockService;

  @Inject()
  ctx;

  /**
   * 库存调整
   */
  @Post('/adjust')
  async adjust(@Body() params) {
    const operatorName = await this.ctx.admin.name;
    return this.ok(
      await this.inventoryStockService.adjust(params, operatorName)
    );
  }

  /**
   * 获取库存调整记录
   */
  // @Post('/logs')
  // async logs(@Body() params) {
  //   return this.ok(await this.inventoryStockService.getLogs(params));
  // }
}
