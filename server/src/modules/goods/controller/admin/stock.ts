import { CoolController, BaseController } from '@cool-midway/core';
import { GoodsStockEntity } from '../../entity/stock';
import { Body, Inject, Post } from '@midwayjs/core';
import { GoodsStockService } from '../../service/stock';

/**
 * 商品信息
 */
@CoolController({
  api: ['add', 'delete', 'update', 'info', 'list', 'page'],
  entity: GoodsStockEntity,
  pageQueryOp: { fieldEq: ['goodsId'] },
})
export class AdminGoodsStockController extends BaseController {
  @Inject()
  goodsStockService: GoodsStockService;
  @Inject()
  ctx;

  @Post('/reStock', { summary: '人工库存调整' })
  async reStock(@Body() body: any) {
    const operatorId = this.ctx.admin.userId;
    return this.ok(await this.goodsStockService.reStock(body, operatorId));
  }
}
