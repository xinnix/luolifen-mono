import { Get, Inject, Query } from '@midwayjs/core';
import { CoolController, BaseController } from '@cool-midway/core';
import { DealerDealerEntity } from '../../entity/dealer';
import { DealerDealerService } from '../../service/dealer';

/**
 * 经销商
 */
@CoolController({
  api: ['add', 'delete', 'update', 'info', 'list', 'page'],
  entity: DealerDealerEntity,
  service: DealerDealerService,
  pageQueryOp: {
    keyWordLikeFields: ['name as dealerName'],
    fieldEq: [
      { column: 'a.id', requestParam: 'id' },
      { column: 'a.parentId', requestParam: 'parentId' },
    ],
  },
  listQueryOp: {
    keyWordLikeFields: ['a.name as dealerName', 'a.address'],
    fieldEq: [
      { column: 'a.id', requestParam: 'id' },
      { column: 'a.parentId', requestParam: 'parentId' },
    ],

    join: [
      {
        entity: DealerDealerEntity,
        alias: 'b',
        condition: 'a.parentId = b.id',
        type: 'leftJoin',
      },
    ],
    select: ['a.*', 'b.name as parentName'],
  },
})
export class AdminDealerDealerController extends BaseController {
  @Inject()
  dealerDealerService: DealerDealerService;

  /**
   * 获取经销商的所有子孙经销商
   * @param dealerId 经销商ID
   * @returns 子孙经销商列表
   */
  @Get('/getChildrenDealers')
  async getChildrenDealers(@Query('dealerId') dealerId: number) {
    const dealers = await this.dealerDealerService.getChildrenDealers(dealerId);
    return this.ok(dealers);
  }
}
