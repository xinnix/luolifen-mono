import { Init, Inject, Provide } from '@midwayjs/core';
import {
  BaseService,
  CoolCommException,
  CoolEventManager,
} from '@cool-midway/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { Repository } from 'typeorm';
import { ItemCodeVerifyLogEntity } from '../entity/verifylog';
import { ItemCodeCodeEntity } from '../entity/code';
import { ProductProductEntity } from '../../product/entity/product';
import { ItemCodeBatchService } from './batch';
/**
 * 描述
 */
@Provide()
export class ItemcodeVerifyLogService extends BaseService {
  @InjectEntityModel(ItemCodeVerifyLogEntity)
  itemCodeVerifyLogEntity: Repository<ItemCodeVerifyLogEntity>;

  @InjectEntityModel(ItemCodeCodeEntity)
  itemCodeCodeEntity: Repository<ItemCodeCodeEntity>;

  @InjectEntityModel(ProductProductEntity)
  productProductEntity: Repository<ProductProductEntity>;

  @Inject()
  itemCodeBatchService: ItemCodeBatchService;

  @Inject()
  coolEventManager: CoolEventManager;

  /**
   * 描述
   */
  async verifyCode(code: string, userId?: number) {
    // 对 code 进行解密
    const decryptedCode = this.itemCodeBatchService.decryptCode(code);

    // 先找到码信息
    const codeInfo = await this.itemCodeCodeEntity.findOne({
      where: { codeValue: decryptedCode },
    });

    // 验证时需要检查窜货逻辑

    if (!codeInfo) {
      //插入一条验证失败的log;
      await this.itemCodeVerifyLogEntity.insert({
        code: decryptedCode,
        verifyResult: 0,
        verifyCount: 1,
        verifyUserIds: userId ? [userId.toString()] : [],
        verifyTime: new Date(),
      });
      // 直接生成一条告警
      // await this.coolEventManager.emit('warning.create', {
      //   dealerId: 0,
      //   warningType: 'VERIFY_CODE',
      //   remark: `验证了一条无效的验证码：${code}`,
      //   userId: userId,
      // });
    }
    if (codeInfo.status == 0) {
      await this.coolEventManager.emit('warning.create', {
        dealerId: codeInfo.currentDealerId,
        warningType: 'CROSS_AREA',
        remark: `验证码：${decryptedCode}，并未打包出售`,
      });
      throw new CoolCommException('该码已失效');
    }
    if (codeInfo && codeInfo.isInStore === 0) {
      // 发出窜货预警事件
      await this.coolEventManager.emit('warning.create', {
        dealerId: codeInfo.currentDealerId,
        warningType: 'CROSS_AREA',
        remark: `验证码：${decryptedCode}，在门店外验证`,
      });
    }

    const codeVerifyLog = await this.itemCodeVerifyLogEntity.findOne({
      where: { code: decryptedCode },
    });
    const productInfo = await this.productProductEntity.findOne({
      where: { id: codeInfo.productId },
    });

    if (!codeVerifyLog) {
      // 第一次验证，插入验证的成功的 log
      await this.itemCodeVerifyLogEntity.insert({
        code: decryptedCode,
        productId: codeInfo.productId,
        productName: codeInfo.productName,
        brandId: codeInfo.brandId,
        brandName: codeInfo.brandName,
        verifyResult: 1,
        verifyCount: 1,
        verifyUserIds: userId ? [userId.toString()] : [],
        verifyTime: new Date(),
      });
    } else {
      // 更新验证次数
      await this.itemCodeVerifyLogEntity.update(codeVerifyLog.id, {
        verifyCount: codeVerifyLog.verifyCount + 1,
        verifyUserIds: userId
          ? [...codeVerifyLog.verifyUserIds, userId.toString()]
          : codeVerifyLog.verifyUserIds,
      });
    }

    const result = await this.itemCodeVerifyLogEntity.findOne({
      where: { code: decryptedCode },
    });

    //返回更新后的结果
    return {
      ...result,
      price: productInfo.price,
      codeValue: decryptedCode,
    };
  }
}
