import { Body, Inject, Post, Provide } from '@midwayjs/core';
import {
  CoolController,
  BaseController,
  CoolCommException,
} from '@cool-midway/core';
import { InventoryTransferService } from '../../service/transfer';
import { CoolEventManager } from '@cool-midway/core';
import { InventoryTransferEntity } from '../../entity/transfer';
/**
 * 库存流转
 */
@Provide()
@CoolController({
  api: ['add', 'delete', 'update', 'info', 'list', 'page'],
  entity: InventoryTransferEntity,
  service: InventoryTransferService,
  pageQueryOp: {
    fieldEq: ['status', 'transferType', 'fromDealerId', 'toDealerId'],
    fieldLike: [{ column: 'a.toDealerName', requestParam: 'toDealerName' }],
    keyWordLikeFields: [
      'transferOrderNumber',
      'toDealerName',
      'fromDealerName',
    ],
    where: async ctx => {
      // 获取body参数
      const { startTime, endTime } = ctx.request.body;
      return [
        // 满足条件才会执行
        ['a.createTime >= :startTime', { startTime }, startTime && endTime],
        ['a.createTime <= :endTime', { endTime }, startTime && endTime],
      ];
    },
  },
  listQueryOp: {
    fieldEq: ['status', 'type', 'fromDealerId', 'toDealerId'],
    fieldLike: [{ column: 'a.toDealerName', requestParam: 'toDealerName' }],
    where: async ctx => {
      // 获取body参数
      const { startTime, endTime } = ctx.request.body;
      return [
        // 满足条件才会执行
        ['a.createTime >= :startTime', { startTime }, startTime && endTime],
        ['a.createTime <= :endTime', { endTime }, startTime && endTime],
      ];
    },
  },
})
export class AdminInventoryTransferController extends BaseController {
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
      id,
      toDealerId,
      scannedItems,
      type,
      remark,
      logisticsNo,
      logisticsCompany,
      transferOrderNumber,
    } = body;
    const senderId = this.ctx.admin.userId;

    // 验证必要参数
    if (!toDealerId) {
      throw new CoolCommException('缺少必要参数');
    }

    const transfer = await this.inventoryTransferService.outBound({
      id,
      senderId,
      toDealerId,
      scannedItems,
      type,
      remark,
      logisticsNo,
      logisticsCompany,
      transferOrderNumber,
    });

    return this.ok(transfer);
  }

  /**
   * 撤销流转出库记录
   */
  @Post('/revokeOutBound')
  async revokeOutBound(@Body() body: any) {
    const { transferId } = body;
    const revokeId = this.ctx.admin.userId;

    // 验证必要参数
    if (!transferId) {
      throw new CoolCommException('缺少必要参数');
    }

    const transfer = await this.inventoryTransferService.revokeOutBound({
      transferId,
      revokeId,
    });

    return this.ok(transfer);
  }

  /**
   * 确认流转出库记录
   */
  @Post('/confirmTransfer')
  async confirmTransfer(@Body() body: any) {
    const { id } = body;
    const userId = this.ctx.admin.userId;
    const name = this.ctx.admin.name;
    const confirmTransfer = await this.inventoryTransferService.confirmInbound({
      id,
      receiverId: userId,
      receiverName: name,
    });
    return this.ok(confirmTransfer);
  }

  /**
   * 查询流转信息
   */
  @Post('/getTraceInfo')
  async getTraceInfo(@Body() body: any) {
    const { code } = body;
    const traceInfo = await this.inventoryTransferService.getTraceInfo({
      code,
    });
    return this.ok(traceInfo);
  }
}
