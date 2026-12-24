import { Inject, Provide, Logger } from '@midwayjs/core';
import {
  BaseService,
  CoolCommException,
  CoolTransaction,
} from '@cool-midway/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { In, Like, QueryRunner, Repository } from 'typeorm';
import { InventoryTransferEntity } from '../entity/transfer';
import { ItemCodeCodeEntity } from '../../itemcode/entity/code';
import { ItemCodeVerifyFlowEntity } from '../../itemcode/entity/verify_flow';
import { ItemCodeVerifyLogEntity } from '../../itemcode/entity/verifylog';
import { ConfConfEntity } from '../../globalConf/entity/conf';
import { CoolEventManager } from '@cool-midway/core';
import { InventoryStockEntity } from '../entity/stock';
import { InventoryAdjustEntity } from '../entity/adjust';
import { InventoryReturnRecordsEntity } from '../entity/returnRecords';
import { DealerDealerEntity } from '../../dealer/entity/dealer';
import { BaseSysUserEntity } from '../../base/entity/sys/user';
import { ItemCodePackLogEntity } from '../../itemcode/entity/packlog';
import { UserInfoEntity } from '../../user/entity/info';
import { ProductProductEntity } from '../../product/entity/product';
import { ILogger } from '@midwayjs/logger';
import { InventoryStockService } from './stock';
import { MallOutboxService } from '../../mall/service/outbox';
import { OUTBOX_EVENT_TYPES } from '../../mall/open_mall_contract';
// import { InventoryTransferDetailEntity } from '../entity/transferDetail';

/**
 * 流转状态枚举
 */
enum TransferStatus {
  IN_TRANSIT = 0, // 流转中
  COMPLETED = 1, // 已完成
  STAGING = 2, // 暂存中
  REVOKED = 3, // 已撤销
}

/**
 * 流转类型枚举
 */
enum TransferType {
  NORMAL = 0, // 正常
  RETURN = 1, // 退货
  ALLOCATION = 2, // 调拨
}

/**
 * 箱码状态枚举
 */
enum BoxStatus {
  PACKED = 1, // 整箱
  UNPACKED = 2, // 拆箱
}

/**
 * 经销商类型枚举
 */
enum DealerType {
  HEADQUARTERS = 1, // 总部
}

/**
 * 码流转状态枚举
 */
enum CodeTransferStatus {
  IN_WAREHOUSE = 0, // 在仓库
  IN_TRANSIT = 1, // 在途
}

/**
 * 包装状态枚举
 */
enum PackStatus {
  PACKED = 1, // 已打包
  UNPACKED = 2, // 已拆包
}

/**
 * 箱码格式：X + 年月日(6位) + 字母(2位) + 序列号(4位)
 * 产品码固定 8 位、米多码 8 位数字，长度即互斥
 */
const BOX_CODE_PATTERN = /^X\d{6}[A-Z]{2}\d{4}$/;

/**
 * 扫描项类型
 */
interface ScannedItem {
  type: 'box' | 'product';
  code: string;
  status?: BoxStatus;
  productId?: number;
  productName?: string;
  catNumber?: string;
  productCodes?: string[];
}

/**
 * 出库参数接口
 */
interface OutBoundParams {
  id?: number;
  toDealerId: number;
  scannedItems: ScannedItem[];
  type: TransferType;
  remark?: string;
  senderId: number;
  logisticsNo?: string;
  logisticsCompany?: string;
  transferOrderNumber: string;
  brandId?: number;
  brandName?: string;
}

/**
 * 产品统计信息
 */
interface ProductStat {
  productName: string;
  packedBoxCount: number;
  unpackedProductCount: number;
  totalProductCount: number;
  catNumber: string;
}

/**
 * 产品统计映射
 */
interface ProductStats {
  [productId: string]: ProductStat;
}

/**
 * 库存流转
 */
@Provide()
export class InventoryTransferService extends BaseService {
  @InjectEntityModel(InventoryTransferEntity)
  transferEntity: Repository<InventoryTransferEntity>;

  // @InjectEntityModel(InventoryTransferDetailEntity)
  // transferDetailEntity: Repository<InventoryTransferDetailEntity>;

  @InjectEntityModel(DealerDealerEntity)
  dealerDealerEntity: Repository<DealerDealerEntity>;

  @InjectEntityModel(InventoryStockEntity)
  stockEntity: Repository<InventoryStockEntity>;

  @InjectEntityModel(InventoryStockEntity)
  inventoryStockEntity: Repository<InventoryStockEntity>;

  @InjectEntityModel(ItemCodeCodeEntity)
  itemCodeCodeEntity: Repository<ItemCodeCodeEntity>;

  @InjectEntityModel(BaseSysUserEntity)
  baseSysUserEntity: Repository<BaseSysUserEntity>;

  @InjectEntityModel(ItemCodePackLogEntity)
  itemCodePacklogEntity: Repository<ItemCodePackLogEntity>;

  @InjectEntityModel(UserInfoEntity)
  userInfoEntity: Repository<UserInfoEntity>;

  @InjectEntityModel(ProductProductEntity)
  productProdectEntity: Repository<ProductProductEntity>;

  @InjectEntityModel(ItemCodeVerifyFlowEntity)
  itemCodeVerifyFlowEntity: Repository<ItemCodeVerifyFlowEntity>;

  @InjectEntityModel(ItemCodeVerifyLogEntity)
  itemCodeVerifyLogEntity: Repository<ItemCodeVerifyLogEntity>;

  @InjectEntityModel(InventoryAdjustEntity)
  inventoryAdjustEntity: Repository<InventoryAdjustEntity>;

  @InjectEntityModel(InventoryReturnRecordsEntity)
  inventoryReturnRecordEntity: Repository<InventoryReturnRecordsEntity>;

  @Inject()
  coolEventManager: CoolEventManager;

  @Inject()
  inventoryStockService: InventoryStockService;

  @Inject()
  mallOutboxService: MallOutboxService;

  @Logger()
  logger: ILogger;

  /**
   * 删除流转单(重写:仅暂存单可删,且单内码不得在途)
   * 流转中/已完成的单据一旦被物理删除,产品码会永久卡在"转运中"、
   * 库存变动记录(reason 文本中的流转单号)也会悬空引用
   * 门禁检查与物理删除包进同一事务并对单据行加写锁(FOR UPDATE):
   * 消除"检查通过→删除落库"间隙被并发的 outBound 抢先落库的窗口——
   * 出库事务会在行锁上排队:删除先提交则出库 findOne 落空抛"流转记录不存在"整体回滚;
   * 出库先提交则下方门禁读到流转中状态拒删
   */
  @CoolTransaction({ isolation: 'SERIALIZABLE' })
  async delete(ids: any, queryRunner?: QueryRunner) {
    const idList = (Array.isArray(ids) ? ids : String(ids).split(','))
      .map(id => Number(id))
      .filter(id => !isNaN(id));
    if (idList.length === 0) {
      return;
    }
    // 正常经控制器调用时切面必注入 queryRunner;回退分支仅为类型兜底
    const manager = queryRunner
      ? queryRunner.manager
      : this.transferEntity.manager;
    // 行锁读取:锁住单据行后再做门禁检查,检查结论对并发出库保持有效
    const transfers = await manager.find(InventoryTransferEntity, {
      where: { id: In(idList) },
      lock: { mode: 'pessimistic_write' },
    });
    const notStaging = transfers.filter(
      t => t.status !== TransferStatus.STAGING
    );
    if (notStaging.length > 0) {
      throw new CoolCommException(
        '仅暂存中的流转单可删除,流转中/已完成/已撤销的单据不可删除'
      );
    }

    // 纵深防御:暂存单内的码若已在途(转运中),需要区分在途状态的归属后再放行/拦截:
    // - 若码在途由其他流转中单据持有(如本暂存单是陈旧草稿,码已经由另一张单发出),
    //   或处于收货异常挂起(归属异常流转单),删除本暂存单不会改变码的流转状态,放行;
    // - 若在途码没有任何其他单据认领,说明单据与码状态脱节(如历史事故残留),
    //   删除会让码永久卡"转运中",仍禁止删除
    const stagedCodeMap = new Map<string, string[]>();
    const allStagedCodes = new Set<string>();
    for (const transfer of transfers) {
      const codes = this.expandClaimedCodes(transfer.scannedMetadata);
      if (codes.length === 0) continue;
      stagedCodeMap.set(transfer.transferOrderNumber, codes);
      codes.forEach(code => allStagedCodes.add(code));
    }
    if (stagedCodeMap.size > 0) {
      const inTransitRows = await manager.find(this.itemCodeCodeEntity.target, {
        where: {
          codeValue: In(Array.from(allStagedCodes)),
          transferStatus: CodeTransferStatus.IN_TRANSIT,
        },
        select: ['codeValue', 'exceptionPending', 'exceptionTransferId'],
      });
      if (inTransitRows.length > 0) {
        const inTransitSet = new Set(inTransitRows.map(r => r.codeValue));
        const ownedCodes = new Set<string>();
        // 其他流转中单据认领的码(扫描明细箱码展开 + productCodes 列)
        const activeTransfers = await manager.find(
          this.transferEntity.target,
          {
            where: { status: TransferStatus.IN_TRANSIT },
            select: ['id', 'scannedMetadata', 'productCodes'],
          }
        );
        for (const active of activeTransfers) {
          if (idList.includes(active.id)) continue;
          for (const code of this.expandClaimedCodes(active.scannedMetadata)) {
            ownedCodes.add(code);
          }
          for (const code of active.productCodes || []) {
            ownedCodes.add(code);
          }
        }
        // 收货异常挂起码:在途状态归属其异常流转单
        const exceptionTransferIds = Array.from(
          new Set(
            inTransitRows
              .filter(
                r =>
                  r.exceptionPending === 1 &&
                  r.exceptionTransferId != null &&
                  !idList.includes(r.exceptionTransferId)
              )
              .map(r => r.exceptionTransferId)
          )
        );
        if (exceptionTransferIds.length > 0) {
          const exceptionTransfers = await manager.find(
            this.transferEntity.target,
            {
              where: { id: In(exceptionTransferIds) },
              select: ['id'],
            }
          );
          const validExceptionIds = new Set(exceptionTransfers.map(t => t.id));
          for (const row of inTransitRows) {
            if (
              row.exceptionPending === 1 &&
              row.exceptionTransferId != null &&
              validExceptionIds.has(row.exceptionTransferId)
            ) {
              ownedCodes.add(row.codeValue);
            }
          }
        }
        for (const [orderNumber, codes] of stagedCodeMap) {
          const uncovered = codes.filter(
            code => inTransitSet.has(code) && !ownedCodes.has(code)
          );
          if (uncovered.length > 0) {
            throw new CoolCommException(
              `流转单 ${orderNumber} 内产品码 ${uncovered.join(',')} 处于转运中且无其他流转单认领,数据状态异常,禁止删除,请联系管理员处理`
            );
          }
        }
      }
    }

    // 归档到回收站(复用基类软删除事件,recycle 监听端落 recycle_data)
    await this.softDelete(idList);
    // 事务内物理删除:行锁在手,删除的必然还是门禁检查时的暂存单
    await manager.delete(InventoryTransferEntity, idList);
  }

  /**
   * 更新流转单(重写:字段白名单防护)
   * - 暂存单:允许草稿字段更新,状态锁定为暂存;写入用条件更新
   *   (UPDATE ... WHERE id AND status=暂存) 原子执行,消除"读到暂存→写入
   *   落库"间隙被并发的 outBound 抢先落库、自动保存仍把单据打回暂存的窗口
   *   (2026-09 事故形态)
   * - 非暂存单:仅允许补录物流信息;用定向更新只写物流字段,不走基类的
   *   整行 save(陈旧快照回写会把并发变成的已完成/已撤销状态覆盖回去)
   * 防止把流转中/已完成的单据通过 update 打回暂存(会让在途码与单据状态脱节)
   */
  async update(param: any) {
    if (Array.isArray(param)) {
      throw new CoolCommException('流转单不支持批量更新');
    }
    const transfer = await this.transferEntity.findOneBy({
      id: param.id,
    });
    if (!transfer) {
      throw new CoolCommException('流转单不存在');
    }
    if (transfer.status === TransferStatus.STAGING) {
      // 只取实体已有列,过滤前端多余键(查询构建器 SET 未知列会直接报错);
      // status 不放行——状态强制锁定为暂存,防止请求把暂存单改成其他状态
      const columnNames = this.transferEntity.metadata.columns.map(
        c => c.propertyName
      );
      const payload: any = { status: TransferStatus.STAGING };
      for (const key of Object.keys(param)) {
        if (
          key !== 'id' &&
          key !== 'createTime' &&
          key !== 'status' &&
          columnNames.includes(key)
        ) {
          payload[key] = param[key];
        }
      }
      payload.updateTime = new Date();
      // 条件更新:仅当单据仍为暂存时写入;并发的 outBound 先落库则影响行数为 0
      const result = await this.transferEntity
        .createQueryBuilder()
        .update(InventoryTransferEntity)
        .set(payload)
        .where('id = :id AND status = :status', {
          id: param.id,
          status: TransferStatus.STAGING,
        })
        .execute();
      if (!result.affected) {
        throw new CoolCommException('单据状态已变更,请刷新后重试');
      }
      return;
    }
    const allowedKeys = ['id', 'logisticsNo', 'logisticsCompany'];
    const illegalKeys = Object.keys(param).filter(
      key => !allowedKeys.includes(key)
    );
    if (illegalKeys.length > 0) {
      throw new CoolCommException(
        '仅暂存中的流转单可编辑,流转中的单据仅支持更新物流信息'
      );
    }
    // 定向更新:仅写物流字段,不触碰状态与其余列
    const payload: any = { updateTime: new Date() };
    if ('logisticsNo' in param) {
      payload.logisticsNo = param.logisticsNo;
    }
    if ('logisticsCompany' in param) {
      payload.logisticsCompany = param.logisticsCompany;
    }
    const result = await this.transferEntity
      .createQueryBuilder()
      .update(InventoryTransferEntity)
      .set(payload)
      .where('id = :id', { id: param.id })
      .execute();
    if (!result.affected) {
      // 与旧基类 upsert:'save' 的 findOne 落空抛错行为对齐
      throw new CoolCommException('流转单不存在');
    }
  }

