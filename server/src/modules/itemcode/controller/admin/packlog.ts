import { Inject, Post, Body } from '@midwayjs/core';
import { CoolController, BaseController } from '@cool-midway/core';
import { ItemCodePackLogEntity } from '../../entity/packlog';
import { ItemCodePackLogService } from '../../service/packlog';
import { MockProductionDataDTO } from './code';
import { ItemCodeMockService } from '../../service/mock';
/**
 * 码信息
 */
@CoolController({
  api: ['add', 'delete', 'update', 'info', 'list', 'page'],
  entity: ItemCodePackLogEntity,
  service: ItemCodePackLogService,
  pageQueryOp: {
    fieldEq: [
      'status',
      'brandId',
      'packStatus',
      'transferStatus',
      'currentDealerId',
      'productId',
    ],
    fieldLike: ['boxCode', 'productName'],
    // 产品批次派生自箱内码(item_code_code.productBatchId)——码是批次唯一事实源，箱重绑后即时反映，无需给箱加列。
    // 未绑定/已销毁码不计；同箱取最新一行的批次（正常应全部一致）。
    select: [
      'a.*',
      `(SELECT pb.batchNo FROM item_code_code c
         JOIN item_code_product_batch pb ON pb.id = c.productBatchId AND pb.isDeleted = 0
         WHERE c.relatedBoxCode = a.boxCode AND c.isDestroyed = 0 AND c.productBatchId IS NOT NULL
         ORDER BY c.id DESC LIMIT 1) as batchNo`,
      `(SELECT JSON_LENGTH(pb.reports) FROM item_code_code c
         JOIN item_code_product_batch pb ON pb.id = c.productBatchId AND pb.isDeleted = 0
         WHERE c.relatedBoxCode = a.boxCode AND c.isDestroyed = 0 AND c.productBatchId IS NOT NULL
         ORDER BY c.id DESC LIMIT 1) as reportCount`,
    ],
    where: async ctx => {
      const { packTimeStart, packTimeEnd } = ctx.request.body;
      return [
        ['a.packTime >= :packTimeStart', { packTimeStart }, packTimeStart != null],
        ['a.packTime <= :packTimeEnd', { packTimeEnd }, packTimeEnd != null],
      ];
    },
  },
})
export class AdminItemCodePacklogController extends BaseController {
  @Inject()
  itemCodePackLogService: ItemCodePackLogService;

  @Inject()
  itemCodeMockService: ItemCodeMockService;

  @Inject()
  ctx;

  /**
   * 模拟产线数据
   * @param param
   */
  @Post('/mockProductionData')
  async mockProductionData(@Body() param: MockProductionDataDTO) {
    return this.ok(await this.itemCodeMockService.mockProductionData(param));
  }

  /**
   * 确认封箱信息并执行绑定
   */
  // @Post('/confirmPackLog')
  // async confirmPackLog(@Body() params: any) {
  //   return this.itemCodePackLogService.confirmPackLog(params);
  // }

  /**
   * 根据箱码获取箱内产品列表
   */
  @Post('/getInfoByBoxCode')
  async getInfoByBoxCode(@Body() params: any) {
    return this.itemCodePackLogService.getInfoByBoxCode(params);
  }

  /**
   * 撤销收包操作
   */
  @Post('/revertPackLog')
  async revertPackLog(@Body() params: any) {
    const { packLogId } = params;
    const operatorId = this.ctx.admin.userId;
    const operatorName = this.ctx.admin.username;
    return this.ok(
      await this.itemCodePackLogService.revertPackLog(
        packLogId,
        operatorId,
        operatorName
      )
    );
  }
}
