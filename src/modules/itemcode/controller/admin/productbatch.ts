import { Inject } from '@midwayjs/core';
import { CoolController, BaseController } from '@cool-midway/core';
import { ItemCodeProductBatchEntity } from '../../entity/productbatch';
import { ItemCodeProductBatchService } from '../../service/productbatch';
import { SelectQueryBuilder } from 'typeorm';

/**
 * 产品批次（检测报告）
 * 路由前缀 /admin/itemcode/productbatch/*
 * assignBatch/unassignBatch 走 serviceApis，前端 POST，整个 body 作为单参传入 service。
 */
@CoolController({
  api: ['add', 'delete', 'update', 'info', 'list', 'page'],
  entity: ItemCodeProductBatchEntity,
  service: ItemCodeProductBatchService,
  serviceApis: [
    { method: 'assignBatch', summary: '指派产品批次（支持多箱批量）' },
    { method: 'unassignBatch', summary: '撤销箱的产品批次指派' },
  ],
  pageQueryOp: {
    fieldEq: [
      { column: 'a.brandId', requestParam: 'brandId' },
      { column: 'a.productId', requestParam: 'productId' },
      { column: 'a.status', requestParam: 'status' },
    ],
    keyWordLikeFields: ['a.batchNo', 'a.productName'],
    select: ['a.*'],
    extend: async (find: SelectQueryBuilder<ItemCodeProductBatchEntity>) => {
      find.andWhere('a.isDeleted = 0');
    },
  },
  listQueryOp: {
    fieldEq: ['a.brandId', 'a.productId'],
    select: ['a.*'],
    extend: async (find: SelectQueryBuilder<ItemCodeProductBatchEntity>) => {
      find.andWhere('a.isDeleted = 0');
    },
  },
})
export class AdminItemCodeProductBatchController extends BaseController {
  @Inject()
  itemCodeProductBatchService: ItemCodeProductBatchService;
}