  /**
   * 快捷退货入库
   * 从源经销商出库并自动确认收货入库到当前经销商
   */
  @CoolTransaction({ isolation: 'SERIALIZABLE' })
  async quickReturnInbound(params: any, queryRunner?: QueryRunner) {
    const {
      fromDealerId,
      scannedItems,
      remark,
      operatorId,
      logisticsNo,
      logisticsCompany,
      transferOrderNumber,
      brandId,
      brandName,
    } = params;

    const manager = queryRunner
      ? queryRunner.manager
      : this.transferEntity.manager;

    // 获取操作员信息
    const operator = await manager.findOne(this.baseSysUserEntity.target, {
      where: { id: operatorId },
    });
    const operatorName = operator?.name || '未知';
    if (!operator) {
      throw new CoolCommException('操作员不存在');
    }
    const toDealerId = operator.dealerId; // 当前操作员所在经销商为目标经销商

    // 获取源经销商和目标经销商信息
    const fromDealer = await manager.findOne(this.dealerDealerEntity.target, {
      where: { id: fromDealerId },
    });
    if (!fromDealer) {
      throw new CoolCommException('源经销商不存在');
    }
    const toDealer = await manager.findOne(this.dealerDealerEntity.target, {
      where: { id: toDealerId },
    });
    if (!toDealer) {
      throw new CoolCommException('目标经销商不存在');
    }

    // 验证产品码和箱码至少有一个
    if (scannedItems.length === 0) {
      throw new CoolCommException('至少选择一件商品');
    }

    const scannedMetadata = scannedItems;

    // 分离箱码和产品码
    const packedBoxCodes = scannedItems
      .filter(item => item.type === 'box' && item.status === 1)
      .map(item => item.code);
    const unpackedBox = scannedItems.filter(
      item => item.type === 'box' && item.status === 2
    );
    const productCodes = scannedItems
      .filter(item => item.type === 'product')
      .map(item => item.code);

    unpackedBox.forEach(item => {
      productCodes.push(...item.productCodes);
    });

    // 获取箱码和产品码实体信息
    const boxCodesEntity = await manager.find(
      this.itemCodePacklogEntity.target,
      {
        where: {
          boxCode: In(packedBoxCodes),
        },
      }
    );
    const productCodesEntity = await manager.find(
      this.itemCodeCodeEntity.target,
      {
        where: {
          codeValue: In(productCodes),
        },
      }
    );

    // 在途状态判断
    const boxCodesInTransit = boxCodesEntity.filter(
      item => item.transferStatus === 1
    );
    if (boxCodesInTransit.length > 0) {
      throw new CoolCommException(
        `箱码${boxCodesInTransit
          .map(item => item.boxCode)
          .join(',')}已在运输状态，不能退货`
      );
    }
    const productCodesInTransit = productCodesEntity.filter(
      item => item.transferStatus === 1
    );
    if (productCodesInTransit.length > 0) {
      throw new CoolCommException(
        `产品码${productCodesInTransit
          .map(item => item.codeValue)
          .join(',')}已在运输状态，不能退货`
      );
    }

    // 判断箱码和产品码是否在源经销商
    const boxCodesNotInDealer = boxCodesEntity.filter(
      item => item.currentDealerId !== fromDealerId
    );
    const productCodesNotInDealer = productCodesEntity.filter(
      item => item.currentDealerId !== fromDealerId
    );

    if (boxCodesNotInDealer.length > 0 || productCodesNotInDealer.length > 0) {
      throw new CoolCommException(
        `箱码${boxCodesNotInDealer
          .map(item => item.boxCode)
          .join(',')}或产品码${productCodesNotInDealer
          .map(item => item.codeValue)
          .join(',')}不在源经销商`
      );
    }

    // 判断是否处于收货异常挂起状态（挂起码不能退货）
    const productCodesPending = productCodesEntity.filter(
      item => item.exceptionPending === 1
    );
    if (productCodesPending.length > 0) {
      throw new CoolCommException(
        `产品码${productCodesPending
          .map(item => item.codeValue)
          .join(',')}处于收货异常挂起状态，不能退货`
      );
    }

    // 收货异常挂起的整箱不能退货（仅当前有效行：已确认、未拆包）
    const boxCodesPending = boxCodesEntity.filter(
      item =>
        item.exceptionPending === 1 &&
        item.status === 1 &&
        item.packStatus === PackStatus.PACKED
    );
    if (boxCodesPending.length > 0) {
      throw new CoolCommException(
        `箱码${boxCodesPending
          .map(item => item.boxCode)
          .join(',')}处于收货异常挂起状态，不能退货`
      );
    }

    // 发箱内码（散件）退给上级：所属整箱若挂起，一并拦截
    const boxLinkedCodes = productCodesEntity.filter(
      item => item.exceptionPending !== 1 && !!item.relatedBoxCode
    );
    const linkedBoxCodes = Array.from(
      new Set(boxLinkedCodes.map(item => item.relatedBoxCode as string))
    );
    if (linkedBoxCodes.length > 0) {
      const pendingLinkedRows = await manager.find(
        this.itemCodePacklogEntity.target,
        {
          where: {
            boxCode: In(linkedBoxCodes),
            status: 1,
            packStatus: PackStatus.PACKED,
            exceptionPending: 1,
          },
        }
      );
      const pendingLinkedBoxes = new Set(pendingLinkedRows.map(r => r.boxCode));
      const hitCodes = boxLinkedCodes.filter(item =>
        pendingLinkedBoxes.has(item.relatedBoxCode as string)
      );
      if (hitCodes.length > 0) {
        throw new CoolCommException(
          `产品码${hitCodes
            .map(item => item.codeValue)
            .join(',')}所属箱码处于收货异常挂起状态，不能退货`
        );
      }
    }

    // 退货期限校验：产品超期后不能退货
    const conf = await manager
      .getRepository(ConfConfEntity)
      .findOne({ where: {} });
    const returnThreshold = conf?.productReturnDaysThreshold;
    if (returnThreshold) {
      const allReturnItemCodes: string[] = [];
      for (const metadata of scannedMetadata) {
        if (metadata.type === 'box') {
          allReturnItemCodes.push(...(metadata.productCodes || []));
        } else if (metadata.type === 'product') {
          allReturnItemCodes.push(metadata.code);
        }
      }

      if (allReturnItemCodes.length > 0) {
        const returnCodeEntities = await manager.find(
          this.itemCodeCodeEntity.target,
          {
            where: { codeValue: In(allReturnItemCodes) },
          }
        );

        const overdueItems = returnCodeEntities
          .filter(item => item.transferStartTime)
          .map(item => ({
            code: item.codeValue,
            daysDiff: Math.floor(
              (Date.now() - new Date(item.transferStartTime).getTime()) /
                (1000 * 60 * 60 * 24)
            ),
          }))
          .filter(item => item.daysDiff > returnThreshold);

        if (overdueItems.length > 0) {
          const detail = overdueItems
            .slice(0, 20)
            .map(item => `${item.code}(${item.daysDiff}天)`)
            .join(', ');
          throw new CoolCommException(
            `以下产品码已超过退货期限（${returnThreshold}天）：${detail}${
              overdueItems.length > 20 ? ' 等' : ''
            }，超期产品不能退货`
          );
        }
      }
    }

    // 找到产品对应的箱码（用于拆包状态更新）
    const unpackProduct = await manager.find(this.itemCodeCodeEntity.target, {
      where: {
        codeValue: In(productCodes),
      },
    });
    const unpackProductBoxCodes = [
      ...new Set(unpackProduct.map(item => item.relatedBoxCode)),
    ];

    // 统计数据按产品分类：与出库 outBound 统一走 processScannedItems（2026-11-26 统一，
    // 原此处为独立复制块——无去重、catNumber 可能缺键、箱条目严格双分支，均已随统一消除）
    const { productStats } = this.processScannedItems(scannedItems);

    // 推断品牌：优先使用参数传入的品牌，否则从第一个扫描项推断
    const computedBrandId =
      brandId || scannedMetadata.find((item: any) => item.brandId)?.brandId;
    const computedBrandName =
      brandName ||
      (computedBrandId
        ? scannedMetadata.find((item: any) => item.brandId === computedBrandId)
            ?.brandName || ''
        : '');

    // 创建快捷退货转运记录
    const transfer = new InventoryTransferEntity();
    transfer.transferOrderNumber = transferOrderNumber;
    transfer.fromDealerId = fromDealerId;
    transfer.fromDealerName = fromDealer.name;
    transfer.toDealerId = toDealerId;
    transfer.toDealerName = toDealer.name;
    transfer.type = 1; // 退货类型
    transfer.isQuickReturn = 1; // 标记为快捷退货
    transfer.status = 1; // 直接设置为已完成，因为是自动确认
    transfer.senderId = operatorId;
    transfer.scannedMetadata = scannedMetadata;
    transfer.productStats = productStats;
    transfer.boxCodes = packedBoxCodes;
    transfer.productCodes = productCodes;
    transfer.unpackedBoxCodes = unpackProductBoxCodes;
    transfer.logisticsNo = logisticsNo;
    transfer.logisticsCompany = logisticsCompany;
    transfer.senderName = operatorName;
    transfer.senderPhone = operator.phone;
    transfer.receiverId = operatorId; // 同一人操作
    transfer.receiverName = operatorName;
    transfer.remark = remark;
    transfer.brandId = computedBrandId;
    transfer.brandName = computedBrandName;
    transfer.transferStartTime = new Date();
    transfer.transferConfirmTime = new Date(Date.now() + 1000); // 加 1s
    await manager.save(this.transferEntity.target, transfer);

    // 组装所有需要更新的产品码
    const itemCodes = [];
    for (const metadata of scannedMetadata) {
      if (metadata.type === 'box') {
        itemCodes.push(...metadata.productCodes);
      } else if (metadata.type === 'product') {
        itemCodes.push(metadata.code);
      }
    }

    // 更新产品码状态：从源经销商转移到目标经销商
    if (itemCodes.length > 0) {
      await manager.update(
        this.itemCodeCodeEntity.target,
        {
          codeValue: In(itemCodes),
        },
        {
          currentDealerId: toDealerId,
          currentDealerName: toDealer.name,
          isInStore: toDealer.isStore,
          transferStatus: 0, // 入库状态
        }
      );
    }

    // 更新拆包箱码状态
    // 仅更新收箱成功（status=1）的行：同 boxCode 可能残留封箱失败行（status=3），
    // 不过滤会把失败行也误改成已拆包（历史 WARN「拆包箱码更新数量不匹配」的根因）
    if (unpackProductBoxCodes.length > 0) {
      await manager.update(
        this.itemCodePacklogEntity.target,
        { boxCode: In(unpackProductBoxCodes), status: 1 },
        {
          packStatus: 2,
          unpackTime: new Date(),
          unpackOperatorId: operatorId,
          unpackOperatorName: operatorName,
        }
      );
    }

    // 更新整箱箱码状态（仅成功收箱行，避免误改封箱失败残留行）
    if (packedBoxCodes.length > 0) {
      await manager.update(
        this.itemCodePacklogEntity.target,
        { boxCode: In(packedBoxCodes), status: 1 },
        {
          currentDealerId: toDealerId,
          currentDealerName: toDealer.name,
          transferStatus: 0, // 入库状态
        }
      );
    }

    // 库存转移：源经销商减、目标经销商加（与码状态同一事务，替代原事件异步变更，避免静默丢失）
    // 快捷退货入库是还原性入库，不累加累计存量（与原事件语义一致）
    if (productStats && typeof productStats === 'object') {
      const outReason = '快捷退货出库' + 'transferId:' + transfer.id;
      const inReason =
        '快捷退货入库' + '流转单号:' + transfer.transferOrderNumber;
      for (const productIdStr in productStats) {
        if (productIdStr === 'unknown') {
          continue;
        }
        if (!Object.prototype.hasOwnProperty.call(productStats, productIdStr)) {
          continue;
        }
        const productInfo = productStats[productIdStr];
        const productId = parseInt(productIdStr, 10);
        if (
          !productInfo ||
          !(productInfo.totalProductCount > 0) ||
          isNaN(productId)
        ) {
          continue;
        }
        await this.inventoryStockService.handleStockDecrease(
          fromDealerId,
          productId,
          productInfo.totalProductCount,
          operatorName,
          outReason,
          queryRunner
        );
        await this.inventoryStockService.handleStockIncrease(
          toDealerId,
          productId,
          productInfo.totalProductCount,
          inReason,
          operatorName,
          queryRunner,
          { accumulateTotal: false }
        );
      }
    }

    return transfer;
  }

  /**
   * 撤销快捷退货转运单
   * 逆向处理快捷退货的所有操作：产品码位置、库存等
   */
  @CoolTransaction({ isolation: 'SERIALIZABLE' })
  async revokeQuickReturn(
    params: { transferId: number; revokeId: number },
    queryRunner?: QueryRunner
  ) {
    const { transferId, revokeId } = params;

    const manager = queryRunner
      ? queryRunner.manager
      : this.transferEntity.manager;

    // 获取转运记录
    const transfer = await manager.findOne(this.transferEntity.target, {
      where: { id: transferId },
    });

    if (!transfer) {
      throw new CoolCommException('转运记录不存在');
    }

    // 验证是否为已完成的快捷退货转运单
    if (transfer.status !== 1) {
      throw new CoolCommException('只能撤销已完成的转运单');
    }

    if (transfer.isQuickReturn !== 1) {
      throw new CoolCommException('只能撤销快捷退货转运单');
    }

    // 获取撤销操作员信息
    const revokeOperator = await manager.findOne(
      this.baseSysUserEntity.target,
      {
        where: { id: revokeId },
      }
    );
    if (!revokeOperator) {
      throw new CoolCommException('撤销操作员不存在');
    }

    // 获取源经销商和目标经销商信息
    const fromDealer = await manager.findOne(this.dealerDealerEntity.target, {
      where: { id: transfer.fromDealerId },
    });
    const toDealer = await manager.findOne(this.dealerDealerEntity.target, {
      where: { id: transfer.toDealerId },
    });

    if (!fromDealer || !toDealer) {
      throw new CoolCommException('经销商信息不存在');
    }

    // 组装所有需要更新的产品码
    const itemCodes = [];
    const scannedMetadata = transfer.scannedMetadata;
    for (const metadata of scannedMetadata) {
      if (metadata.type === 'box') {
        itemCodes.push(...metadata.productCodes);
      } else if (metadata.type === 'product') {
        itemCodes.push(metadata.code);
      }
    }

    // 1. 将产品码从目标经销商转回源经销商
    if (itemCodes.length > 0) {
      await manager.update(
        this.itemCodeCodeEntity.target,
        {
          codeValue: In(itemCodes),
        },
        {
          currentDealerId: transfer.fromDealerId,
          currentDealerName: transfer.fromDealerName,
          isInStore: fromDealer.isStore,
          transferStatus: 0, // 入库状态
        }
      );
    }

    // 2. 恢复箱码状态
    const packedBoxCodes = transfer.boxCodes || [];
    const unpackedBoxCodes = transfer.unpackedBoxCodes || [];

    // 恢复整箱箱码状态（仅成功收箱行，避免误改封箱失败残留行）
    if (packedBoxCodes.length > 0) {
      await manager.update(
        this.itemCodePacklogEntity.target,
        { boxCode: In(packedBoxCodes), status: 1 },
        {
          currentDealerId: transfer.fromDealerId,
          currentDealerName: transfer.fromDealerName,
          transferStatus: 0, // 入库状态
        }
      );
    }

    // 恢复拆包箱码状态（成员仍完整的箱才重新打包并搬回源经销；否则保持拆包、不搬移）
    if (unpackedBoxCodes.length > 0) {
      const repackableBoxCodes: string[] = [];
      for (const boxCode of unpackedBoxCodes) {
        if (await this.canRepackBox(manager, boxCode, transfer.fromDealerId)) {
          repackableBoxCodes.push(boxCode);
        } else {
          this.logger.warn(
            '撤销快捷退货：箱成员已不完整/被拆分，跳过重新打包，保持拆包',
            { boxCode, transferId }
          );
        }
      }
      if (repackableBoxCodes.length > 0) {
        await manager.update(
          this.itemCodePacklogEntity.target,
          { boxCode: In(repackableBoxCodes), status: 1 },
          {
            packStatus: 1, // 重新打包
            unpackTime: null,
            unpackOperatorId: null,
            unpackOperatorName: null,
            currentDealerId: transfer.fromDealerId,
            currentDealerName: transfer.fromDealerName,
            transferStatus: 0,
          }
        );
      }
    }

    // 3. 更新转运记录状态为已撤销
    await manager.update(
      this.transferEntity.target,
      { id: transferId },
      {
        status: 3, // 已撤销
        revokeTime: new Date(),
        revokeId: revokeId,
        revokeName: revokeOperator.name,
      }
    );

    // 4. 逆向处理库存（与码状态同一事务，替代原事件异步回滚，避免静默丢失）：
    //    目标经销商减库存、源经销商加库存；均为还原性操作，不累加累计存量（与原事件语义一致）
    const updatedTransfer = await manager.findOne(this.transferEntity.target, {
      where: { id: transferId },
    });

    const revokeStats = transfer.productStats;
    if (revokeStats && typeof revokeStats === 'object') {
      const outReason =
        '快捷退货撤销出库' + '流转单号:' + transfer.transferOrderNumber;
      const inReason =
        '快捷退货撤销入库' + '流转单号:' + transfer.transferOrderNumber;
      for (const productIdStr in revokeStats) {
        if (productIdStr === 'unknown') {
          continue;
        }
        if (!Object.prototype.hasOwnProperty.call(revokeStats, productIdStr)) {
          continue;
        }
        const productInfo = revokeStats[productIdStr];
        const productId = parseInt(productIdStr, 10);
        if (
          !productInfo ||
          !(productInfo.totalProductCount > 0) ||
          isNaN(productId)
        ) {
          continue;
        }
        await this.inventoryStockService.handleStockDecrease(
          transfer.toDealerId,
          productId,
          productInfo.totalProductCount,
          revokeOperator.name,
          outReason,
          queryRunner
        );
        await this.inventoryStockService.handleStockIncrease(
          transfer.fromDealerId,
          productId,
          productInfo.totalProductCount,
          inReason,
          revokeOperator.name,
          queryRunner,
          { accumulateTotal: false }
        );
      }
    }

    this.logger.info('快捷退货转运单撤销完成', {
      transferId,
      transferOrderNumber: transfer.transferOrderNumber,
      fromDealerId: transfer.fromDealerId,
      toDealerId: transfer.toDealerId,
      revokeOperatorId: revokeId,
      revokeTime: new Date(),
    });

    return updatedTransfer;
  }

