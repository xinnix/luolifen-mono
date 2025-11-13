import { Inject } from '@midwayjs/core';
import { CoolController, BaseController } from '@cool-midway/core';
import { GoodsGoodsEntity } from '../../entity/goods';
import { GoodsGoodsService } from '../../service/goods';
import { BrandBrandEntity } from '../../../brand/entity/brand';
import { GoodsStockEntity } from '../../entity/stock';
import { SelectQueryBuilder } from 'typeorm';

/**
 * 商品信息
 */
@CoolController({
  api: ['add', 'delete', 'update', 'info', 'list', 'page'],
  entity: GoodsGoodsEntity,
  service: GoodsGoodsService,
  insertParam: ctx => {
    return {
      // 获得当前登录的后台用户ID，需要请求头传Authorization参数
      operatorId: ctx.admin.userId,
    };
  },
  pageQueryOp: {
    select: ['a.*', 'b.currentStockQuantity', 'b.totalStockQuantity'],
    join: [
      {
        entity: GoodsStockEntity,
        alias: 'b',
        condition: 'a.id = b.goodsId',
      },
    ],

    extend: async (find: SelectQueryBuilder<GoodsGoodsEntity>) => {
      find.andWhere('a.isDeleted = 0');
    },
  },
})
export class AdminGoodsGoodsController extends BaseController {
  @Inject()
  goodsGoodsService: GoodsGoodsService;
}
