import { Inject, Post, Body } from '@midwayjs/core';
import { CoolController, BaseController } from '@cool-midway/core';
import { ItemCodeCodeEntity } from '../../entity/code';
import { ItemCodeCodeService } from '../../service/code';
import { ProductProductEntity } from '../../../product/entity/product';

/**
 * 模拟产线测试数据DTO
 */
export class MockProductionDataDTO {
  /**
   * 仓库编号
   */
  warehouseNo: string;

  /**
   * 批次编号
   */
  storageNo: string;

  /**
   * 产品编号
   */
  productNo: string;

  /**
   * 箱码数量
   */
  boxCount: number;

  /**
   * 产品码数量
   */
  count: number;

  /**
   * 是否发送请求
   */
  sendRequest: boolean;

  /**
   * API地址
   */
  apiUrl?: string;
}

/**
 * 码信息
 */
@CoolController({
  api: ['add', 'delete', 'update', 'info', 'list', 'page'],
  entity: ItemCodeCodeEntity,
  service: ItemCodeCodeService,
  pageQueryOp: {
    fieldEq: ['productId', 'batchId'],
    fieldLike: [],
    where: async ctx => {
      const { type, status } = ctx.request.body;
      const where = [];
      if (type) {
        where.push(['a.type IN (:type)', { type }]);
      }
      if (status) {
        where.push(['a.status IN (:status)', { status }]);
      }
      return where;
    },
    join: [
      {
        entity: ProductProductEntity,
        alias: 'b',
        condition: 'a.productId = b.id',
        type: 'leftJoin',
      },
    ],
    select: ['a.*', 'b.name as productName'],
  },
})
export class AdminItemCodeCodeController extends BaseController {
  @Inject()
  itemCodeCodeService: ItemCodeCodeService;

  /**
   * 模拟产线数据
   * @param param
   */
  @Post('/mockProductionData')
  async mockProductionData(@Body() param: MockProductionDataDTO) {
    return this.ok(await this.itemCodeCodeService.mockProductionData(param));
  }
}