  /**
   * 创建出库记录
   */
  @CoolTransaction({ isolation: 'SERIALIZABLE' })
  async outBound(params: any, queryRunner?: QueryRunner) {
    const {
      id,
      fromDealerId: paramFromDealerId,
      toDealerId,
      scannedItems,
      type,
      remark,
      senderId,
      logisticsNo,
      logisticsCompany,
      transferOrderNumber,
      brandId,
      brandName,
    } = params;

    const manager = queryRunner
      ? queryRunner.manager
      : this.transferEntity.manager;

    // 1. 验证输入参数
    this.validateScannedItems(scannedItems);

    // 2. 获取并验证出库操作员
    const sender = await manager.findOne(this.baseSysUserEntity.target, {
      where: { id: senderId },
    });
    if (!sender) {
      throw new CoolCommException('出库方不存在');
    }

    // 3. 确定源经销商：调拨（type=2）时使用前端传入的 fromDealerId，否则从操作员所属经销商推断
    let fromDealerId: number;
    let fromDealer: DealerDealerEntity;

    if (type === TransferType.ALLOCATION && paramFromDealerId) {
      fromDealerId = paramFromDealerId;
      fromDealer = await manager.findOne(this.dealerDealerEntity.target, {
        where: { id: fromDealerId },
      });
      if (!fromDealer) {
        throw new CoolCommException('源经销商不存在');
      }
    } else {
      fromDealerId = sender.dealerId;
      fromDealer = await manager.findOne(this.dealerDealerEntity.target, {
        where: { id: fromDealerId },
      });
      if (!fromDealer) {
        throw new CoolCommException('出库方经销商不存在');
      }
    }

    // 4. 验证入库方
    const toDealer = await this.validateReceiver(manager, toDealerId);

    // 5. 验证出库方和入库方不能相同
    if (fromDealerId === toDealerId) {
      throw new CoolCommException('入库方和出库方不能相同');
    }

    // 5.1 调拨授权校验：非总部仅允许在自身下辖门店之间调拨
    if (type === TransferType.ALLOCATION) {
      await this.assertAllocationAuthority(
        manager,
        sender,
        fromDealerId,
        toDealerId
      );
    }

    // 5. 处理扫描项数据（单次遍历完成所有处理）
    const {
      packedBoxCodes,
      unpackedBoxCodes,
      productCodes,
      itemCodes,
      productStats,
    } = this.processScannedItems(scannedItems);

    // 6. 验证箱码和产品码
    const { boxCodesEntity, productCodesEntity } = await this.validateCodes(
      manager,
      packedBoxCodes,
      productCodes,
      fromDealerId
    );

    // 6.1 质量问题货品仅可退货（type=1），不可正常出库/调拨（含整箱内的产品码）
    if (type !== TransferType.RETURN && itemCodes.length > 0) {
      const shippedCodes = await manager.find(this.itemCodeCodeEntity.target, {
        where: { codeValue: In(itemCodes) },
      });
      const qualityIssueCodes = shippedCodes.filter(
        (item: ItemCodeCodeEntity) => item.isQualityIssue
      );
      if (qualityIssueCodes.length > 0) {
        throw new CoolCommException(
          `质量问题产品仅可退货，无法正常出库：${qualityIssueCodes
            .map((item: ItemCodeCodeEntity) => item.codeValue)
            .join(',')}`
        );
      }
    }

    // 7. 获取拆包产品对应的箱码（复用已查询的产品码实体）
    const unpackProductBoxCodes =
      this.extractUnpackedBoxCodes(productCodesEntity);

    // 8. 创建或更新流转记录
    const transfer = await this.createOrUpdateTransfer(manager, id, {
      transferOrderNumber,
      fromDealerId,
      fromDealerName: fromDealer.name,
      toDealerId,
      toDealerName: toDealer.name,
      type,
      senderId,
      senderName: sender.name,
      senderPhone: sender.phone,
      remark,
      logisticsNo,
      logisticsCompany,
      scannedMetadata: scannedItems,
      productStats,
      boxCodes: packedBoxCodes,
      productCodes,
      unpackedBoxCodes: unpackProductBoxCodes,
      brandId,
      brandName,
    });

    // 9. 更新产品码状态
    if (itemCodes.length > 0) {
      await this.updateProductCodeStatus(
        manager,
        itemCodes,
        fromDealerId === DealerType.HEADQUARTERS
      );
    }

    // 10. 更新箱码状态
    await this.updateBoxCodeStatus(
      manager,
      unpackProductBoxCodes,
      packedBoxCodes,
      transfer.senderId,
      transfer.senderName
    );

    // 11. 扣减出库方库存（与码状态同一事务，替代原事件异步扣减，避免回冲/扣减静默丢失）
    await this.applyOutboundStock(
      queryRunner,
      transfer,
      productStats,
      fromDealerId,
      sender.name
    );

    // 12. 事件发件箱：流转单发出（与业务同事务，业务回滚事件行一并回滚）
    // M3-P0 契约对齐：id String() 化、transferNo 键名、补 dealerExternalId/dealerPath（收货方范围）
    await this.mallOutboxService.emit({
      type: OUTBOX_EVENT_TYPES.TRANSFER_DISPATCHED,
      payload: {
        brandId: transfer.brandId ?? null,
        transferId: String(transfer.id),
        transferNo: transfer.transferOrderNumber ?? undefined,
        fromDealerId: transfer.fromDealerId,
        fromDealerName: transfer.fromDealerName,
        toDealerId: transfer.toDealerId,
        toDealerName: transfer.toDealerName,
        dealerExternalId: transfer.toDealerId,
        dealerPath: [transfer.toDealerId],
        productCount: itemCodes.length,
        boxCount: packedBoxCodes.length,
        senderName: transfer.senderName,
      },
      brandId: transfer.brandId ?? 0,
      relatedType: 'transfer',
      relatedId: transfer.id,
      dedupeKey: `transfer-${transfer.id}-dispatched`,
      queryRunner,
    });

    return transfer;
  }

  /**
   * 出库扣减库存（须在出库事务内调用）
   * 按产品统计扣减出库方库存；扫码项缺产品元数据的 unknown 桶无法定位库存，跳过（与原事件逻辑一致）
   */
  private async applyOutboundStock(
    queryRunner: QueryRunner | undefined,
    transfer: InventoryTransferEntity,
    productStats: Record<string, any>,
    fromDealerId: number,
    operatorName: string
  ) {
    if (!productStats || typeof productStats !== 'object') {
      return;
    }
    const reason = '出库' + '流转单号:' + transfer.transferOrderNumber;
    for (const productIdStr in productStats) {
      if (productIdStr === 'unknown') {
        continue;
      }
      if (!Object.prototype.hasOwnProperty.call(productStats, productIdStr)) {
        continue;
      }
      const productInfo = productStats[productIdStr];
      const productId = parseInt(productIdStr, 10);
      if (
        !productInfo ||
        !(productInfo.totalProductCount > 0) ||
        isNaN(productId)
      ) {
        continue;
      }
      await this.inventoryStockService.handleStockDecrease(
        fromDealerId,
        productId,
        productInfo.totalProductCount,
        operatorName,
        reason,
        queryRunner
      );
    }
  }

  /**
   * 验证扫描项
   */
  private validateScannedItems(scannedItems: ScannedItem[]): void {
    if (!Array.isArray(scannedItems) || scannedItems.length === 0) {
      throw new CoolCommException('至少选择一件商品');
    }

    scannedItems.forEach((item, index) => {
      if (!item.type || !['box', 'product'].includes(item.type)) {
        throw new CoolCommException(`第 ${index + 1} 项: 无效的 type`);
      }
      if (!item.code || typeof item.code !== 'string') {
        throw new CoolCommException(`第 ${index + 1} 项: code 不能为空`);
      }
      if (item.type === 'box' && item.status === BoxStatus.UNPACKED) {
        if (
          !Array.isArray(item.productCodes) ||
          item.productCodes.length === 0
        ) {
          throw new CoolCommException(
            `第 ${index + 1} 项: 拆箱必须包含产品码列表`
          );
        }
      }
    });
  }

  /**
   * 验证出库方
   */
  private async validateSender(
    manager: any,
    senderId: number
  ): Promise<{
    sender: BaseSysUserEntity;
    fromDealerId: number;
    fromDealer: DealerDealerEntity;
  }> {
    const sender = await manager.findOne(this.baseSysUserEntity.target, {
      where: { id: senderId },
    });

    if (!sender) {
      throw new CoolCommException('出库方不存在');
    }

    const fromDealerId = sender.dealerId;
    const fromDealer = await manager.findOne(this.dealerDealerEntity.target, {
      where: { id: fromDealerId },
    });

    if (!fromDealer) {
      throw new CoolCommException('出库方经销商不存在');
    }

    return { sender, fromDealerId, fromDealer };
  }

  /**
   * 验证入库方
   */
  private async validateReceiver(
    manager: any,
    toDealerId: number
  ): Promise<DealerDealerEntity> {
    const toDealer = await manager.findOne(this.dealerDealerEntity.target, {
      where: { id: toDealerId },
    });

    if (!toDealer) {
      throw new CoolCommException('入库方不存在');
    }

    return toDealer;
  }

  /**
   * 调拨授权校验
   * 总部（dealerId=1 或 level=0）任意调拨；区域经销商（level=1）仅限自身下辖门店之间；
   * 门店（level=2）无权调拨。
   */
  private async assertAllocationAuthority(
    manager: any,
    sender: BaseSysUserEntity,
    fromDealerId: number,
    toDealerId: number
  ): Promise<void> {
    // 总部：任意调拨（现有行为）
    if (sender.dealerId === DealerType.HEADQUARTERS) {
      return;
    }

    const senderDealer = await manager.findOne(this.dealerDealerEntity.target, {
      where: { id: sender.dealerId },
    });
    if (!senderDealer) {
      throw new CoolCommException('出库方经销商不存在');
    }
    // 总部级别（level === 0）也放行
    if (senderDealer.level === 0) {
      return;
    }

    if (senderDealer.level === 1) {
      const fromDealer = await manager.findOne(this.dealerDealerEntity.target, {
        where: { id: fromDealerId },
      });
      const toDealer = await manager.findOne(this.dealerDealerEntity.target, {
        where: { id: toDealerId },
      });
      if (!fromDealer || !toDealer) {
        throw new CoolCommException('源或目的经销商不存在');
      }
      if (
        fromDealer.parentId !== sender.dealerId ||
        toDealer.parentId !== sender.dealerId
      ) {
        throw new CoolCommException('只能在自身下辖门店之间进行调拨');
      }
      return;
    }

    // 门店等：无权调拨
    throw new CoolCommException('当前经销商无权进行调拨操作');
  }

  /**
   * 列表查询的经销商范围展开
   * 区域经销商（level=1）返回其自身及其下辖门店 id，供出库/入库列表按范围过滤；
   * 其余级别返回单元素，等价于精确匹配。
   */
  async expandDealerScopeForQuery(dealerId: number): Promise<number[]> {
    const dealer = await this.dealerDealerEntity.findOne({
      where: { id: dealerId, isDeleted: 0 },
    });
    if (dealer && dealer.level === 1) {
      const children = await this.dealerDealerEntity.find({
        where: { parentId: dealerId, isDeleted: 0 },
      });
      return [dealerId, ...children.map(c => c.id)];
    }
    return [dealerId];
  }

  /**
   * 辖区货流总览的门店范围
   * 返回「辖区内的门店」id（不含当前经销商自身）：
   * - 区域经销商（level=1）：其直属门店
   * - 总部（level=0）：全部门店
   * - 门店（level=2）等：无下辖门店，返回空
   */
  async expandDealerStoreScopeForQuery(dealerId: number): Promise<number[]> {
    const dealer = await this.dealerDealerEntity.findOne({
      where: { id: dealerId, isDeleted: 0 },
    });
    if (!dealer) {
      return [];
    }
    const isStore = (d: DealerDealerEntity) => d.level === 2 || d.isStore === 1;
    if (dealer.level === 1) {
      const children = await this.dealerDealerEntity.find({
        where: { parentId: dealerId, isDeleted: 0 },
      });
      return children.filter(isStore).map(c => c.id);
    }
    if (dealer.level === 0) {
      const all = await this.dealerDealerEntity.find({
        where: { isDeleted: 0 },
      });
      return all.filter(isStore).map(c => c.id);
    }
    return [];
  }

  /**
   * 分页查询：在基础分页结果上补齐「是否跨级发货」及收货方上级信息
   * 跨级 = |fromDealer.level - toDealer.level| > 1（0 总部 / 1 地区 / 2 门店，最多三级）
   * 富化字段：fromDealerLevel / toDealerLevel / isCrossLevel / toDealerParentName
   */
  async page(query?: any, option?: any, connectionName?: any) {
    const result = await super.page(query, option, connectionName);
    const list = result?.list || [];
    if (list.length > 0) {
      await this.enrichTransferLevelInfo(list);
    }
    return result;
  }

  /**
   * 给流转分页列表补跨级/上级信息
   * 批量查经销商（一次取 list 内所有发收方，再一次取收货方上级名称）
   */
  private async enrichTransferLevelInfo(list: any[]): Promise<void> {
    const ids = new Set<number>();
    for (const row of list) {
      if (row.fromDealerId) ids.add(Number(row.fromDealerId));
      if (row.toDealerId) ids.add(Number(row.toDealerId));
    }
    if (ids.size === 0) return;

    const dealers = await this.dealerDealerEntity.find({
      where: { id: In([...ids]), isDeleted: 0 },
      select: ['id', 'name', 'level', 'parentId'],
    });
    const dealerMap = new Map(dealers.map(d => [d.id, d]));

    // 收集收货方的上级 id，再取上级名称
    const parentIds = new Set<number>();
    for (const row of list) {
      const to = dealerMap.get(Number(row.toDealerId));
      if (to?.parentId) parentIds.add(to.parentId);
    }
    const parentMap = new Map<number, string>();
    if (parentIds.size > 0) {
      const parents = await this.dealerDealerEntity.find({
        where: { id: In([...parentIds]) },
        select: ['id', 'name'],
      });
      for (const p of parents) parentMap.set(p.id, p.name);
    }

    for (const row of list) {
      const from = dealerMap.get(Number(row.fromDealerId));
      const to = dealerMap.get(Number(row.toDealerId));
      const fromLevel = from?.level;
      const toLevel = to?.level;
      row.fromDealerLevel = fromLevel;
      row.toDealerLevel = toLevel;
      row.isCrossLevel =
        Number.isInteger(fromLevel) &&
        Number.isInteger(toLevel) &&
        Math.abs(fromLevel - toLevel) > 1;
      row.toDealerParentName =
        row.isCrossLevel && to?.parentId
          ? parentMap.get(to.parentId) || ''
          : '';
    }
  }

  /**
   * 处理扫描项数据（单次遍历）
   */
  private processScannedItems(scannedItems: ScannedItem[]) {
    const packedBoxCodes: string[] = [];
    const unpackedBoxCodes: string[] = [];
    const productCodes: string[] = [];
    const itemCodes: string[] = [];
    const productStats: ProductStats = {};

    // 用于去重的 Set
    const seenPackedBoxCodes = new Set<string>();
    const seenProductCodes = new Set<string>();

    const initProductStat = (
      productId: string,
      productName: string,
      catNumber?: string
    ) => {
      if (!productStats[productId]) {
        productStats[productId] = {
          productName,
          packedBoxCount: 0,
          unpackedProductCount: 0,
          totalProductCount: 0,
          catNumber: catNumber || '',
        };
      }
    };

    for (const item of scannedItems) {
      const productId = item.productId?.toString() || 'unknown';
      const productName = item.productName || '未知产品';

      if (item.type === 'box') {
        if (item.status === BoxStatus.UNPACKED) {
          // 拆箱
          unpackedBoxCodes.push(item.code);
          initProductStat(productId, productName, item.catNumber);

          const unpackedCount = item.productCodes?.length || 0;
          productStats[productId].unpackedProductCount += unpackedCount;
          productStats[productId].totalProductCount += unpackedCount;

          if (item.productCodes?.length) {
            for (const pc of item.productCodes) {
              if (!seenProductCodes.has(pc)) {
                seenProductCodes.add(pc);
                productCodes.push(pc);
                itemCodes.push(pc);
              }
            }
          }
        } else {
          // 整箱 — 去重。
          // 兜底口径：扫码/导入校验只放行收箱成功（packlog.status=1，恰等于 BoxStatus.PACKED）的箱，
          // status 缺失或为历史脏值时一律按整箱处理，避免严格双分支比较导致箱静默丢失
          // （与前端 flattenTransferGoods 的「非拆箱即整箱」口径一致）
          if (item.status !== BoxStatus.PACKED) {
            this.logger.warn(
              `箱条目 status 异常(${item.status})，按整箱兜底处理: ${item.code}`
            );
          }
          if (seenPackedBoxCodes.has(item.code)) {
            continue;
          }
          seenPackedBoxCodes.add(item.code);
          packedBoxCodes.push(item.code);
          initProductStat(productId, productName, item.catNumber);
          productStats[productId].packedBoxCount += 1;

          const boxProductCount = item.productCodes?.length || 0;
          productStats[productId].totalProductCount += boxProductCount;

          if (item.productCodes?.length) {
            for (const pc of item.productCodes) {
              if (!seenProductCodes.has(pc)) {
                seenProductCodes.add(pc);
                itemCodes.push(pc);
              }
            }
          }
        }
      } else if (item.type === 'product') {
        // 散货产品 — 去重
        if (seenProductCodes.has(item.code)) {
          continue;
        }
        seenProductCodes.add(item.code);
        productCodes.push(item.code);
        itemCodes.push(item.code);
        initProductStat(productId, productName, item.catNumber);
        productStats[productId].unpackedProductCount += 1;
        productStats[productId].totalProductCount += 1;
      }
    }

    return {
      packedBoxCodes,
      unpackedBoxCodes,
      productCodes,
      itemCodes,
      productStats,
    };
  }

