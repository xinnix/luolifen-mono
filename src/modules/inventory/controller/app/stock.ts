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
    keyWordLikeFields: ['productName', 'catNumber'],
    fieldEq: [
      {
        column: 'b.brandId',
        requestParam: 'brandId',
      },
      {
        column: 'a.dealerId',
        requestParam: 'dealerId',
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
    select: ['a.*', 'b.brandName', 'b.brandId', 'catNumber', 'price'],
    join: [
      {
        entity: ProductProductEntity,
        alias: 'b',
        condition: 'a.productId = b.id',
      },
    ],
    addOrderBy: {
      dealerId: 'ASC',
    },
  },
})
export class AppInventoryStockController extends BaseController {
  @Inject()
  inventoryStockService: InventoryStockService;

  @Inject()
  ctx;
}
