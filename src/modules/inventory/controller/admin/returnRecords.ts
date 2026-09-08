import { CoolController, BaseController } from '@cool-midway/core';
import { InventoryReturnRecordsEntity } from '../../entity/returnRecords';

/**
 * 退货记录管理（管理端只读列表）
 */
@CoolController({
  api: ['page'],
  entity: InventoryReturnRecordsEntity,
  pageQueryOp: {
    fieldEq: ['brandId', 'dealerId', 'productId', 'isQualityIssue', 'status'],
    keyWordLikeFields: [
      'codeValue',
      'returnOrderNumber',
      'productName',
      'buyerName',
      'dealerName',
    ],
    where: async ctx => {
      const { startTime, endTime } = ctx.request.body;
      // 前端传 YYYY-MM-DD 日期时，结束日期补全天（否则只到当天零点会漏数据）
      const end =
        endTime && String(endTime).length === 10
          ? `${endTime} 23:59:59`
          : endTime;
      return [
        ['createTime >= :startTime', { startTime }, startTime],
        ['createTime <= :end', { end }, end],
      ];
    },
    addOrderBy: {
      createTime: 'DESC',
    },
  },
})
export class AdminInventoryReturnRecordsController extends BaseController {}