  /**
   * 验证箱码和产品码
   */
  private async validateCodes(
    manager: any,
    packedBoxCodes: string[],
    productCodes: string[],
    fromDealerId: number
  ): Promise<{
    boxCodesEntity: ItemCodePackLogEntity[];
    productCodesEntity: ItemCodeCodeEntity[];
  }> {
    // 查询箱码实体
    let boxCodesEntity: ItemCodePackLogEntity[] = [];
    if (packedBoxCodes.length > 0) {
      const rawBoxEntities = await manager.find(
        this.itemCodePacklogEntity.target,
        {
          where: {
            boxCode: In(packedBoxCodes),
            status: 1, // 只取已确认入库的箱码
          },
        }
      );

      // 按 boxCode 去重，取 id 最新一条（撤销重收后最新行才是当前有效箱）
      const boxCodeMap = new Map<string, ItemCodePackLogEntity>();
      for (const entity of rawBoxEntities) {
        const cur = boxCodeMap.get(entity.boxCode);
        if (!cur || entity.id > cur.id) {
          boxCodeMap.set(entity.boxCode, entity);
        }
      }
      boxCodesEntity = Array.from(boxCodeMap.values());

      // 验证所有箱码都存在
      if (boxCodesEntity.length !== packedBoxCodes.length) {
        const notFoundCodes = packedBoxCodes.filter(
          code => !boxCodeMap.has(code)
        );
        throw new CoolCommException(`箱码不存在: ${notFoundCodes.join(',')}`);
      }

      // 已拆包的箱不能当整箱出库
      const unpackedBoxes = boxCodesEntity.filter(
        (item: ItemCodePackLogEntity) => item.packStatus === PackStatus.UNPACKED
      );
      if (unpackedBoxes.length > 0) {
        throw new CoolCommException(
          `箱码${unpackedBoxes
            .map((item: ItemCodePackLogEntity) => item.boxCode)
            .join(',')}已拆包，不能整箱出库`
        );
      }

      // 收货异常挂起的箱不能整箱出库
      const pendingBoxes = boxCodesEntity.filter(
        (item: ItemCodePackLogEntity) => item.exceptionPending === 1
      );
      if (pendingBoxes.length > 0) {
        throw new CoolCommException(
          `箱码${pendingBoxes
            .map((item: ItemCodePackLogEntity) => item.boxCode)
            .join(',')}处于收货异常挂起状态，不能出库`
        );
      }

      // 验证箱码在途状态
      const inTransitBoxes = boxCodesEntity.filter(
        (item: ItemCodePackLogEntity) =>
          item.transferStatus === CodeTransferStatus.IN_TRANSIT
      );
      if (inTransitBoxes.length > 0) {
        throw new CoolCommException(
          `箱码${inTransitBoxes
            .map((item: ItemCodePackLogEntity) => item.boxCode)
            .join(',')}已在运输状态，不能出库`
        );
      }

      // 验证箱码归属
      const notInDealerBoxes = boxCodesEntity.filter(
        (item: ItemCodePackLogEntity) => item.currentDealerId !== fromDealerId
      );
      if (notInDealerBoxes.length > 0) {
        throw new CoolCommException(
          `箱码${notInDealerBoxes
            .map((item: ItemCodePackLogEntity) => item.boxCode)
            .join(',')}不属于源经销商`
        );
      }
    }

    // 查询产品码实体
    let productCodesEntity: ItemCodeCodeEntity[] = [];
    if (productCodes.length > 0) {
      const rawProductEntities = await manager.find(
        this.itemCodeCodeEntity.target,
        {
          where: { codeValue: In(productCodes) },
        }
      );

      // 按 codeValue 去重，取第一条记录
      const productCodeMap = new Map<string, ItemCodeCodeEntity>();
      for (const entity of rawProductEntities) {
        if (!productCodeMap.has(entity.codeValue)) {
          productCodeMap.set(entity.codeValue, entity);
        }
      }
      productCodesEntity = Array.from(productCodeMap.values());

      // 验证所有产品码都存在
      if (productCodesEntity.length !== productCodes.length) {
        const foundCodes = new Set(
          productCodesEntity.map((e: ItemCodeCodeEntity) => e.codeValue)
        );
        const notFoundCodes = productCodes.filter(
          code => !foundCodes.has(code)
        );
        throw new CoolCommException(`产品码不存在: ${notFoundCodes.join(',')}`);
      }

      // 验证产品码在途状态
      const inTransitProducts = productCodesEntity.filter(
        (item: ItemCodeCodeEntity) =>
          item.transferStatus === CodeTransferStatus.IN_TRANSIT
      );
      if (inTransitProducts.length > 0) {
        throw new CoolCommException(
          `产品码${inTransitProducts
            .map((item: ItemCodeCodeEntity) => item.codeValue)
            .join(',')}已在运输状态，不能出库`
        );
      }

      // 验证产品码是否处于收货异常挂起状态
      const pendingProducts = productCodesEntity.filter(
        (item: ItemCodeCodeEntity) => item.exceptionPending === 1
      );
      if (pendingProducts.length > 0) {
        throw new CoolCommException(
          `产品码${pendingProducts
            .map((item: ItemCodeCodeEntity) => item.codeValue)
            .join(',')}处于收货异常挂起状态，不能出库`
        );
      }

      // 发箱内码（散件）：所属整箱若处于收货异常挂起状态，一并拦截
      const boxLinkedCodes = productCodesEntity.filter(
        (item: ItemCodeCodeEntity) =>
          item.exceptionPending !== 1 && !!item.relatedBoxCode
      );
      const linkedBoxCodes = Array.from(
        new Set(
          boxLinkedCodes.map(
            (item: ItemCodeCodeEntity) => item.relatedBoxCode as string
          )
        )
      );
      if (linkedBoxCodes.length > 0) {
        const pendingLinkedRows = await manager.find(
          this.itemCodePacklogEntity.target,
          {
            where: {
              boxCode: In(linkedBoxCodes),
              status: 1,
              packStatus: PackStatus.PACKED,
              exceptionPending: 1,
            },
          }
        );
        const pendingLinkedBoxes = new Set(
          pendingLinkedRows.map(r => r.boxCode)
        );
        const hitCodes = boxLinkedCodes.filter((item: ItemCodeCodeEntity) =>
          pendingLinkedBoxes.has(item.relatedBoxCode as string)
        );
        if (hitCodes.length > 0) {
          throw new CoolCommException(
            `产品码${hitCodes
              .map((item: ItemCodeCodeEntity) => item.codeValue)
              .join(',')}所属箱码处于收货异常挂起状态，不能出库`
          );
        }
      }

      // 验证产品码归属
      const notInDealerProducts = productCodesEntity.filter(
        (item: ItemCodeCodeEntity) => item.currentDealerId !== fromDealerId
      );
      if (notInDealerProducts.length > 0) {
        throw new CoolCommException(
          `产品码${notInDealerProducts
            .map((item: ItemCodeCodeEntity) => item.codeValue)
            .join(',')}不属于源经销商`
        );
      }
    }

    return { boxCodesEntity, productCodesEntity };
  }

  /**
   * 提取拆包产品对应的箱码
   */
  private extractUnpackedBoxCodes(
    productCodesEntity: ItemCodeCodeEntity[]
  ): string[] {
    const boxCodes = productCodesEntity
      .map((item: ItemCodeCodeEntity) => item.relatedBoxCode)
      .filter((code): code is string => !!code);
    return [...new Set(boxCodes)];
  }

  /**
   * 创建或更新流转记录
   */
  private async createOrUpdateTransfer(
    manager: any,
    id: number | undefined,
    data: {
      transferOrderNumber: string;
      fromDealerId: number;
      fromDealerName: string;
      toDealerId: number;
      toDealerName: string;
      type: TransferType;
      senderId: number;
      senderName: string;
      senderPhone: string;
      remark?: string;
      logisticsNo?: string;
      logisticsCompany?: string;
      scannedMetadata: ScannedItem[];
      productStats: ProductStats;
      boxCodes: string[];
      productCodes: string[];
      unpackedBoxCodes: string[];
      brandId?: number;
      brandName?: string;
    }
  ): Promise<InventoryTransferEntity> {
    let transfer: InventoryTransferEntity;

    if (id) {
      transfer = await manager.findOne(this.transferEntity.target, {
        where: { id },
      });
      if (!transfer) {
        throw new CoolCommException('流转记录不存在');
      }
    } else {
      transfer = new InventoryTransferEntity();
    }

    Object.assign(transfer, {
      ...data,
      status: TransferStatus.IN_TRANSIT,
      transferStartTime: new Date(),
    });

    await manager.save(this.transferEntity.target, transfer);
    return transfer;
  }

  /**
   * 更新产品码状态
   */
  private async updateProductCodeStatus(
    manager: any,
    itemCodes: string[],
    isFromHeadquarters: boolean
  ): Promise<void> {
    const updateData: any = {
      transferStatus: CodeTransferStatus.IN_TRANSIT,
    };

    if (isFromHeadquarters) {
      updateData.transferStartTime = new Date();
    }

    const result = await manager.update(
      this.itemCodeCodeEntity.target,
      { codeValue: In(itemCodes) },
      updateData
    );

    if (result.affected !== itemCodes.length) {
      this.logger.warn(
        `产品码状态更新数量不匹配: 预期 ${itemCodes.length}, 实际 ${result.affected}`
      );
    }
  }

  /**
   * 更新箱码状态
   */
  private async updateBoxCodeStatus(
    manager: any,
    unpackProductBoxCodes: string[],
    packedBoxCodes: string[],
    senderId: number,
    senderName: string
  ): Promise<void> {
    // 更新拆包箱码状态
    // 仅更新收箱成功（status=1）的行：同 boxCode 可能残留封箱失败行（status=3），
    // 不过滤会把失败行也误改成已拆包（历史 WARN「拆包箱码更新数量不匹配」的根因）
    if (unpackProductBoxCodes.length > 0) {
      const result = await manager.update(
        this.itemCodePacklogEntity.target,
        { boxCode: In(unpackProductBoxCodes), status: 1 },
        {
          packStatus: PackStatus.UNPACKED,
          unpackTime: new Date(),
          unpackOperatorId: senderId,
          unpackOperatorName: senderName,
        }
      );

      if (result.affected !== unpackProductBoxCodes.length) {
        this.logger.warn(
          `拆包箱码更新数量不匹配: 预期 ${unpackProductBoxCodes.length}, 实际 ${result.affected}`
        );
      }
    }

    // 更新整箱箱码状态（仅成功收箱行，避免误改封箱失败残留行）
    if (packedBoxCodes.length > 0) {
      const result = await manager.update(
        this.itemCodePacklogEntity.target,
        { boxCode: In(packedBoxCodes), status: 1 },
        { transferStatus: CodeTransferStatus.IN_TRANSIT }
      );

      if (result.affected !== packedBoxCodes.length) {
        this.logger.warn(
          `整箱箱码更新数量不匹配: 预期 ${packedBoxCodes.length}, 实际 ${result.affected}`
        );
      }
    }
  }

  /**
   * 判断箱是否允许"重新打包"（撤销出库/快捷退货恢复打包前校验）
   *
   * 发货拆箱时只把箱 packStatus 翻成 2、并不真正把发出的码解出箱籍，所以撤销时
   * 不能盲目"回退打包"——若该箱的成员已被其它已完结/在途单拆分流向别处，回退打包
   * 会把"已到正确经销商的码"重新登记进已打包的箱（与发货已拆包相矛盾），导致
   * downstream 检索出"码在正确经销商却仍在箱里"的错误状态。
   *
   * 仅当该箱的"有效成员"（productCodes 减已提前出库码）全部同时满足：
   *   - 仍位于目标经销商（缺省 = 箱当前所在地）且 transferStatus=0（在库）
   *   - 未售出 / 未销毁 / 未处于收货异常挂起
   *   - 仍归属该箱（relatedBoxCode 为空或等于本箱码）
   * 才允许把 packStatus 从 2 回退为 1。
   */
  private async canRepackBox(
    manager: any,
    boxCode: string,
    targetDealerId?: number
  ): Promise<boolean> {
    const rows = await manager.find(this.itemCodePacklogEntity.target, {
      where: { boxCode },
      order: { id: 'DESC' },
    });
    const valid: ItemCodePackLogEntity | undefined = rows.find(
      r => r.status === 1
    );
    if (!valid) {
      return false;
    }

    const targetDealer = targetDealerId ?? valid.currentDealerId;
    if (targetDealer == null) {
      return false;
    }

    const members = (valid.productCodes || []).filter(
      c => !(valid.alreadyDepartedCodes || []).includes(c)
    );
    if (members.length === 0) {
      return false;
    }

    const entities: ItemCodeCodeEntity[] = await manager.find(
      ItemCodeCodeEntity,
      {
        where: { codeValue: In(members) },
      }
    );
    const entityMap = new Map<string, ItemCodeCodeEntity>(
      entities.map(e => [e.codeValue, e] as [string, ItemCodeCodeEntity])
    );

    for (const mc of members) {
      const e = entityMap.get(mc);
      if (!e) return false;
      if (e.currentDealerId !== targetDealer) return false;
      if (e.transferStatus !== 0) return false;
      if (e.isSold) return false;
      if (e.isDestroyed) return false;
      if (e.exceptionPending) return false;
      if (e.relatedBoxCode && e.relatedBoxCode !== boxCode) return false;
    }

    return true;
  }

  /**
   * 撤销出库流转
   * @param toStatus 撤销后的目标状态，默认 3（已撤销），传 2 表示变为暂存中可继续编辑
   */
  @CoolTransaction({ isolation: 'SERIALIZABLE' })
  async revokeOutBound(
    params: { transferId: number; revokeId: number; toStatus?: number },
    queryRunner?: QueryRunner
  ) {
    const { transferId, revokeId, toStatus } = params;

    const manager = queryRunner
      ? queryRunner.manager
      : this.transferEntity.manager;

    const transfer = await manager.findOne(this.transferEntity.target, {
      where: { id: transferId },
    });
    if (!transfer) {
      throw new CoolCommException('流转记录不存在');
    }

    if (transfer.status !== 0) {
      throw new CoolCommException('当前状态不可撤销');
    }

    const revoke = await manager.findOne(this.baseSysUserEntity.target, {
      where: { id: revokeId },
    });
    if (!revoke) {
      throw new CoolCommException('当前状态不可撤销');
    }

    // 允许撤销：源经销商本人，或源经销商所属的区域经销商（下辖门店）
    let canRevoke = revoke.dealerId === transfer.fromDealerId;
    if (!canRevoke) {
      const revokeDealer = await manager.findOne(
        this.dealerDealerEntity.target,
        {
          where: { id: revoke.dealerId },
        }
      );
      const fromDealer = await manager.findOne(this.dealerDealerEntity.target, {
        where: { id: transfer.fromDealerId },
      });
      if (
        revokeDealer &&
        revokeDealer.level === 1 &&
        fromDealer &&
        fromDealer.parentId === revoke.dealerId
      ) {
        canRevoke = true;
      }
    }
    if (!canRevoke) {
      throw new CoolCommException('当前状态不可撤销');
    }

    // 重置此次出库的流转带来产品流转状态、装箱状态、拆包状态的变化

    // 1. 重置产品码状态
    const scannedMetadata = transfer.scannedMetadata;
    const itemCodes = [];
    for (const metadata of scannedMetadata) {
      if (metadata.type === 'box') {
        itemCodes.push(...metadata.productCodes);
      } else if (metadata.type === 'product') {
        itemCodes.push(metadata.code);
      }
    }

    if (itemCodes.length > 0) {
      await manager.update(
        this.itemCodeCodeEntity.target,
        {
          codeValue: In(itemCodes),
        },
        {
          transferStatus: 0, // 在库
        }
      );
    }

    // 2. 重置箱码状态
    // 只有成员仍完整的箱才"回退打包"（packStatus 2→1）；成员已被其它单拆分流向别处的箱
    // 保持拆包，避免把已到正确经销商的码重新登记进已打包的箱。
    const unpackedBoxCodes = transfer.unpackedBoxCodes;
    if (unpackedBoxCodes && unpackedBoxCodes.length > 0) {
      const repackableBoxCodes: string[] = [];
      for (const boxCode of unpackedBoxCodes) {
        if (await this.canRepackBox(manager, boxCode)) {
          repackableBoxCodes.push(boxCode);
        } else {
          this.logger.warn(
            '撤销出库：箱成员已不完整/被拆分，跳过重新打包，保持拆包',
            { boxCode, transferId }
          );
        }
      }
      if (repackableBoxCodes.length > 0) {
        await manager.update(
          this.itemCodePacklogEntity.target,
          {
            boxCode: In(repackableBoxCodes),
          },
          {
            packStatus: 1, // 恢复打包状态
            unpackTime: null,
            unpackOperatorId: null,
            unpackOperatorName: null,
          }
        );
      }
    }

    const boxCodes = transfer.boxCodes;
    if (boxCodes && boxCodes.length > 0) {
      await manager.update(
        this.itemCodePacklogEntity.target,
        { boxCode: In(boxCodes) },
        { transferStatus: 0 } // 在库
      );
    }

    // 3. 更新流转状态
    const newStatus = toStatus ?? 3; // 默认 3（已撤销），传 2 表示暂存中
    const updateData: any = {
      status: newStatus,
    };

    if (newStatus === 3) {
      // 完全撤销时记录撤销信息
      updateData.revokeId = revokeId;
      updateData.revokeName = revoke.name;
      updateData.revokeTime = new Date();
    }

    await manager.update(this.transferEntity.target, transferId, updateData);

    // 4. 恢复出库时扣减的库存（与码状态同一事务，替代原事件异步回冲，避免回冲静默丢失）
    // 撤销回冲是还原性入库，不累加累计存量 totalProductionQuantity（与原事件语义一致）
    const revokeStats = transfer.productStats;
    if (revokeStats && typeof revokeStats === 'object') {
      const revokeReason =
        '撤销出库' + '流转单号:' + transfer.transferOrderNumber;
      for (const productIdStr in revokeStats) {
        if (productIdStr === 'unknown') {
          continue;
        }
        if (!Object.prototype.hasOwnProperty.call(revokeStats, productIdStr)) {
          continue;
        }
        const productInfo = revokeStats[productIdStr];
        const productId = parseInt(productIdStr, 10);
        if (
          !productInfo ||
          !(productInfo.totalProductCount > 0) ||
          isNaN(productId)
        ) {
          continue;
        }
        await this.inventoryStockService.handleStockIncrease(
          transfer.fromDealerId,
          productId,
          productInfo.totalProductCount,
          revokeReason,
          revoke.name,
          queryRunner,
          { accumulateTotal: false }
        );
      }
    }

    // 5. 事件发件箱：流转单撤销（与业务同事务）
    // M3-P0 契约对齐：id String() 化、transferNo 键名、补 dealerExternalId/dealerPath（收货方范围）
    await this.mallOutboxService.emit({
      type: OUTBOX_EVENT_TYPES.TRANSFER_REVOKED,
      payload: {
        brandId: transfer.brandId ?? null,
        transferId: String(transfer.id),
        transferNo: transfer.transferOrderNumber ?? undefined,
        fromDealerId: transfer.fromDealerId,
        toDealerId: transfer.toDealerId,
        dealerExternalId: transfer.toDealerId,
        dealerPath: [transfer.toDealerId],
        revokeName: revoke.name,
      },
      brandId: transfer.brandId ?? 0,
      relatedType: 'transfer',
      relatedId: transfer.id,
      dedupeKey: `transfer-${transfer.id}-revoked`,
      queryRunner,
    });

    return transfer;
  }

