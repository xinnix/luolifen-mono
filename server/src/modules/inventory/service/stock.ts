import { Provide, Inject, Logger, ILogger } from '@midwayjs/core';
import { BaseService, CoolCommException } from '@cool-midway/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { QueryRunner, Repository } from 'typeorm';
import { InventoryStockEntity } from '../entity/stock';
import { ProductProductEntity } from '../../product/entity/product';
import { DealerDealerEntity } from '../../dealer/entity/dealer';
import { ConfConfEntity } from '../../globalConf/entity/conf';
import { InventoryAdjustEntity } from '../entity/adjust';
import { WarningWarningService } from '../../warning/service/warning';

/**
 * 库存服务
 *
 * 库存增减的唯一写入口。所有业务（流转出入库、撤销、快捷退货、销毁、售出、
 * 人工调整）必须通过本服务变更库存，并尽量在业务自身的 @CoolTransaction
 * 事务内传入 queryRunner 调用，保证库存与码状态同生共死。
 * 禁止再通过事件异步变更库存（事件为 fire-and-forget，失败会静默丢失）。
 */
@Provide()
export class InventoryStockService extends BaseService {
  @InjectEntityModel(InventoryStockEntity)
  inventoryStockEntity: Repository<InventoryStockEntity>;

  @InjectEntityModel(ProductProductEntity)
  productProductEntity: Repository<ProductProductEntity>;

  @InjectEntityModel(InventoryAdjustEntity)
  inventoryAdjustEntity: Repository<InventoryAdjustEntity>;

  @InjectEntityModel(DealerDealerEntity)
  dealerDealerEntity: Repository<DealerDealerEntity>;

  @InjectEntityModel(ConfConfEntity)
  confConfEntity: Repository<ConfConfEntity>;

  @Inject()
  warningWarningService: WarningWarningService;

  @Logger()
  logger: ILogger;

  /**
   * 人工库存调整
   */
  async adjust(params: any, operatorName: string) {
    const { id, adjustQuantity, reason } = params;

    // 查找库存记录
    const stock = await this.inventoryStockEntity.findOne({
      where: { id },
    });
    if (!stock) {
      this.logger.error('库存记录不存在', {
        id,
        adjustQuantity,
        reason,
      });
      throw new CoolCommException('库存记录不存在');
    }
    if (adjustQuantity > 0) {
      await this.handleStockIncrease(
        stock.dealerId,
        stock.productId,
        Math.abs(adjustQuantity),
        reason,
        operatorName
      );
    } else {
      await this.handleStockDecrease(
        stock.dealerId,
        stock.productId,
        Math.abs(adjustQuantity),
        operatorName,
        reason
      );
    }

    return true;
  }

  /**
   * 处理库存增加
   * @param queryRunner 业务事务的 queryRunner，传入则在同一事务内变更库存
   * @param options.accumulateTotal 是否累加累计存量 totalProductionQuantity
   *        （收货入库为 true；撤销回冲/快捷退货入库/恢复销毁等还原性入库为 false，
   *        与历史事件版本语义一致）
   */
  async handleStockIncrease(
    dealerId: number,
    productId: number,
    quantity: number,
    reason?: string,
    operatorName?: string,
    queryRunner?: QueryRunner,
    options?: { accumulateTotal?: boolean }
  ) {
    const manager = queryRunner
      ? queryRunner.manager
      : this.inventoryStockEntity.manager;

    let stock = await manager.findOne(this.inventoryStockEntity.target, {
      where: { dealerId, productId },
    });

    if (!stock) {
      // 把产品名称和产品编号包括经销商都写入 stock
      const product = await manager.findOne(this.productProductEntity.target, {
        where: { id: productId },
      });
      if (!product) {
        this.logger.error('产品不存在', {
          productId,
        });
        throw new CoolCommException('产品不存在');
      }
      const dealer = await manager.findOne(this.dealerDealerEntity.target, {
        where: { id: dealerId },
      });
      if (!dealer) {
        this.logger.error('经销商不存在', {
          dealerId,
        });
        throw new CoolCommException('经销商不存在');
      }

      stock = this.inventoryStockEntity.create({
        dealerId,
        productId,
        productName: product.name,
        productNo: product.productno,
        dealerName: dealer.name,
        currentStockQuantity: 0,
        minimumStockWarningValue: 0,
        // 必须显式初始化：缺省时 undefined += quantity 会得到 NaN，
        // save 生成 "SET total_production_quantity = NaN"，MySQL 报
        // "Unknown column 'NaN' in 'field list'" 并使整个收货事务回滚
        totalProductionQuantity: 0,
      });
    }

    const beforeStockQuantity = stock.currentStockQuantity;
    stock.currentStockQuantity += quantity;
    const accumulateTotal = options?.accumulateTotal ?? true;
    if (accumulateTotal) {
      // ?? 0 兜底：库存行 totalProductionQuantity 为 NULL 时避免产生 NaN
      stock.totalProductionQuantity =
        (stock.totalProductionQuantity ?? 0) + quantity;
    }
    await manager.save(this.inventoryStockEntity.target, stock);

    // 增加变动记录
    await manager.save(this.inventoryAdjustEntity.target, {
      dealerId,
      productId,
      adjustType: 1, // 入库
      adjustQuantity: quantity,
      beforeStockQuantity,
      afterStockQuantity: stock.currentStockQuantity,
      reason,
      createTime: new Date(),
      operatorId: 0, // 总部经销商ID
      operatorName: operatorName || '系统',
    });

    // 库存预警检查
    await this.checkWarning(stock, queryRunner);
  }

