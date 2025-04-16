import { Body, Inject, Post, Provide } from '@midwayjs/core';
import {
  CoolController,
  BaseController,
  CoolCommException,
} from '@cool-midway/core';
import { InventoryTransferService } from '../../service/transfer';
import { CoolEventManager } from '@cool-midway/core';

/**
 * 库存流转
 */
@Provide()
@CoolController({
  api: ['add', 'delete', 'update', 'info', 'list', 'page'],
  entity: 'inventory.transfer',
  pageQueryOp: {
    fieldEq: ['status', 'transferType', 'fromDealerId', 'toDealerId'],
  },
})
export class InventoryTransferController extends BaseController {
  @Inject()
  inventoryTransferService: InventoryTransferService;

  @Inject()
  eventManager: CoolEventManager;

  @Inject()
  ctx;

  /**
   * 创建流转出库记录
   */
  @Post('/outBound')
  async outBound(@Body() body: any) {
    const {
      fromDealerId,
      toDealerId,
      boxCodes = [],
      productCodes = [],
      remark,
      logisticsNo,
      logisticsCompany,
    } = body;
    const senderId = this.ctx.user.id;

    // 验证必要参数
    if (!fromDealerId || !toDealerId) {
      throw new CoolCommException('缺少必要参数');
    }

    const transfer = await this.inventoryTransferService.outBound({
      fromDealerId,
      toDealerId,
      boxCodes,
      productCodes,
      remark,
      senderId,
      logisticsNo,
      logisticsCompany,
    });

    return transfer;
  }
}