  /**
   * 组装声称发货的产品码列表（箱码展开为箱内产品码，去重）
   */
  private expandClaimedCodes(scannedMetadata: any[]): string[] {
    const claimed = new Set<string>();
    for (const metadata of scannedMetadata || []) {
      if (metadata.type === 'box') {
        for (const pc of metadata.productCodes || []) {
          claimed.add(pc);
        }
      } else if (metadata.type === 'product') {
        claimed.add(metadata.code);
      }
    }
    return Array.from(claimed);
  }

  /**
   * 确认流转（入库确认，含异常上报）
   * 将确认收货和异常上报合并为一次操作（扫码模式）
   */
  @CoolTransaction({ isolation: 'SERIALIZABLE' })
  async confirmInboundWithException(
    params: {
      id: number;
      receiverId: number;
      receiverName: string;
      remark?: string;
      // 异常相关参数
      exceptionDescription?: string;
      underScannedCodes?: string[];
      extraCodes?: string[];
      receiptMode?: 'scan' | 'manual-confirm';
    },
    queryRunner?: QueryRunner
  ) {
    return this.doConfirmReceipt(queryRunner, {
      ...params,
      receiptMode: params.receiptMode || 'scan',
    });
  }

  /**
   * 收货核心逻辑（单事务）
   *
   * receiptMode:
   * - scan         扫码核验：只收实际扫到的码；缺失/多出的码挂起待处理
   * - manual-confirm 整单人工确认到货（免扫描，全量信任收货）
   * - auto         系统自动确认到货（定时任务，全量信任收货）
   */
  private async doConfirmReceipt(
    queryRunner: QueryRunner,
    opts: {
      id: number;
      receiptMode: 'scan' | 'manual-confirm' | 'auto';
      receiverId: number;
      receiverName: string;
      remark?: string;
      exceptionDescription?: string;
      underScannedCodes?: string[];
      extraCodes?: string[];
    }
  ): Promise<InventoryTransferEntity> {
    const {
      id,
      receiptMode,
      receiverId,
      receiverName,
      remark,
      exceptionDescription,
      underScannedCodes = [],
      extraCodes = [],
    } = opts;
    const manager = queryRunner
      ? queryRunner.manager
      : this.transferEntity.manager;

    // 查询流转记录
    const transfer = await manager.findOne(InventoryTransferEntity, {
      where: { id },
    });

    if (!transfer) {
      throw new CoolCommException('流转记录不存在');
    }

    // 0-流转中 1-已完成 2-暂存中 3-已撤销
    if (transfer.status !== 0) {
      throw new CoolCommException('当前状态不可确认');
    }

    // 获取目标经销商信息
    const toDealer = await manager.findOne(DealerDealerEntity, {
      where: { id: transfer.toDealerId },
    });

    if (!toDealer) {
      throw new CoolCommException('目标经销商不存在');
    }

    // 声称的产品码（箱码展开为箱内产品码）
    const claimed = this.expandClaimedCodes(transfer.scannedMetadata);

    // ===== 整单人工/系统自动确认：全量收货（与历史行为一致） =====
    if (receiptMode === 'manual-confirm' || receiptMode === 'auto') {
      // 更新产品码状态
      if (claimed.length > 0) {
        await manager.update(
          ItemCodeCodeEntity,
          { codeValue: In(claimed) },
          {
            currentDealerId: transfer.toDealerId,
            currentDealerName: transfer.toDealerName,
            isInStore: toDealer.isStore, // 在仓库
            transferStatus: 0, // 入库状态
          }
        );
      }

      // 更新箱码状态
      const boxCodes = transfer.boxCodes;
      if (boxCodes && boxCodes.length > 0) {
        await manager.update(
          ItemCodePackLogEntity,
          { boxCode: In(boxCodes) },
          {
            currentDealerId: transfer.toDealerId,
            currentDealerName: transfer.toDealerName,
            transferStatus: 0, // 入库状态
          }
        );
      }

      await manager.update(InventoryTransferEntity, id, {
        status: 1, // 更新为已完成
        receiverId,
        receiverName,
        transferConfirmTime: new Date(),
        remark,
        receiptMode,
        receiptMeta: { receiptMode } as any,
      });

      const updatedTransfer = await manager.findOne(InventoryTransferEntity, {
        where: { id },
      });

      this.logger.info('收货确认成功（全量确认）', {
        transferId: id,
        transferOrderNumber: transfer.transferOrderNumber,
        receiptMode,
        receiverId,
        receiverName,
      });

      // 收货入库：给收货方增加库存（与码状态同一事务，替代原事件异步入账）
      await this.applyInboundStock(
        queryRunner,
        transfer,
        transfer.productStats,
        receiverName
      );

      // 事件发件箱：流转单确认（人工整单/系统自动路径）
      await this.emitTransferConfirmed(
        transfer,
        receiptMode,
        receiverName,
        queryRunner
      );

      return updatedTransfer;
    }

    // ===== 扫码核验模式：只收实际扫到的码 =====
    // 缺失 = 声称 - 实际扫到；多出 = 实际扫到 - 声称
    const claimedSet = new Set(claimed);
    const missingSet = new Set(
      (underScannedCodes || []).filter(c => claimedSet.has(c))
    );
    const received = claimed.filter(c => !missingSet.has(c));

    // ===== 多出码：区分产品码/箱码；未拆箱的整箱是原子单位，连箱挂起 =====
    // 有效箱判定：同一 boxCode 多行时取 id 最新且 status=1(已确认) 且 packStatus=1(已打包)
    // extraBoxMap 快照（箱→挂起内码）在挂起时落盘，解决/溯源一律读快照，不从 relatedBoxCode 反推
    const transferBoxSet = new Set(transfer.boxCodes || []);
    const suspendedBoxes: string[] = [];
    const extraBoxMap: Record<string, string[]> = {};
    const extraList: string[] = [];

    const isValidExtraCode = (entity?: ItemCodeCodeEntity): boolean => {
      if (!entity) {
        this.logger.warn('多出码不存在，忽略');
        return false;
      }
      if (
        entity.isSold ||
        entity.isDestroyed ||
        entity.currentDealerId == null
      ) {
        this.logger.warn('多出码已售/已销毁/无归属，无法挂起，忽略', {
          code: entity.codeValue,
          isSold: entity.isSold,
          isDestroyed: entity.isDestroyed,
          currentDealerId: entity.currentDealerId,
        });
        return false;
      }
      return true;
    };

    // 取每个箱码 id 最新且有效（已确认、已打包、有归属）的行
    const pickValidBoxRows = (rows: ItemCodePackLogEntity[]) => {
      const byBox = new Map<string, ItemCodePackLogEntity>();
      for (const row of rows) {
        const cur = byBox.get(row.boxCode);
        if (!cur || row.id > cur.id) byBox.set(row.boxCode, row);
      }
      const result = new Map<string, ItemCodePackLogEntity>();
      for (const [boxCode, row] of byBox) {
        if (
          row.status === 1 &&
          row.packStatus === PackStatus.PACKED &&
          row.currentDealerId != null
        ) {
          result.set(boxCode, row);
        }
      }
      return result;
    };

    // 箱内码成员口径：productCodes 减已提前出库的码
    const boxMemberCodes = (row: ItemCodePackLogEntity) =>
      (row.productCodes || []).filter(
        c => !(row.alreadyDepartedCodes || []).includes(c)
      );

    if (extraCodes && extraCodes.length > 0) {
      const extraUnique = Array.from(new Set(extraCodes));

      // 入口守卫：声称清单内的码不是多收（按缺失/部分收语义），进不了多收挂起
      const claimedExtras = extraUnique.filter(c => claimedSet.has(c));
      if (claimedExtras.length > 0) {
        this.logger.warn('多出码同时在声称清单内，按收货核验处理，忽略', {
          codes: claimedExtras,
        });
      }

      const boxExtras = extraUnique.filter(
        c => BOX_CODE_PATTERN.test(c) && !transferBoxSet.has(c)
      );
      const codeExtras = extraUnique.filter(
        c => !BOX_CODE_PATTERN.test(c) && !claimedSet.has(c)
      );

      // ---- 整箱多收：挂箱 + 箱内全部有效内码 ----
      const boxRows = boxExtras.length
        ? await manager.find(ItemCodePackLogEntity, {
            where: { boxCode: In(boxExtras) },
          })
        : [];
      const validBoxByCode = pickValidBoxRows(boxRows);
      for (const boxCode of boxExtras) {
        const row = validBoxByCode.get(boxCode);
        if (!row) {
          this.logger.warn('多出箱码不存在/已拆包/未确认，忽略', { boxCode });
          continue;
        }
        // 展开箱内码（减已提前出库码，再排除声称清单内的码）
        const members = boxMemberCodes(row).filter(c => !claimedSet.has(c));
        const memberEntities = members.length
          ? await manager.find(ItemCodeCodeEntity, {
              where: { codeValue: In(members) },
            })
          : [];
        const memberEntityMap = new Map(
          memberEntities.map(e => [e.codeValue, e])
        );
        const validMembers: string[] = [];
        for (const mc of members) {
          if (isValidExtraCode(memberEntityMap.get(mc))) validMembers.push(mc);
        }
        // ≥1 个内码挂起成功才挂箱（防"只有挂起箱、没有可解决码"的死挂起）
        if (validMembers.length > 0) {
          suspendedBoxes.push(boxCode);
          extraBoxMap[boxCode] = validMembers;
          extraList.push(...validMembers);
        } else {
          this.logger.warn('多出整箱内码均无法挂起，箱不挂起，忽略', {
            boxCode,
          });
        }
      }

      // ---- 多收箱内码（产品码）：挂该码，并连"码所属的未拆箱"一起挂 ----
      if (codeExtras.length > 0) {
        const extraEntities = await manager.find(ItemCodeCodeEntity, {
          where: { codeValue: In(codeExtras) },
        });
        const extraEntityMap = new Map(
          extraEntities.map(e => [e.codeValue, e])
        );
        const otherBoxCodes = Array.from(
          new Set(
            codeExtras
              .map(c => extraEntityMap.get(c)?.relatedBoxCode)
              .filter((c): c is string => !!c)
          )
        );
        const otherBoxRows = otherBoxCodes.length
          ? await manager.find(ItemCodePackLogEntity, {
              where: { boxCode: In(otherBoxCodes) },
            })
          : [];
        const validOtherBoxes = pickValidBoxRows(otherBoxRows);

        for (const code of codeExtras) {
          const entity = extraEntityMap.get(code);
          if (!isValidExtraCode(entity)) continue;
          extraList.push(code);
          // 码所属箱仍是有效整箱且确实含该码 → 连箱挂起（只挂这个码+箱，不展开其余内码）
          const relatedBox = entity?.relatedBoxCode;
          if (relatedBox) {
            const row = validOtherBoxes.get(relatedBox);
            if (
              row &&
              boxMemberCodes(row).includes(code) &&
              !transferBoxSet.has(relatedBox)
            ) {
              if (!extraBoxMap[relatedBox]) {
                suspendedBoxes.push(relatedBox);
                extraBoxMap[relatedBox] = [];
              }
              extraBoxMap[relatedBox].push(code);
            }
          }
        }
      }
    }

    const missing = Array.from(missingSet);
    const hasDiscrepancy =
      missing.length > 0 || extraList.length > 0 || suspendedBoxes.length > 0;

    // 查询涉及码的实体（产品ID映射，用于收货统计）
    const involvedCodes = Array.from(
      new Set([...received, ...missing, ...extraList])
    );
    const involvedEntities = involvedCodes.length
      ? await manager.find(ItemCodeCodeEntity, {
          where: { codeValue: In(involvedCodes) },
        })
      : [];
    const entityByCode = new Map(involvedEntities.map(e => [e.codeValue, e]));

    // 已收码 → 收货方在库
    if (received.length > 0) {
      await manager.update(
        ItemCodeCodeEntity,
        { codeValue: In(received) },
        {
          currentDealerId: transfer.toDealerId,
          currentDealerName: transfer.toDealerName,
          isInStore: toDealer.isStore, // 在仓库
          transferStatus: 0, // 入库状态
        }
      );
    }

    // 缺失码 → 挂起（归属保持发货方、在途状态不变，靠 exceptionPending + transferStatus=1 拦截再发货/售出）
    if (missing.length > 0) {
      await manager.update(
        ItemCodeCodeEntity,
        { codeValue: In(missing) },
        {
          exceptionPending: 1,
          exceptionTransferId: id,
          exceptionType: 'missing',
        }
      );
    }

    // 多出码 → 挂起（归属不变，靠 exceptionPending 拦截再发货/售出）
    if (extraList.length > 0) {
      await manager.update(
        ItemCodeCodeEntity,
        { codeValue: In(extraList) },
        {
          exceptionPending: 1,
          exceptionTransferId: id,
          exceptionType: 'extra',
        }
      );
    }

    // 多出整箱 → 箱挂起（原子单位，挂起期间整箱不可发出/退货）
    if (suspendedBoxes.length > 0) {
      await manager.update(
        ItemCodePackLogEntity,
        { boxCode: In(suspendedBoxes) },
        {
          exceptionPending: 1,
          exceptionTransferId: id,
          exceptionType: 'extra',
        }
      );
    }

    // 箱码按接收情况处理：全收→移收货方；部分→拆包留在发货方；全缺→留在发货方
    const boxResults: Record<string, string> = {};
    // 整箱缺失快照（箱→箱内码）：整箱未扫码时按原子单位挂起，解决界面可整箱一键处理
    const missingBoxMap: Record<string, string[]> = {};
    const boxCodes = transfer.boxCodes;
    if (boxCodes && boxCodes.length > 0) {
      // 构建 箱码→箱内产品码 映射（来自发货扫码明细）
      const boxProductMap = new Map<string, string[]>();
      for (const metadata of transfer.scannedMetadata || []) {
        if (
          metadata.type === 'box' &&
          metadata.status !== BoxStatus.UNPACKED &&
          metadata.code
        ) {
          boxProductMap.set(metadata.code, metadata.productCodes || []);
        }
      }
      const receivedSet = new Set(received);
      const boxesToMove: string[] = [];
      for (const boxCode of boxCodes) {
        const boxProducts = boxProductMap.get(boxCode) || [];
        const receivedInBox = boxProducts.filter(c => receivedSet.has(c));
        if (receivedInBox.length === boxProducts.length) {
          // 注意：boxProducts 为空（历史 miduo 占位箱无成员快照）时 0 === 0 也会落到这里，
          // 按"整箱已收"处理——与历史行为一致，此处只在日志上暴露异常
          if (boxProducts.length === 0) {
            this.logger.warn('箱内码快照为空，按整箱已收处理', {
              transferId: id,
              boxCode,
            });
          }
          boxesToMove.push(boxCode);
          boxResults[boxCode] = 'received';
        } else if (receivedInBox.length === 0) {
          boxResults[boxCode] = 'missing';
          // 整箱缺失：成员必须确实全部落在缺失清单内（防脏数据把不属本单的码算进箱），
          // 落快照后由解决界面按整箱一键处理
          const missingMembers = boxProducts.filter(c => missingSet.has(c));
          if (missingMembers.length === boxProducts.length) {
            missingBoxMap[boxCode] = missingMembers;
          } else {
            this.logger.warn('整箱成员未全部落在缺失清单，不按整箱缺失挂起', {
              transferId: id,
              boxCode,
            });
          }
        } else {
          // 部分收到：拆包留在发货方，自动阻止整箱再发货
          await manager.update(
            ItemCodePackLogEntity,
            { boxCode },
            {
              packStatus: PackStatus.UNPACKED,
              unpackTime: new Date(),
              unpackOperatorId: receiverId,
              unpackOperatorName: receiverName,
            }
          );
          boxResults[boxCode] = 'partial';
        }
      }
      if (boxesToMove.length > 0) {
        await manager.update(
          ItemCodePackLogEntity,
          { boxCode: In(boxesToMove) },
          {
            currentDealerId: transfer.toDealerId,
            currentDealerName: transfer.toDealerName,
            transferStatus: 0, // 入库状态
          }
        );
      }
    }

    // 统计实际收货（按产品，每码计 1，与 productStats 语义一致）
    const receivedStats: Record<string, any> = {};
    for (const code of received) {
      const entity = entityByCode.get(code);
      if (!entity || entity.productId == null) continue;
      const key = entity.productId.toString();
      if (!receivedStats[key]) {
        receivedStats[key] = {
          productName: entity.productName,
          catNumber: entity.catNumber,
          totalProductCount: 0,
        };
      }
      receivedStats[key].totalProductCount += 1;
    }

    const receiptMeta: any = {
      receiptMode: 'scan',
      receivedCodes: received,
      missingCodes: missing,
      extraCodes: extraList,
      extraBoxes: suspendedBoxes,
      extraBoxMap,
      // 整箱缺失快照（箱→箱内码），与多收的 extraBoxMap 对称
      missingBoxMap,
      receivedStats,
      boxResults,
    };

    // 更新流转状态及确认信息
    const updateData: any = {
      status: 1, // 更新为已完成
      receiverId,
      receiverName,
      transferConfirmTime: new Date(),
      remark,
      receiptMode,
      receiptMeta,
    };

    // 有缺失/多出则置为异常待处理
    if (hasDiscrepancy) {
      // 方案A：exceptionMeta 只存"报告元数据 + 逐码解决记录"；
      // 缺失/多出清单、连箱挂起快照一律在 receiptMeta（不可变快照），剩余列表读取时现算
      updateData.exceptionStatus = 1; // 待处理
      updateData.exceptionMeta = {
        transferId: id,
        transferOrderNumber: transfer.transferOrderNumber,
        reporterId: receiverId,
        reporterName: receiverName,
        description: exceptionDescription || '',
        receiptMode: 'scan',
        receivedCount: received.length,
        reportTime: new Date().toISOString(),
        resolutions: {},
      };
    } else {
      updateData.exceptionStatus = 0;
      updateData.exceptionMeta = null;
    }

    await manager.update(InventoryTransferEntity, id, updateData);

    // 重新获取更新后的流转单信息
    const updatedTransfer = await manager.findOne(InventoryTransferEntity, {
      where: { id },
    });

    this.logger.info('收货确认成功（扫码核验）', {
      transferId: id,
      transferOrderNumber: transfer.transferOrderNumber,
      receiverId,
      receiverName,
      receivedCount: received.length,
      missingCount: missing.length,
      extraCount: extraList.length,
      missingBoxCount: Object.keys(missingBoxMap).length,
      extraBoxCount: suspendedBoxes.length,
    });

    // 收货入库：扫码核验按实际收到的码入账（与码状态同一事务，替代原事件异步入账）
    await this.applyInboundStock(
      queryRunner,
      transfer,
      receivedStats,
      receiverName
    );

    // 事件发件箱：流转单确认（扫码核验路径,含异常待处理场景）
    await this.emitTransferConfirmed(
      transfer,
      receiptMode,
      receiverName,
      queryRunner
    );

    return updatedTransfer;
  }

