import { Body, Inject, Post, Provide } from '@midwayjs/core';
import { CoolController, BaseController } from '@cool-midway/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { Repository } from 'typeorm';
import { InventoryReturnRecordsEntity } from '../../entity/returnRecords';
import { InventoryReturnService } from '../../service/return';
import { BaseSysUserEntity } from '../../../base/entity/sys/user';

/**
 * 退货管理
 */
@Provide()
@CoolController({
  api: ['page'],
  entity: InventoryReturnRecordsEntity,
  service: InventoryReturnService,
  pageQueryOp: {
    fieldEq: ['brandId', 'isQualityIssue', 'dealerId'],
    keyWordLikeFields: ['codeValue', 'productName'],
    addOrderBy: {
      createTime: 'DESC',
    },
  },
})
export class AppInventoryReturnController extends BaseController {
  @Inject()
  inventoryReturnService: InventoryReturnService;

  @InjectEntityModel(BaseSysUserEntity)
  baseSysUserEntity: Repository<BaseSysUserEntity>;

  @Inject()
  ctx;

  /**
   * 分页查询（重写：强制按操作员所属经销商过滤，服务端兜底，不信任前端传的 dealerId）
   */
  async page() {
    const { body }: any = this.baseCtx.request;
    const operatorId = this.ctx?.staff?.adminId;
    if (operatorId) {
      const operator = await this.baseSysUserEntity.findOneBy({
        id: operatorId,
      });
      if (operator?.dealerId) {
        body.dealerId = operator.dealerId;
      }
    }
    return super.page();
  }

  /**
   * 扫码/输入后回显退货信息
   */
  @Post('/getReturnInfo')
  async getReturnInfo(@Body() body: any) {
    return this.ok(
      await this.inventoryReturnService.getReturnInfo({
        codeValue: body.code,
        operatorId: this.ctx.staff?.adminId,
      })
    );
  }

  /**
   * 创建退货
   */
  @Post('/createReturn')
  async createReturn(@Body() body: any) {
    return this.ok(
      await this.inventoryReturnService.createReturn({
        codeValue: body.code,
        isQualityIssue: body.isQualityIssue ? 1 : 0,
        remark: body.remark,
        operatorId: this.ctx.staff.adminId,
        operatorName: this.ctx.staff.adminName || '',
      })
    );
  }
}