  /**
   * 处理库存减少
   * @param queryRunner 业务事务的 queryRunner，传入则在同一事务内变更库存
   */
  async handleStockDecrease(
    dealerId: number,
    productId: number,
    quantity: number,
    operatorName?: string,
    reason?: string,
    queryRunner?: QueryRunner
  ) {
    const manager = queryRunner
      ? queryRunner.manager
      : this.inventoryStockEntity.manager;

    const stock = await manager.findOne(this.inventoryStockEntity.target, {
      where: { dealerId, productId },
    });

    if (!stock) {
      this.logger.error('库存记录不存在', {
        dealerId,
        productId,
        requestedQuantity: quantity,
      });
      throw new CoolCommException('库存记录不存在');
    }

    const beforeStockQuantity = stock.currentStockQuantity;

    // 如果库存不足，记录警告日志
    if (stock.currentStockQuantity < quantity) {
      this.logger.warn('库存不足警告', {
        dealerId,
        productId,
        requestedQuantity: quantity,
        currentQuantity: stock.currentStockQuantity,
      });
    }

    // 更新库存，如果库存不足则设为0
    stock.currentStockQuantity = Math.max(
      0,
      stock.currentStockQuantity - quantity
    );
    await manager.save(this.inventoryStockEntity.target, stock);

    // 增加变动记录
    await manager.save(this.inventoryAdjustEntity.target, {
      dealerId,
      productId,
      adjustType: 2, // 出库
      adjustQuantity: quantity,
      beforeStockQuantity,
      afterStockQuantity: stock.currentStockQuantity,
      reason,
      createTime: new Date(),
      operatorId: 0, // 总部经销商ID
      operatorName: operatorName || '系统',
    });

    // 库存预警检查
    await this.checkWarning(stock, queryRunner);
  }

  /**
   * 库存预警检查（低库存/高库存）
   * 传入的 stock 为本次已更新的库存实体，经销商与全局配置不在业务事务内修改，
   * 用同一 manager 读取即可；queryRunner 透传给预警服务，使预警行与发件箱行同事务。
   */
  private async checkWarning(
    stock: InventoryStockEntity,
    queryRunner?: QueryRunner
  ) {
    // 获取经销商信息
    const dealer = await this.dealerDealerEntity.findOne({
      where: { id: stock.dealerId },
    });

    if (!dealer) {
      return;
    }

    // 获取全局配置
    const globalConf = await this.confConfEntity.findOne({
      where: {},
    });

    if (!globalConf) {
      return;
    }

    // 根据经销商级别确定预警阈值
    let lowStockThreshold: number;
    let highStockThreshold: number;

    // 根据经销商级别设置不同的阈值
    // dealer.level: 0-总部, 1-地区经销商, 2-门店
    if (dealer.level === 1) {
      // 地区经销商
      lowStockThreshold = globalConf.regionalDealerLowStockThreshold;
      highStockThreshold = globalConf.regionalDealerHighStockThreshold;
    } else if (dealer.level === 2) {
      // 门店
      lowStockThreshold = globalConf.storeLowStockThreshold;
      highStockThreshold = globalConf.storeHighStockThreshold;
    } else {
      // 总部或其他级别，使用地区经销商阈值作为默认值
      lowStockThreshold = globalConf.regionalDealerLowStockThreshold;
      highStockThreshold = globalConf.regionalDealerHighStockThreshold;
    }

    // 检查低库存预警
    if (stock.currentStockQuantity <= lowStockThreshold) {
      await this.warningWarningService.createWarning({
        dealerId: stock.dealerId,
        warningType: 'STOCK_LOW',
        level: 3,
        productName: stock.productName,
        detail: `产品${stock.productName}当前库存${
          stock.currentStockQuantity
        }，低于${
          dealer.level === 1
            ? '地区经销商'
            : dealer.level === 2
            ? '门店'
            : '总部'
        }预警值${lowStockThreshold}`,
        queryRunner,
      });
    }

    // 检查高库存预警
    if (stock.currentStockQuantity >= highStockThreshold) {
      await this.warningWarningService.createWarning({
        dealerId: stock.dealerId,
        warningType: 'STOCK_HIGH',
        level: 2,
        productName: stock.productName,
        detail: `产品${stock.productName}当前库存${
          stock.currentStockQuantity
        }，高于${
          dealer.level === 1
            ? '地区经销商'
            : dealer.level === 2
            ? '门店'
            : '总部'
        }预警值${highStockThreshold}`,
        queryRunner,
      });
    }
  }
}