  /**
   * 事件发件箱：流转单确认事件(人工扫码/人工整单/系统自动三条路径共用,
   * 与业务同事务;dedupeKey 固定为单号维度,同一单只发一次)
   */
  private async emitTransferConfirmed(
    transfer: InventoryTransferEntity,
    receiptMode: string,
    receiverName: string,
    queryRunner: QueryRunner
  ) {
    // M3-P0 契约对齐：id String() 化、transferNo 键名、补 dealerExternalId/dealerPath（收货方范围）
    await this.mallOutboxService.emit({
      type: OUTBOX_EVENT_TYPES.TRANSFER_CONFIRMED,
      payload: {
        brandId: transfer.brandId ?? null,
        transferId: String(transfer.id),
        transferNo: transfer.transferOrderNumber ?? undefined,
        toDealerId: transfer.toDealerId,
        toDealerName: transfer.toDealerName,
        dealerExternalId: transfer.toDealerId,
        dealerPath: [transfer.toDealerId],
        receiptMode,
        receiverName,
      },
      brandId: transfer.brandId ?? 0,
      relatedType: 'transfer',
      relatedId: transfer.id,
      dedupeKey: `transfer-${transfer.id}-confirmed`,
      queryRunner,
    });
  }

  /**
   * 收货入库增加库存（须在收货事务内调用）
   * 按产品统计给收货方增加库存；收货入库是正向入库，累加累计存量（与原事件语义一致）。
   * unknown 桶（扫码项缺产品元数据）无法定位库存，跳过（与原事件逻辑一致）。
   */
  private async applyInboundStock(
    queryRunner: QueryRunner | undefined,
    transfer: InventoryTransferEntity,
    statsSource: Record<string, any>,
    operatorName: string
  ) {
    if (!statsSource || typeof statsSource !== 'object') {
      return;
    }
    const reason = '收货入库' + '流转单号:' + transfer.transferOrderNumber;
    for (const productIdStr in statsSource) {
      if (productIdStr === 'unknown') {
        continue;
      }
      if (!Object.prototype.hasOwnProperty.call(statsSource, productIdStr)) {
        continue;
      }
      const productInfo = statsSource[productIdStr];
      const productId = parseInt(productIdStr, 10);
      if (
        !productInfo ||
        typeof productInfo !== 'object' ||
        !(productInfo.totalProductCount > 0) ||
        isNaN(productId)
      ) {
        continue;
      }
      await this.inventoryStockService.handleStockIncrease(
        transfer.toDealerId,
        productId,
        productInfo.totalProductCount,
        reason,
        operatorName,
        queryRunner
      );
    }
  }

  /**
   * 确认流转（入库确认）
   * @param id 流转单ID
   * @param receiverId 确认人ID
   * @param receiverName 确认人姓名
   */
  @CoolTransaction({ isolation: 'SERIALIZABLE' })
  async confirmInbound(
    params: {
      id: number;
      receiverId: number;
      receiverName: string;
      remark?: string;
      receiptMode?: 'scan' | 'manual-confirm' | 'auto';
      underScannedCodes?: string[];
      extraCodes?: string[];
      exceptionDescription?: string;
    },
    queryRunner?: QueryRunner
  ) {
    const { receiptMode = 'manual-confirm' } = params;
    return this.doConfirmReceipt(queryRunner, {
      ...params,
      receiptMode,
    });
  }

  /**
   * 取消流转
   */
  async cancel(id: number) {
    const transfer = await this.transferEntity.findOne({ where: { id } });
    if (!transfer) {
      throw new Error('流转记录不存在');
    }

    if (transfer.status !== 0) {
      throw new Error('当前状态不可取消');
    }

    // 更新流转状态
    await this.transferEntity.update(id, { status: 2 });

    return true;
  }

  async getTraceInfo(params: {
    code: string;
    brandId?: number;
    adminUserId?: number;
  }) {
    const { code, brandId, adminUserId } = params;
    // 先通过模式判断是箱码还是产品码
    // 检查码格式
    const productCodePattern = /^[A-Z][0-9A-Z]{7}$/; // 产品码：1位字母 + 11位数字
    const miduoCodePattern = /^[0-9]{8}$/; // 8位数字
    const boxCodePattern = /^X\d{6}[A-Z]{2}\d{4}$/; // 箱码：X + 年月日(6位) + 字母(2位) + 序列号(4位)
    let transfers: InventoryTransferEntity[] = [];
    let cancelledTransfers: InventoryTransferEntity[] = [];
    let itemcode: ItemCodeCodeEntity | null = null;
    let packlog: ItemCodePackLogEntity | null = null;
    let buyer: UserInfoEntity | null = null;
    let recommender: UserInfoEntity | null = null;

    // 套盒关联信息：当输入的码属于某个套盒时记录
    let kitInfo: {
      belongsToKit: boolean;
      originalCode: string;
      kitCode: string;
      attachmentCodeValues: string[];
      productQuantity: number;
    } | null = null;

    if (productCodePattern.test(code) || miduoCodePattern.test(code)) {
      // 产品码
      // 找到产品码对应的条目
      itemcode = await this.itemCodeCodeEntity.findOne({
        where: {
          codeValue: code,
        },
      });
      if (!itemcode) {
        throw new CoolCommException('产品码不存在');
      }
      // 检查该码是否属于某个套盒（有父级码值）
      if (itemcode.parentCodeValue) {
        const parentItemcode = await this.itemCodeCodeEntity.findOne({
          where: {
            codeValue: itemcode.parentCodeValue,
          },
        });
        if (parentItemcode) {
          kitInfo = {
            belongsToKit: true,
            originalCode: code,
            kitCode: itemcode.parentCodeValue,
            attachmentCodeValues: parentItemcode.attachmentCodeValues || [],
            productQuantity: parentItemcode.productQuantity || 1,
          };
        }
        itemcode = parentItemcode;
      }
      if (itemcode.isSold) {
        buyer = await this.userInfoEntity.findOne({
          where: {
            id: itemcode.buyerId,
          },
        });
        if (itemcode.recommenderId) {
          recommender = await this.userInfoEntity.findOne({
            where: {
              id: itemcode.recommenderId,
            },
          });
        }
      }
      // 找到该产品码对应的箱码
      const boxCode = itemcode.relatedBoxCode;
      // 找到打包信息
      packlog = await this.itemCodePacklogEntity.findOne({
        where: {
          boxCode: boxCode,
        },
      });

      // 如果未拆包，则查询该产品码对应的箱码的流转情况
      const packedTransfers = await this.transferEntity.find({
        where: {
          boxCodes: Like(`%${itemcode.relatedBoxCode}%`),
          status: In([0, 1]), // 只查询待确认和已确认的流转单，排除取消(2)和撤销(3)
        },
        order: { createTime: 'ASC' }, // 按创建时间升序排列
      });

      // 查询撤销的转运单
      const packedCancelledTransfers = await this.transferEntity.find({
        where: {
          boxCodes: Like(`%${itemcode.relatedBoxCode}%`),
          status: 3, // 只查询撤销状态的转运单
        },
        order: { createTime: 'ASC' }, // 按创建时间升序排列
      });

      // 如果已拆包，则查询该产品码的流转情况（如果属于套盒，同时查询套盒码）
      const unpackedTransfers = await this.transferEntity.find({
        where: [
          {
            productCodes: Like(`%${code}%`),
            status: In([0, 1]),
          },
          ...(kitInfo
            ? [
                {
                  productCodes: Like(`%${kitInfo.kitCode}%`),
                  status: In([0, 1]),
                },
              ]
            : []),
        ],
        order: { createTime: 'ASC' },
      });

      // 查询撤销的转运单（已拆包）
      const unpackedCancelledTransfers = await this.transferEntity.find({
        where: [
          {
            productCodes: Like(`%${code}%`),
            status: 3,
          },
          ...(kitInfo
            ? [
                {
                  productCodes: Like(`%${kitInfo.kitCode}%`),
                  status: 3,
                },
              ]
            : []),
        ],
        order: { createTime: 'ASC' },
      });

      transfers = [...packedTransfers, ...unpackedTransfers];
      cancelledTransfers = [
        ...packedCancelledTransfers,
        ...unpackedCancelledTransfers,
      ];
    } else if (boxCodePattern.test(code)) {
      // 找到箱码对应的条目
      packlog = await this.itemCodePacklogEntity.findOne({
        where: {
          boxCode: code,
        },
      });
      // 箱码
      transfers = await this.transferEntity.find({
        where: {
          boxCodes: Like(`%${code}%`),
          status: In([0, 1]), // 只查询待确认和已确认的流转单，排除取消(2)和撤销(3)
        },
        order: { createTime: 'ASC' }, // 按创建时间升序排列
      });

      // 多收挂起它的收货单：receiptMeta.extraBoxes/extraBoxMap 中含该箱
      // （引号定界 + 定长字母数字码，无注入/误配；箱码不会出现在 receivedCodes/extraCodes 等产品码字段）
      const extraBoxTransfers = await this.transferEntity.find({
        where: {
          receiptMeta: Like(`%"${code}"%`),
          status: In([0, 1]),
        },
        order: { createTime: 'ASC' },
      });
      transfers = [...transfers, ...extraBoxTransfers];
      // 按 id 去重（防同单既声称又挂起重复出现）
      const seenTransferIds = new Set<number>();
      transfers = transfers.filter(t => {
        if (seenTransferIds.has(t.id)) return false;
        seenTransferIds.add(t.id);
        return true;
      });

      // 查询撤销的转运单（箱码）
      cancelledTransfers = await this.transferEntity.find({
        where: {
          boxCodes: Like(`%${code}%`),
          status: 3, // 只查询撤销状态的转运单
        },
        order: { createTime: 'ASC' }, // 按创建时间升序排列
      });
    }

    // 品牌校验：如果传入了 brandId，检查溯源产品的品牌是否匹配
    if (brandId) {
      const tracedBrandId = boxCodePattern.test(code)
        ? packlog?.brandId
        : itemcode?.brandId;
      if (tracedBrandId && tracedBrandId !== brandId) {
        throw new CoolCommException('溯源产品品牌不符');
      }
    }

    // ===== 经销商溯源范围控制 =====
    // 经销商身份一律由登录态（adminUserId）解析，不信任前端传入的 dealerId。
    // 总部（level=0）保持全局溯源；区域/门店进入经销商溯源：只能查经手过的码，
    // 且链路从第一环经手事件起截取、保留到链路终点。
    let traceMode: 'global' | 'dealer' = 'global';
    let traceDealerName = '';
    let scopeIds: number[] | null = null;

    if (adminUserId) {
      const user = await this.baseSysUserEntity.findOne({
        where: { id: adminUserId },
      });
      const dealerId = user?.dealerId;
      if (dealerId) {
        const dealer = await this.dealerDealerEntity.findOne({
          where: { id: dealerId, isDeleted: 0 },
        });
        traceDealerName = user?.dealerName || dealer?.name || '';
        if (dealer && dealer.level !== 0) {
          traceMode = 'dealer';
          // 区域（level=1）= 自身 + 下属门店；门店 = 自身
          scopeIds = await this.expandDealerScopeForQuery(dealerId);
        }
      }
    }

    if (scopeIds) {
      const scope = new Set(scopeIds);
      // 访问控制：该码必须“经手”过当前经销商范围
      // （撤销单 status=3 从未实际移动货，不视为经手，不授予访问权）
      const handled =
        transfers.some(
          t => scope.has(t.fromDealerId) || scope.has(t.toDealerId)
        ) ||
        (itemcode?.currentDealerId != null &&
          scope.has(itemcode.currentDealerId)) ||
        (packlog?.currentDealerId != null &&
          scope.has(packlog.currentDealerId));
      if (!handled) {
        throw new CoolCommException('该条码未经您经手，无权查询溯源信息');
      }

      // 按时间正序（transferStartTime，缺失回退 createTime），
      // 从第一环经手事件起截取，保留到链路终点（前端“当前位置/售出”逻辑据此保持正确）
      const ts = (t: InventoryTransferEntity) =>
        t.transferStartTime
          ? new Date(t.transferStartTime).getTime()
          : new Date(t.createTime).getTime();
      transfers.sort((a, b) => ts(a) - ts(b));
      const startIdx = transfers.findIndex(
        t => scope.has(t.fromDealerId) || scope.has(t.toDealerId)
      );
      transfers =
        startIdx > 0
          ? transfers.slice(startIdx)
          : startIdx === -1
          ? []
          : transfers;

      // 撤销单仅保留与本经销商范围相关的，避免泄露他人撤销记录
      cancelledTransfers = cancelledTransfers.filter(
        t => scope.has(t.fromDealerId) || scope.has(t.toDealerId)
      );
    }

    // 为每个转运单计算被查码的收货状态（追踪诚实展示用：
    // 区分"扫码收到/声称缺失/多出挂起/整单人工或自动确认"）
    for (const transfer of transfers) {
      (transfer as any).codeTrace = this.computeTransferCodeTrace(
        transfer,
        code,
        boxCodePattern.test(code)
      );
    }

    // ===== 总部直发门店时补充门店上级经销商 =====
    // 总部→区域→门店三层：出库方为总部(id=1)、收货方为门店(level=2)的转运单，
    // 溯源卡片需展示门店的上级经销商（区域），看清货物实际归属链路；
    // 非总部直发、收货方为区域/总部时不附加
    const hqDirectToDealerIds = [
      ...new Set(
        transfers
          .filter(t => t.fromDealerId === 1)
          .map(t => t.toDealerId)
          .filter(id => id && id !== 1)
      ),
    ];
    if (hqDirectToDealerIds.length > 0) {
      const toDealers = await this.dealerDealerEntity.find({
        where: { id: In(hqDirectToDealerIds) },
      });
      // 上级经销商 id 集合（仅门店 level=2 有上级语义）
      const parentIds = [
        ...new Set(
          toDealers
            .filter(d => d.level === 2 && d.parentId)
            .map(d => d.parentId)
        ),
      ];
      const parentNameMap = new Map<number, string>();
      if (parentIds.length > 0) {
        const parents = await this.dealerDealerEntity.find({
          where: { id: In(parentIds) },
        });
        parents.forEach(p => parentNameMap.set(p.id, p.name));
      }
      const toDealerMap = new Map(toDealers.map(d => [d.id, d]));
      for (const transfer of transfers) {
        if (transfer.fromDealerId !== 1) continue;
        const toDealer = toDealerMap.get(transfer.toDealerId);
        if (toDealer && toDealer.level === 2 && toDealer.parentId) {
          (transfer as any).toDealerParentName =
            parentNameMap.get(toDealer.parentId) || '';
        }
      }
    }

    // ===== 扫码验证流水 =====
    // 验真是消费者行为,不属于经销商链路机密:traceMode='dealer' 时同样返回,
    // 便于经销商了解该码动销情况(访问权已由上文"经手"校验保证)
    const isBox = boxCodePattern.test(code);
    // 查询码集合:产品码 = 自身码 + 所属套盒码(套盒父码被扫的流水也归入轨迹);
    // 箱码 = 箱码本身(验真是单品行为,不做箱内所有产品码聚合)
    const flowCodes = [
      ...new Set(
        isBox ? [code] : [code, ...(kitInfo ? [kitInfo.kitCode] : [])]
      ),
    ];
    const verifyFlows = await this.itemCodeVerifyFlowEntity.find({
      where: { code: In(flowCodes) },
      // id DESC 兜底:同一秒多条流水时排序稳定(最新插入的在前)
      order: { verifyTime: 'DESC', id: 'DESC' },
      take: 100, // 防恶意重复扫码刷爆时间线
    });
    // 老数据回退:该码无任何流水(流水功能上线前的合并记录),返回按码汇总行供前端展示粗粒度信息
    let legacyVerifyLog: ItemCodeVerifyLogEntity | null = null;
    if (verifyFlows.length === 0) {
      legacyVerifyLog = await this.itemCodeVerifyLogEntity.findOne({
        where: { code: In(flowCodes) },
        order: { verifyTime: 'DESC', id: 'DESC' },
      });
    }

    // ===== 终端消费者退货退款流水 =====
    // 退货是消费者行为(与验真同类),不属于经销商链路机密:traceMode='dealer' 时同样返回,
    // 访问权已由上文"经手"校验保证,故不按 scopeIds 裁剪(口径与 verifyFlows 一致)。
    // 退货记录只按【产品码】存储(return.ts 前置校验:仅产品码、套盒子码不可单独退),
    // 因此产品码入参查自身;箱码/套盒入参不聚合箱内/盒内子码(与 verifyFlows 同口径)。
    const returnCodes: string[] = boxCodePattern.test(code) ? [] : [code];
    let returnRecords: InventoryReturnRecordsEntity[] = [];
    if (returnCodes.length > 0) {
      returnRecords = await this.inventoryReturnRecordEntity.find({
        where: { codeValue: In(returnCodes), status: 0 }, // 撤销单(status=1)不展示;撤销功能尚未实现,前置兼容
        order: { createTime: 'DESC', id: 'DESC' }, // createTime 即退货时间(return.ts 写入处显式赋值)
        take: 100, // 同码多轮"售出→退回→复售"极端上限,防刷
      });
    }

    return {
      code,
      isBoxCode: boxCodePattern.test(code),
      transfers,
      cancelledTransfers,
      itemcode,
      packlog,
      buyer,
      recommender,
      kitInfo,
      traceMode,
      traceDealerName,
      verifyFlows,
      legacyVerifyLog,
      returnRecords, // 终端消费者退货退款记录(按产品码;箱码/套盒为空)
    };
  }

