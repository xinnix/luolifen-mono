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
    fieldEq: ['status', 'type', 'exceptionStatus', 'brandId'],
    // 关键字筛选不再用 keyWordLikeFields：keyWord 在 where 中智能路由
    // （码格式 → 按码追踪，否则 → 经销商名称/流转单号模糊查询，见 InventoryTransferService.buildKeyWordCondition）
    where: async ctx => {
      // 获取body参数
      const {
        startTime,
        endTime,
        fromDealerId,
        toDealerId,
        scopeDealerId,
        keyWord,
      } = ctx.request.body;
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

      // 关键字智能路由：产品码/箱码格式 → 按码追踪；其他 → 经销商名称/流转单号模糊查询
      if (keyWord != null && String(keyWord).trim() !== '') {
        const kwCond = await transferService.buildKeyWordCondition(
          String(keyWord)
        );
        if (kwCond) {
          conditions.push(kwCond);
        }
      }

      // 辖区货流总览：收货方或发货方是「辖区内门店」的所有流转单，且发货方/收货方都不是当前经销商自身。
      // 门店范围由 expandDealerStoreScopeForQuery 展开（不含自身）；无下辖门店（如门店自身）则返回空。
      // 注意：OR 必须整体加外层括号，否则与 fieldEq(status/type/brandId) 拼接后优先级错乱，其余筛选会失效
      if (scopeDealerId != null && scopeDealerId !== '') {
        const scopeSelf = Number(scopeDealerId);
        const storeIds = await transferService.expandDealerStoreScopeForQuery(
          scopeDealerId
        );
        if (storeIds.length === 0) {
          conditions.push(['1 = 0', {}]); // 无下辖门店 → 辖区货流为空
        } else {
          const buildStoreIn = (column: string, keyPrefix: string) => {
            const placeholders = storeIds
              .map((_, index) => `:${keyPrefix}${index}`)
              .join(', ');
            const params = storeIds.reduce((acc: any, id, index) => {
              acc[`${keyPrefix}${index}`] = id;
              return acc;
            }, {});
            return [`${column} IN (${placeholders})`, params];
          };
          const storeFrom = buildStoreIn('a.fromDealerId', 'scopeFrom');
          const storeTo = buildStoreIn('a.toDealerId', 'scopeTo');
          // 注意：:scopeSelf 若在 SQL 里出现两次，cool-midway 的 page 会把参数按 key 只推一次，
          // 与 TypeORM 按出现次数渲染的 ? 数量错位，导致 LIMIT 等后续参数整体错位报错。
          // 因此同一经销商 id 用两个不同命名参数绑定。
          conditions.push([
            `((${storeFrom[0]}) OR (${storeTo[0]})) AND a.fromDealerId != :scopeSelfFrom AND a.toDealerId != :scopeSelfTo`,
            {
              ...storeFrom[1],
              ...storeTo[1],
              scopeSelfFrom: scopeSelf,
              scopeSelfTo: scopeSelf,
            },
          ]);
        }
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
    const {
      id,
      receiptMode,
      underScannedCodes,
      extraCodes,
      exceptionDescription,
    } = body;
    const userId = this.ctx.admin.userId;
    const name = this.ctx.admin.name;
    const confirmTransfer = await this.inventoryTransferService.confirmInbound({
      id,
      receiverId: userId,
      receiverName: name,
      receiptMode,
      underScannedCodes,
      extraCodes,
      exceptionDescription,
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
      exceptionDescription,
      underScannedCodes,
      extraCodes,
      receiptMode,
    } = body;
    const userId = this.ctx.admin.userId;
    const userName = this.ctx.admin.name;

    if (!id) {
      throw new CoolCommException('缺少流转单ID');
    }

    // 该接口即"确认收货并上报异常"，调用时必须有异常描述
    if (!exceptionDescription || exceptionDescription.trim().length === 0) {
      throw new CoolCommException('请描述异常情况');
    }

    const result = await this.inventoryTransferService.confirmInboundWithException({
      id,
      receiverId: userId,
      receiverName: userName,
      remark,
      exceptionDescription: exceptionDescription?.trim(),
      underScannedCodes: underScannedCodes || [],
      extraCodes: extraCodes || [],
      receiptMode,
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
    const { code, brandId } = body;
    const traceInfo = await this.inventoryTransferService.getTraceInfo({
      code,
      brandId,
      adminUserId: this.ctx.admin.userId,
    });
    return this.ok(traceInfo);
  }

  /**
   * 查询待解决的挂起产品码
   */
  @Post('/exceptionPendingCodes')
  async exceptionPendingCodes(@Body() body: any) {
    const { transferId } = body;
    if (!transferId) {
      throw new CoolCommException('缺少流转单ID');
    }
    const result = await this.inventoryTransferService.exceptionPendingCodes({
      transferId,
    });
    return this.ok(result);
  }

  /**
   * 解决流转单异常（逐码方案）
   */
  @Post('/resolveException')
  async resolveException(@Body() body: any) {
    const { transferId, resolveRemark, missingResolutions, extraResolutions } =
      body;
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
      missingResolutions,
      extraResolutions,
    });

    return this.ok(result);
  }
}
