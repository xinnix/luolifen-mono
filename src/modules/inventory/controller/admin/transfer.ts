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
    fieldEq: ['status', 'type', 'hasException', 'exceptionStatus', 'brandId'],
    keyWordLikeFields: [
      'transferOrderNumber',
      'toDealerName',
      'fromDealerName',
    ],
    where: async ctx => {
      // 获取body参数
      const { startTime, endTime, fromDealerId, toDealerId } = ctx.request.body;
      const conditions = [
        // 满足条件才会执行
        ['a.createTime >= :startTime', { startTime }, startTime && endTime],
        ['a.createTime <= :endTime', { endTime }, startTime && endTime],
      ];

      // 经销商范围：区域经销商（level=1）展开为自身 + 下辖门店，
      // 使其在出库/入库列表能看到下辖门店的单据
      const transferService = await ctx.requestContext.getAsync(
        InventoryTransferService
      );
      const buildDealerCondition = async (
        column: string,
        dealerId: any,
        keyPrefix: string
      ) => {
        const ids = await transferService.expandDealerScopeForQuery(
          Number(dealerId)
        );
        const placeholders = ids
          .map((_, index) => `:${keyPrefix}${index}`)
          .join(', ');
        const params = ids.reduce((acc: any, id, index) => {
          acc[`${keyPrefix}${index}`] = id;
          return acc;
        }, {});
        return [`${column} IN (${placeholders})`, params];
      };

      if (fromDealerId != null && fromDealerId !== '') {
        conditions.push(
          await buildDealerCondition(
            'a.fromDealerId',
            fromDealerId,
            'fromDealerId'
          )
        );
      }
      if (toDealerId != null && toDealerId !== '') {
        conditions.push(
          await buildDealerCondition(
            'a.toDealerId',
            toDealerId,
            'toDealerId'
          )
        );
      }

      return conditions;
    },
  },
})
export class AdminInventoryTransferController extends BaseController {
  @Inject()
  inventoryTransferService: InventoryTransferService;

  @Inject()
  coolEventManager: CoolEventManager;

  @Inject()
  ctx;

  /**
   * 创建流转出库记录
   */
  @Post('/outBound')
  async outBound(@Body() body: any) {
    const {
      id,
      fromDealerId,
      toDealerId,
      scannedItems,
      type,
      remark,
      logisticsNo,
      logisticsCompany,
      transferOrderNumber,
      brandId,
      brandName,
    } = body;
    const senderId = this.ctx.admin.userId;

    // 验证必要参数
    if (!toDealerId) {
      throw new CoolCommException('缺少必要参数');
    }

    const transfer = await this.inventoryTransferService.outBound({
      id,
      fromDealerId,
      senderId,
      toDealerId,
      scannedItems,
      type,
      remark,
      logisticsNo,
      logisticsCompany,
      transferOrderNumber,
      brandId,
      brandName,
    });

    // 在事务提交后发送事件
    await this.coolEventManager.emit('inventory.transfer.outbound', transfer);

    return this.ok(transfer);
  }

  /**
   * 撤销流转出库记录
   */
  @Post('/revokeOutBound')
  async revokeOutBound(@Body() body: any) {
    const { transferId, toStatus } = body;
    const revokeId = this.ctx.admin.userId;

    // 验证必要参数
    if (!transferId) {
      throw new CoolCommException('缺少必要参数');
    }

    const result = await this.inventoryTransferService.revokeOutBound({
      transferId,
      revokeId,
      toStatus,
    });

    // 在事务提交后记录日志
    await this.coolEventManager.emit('inventory.transfer.revoke', result);

    return this.ok(result);
  }

  /**
   * 撤销快捷退货转运单
   */
  @Post('/revokeQuickReturn')
  async revokeQuickReturn(@Body() body: any) {
    const { transferId } = body;
    const revokeId = this.ctx.admin.userId;

    // 验证必要参数
    if (!transferId) {
      throw new CoolCommException('缺少必要参数');
    }

    const result = await this.inventoryTransferService.revokeQuickReturn({
      transferId,
      revokeId,
    });

    return this.ok(result);
  }