  /**
   * 列表筛选统一条件（关键字输入智能路由，出库/入库/全局流转/辖区货流共用）
   * 与 getTraceInfo 的码格式判定保持一致：
   * - 产品码/箱码格式 → 按码追踪：产品码命中自身码或所属套盒码的 productCodes（散件/套盒流转）
   *   以及所在箱码的 boxCodes（整箱流转）；箱码命中 boxCodes 或被收货方多收挂起（receiptMeta）；
   *   码格式但不存在 → 1 = 0 置空结果
   * - 其他输入 → 经销商名称/流转单号/产品名称模糊查询（替代 keyWordLikeFields，便于集中路由）
   * @returns [sql, params] 条件；空输入返回 null（不加条件）
   */
  async buildKeyWordCondition(kw: string): Promise<[string, any] | null> {
    kw = (kw || '').trim();
    if (!kw) {
      return null;
    }
    // 码格式与 getTraceInfo 保持一致
    const productCodePattern = /^[A-Z][0-9A-Z]{7}$/; // 产品码：1位字母 + 7位字母数字
    const miduoCodePattern = /^[0-9]{8}$/; // 8位数字
    const boxCodePattern = /^X\d{6}[A-Z]{2}\d{4}$/; // 箱码：X + 年月日(6位) + 字母(2位) + 序列号(4位)

    // 箱码：整箱流转 + 多收挂起（receiptMeta 为 JSON，引号定界避免误配）
    if (boxCodePattern.test(kw)) {
      return [
        '(a.boxCodes LIKE :traceBox OR a.receiptMeta LIKE :traceBoxExtra)',
        { traceBox: `%${kw}%`, traceBoxExtra: `%"${kw}"%` },
      ];
    }

    // 产品码（含 8 位纯数字米多码）
    if (productCodePattern.test(kw) || miduoCodePattern.test(kw)) {
      const itemcode = await this.itemCodeCodeEntity.findOne({
        where: { codeValue: kw },
      });
      if (itemcode) {
        // 追踪码集合：自身 + 所属套盒码 + 所在箱码（对齐 getTraceInfo 同时查整箱与散件）
        const variants = new Set<string>([kw]);
        if (itemcode.parentCodeValue) {
          variants.add(itemcode.parentCodeValue);
        }
        if (itemcode.relatedBoxCode) {
          variants.add(itemcode.relatedBoxCode);
        }
        const conds: string[] = [];
        const params: any = {};
        let i = 0;
        for (const variant of variants) {
          // 注意：cool-midway 的 page 对同名命名参数只推一次值，
          // 同一码值匹配两个字段必须拆成两个不同参数名（见 admin/transfer.ts scopeDealerId 注释）
          conds.push(
            `(a.productCodes LIKE :traceCode${i} OR a.boxCodes LIKE :traceBoxCode${i})`
          );
          params[`traceCode${i}`] = `%${variant}%`;
          params[`traceBoxCode${i}`] = `%${variant}%`;
          i++;
        }
        return [`(${conds.join(' OR ')})`, params];
      }
      // 码格式但码表不存在：不直接置空 —— 输入可能只是恰好像码的普通片段
      // （如 8 位首位字母的单号前缀 TR178834），回退到模糊查询更稳；
      // 真实输错的码在单号/经销商名称中同样匹配不到，结果仍为空
    }

    // 非码格式（或码表不存在的回退）→ 经销商名称/流转单号/产品名称模糊查询
    // 注意：cool-midway 的 page 对同名命名参数只推一次值，各字段须用不同参数名
    // 产品名称存于 scannedMetadata（逐码明细，暂存单/早期单兜底，覆盖率 100%）
    // 与 productStats（按 productId 聚合）两个 JSON 列，无商品子表，
    // 用子串 LIKE 匹配（MySQL 对 JSON 列隐式转文本，同 receiptMeta LIKE 模式）；
    // 两列都参与：productStats 更干净但暂存单缺失，scannedMetadata 全量覆盖。
    // 同一码值匹配两列必须拆成两个不同参数名（同 scopeSelf 教训，见 admin/transfer.ts）
    return [
      `(a.transferOrderNumber LIKE :kwOrder OR a.fromDealerName LIKE :kwFrom OR a.toDealerName LIKE :kwTo
        OR a.productStats LIKE :kwProductStats OR a.scannedMetadata LIKE :kwProductMeta)`,
      {
        kwOrder: `%${kw}%`,
        kwFrom: `%${kw}%`,
        kwTo: `%${kw}%`,
        kwProductStats: `%${kw}%`,
        kwProductMeta: `%${kw}%`,
      },
    ];
  }

  /**
   * 计算某产品码/箱码在单笔流转单中的收货状态（追踪时间线渲染依据）
   */
  private computeTransferCodeTrace(
    transfer: InventoryTransferEntity,
    code: string,
    isBoxCode: boolean
  ): string {
    if (transfer.status === 0) {
      return 'in_transit';
    }
    const receiptMeta: any = transfer.receiptMeta || {};
    const exceptionMeta: any = transfer.exceptionMeta || {};
    const mode = transfer.receiptMode || 'manual-confirm';

    if (isBoxCode) {
      const boxResults: Record<string, string> = receiptMeta.boxResults || {};
      if (mode === 'scan') {
        if (boxResults[code]) return boxResults[code];
        // 多收整箱：不在本单声称清单，靠挂起它时的快照判定
        const suspendedBoxes: string[] = receiptMeta.extraBoxes || [];
        if (Array.isArray(suspendedBoxes) && suspendedBoxes.includes(code)) {
          return this.isBoxExtraResolved(transfer, code)
            ? 'box_extra_resolved'
            : 'box_extra_pending';
        }
        return 'box_missing';
      }
      return mode === 'auto' ? 'box_auto_received' : 'box_manual_received';
    }

    if (mode === 'manual-confirm') {
      return 'manual_received';
    }
    if (mode === 'auto') {
      return 'auto_received';
    }

    // scan 模式
    const missingCodes: string[] =
      receiptMeta.missingCodes ||
      exceptionMeta.missingCodes ||
      exceptionMeta.underScannedCodes ||
      [];
    const extraCodes: string[] =
      receiptMeta.extraCodes || exceptionMeta.extraCodes || [];
    const resolutions: Record<string, any> = exceptionMeta.resolutions || {};

    if (missingCodes.indexOf(code) > -1) {
      const res = resolutions[code];
      return res ? `missing_resolved_${res.action}` : 'missing_pending';
    }
    if (extraCodes.indexOf(code) > -1) {
      const res = resolutions[code];
      return res ? `extra_resolved_${res.action}` : 'extra_pending';
    }
    return 'received';
  }

  /**
   * 多收整箱是否已全部解决（读异常快照，不从 packlog 反推）
   * 已解决 = extraBoxMap[box] 中没有一个码仍留在未解决 extraCodes 列表
   */
  private isBoxExtraResolved(
    transfer: InventoryTransferEntity,
    boxCode: string
  ): boolean {
    const lists = this.exceptionLists(transfer);
    const members = lists.extraBoxMap[boxCode] || [];
    if (members.length === 0) return false; // 无快照（老数据）视为未解决
    return members.every(c => !lists.extraRemaining.has(c));
  }

  /**
   * 归一化异常清单（方案A：剩余列表不落副本，一律从 receiptMeta 快照 − resolutions 现算）
   * receiptMeta 为不可变收货快照；resolutions 逐码解决记录存在 exceptionMeta。
   * 老数据（旧 reportException 无 receiptMeta）回退读 exceptionMeta.underScannedCodes/extraCodes。
   */
  private exceptionLists(transfer: InventoryTransferEntity): {
    missingAll: string[];
    extraAll: string[];
    missingRemaining: Set<string>;
    extraRemaining: Set<string>;
    extraBoxMap: Record<string, string[]>;
    extraBoxes: string[];
    missingBoxMap: Record<string, string[]>;
    missingBoxes: string[];
  } {
    const receiptMeta: any = transfer.receiptMeta || {};
    const exceptionMeta: any = transfer.exceptionMeta || {};
    const resolutions: Record<string, any> = exceptionMeta.resolutions || {};
    const missingAll: string[] =
      receiptMeta.missingCodes ||
      exceptionMeta.missingCodes ||
      exceptionMeta.underScannedCodes ||
      [];
    const extraAll: string[] =
      receiptMeta.extraCodes || exceptionMeta.extraCodes || [];
    const extraBoxMap: Record<string, string[]> =
      receiptMeta.extraBoxMap || exceptionMeta.extraBoxMap || {};
    // 整箱缺失快照（老数据无此字段 → 空，退化为逐码处理）
    const missingBoxMap: Record<string, string[]> =
      receiptMeta.missingBoxMap || exceptionMeta.missingBoxMap || {};
    return {
      missingAll,
      extraAll,
      missingRemaining: new Set(missingAll.filter(c => !resolutions[c])),
      extraRemaining: new Set(extraAll.filter(c => !resolutions[c])),
      extraBoxMap,
      extraBoxes: Array.isArray(receiptMeta.extraBoxes)
        ? receiptMeta.extraBoxes
        : Array.isArray(exceptionMeta.extraBoxes)
        ? exceptionMeta.extraBoxes
        : Object.keys(extraBoxMap),
      missingBoxMap,
      missingBoxes: Object.keys(missingBoxMap),
    };
  }

  /**
   * 上报收货异常
   */
  @CoolTransaction({ isolation: 'SERIALIZABLE' })
  async reportException(
    params: {
      transferId: number;
      description: string;
      reporterId: number;
      reporterName: string;
      underScannedCodes?: string[];
      extraCodes?: string[];
    },
    queryRunner?: QueryRunner
  ) {
    const {
      transferId,
      description,
      reporterId,
      reporterName,
      underScannedCodes = [],
      extraCodes = [],
    } = params;
    const manager = queryRunner
      ? queryRunner.manager
      : this.transferEntity.manager;

    // 查询流转单信息
    const transfer = await this.transferEntity.findOne({
      where: { id: transferId },
    });

    if (!transfer) {
      throw new CoolCommException('流转单不存在');
    }

    // 构建异常元数据
    const exceptionMeta: any = {
      transferId,
      transferOrderNumber: transfer.transferOrderNumber,
      reporterId,
      reporterName,
      description,
      underScannedCodes,
      extraCodes,
      underScannedCount: underScannedCodes.length,
      extraCodesCount: extraCodes.length,
      reportTime: new Date().toISOString(),
    };

    // 更新流转单异常状态（与发件箱行同一事务）
    await manager.update(
      InventoryTransferEntity,
      { id: transferId },
      {
        exceptionStatus: 1, // 待处理
        exceptionMeta,
      }
    );

    this.logger.info('收货异常上报成功', {
      transferId,
      transferOrderNumber: transfer.transferOrderNumber,
      description,
      reporterId,
      reporterName,
      dealerId: transfer.toDealerId,
      dealerName: transfer.toDealerName,
      underScannedCount: underScannedCodes.length,
      extraCodesCount: extraCodes.length,
    });

    // 事件发件箱:收货异常上报(与业务同事务,业务回滚事件行一并回滚)
    // M3-P0 契约对齐：id String() 化、transferNo 键名、补 dealerExternalId/dealerPath（收货方范围）
    await this.mallOutboxService.emit({
      type: OUTBOX_EVENT_TYPES.TRANSFER_EXCEPTION_REPORTED,
      payload: {
        brandId: transfer.brandId ?? null,
        transferId: String(transferId),
        transferNo: transfer.transferOrderNumber ?? undefined,
        toDealerId: transfer.toDealerId,
        toDealerName: transfer.toDealerName,
        dealerExternalId: transfer.toDealerId,
        dealerPath: [transfer.toDealerId],
        reporterName,
        description,
        underScannedCount: underScannedCodes.length,
        extraCodesCount: extraCodes.length,
      },
      brandId: transfer.brandId ?? 0,
      relatedType: 'transfer',
      relatedId: transferId,
      dedupeKey: `transfer-${transferId}-exception-reported-${Date.now()}`,
      queryRunner,
    });

    return {
      success: true,
      message: '异常上报成功',
      transferId,
      transferOrderNumber: transfer.transferOrderNumber,
    };
  }

