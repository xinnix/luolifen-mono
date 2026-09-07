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
  // 小程序端仅使用 outBound/revokeOutBound/confirmTransfer/page 等自定义接口,
  // 不暴露 add/delete/update:删除/编辑流转单只能走后台且受 service 层校验约束
  api: ['info', 'list', 'page'],
  entity: InventoryTransferEntity,
  service: InventoryTransferService,
  pageQueryOp: {
    fieldEq: ['status', 'fromDealerId', 'toDealerId'],
    keyWordLikeFields: ['transferOrderNumber', 'fromDealerName'],
    where: async ctx => {
      // 获取body参数
      const { startTime, endTime, statusList } = ctx.request.body;
      const conditions = [];

      // 时间范围查询
      if (startTime && endTime) {
        conditions.push(['a.createTime >= :startTime', { startTime }]);
        conditions.push(['a.createTime <= :endTime', { endTime }]);
      }

      // 状态列表查询（支持多状态筛选）
      if (statusList && Array.isArray(statusList) && statusList.length > 0) {
        // 手动构建IN查询条件，避免TypeORM的IN语法问题
        const statusPlaceholders = statusList
          .map((_, index) => `:status${index}`)
          .join(', ');
        const statusParams = statusList.reduce((params, status, index) => {
          params[`status${index}`] = status;
          return params;
        }, {});
        conditions.push([`a.status IN (${statusPlaceholders})`, statusParams]);
      }

      return conditions;
    },
  },
  listQueryOp: {
    fieldEq: ['status', 'type', 'fromDealerId', 'toDealerId'],
    fieldLike: [
      { column: 'a.toDealerName', requestParam: 'toDealerName' },
      { column: 'a.transferOrderNumber', requestParam: 'keyWord' },
      { column: 'a.fromDealerName', requestParam: 'keyWord' },
    ],
    where: async ctx => {
      // 获取body参数
      const { startTime, endTime, statusList } = ctx.request.body;
      const conditions = [];

      // 时间范围查询
      if (startTime && endTime) {
        conditions.push(['a.createTime >= :startTime', { startTime }]);
        conditions.push(['a.createTime <= :endTime', { endTime }]);
      }

      // 状态列表查询（支持多状态筛选）
      if (statusList && Array.isArray(statusList) && statusList.length > 0) {
        // 手动构建IN查询条件，避免TypeORM的IN语法问题
        const statusPlaceholders = statusList
          .map((_, index) => `:status${index}`)
          .join(', ');
        const statusParams = statusList.reduce((params, status, index) => {
          params[`status${index}`] = status;
          return params;
        }, {});
        conditions.push([`a.status IN (${statusPlaceholders})`, statusParams]);
      }

      return conditions;
    },
  },
})
export class AppInventoryTransferController extends BaseController {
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
    // 优先使用中间件从数据库读取的最新关联管理员 ID（token 中的 adminId 可能已过期），其次回退到 token 里的值
    const senderId = this.ctx.staffAdminId ?? this.ctx.staff.adminId;

    // 验证必要参数
    if (!toDealerId) {
      throw new CoolCommException('缺少必要参数');
    }

    // 出库操作员身份校验：staff 关联的管理员账号缺失（未绑定 / 账号被删除 / token 陈旧）
    // 提前给出明确提示，避免落到 service 层变成难定位的“出库方不存在”
    if (!senderId || this.ctx.staffAdminMissing) {
      throw new CoolCommException(
        '出库方账号异常：当前员工未绑定有效的管理员账号，或登录信息已过期，请重新登录/重新绑定后重试'
      );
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
    const revokeId = this.ctx.staff.adminId;

    // 验证必要参数
    if (!transferId) {
      throw new CoolCommException('缺少必要参数');
    }

    const result = await this.inventoryTransferService.revokeOutBound({
      transferId,
      revokeId,
      toStatus,
    });

    // 在事务提交后发送事件:恢复源经销商库存(与 admin 端对齐,
    // 缺失该事件会导致小程序撤销出库后源经销商库存不回补)
    await this.coolEventManager.emit('inventory.transfer.revoke', result);

    return this.ok(result);
  }

  /**
   * 确认流转出库记录
   */
  @Post('/confirmTransfer')
  async confirmTransfer(@Body() body: any) {
    const {
      id,
      receiptMode,
      underScannedCodes,
      extraCodes,
      exceptionDescription,
    } = body;
    const userId = this.ctx.staff.adminId;
    const name = this.ctx.staff.adminName;
    const confirmTransfer = await this.inventoryTransferService.confirmInbound({
      id,
      receiverId: userId,
      receiverName: name,
      receiptMode,
      underScannedCodes,
      extraCodes,
      exceptionDescription,
    });
    await this.coolEventManager.emit(
      'inventory.transfer.inbound',
      confirmTransfer
    );

    return this.ok(confirmTransfer);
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
      brandId,
      brandName,
    } = body;
    const operatorId = this.ctx.staff.adminId;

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
      brandId,
      brandName,
    });

    // 快捷退货为整单确认性质，标记收货方式
    transfer.receiptMode = 'manual-confirm';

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
    const { code } = body;
    const traceInfo = await this.inventoryTransferService.getTraceInfo({
      code,
      adminUserId: this.ctx.staff?.adminId,
    });
    return this.ok(traceInfo);
  }

  /**
   * 上报收货异常
   */
  @Post('/reportException')
  async reportException(@Body() body: any) {
    const { transferId, description, underScannedCodes, extraCodes } = body;
    const reporterId = this.ctx.staff.adminId;
    const reporterName = this.ctx.staff.adminName;

    // 验证必要参数
    if (!transferId || !description) {
      throw new CoolCommException('缺少必要参数');
    }

    const result = await this.inventoryTransferService.reportException({
      transferId,
      description,
      reporterId,
      reporterName,
      underScannedCodes,
      extraCodes,
    });

    return this.ok(result);
  }
}