  /**
   * 快捷退货入库确认流转出库记录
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

    // 在事务提交后发送事件
    await this.coolEventManager.emit(
      'inventory.transfer.inbound',
      confirmTransfer
    );

    return this.ok(confirmTransfer);
  }

  /**
   * 确认收货（含异常上报）
   * 将确认收货和异常上报合并为一次操作
   */
  @Post('/confirmInboundWithException')
  async confirmInboundWithException(@Body() body: any) {
    const {
      id,
      remark,
      hasException,
      exceptionDescription,
      underScannedCodes,
      extraCodes,
    } = body;
    const userId = this.ctx.admin.userId;
    const userName = this.ctx.admin.name;

    if (!id) {
      throw new CoolCommException('缺少流转单ID');
    }

    // 如果有异常，验证异常描述
    if (hasException && (!exceptionDescription || exceptionDescription.trim().length === 0)) {
      throw new CoolCommException('请描述异常情况');
    }

    const result = await this.inventoryTransferService.confirmInboundWithException({
      id,
      receiverId: userId,
      receiverName: userName,
      remark,
      hasException,
      exceptionDescription: exceptionDescription?.trim(),
      underScannedCodes: underScannedCodes || [],
      extraCodes: extraCodes || [],
    });

    // 在事务提交后发送事件
    await this.coolEventManager.emit('inventory.transfer.inbound', result);

    return this.ok(result);
  }

  /**
   * 快捷退货入库
   * 从源经销商出库并自动确认收货入库到当前经销商
   */
  @Post('/quickReturnInbound')
  async quickReturnInbound(@Body() body: any) {
    const {
      fromDealerId,
      scannedItems,
      remark,
      logisticsNo,
      logisticsCompany,
      transferOrderNumber,
    } = body;
    const operatorId = this.ctx.admin.userId;

    // 验证必要参数
    if (!fromDealerId) {
      throw new CoolCommException('缺少源经销商参数');
    }
    if (!scannedItems || scannedItems.length === 0) {
      throw new CoolCommException('缺少扫码商品数据');
    }

    const transfer = await this.inventoryTransferService.quickReturnInbound({
      fromDealerId,
      scannedItems,
      remark,
      operatorId,
      logisticsNo,
      logisticsCompany,
      transferOrderNumber,
    });

    // 发送快捷退货完成事件
    await this.coolEventManager.emit(
      'inventory.transfer.quickReturn',
      transfer
    );

    return this.ok(transfer);
  }

  /**
   * 查询流转信息
   */
  @Post('/getTraceInfo')
  async getTraceInfo(@Body() body: any) {
    const { code, brandId } = body;
    const traceInfo = await this.inventoryTransferService.getTraceInfo({
      code,
      brandId,
      adminUserId: this.ctx.admin.userId,
    });
    return this.ok(traceInfo);
  }

  /**
   * 上报收货异常
   */
  @Post('/reportException')
  async reportException(@Body() body: any) {
    const { transferId, description, underScannedCodes, extraCodes } = body;
    const userId = this.ctx.admin.userId;
    const userName = this.ctx.admin.name;

    // 验证必要参数
    if (!transferId) {
      throw new CoolCommException('缺少流转单ID');
    }
    if (!description || description.trim().length === 0) {
      throw new CoolCommException('请描述异常情况');
    }

    const result = await this.inventoryTransferService.reportException({
      transferId,
      description: description.trim(),
      reporterId: userId,
      reporterName: userName,
      underScannedCodes: underScannedCodes || [],
      extraCodes: extraCodes || [],
    });

    return this.ok(result);
  }

  /**
   * 解决流转单异常
   */
  @Post('/resolveException')
  async resolveException(@Body() body: any) {
    const { transferId, resolveRemark } = body;
    const resolverId = this.ctx.admin.userId;
    const resolverName = this.ctx.admin.name;

    if (!transferId) {
      throw new CoolCommException('缺少流转单ID');
    }

    const result = await this.inventoryTransferService.resolveException({
      transferId,
      resolverId,
      resolverName,
      resolveRemark,
    });

    return this.ok(result);
  }
}