  /**
   * 查询待解决的挂起产品码（供解决弹窗渲染）
   */
  async exceptionPendingCodes(params: { transferId: number }) {
    const transfer = await this.transferEntity.findOne({
      where: { id: params.transferId },
    });
    if (!transfer) {
      throw new CoolCommException('流转单不存在');
    }
    const lists = this.exceptionLists(transfer);
    // 待解决码 = 全部清单中仍未解决的码（方案A：清单在 receiptMeta，剩余现算）
    // 类型以清单归属为准（与 resolveException 校验同源）：老上报路径只在 exceptionMeta 记清单、
    // 不落码表 exceptionType（为 null），按码表列判型会把缺失码误判成"多出"
    const pendingType = new Map<string, 'missing' | 'extra'>();
    for (const c of lists.missingAll) {
      if (lists.missingRemaining.has(c)) pendingType.set(c, 'missing');
    }
    for (const c of lists.extraAll) {
      if (lists.extraRemaining.has(c) && !pendingType.has(c)) {
        pendingType.set(c, 'extra');
      }
    }
    const pendingCodes = Array.from(pendingType.keys());
    const pending = (
      pendingCodes.length > 0
        ? await this.itemCodeCodeEntity.find({
            where: { codeValue: In(pendingCodes) },
          })
        : []
    ).map(e => ({
      ...e,
      exceptionType: pendingType.get(e.codeValue) || e.exceptionType,
    }));

    // 多收连箱挂起的整箱（快照 extraBoxes + 表内挂起态双确认），附每箱剩余未解决内码数
    const extraBoxMap = lists.extraBoxMap;
    const suspendedBoxList: string[] =
      lists.extraBoxes.length > 0 ? lists.extraBoxes : Object.keys(extraBoxMap);
    const pendingBoxRows =
      suspendedBoxList.length > 0
        ? await this.itemCodePacklogEntity.find({
            where: {
              boxCode: In(suspendedBoxList),
              exceptionTransferId: params.transferId,
              exceptionPending: 1,
            },
          })
        : [];
    const boxByCode = new Map<string, any>();
    for (const b of pendingBoxRows) boxByCode.set(b.boxCode, b);
    const pendingBoxes = Array.from(boxByCode.values()).map((b: any) => ({
      ...b,
      kind: 'extra' as const,
      members: extraBoxMap[b.boxCode] || [],
      totalCount: (extraBoxMap[b.boxCode] || []).length,
      remainingCount: (extraBoxMap[b.boxCode] || []).filter(c =>
        lists.extraRemaining.has(c)
      ).length,
    }));

    // 缺失整箱（快照 ∩ 仍有剩余未解决内码）：缺失箱不落 packlog 挂起标记
    // （靠 transferStatus=1 在途拦截），因此不能走 pendingBoxes 那条查询，一律现算。
    // 产品信息取自发货扫码明细（多出箱不在明细里，故用 packlog 行自带的产品信息）
    const metaByBox = new Map<string, any>();
    for (const m of transfer.scannedMetadata || []) {
      if (m?.type === 'box' && m.code) metaByBox.set(m.code, m);
    }
    const missingBoxMap = lists.missingBoxMap;
    const pendingMissingBoxes = Object.entries(missingBoxMap)
      .map(([boxCode, members]) => {
        const meta = metaByBox.get(boxCode);
        return {
          boxCode,
          kind: 'missing' as const,
          members,
          totalCount: members.length,
          remainingCount: members.filter(c => lists.missingRemaining.has(c))
            .length,
          productName: meta?.productName || '',
          productId: meta?.productId ?? null,
        };
      })
      .filter(b => b.remainingCount > 0);

    return {
      transfer,
      pending,
      pendingBoxes,
      extraBoxMap: { ...extraBoxMap },
      missingBoxMap: { ...missingBoxMap },
      pendingMissingBoxes,
    };
  }

  /**
   * 解决流转单异常（逐码方案）
   * 缺失码: back_to_source / received_at_destination / write_off
   * 多出码: receive_at_destination / return_to_owner
   * 支持分批处理：全部挂起码处理完后才置为已解决
   */
  @CoolTransaction({ isolation: 'SERIALIZABLE' })
  async resolveException(
    params: {
      transferId: number;
      resolverId: number;
      resolverName: string;
      resolveRemark?: string;
      missingResolutions?: {
        code: string;
        action: 'back_to_source' | 'received_at_destination' | 'write_off';
      }[];
      extraResolutions?: {
        code: string;
        action: 'receive_at_destination' | 'return_to_owner';
      }[];
    },
    queryRunner?: QueryRunner
  ) {
    const {
      transferId,
      resolverId,
      resolverName,
      resolveRemark,
      missingResolutions = [],
      extraResolutions = [],
    } = params;
    const manager = queryRunner
      ? queryRunner.manager
      : this.transferEntity.manager;

    // 查询流转单
    const transfer = await manager.findOne(InventoryTransferEntity, {
      where: { id: transferId },
    });

    if (!transfer) {
      throw new CoolCommException('流转单不存在');
    }

    if (transfer.exceptionStatus === 0) {
      throw new CoolCommException('该流转单无异常');
    }

    if (transfer.exceptionStatus === 2) {
      throw new CoolCommException('该异常已解决');
    }

    const exceptionMeta = transfer.exceptionMeta || {};
    // 方案A：全部清单（快照）+ 剩余清单（现算），不读 exceptionMeta 的列表副本
    const lists = this.exceptionLists(transfer);
    const resolutions: Record<string, any> = exceptionMeta.resolutions || {};

    // 校验方案：覆盖真实挂起码、不重复、动作合法
    const planMap = new Map<
      string,
      { type: 'missing' | 'extra'; action: string }
    >();
    for (const r of missingResolutions) {
      if (!lists.missingRemaining.has(r.code)) {
        throw new CoolCommException(`产品码${r.code}不在缺失挂起列表`);
      }
      if (planMap.has(r.code)) {
        throw new CoolCommException(`产品码${r.code}重复处理`);
      }
      if (
        !['back_to_source', 'received_at_destination', 'write_off'].includes(
          r.action
        )
      ) {
        throw new CoolCommException(`缺失码${r.code}的解决方式无效`);
      }
      planMap.set(r.code, { type: 'missing', action: r.action });
    }
    for (const r of extraResolutions) {
      if (!lists.extraRemaining.has(r.code)) {
        throw new CoolCommException(`产品码${r.code}不在多出挂起列表`);
      }
      if (planMap.has(r.code)) {
        throw new CoolCommException(`产品码${r.code}重复处理`);
      }
      if (!['receive_at_destination', 'return_to_owner'].includes(r.action)) {
        throw new CoolCommException(`多出码${r.code}的解决方式无效`);
      }
      planMap.set(r.code, { type: 'extra', action: r.action });
    }
    if (planMap.size === 0) {
      throw new CoolCommException('请至少处理一个挂起的产品码');
    }

    // 加载涉及码实体
    const codes = Array.from(planMap.keys());
    const entities = await manager.find(ItemCodeCodeEntity, {
      where: { codeValue: In(codes) },
    });
    const entityByCode = new Map(entities.map(e => [e.codeValue, e]));

    // 经销商信息（回补库存用）
    const fromDealer = await manager.findOne(DealerDealerEntity, {
      where: { id: transfer.fromDealerId },
    });
    const toDealer = await manager.findOne(DealerDealerEntity, {
      where: { id: transfer.toDealerId },
    });

    const resolvedAt = new Date();
    const reason = `异常处理-${transfer.transferOrderNumber}`;

    // 本单多收连箱挂起的快照：箱→挂起内码（解决时绝不从 relatedBoxCode 反推）
    const extraBoxMap: Record<string, string[]> = lists.extraBoxMap;
    const pendingCodeToBox = new Map<string, string>();
    for (const [box, members] of Object.entries(extraBoxMap)) {
      for (const c of members || []) pendingCodeToBox.set(c, box);
    }
    const unpackedBoxes = new Set<string>();

    for (const code of codes) {
      const entity = entityByCode.get(code);
      if (!entity) {
        throw new CoolCommException(`产品码${code}不存在`);
      }
      const plan = planMap.get(code);
      const quantity = entity.productQuantity || 1;

      if (plan.type === 'missing') {
        if (plan.action === 'back_to_source') {
          await manager.update(
            ItemCodeCodeEntity,
            { codeValue: code },
            {
              currentDealerId: transfer.fromDealerId,
              currentDealerName: transfer.fromDealerName,
              isInStore: fromDealer?.isStore,
              transferStatus: 0,
              exceptionPending: 0,
              exceptionTransferId: null,
              exceptionType: null,
            }
          );
          await this.inventoryStockService.handleStockIncrease(
            transfer.fromDealerId,
            entity.productId,
            quantity,
            reason,
            resolverName,
            queryRunner
          );
        } else if (plan.action === 'received_at_destination') {
          await manager.update(
            ItemCodeCodeEntity,
            { codeValue: code },
            {
              currentDealerId: transfer.toDealerId,
              currentDealerName: transfer.toDealerName,
              isInStore: toDealer?.isStore,
              transferStatus: 0,
              exceptionPending: 0,
              exceptionTransferId: null,
              exceptionType: null,
            }
          );
          await this.inventoryStockService.handleStockIncrease(
            transfer.toDealerId,
            entity.productId,
            quantity,
            reason,
            resolverName,
            queryRunner
          );
        } else if (plan.action === 'write_off') {
          // 写销：码从未进入收货方库存，不触发销毁事件避免误扣总部库存
          await manager.update(
            ItemCodeCodeEntity,
            { codeValue: code },
            {
              isDestroyed: 1,
              destroyedTime: resolvedAt,
              destroyerId: resolverId,
              transferStatus: 0,
              exceptionPending: 0,
              exceptionTransferId: null,
              exceptionType: null,
            }
          );
        }
      } else {
        // extra
        if (plan.action === 'receive_at_destination') {
          // 原持有人库存-1（若有归属且可追库存）
          if (
            entity.currentDealerId != null &&
            entity.isSold !== 1 &&
            entity.isDestroyed !== 1
          ) {
            await this.inventoryStockService.handleStockDecrease(
              entity.currentDealerId,
              entity.productId,
              quantity,
              resolverName,
              reason,
              queryRunner
            );
          }
          await this.inventoryStockService.handleStockIncrease(
            transfer.toDealerId,
            entity.productId,
            quantity,
            reason,
            resolverName,
            queryRunner
          );
          await manager.update(
            ItemCodeCodeEntity,
            { codeValue: code },
            {
              currentDealerId: transfer.toDealerId,
              currentDealerName: transfer.toDealerName,
              isInStore: toDealer?.isStore,
              transferStatus: 0,
              exceptionPending: 0,
              exceptionTransferId: null,
              exceptionType: null,
            }
          );
          // 判给收货方 → 该码所属整箱自动拆箱（原子单位溶解），并清箱挂起
          const myBox = pendingCodeToBox.get(code);
          if (myBox) {
            // 幂等拆包：仅对仍未拆包的挂起箱生效（where 带 packStatus:1）
            await manager.update(
              ItemCodePackLogEntity,
              {
                boxCode: myBox,
                exceptionTransferId: transferId,
                exceptionPending: 1,
                packStatus: PackStatus.PACKED,
              },
              {
                packStatus: PackStatus.UNPACKED,
                unpackTime: new Date(),
                unpackOperatorId: resolverId,
                unpackOperatorName: resolverName,
                exceptionPending: 0,
                exceptionTransferId: null,
                exceptionType: null,
              }
            );
            unpackedBoxes.add(myBox);
          } else if (entity.relatedBoxCode) {
            // 兜底（历史/非挂起箱）：镜像销毁流程，标记拆包
            await manager.update(
              ItemCodePackLogEntity,
              { boxCode: entity.relatedBoxCode },
              {
                packStatus: PackStatus.UNPACKED,
                unpackTime: new Date(),
                unpackOperatorId: resolverId,
                unpackOperatorName: resolverName,
              }
            );
          }
        } else if (plan.action === 'return_to_owner') {
          await manager.update(
            ItemCodeCodeEntity,
            { codeValue: code },
            {
              exceptionPending: 0,
              exceptionTransferId: null,
              exceptionType: null,
            }
          );
        }
      }

      resolutions[code] = {
        type: plan.type,
        action: plan.action,
        resolvedBy: resolverName,
        resolvedById: resolverId,
        resolvedAt: resolvedAt.toISOString(),
      };
      this.logger.info('转运单异常逐码处理', {
        transferId,
        transferOrderNumber: transfer.transferOrderNumber,
        code,
        type: plan.type,
        action: plan.action,
        resolverId,
        resolverName,
      });
    }

    // 更新挂起清单（方案A：剩余 = 全部清单 − 累计 resolutions，解决后现算即可）
    const newMissing = lists.missingAll.filter(c => !resolutions[c]);
    const newExtra = lists.extraAll.filter(c => !resolutions[c]);

    // ===== 统一清扫：箱挂起恢复 / 全缺箱修复（每次解决都执行） =====
    // 1) 多收连箱挂起的箱：所属挂起内码全部解决后恢复为正常（不拆箱）；
    //    本批判给收货方的箱已在拆包时清挂起，跳过
    const newExtraSet = new Set(newExtra);
    const suspendedBoxList: string[] =
      lists.extraBoxes.length > 0 ? lists.extraBoxes : Object.keys(extraBoxMap);
    for (const boxCode of suspendedBoxList) {
      if (unpackedBoxes.has(boxCode)) continue;
      const members = extraBoxMap[boxCode] || [];
      const remaining = members.filter(c => newExtraSet.has(c));
      if (remaining.length > 0) continue;
      // where 带 exceptionTransferId + exceptionPending 防误清他单/已恢复的箱
      await manager.update(
        ItemCodePackLogEntity,
        {
          boxCode,
          exceptionTransferId: transferId,
          exceptionPending: 1,
        },
        {
          exceptionPending: 0,
          exceptionTransferId: null,
          exceptionType: null,
        }
      );
    }

    // 2) 全缺箱修复：箱内码已全部解决后箱恢复可用——含"追认到货"则箱随码归收货方；
    //    纯退回/写销则回发货方仓库（transferStatus=0，可再发）
    const receiptMeta: any = transfer.receiptMeta || {};
    const boxResults: Record<string, string> = receiptMeta.boxResults || {};
    const boxProductMap = new Map<string, string[]>();
    for (const metadata of transfer.scannedMetadata || []) {
      if (
        metadata.type === 'box' &&
        metadata.status !== BoxStatus.UNPACKED &&
        metadata.code
      ) {
        boxProductMap.set(metadata.code, metadata.productCodes || []);
      }
    }
    const newMissingSet = new Set(newMissing);
    for (const boxCode of Object.keys(boxResults)) {
      if (boxResults[boxCode] !== 'missing') continue;
      const members = boxProductMap.get(boxCode) || [];
      if (members.length === 0) continue;
      const anyMissingLeft = members.some(c => newMissingSet.has(c));
      if (anyMissingLeft) continue;
      const hasReceivedAtDest = members.some(
        c => (resolutions[c] || {}).action === 'received_at_destination'
      );
      if (hasReceivedAtDest) {
        await manager.update(
          ItemCodePackLogEntity,
          { boxCode },
          {
            currentDealerId: transfer.toDealerId,
            currentDealerName: transfer.toDealerName,
            transferStatus: 0,
          }
        );
      } else {
        await manager.update(
          ItemCodePackLogEntity,
          { boxCode },
          { transferStatus: 0 }
        );
      }
    }

    const updatedMeta: any = {
      ...exceptionMeta,
      resolutions,
      resolveRecord: {
        resolverId,
        resolverName,
        resolveTime: resolvedAt.toISOString(),
        resolveRemark,
      },
    };
    const updateData: any = { exceptionMeta: updatedMeta };
    if (newMissing.length === 0 && newExtra.length === 0) {
      updateData.exceptionStatus = 2; // 已解决
      updateData.exceptionResolvedTime = resolvedAt;
    }
    await manager.update(InventoryTransferEntity, transferId, updateData);

    // 事件发件箱:异常处理完成(有事务上下文时与业务同事务)
    // M3-P0 契约对齐：id String() 化、transferNo 键名、补 dealerExternalId/dealerPath（收货方范围）
    await this.mallOutboxService.emit({
      type: OUTBOX_EVENT_TYPES.TRANSFER_EXCEPTION_RESOLVED,
      payload: {
        brandId: transfer.brandId ?? null,
        transferId: String(transferId),
        transferNo: transfer.transferOrderNumber ?? undefined,
        toDealerId: transfer.toDealerId,
        toDealerName: transfer.toDealerName,
        dealerExternalId: transfer.toDealerId,
        dealerPath: [transfer.toDealerId],
        resolverName,
        resolvedAll: updateData.exceptionStatus === 2,
        resolvedCount: codes.length,
      },
      brandId: transfer.brandId ?? 0,
      relatedType: 'transfer',
      relatedId: transferId,
      dedupeKey: `transfer-${transferId}-exception-resolved-${Date.now()}`,
      queryRunner,
    });

    return manager.findOne(InventoryTransferEntity, {
      where: { id: transferId },
    });
  }
}
