import { Inject, Provide, Schedule, CommonSchedule } from '@midwayjs/core';
import { ILogger } from '@midwayjs/logger';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { Repository, LessThan } from 'typeorm';
import { InventoryTransferEntity } from '../entity/transfer';
import { ConfConfEntity } from '../../globalConf/entity/conf';
import { InventoryTransferService } from '../service/transfer';
import { CoolEventManager } from '@cool-midway/core';
/**
 * 库存流转定时任务
 */
@Provide()
@Schedule({
  cron: '0 * * * *', // 每小时执行一次
  type: 'worker',
})
export class InventoryTransferSchedule implements CommonSchedule {
  @InjectEntityModel(InventoryTransferEntity)
  transferEntity: Repository<InventoryTransferEntity>;

  @InjectEntityModel(ConfConfEntity)
  confEntity: Repository<ConfConfEntity>;

  @Inject()
  inventoryTransferService: InventoryTransferService;

  @Inject()
  coolEventManager: CoolEventManager;

  @Inject()
  logger: ILogger;

  /**
   * 检查转运单自动收货
   * 定时任务执行方法
   */
  async exec() {
    try {
      this.logger.info('开始检查转运单自动收货任务');

      // 获取全局配置中的自动收货时长
      const globalConfig = await this.confEntity.findOne({
        where: {},
        order: { id: 'DESC' },
      });

      if (!globalConfig || !globalConfig.confirmTransferInDays) {
        this.logger.warn('未找到全局配置或自动收货时长配置，跳过自动收货检查');
        return;
      }

      const confirmDays = globalConfig.confirmTransferInDays;
      this.logger.info(`自动收货时长配置: ${confirmDays} 天`);

      // 计算超期时间点
      const expireTime = new Date();
      expireTime.setDate(expireTime.getDate() - confirmDays);

      // 查询超期未确认的转运单
      const expiredTransfers = await this.transferEntity.find({
        where: {
          status: 0, // 流转中状态
          transferStartTime: LessThan(expireTime),
        },
      });

      this.logger.info(`找到 ${expiredTransfers.length} 个超期转运单`);

      // 处理每个超期转运单
      for (const transfer of expiredTransfers) {
        try {
          await this.autoConfirmTransfer(transfer, confirmDays);
        } catch (error) {
          this.logger.error(
            `自动确认转运单失败，转运单ID: ${transfer.id}，错误:`,
            error
          );
        }
      }

      this.logger.info('转运单自动收货任务完成');
    } catch (error) {
      this.logger.error('转运单自动收货任务执行失败:', error);
    }
  }

  /**
   * 自动确认转运单
   * @param transfer 转运单实体
   * @param confirmDays 配置的自动收货天数
   */
  private async autoConfirmTransfer(
    transfer: InventoryTransferEntity,
    confirmDays: number
  ) {
    try {
      this.logger.info(
        `开始自动确认转运单，ID: ${transfer.id}，流转单号: ${transfer.transferOrderNumber}`
      );

      // 构造自动确认的备注信息
      const autoRemark = `系统自动确认收货（超过${confirmDays}天未手动确认）`;
      const originalRemark = transfer.remark || '';
      const newRemark = originalRemark
        ? `${originalRemark}；${autoRemark}`
        : autoRemark;

      // 调用转运单服务的确认入库方法
      // 注意：这里需要根据实际的服务方法调整参数
      const confirmedTransfer =
        await this.inventoryTransferService.confirmInbound({
          id: transfer.id,
          receiverId: 0,
          receiverName: '系统自动确认',
          remark: newRemark,
          receiptMode: 'auto',
        });
      this.coolEventManager.emit(
        'inventory.transfer.inbound',
        confirmedTransfer
      );

      this.logger.info(
        `转运单自动确认成功，ID: ${transfer.id}，流转单号: ${transfer.transferOrderNumber}`
      );
    } catch (error) {
      this.logger.error(
        `转运单自动确认失败，ID: ${transfer.id}，流转单号: ${transfer.transferOrderNumber}，错误:`,
        error
      );
      throw error;
    }
  }
}
