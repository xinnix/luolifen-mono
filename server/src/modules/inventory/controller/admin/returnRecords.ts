import { Body, Inject, Post } from '@midwayjs/core';
import { CoolController, BaseController } from '@cool-midway/core';
import { InventoryReturnRecordsEntity } from '../../entity/returnRecords';
import { InventoryReturnRecordsService } from '../../service/returnRecords';
import { DealerDealerEntity } from '../../../dealer/entity/dealer';

/**
 * 退货记录管理（管理端只读列表）
 */
@CoolController({
  api: ['page'],
  entity: InventoryReturnRecordsEntity,
  pageQueryOp: {
    fieldEq: [
      // 主表字段统一加 a. 前缀:join dealer_dealer 后,dealer_dealer 同有 status/createTime
      // 等同名列,裸列名会报"ambiguous"500(itemcode/code.ts 同款规避模式)
      'a.brandId',
      'a.dealerId',
      'a.productId',
      'a.isQualityIssue',
      'a.status',
      // 省份取退货处理门店(dealerId)关联的经销商省份,join 表字段须用对象写法
      { column: 'd.province', requestParam: 'province' },
    ],
    keyWordLikeFields: [
      'codeValue',
      'returnOrderNumber',
      'productName',
      'buyerName',
      'dealerName',
    ],
    // 多表查询必须配 select,否则因重复的 id/createTime/updateTime 字段报错
    select: ['a.*', 'd.province as province'],
    join: [
      {
        entity: DealerDealerEntity,
        alias: 'd',
        condition: 'a.dealerId = d.id AND d.isDeleted = 0',
      },
    ],
    where: async ctx => {
      const { startTime, endTime } = ctx.request.body;
      // 前端传 YYYY-MM-DD 日期时，结束日期补全天（否则只到当天零点会漏数据）
      const end =
        endTime && String(endTime).length === 10
          ? `${endTime} 23:59:59`
          : endTime;
      return [
        // 主表列带 a. 前缀:dealer_dealer 同有 createTime,裸列名歧义报 500
        ['a.createTime >= :startTime', { startTime }, startTime],
        ['a.createTime <= :end', { end }, end],
      ];
    },
    addOrderBy: {
      createTime: 'DESC',
    },
  },
})
export class AdminInventoryReturnRecordsController extends BaseController {
  @Inject()
  inventoryReturnRecordsService: InventoryReturnRecordsService;

  /**
   * 省份筛选项(退货处理门店省份去重,带记录数)
   */
  @Post('/provinceOptions')
  async provinceOptions(@Body() params: any) {
    return this.ok(
      await this.inventoryReturnRecordsService.provinceOptions(params)
    );
  }
}
