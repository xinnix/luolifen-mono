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
      'source',
    ],
    fieldLike: ['boxCode', 'productName'],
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
