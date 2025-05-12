import { Init, Inject, Provide } from '@midwayjs/core';
import { BaseService, CoolEventManager } from '@cool-midway/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { Repository } from 'typeorm';
import { ItemCodeVerifyLogEntity } from '../entity/verifylog';
import { ItemCodeCodeEntity } from '../entity/code';
/**
 * 描述
 */
@Provide()
export class ItemcodeVerifyLogService extends BaseService {
  @InjectEntityModel(ItemCodeVerifyLogEntity)
  itemCodeVerifyLogEntity: Repository<ItemCodeVerifyLogEntity>;

  @InjectEntityModel(ItemCodeCodeEntity)
  itemCodeCodeEntity: Repository<ItemCodeCodeEntity>;

  @Inject()
  coolEventManager: CoolEventManager;

  /**
   * 描述
   */
  async verifyCode(code: string, userId: number) {
    // 先找到码信息
    const codeInfo = await this.itemCodeCodeEntity.findOne({
      where: { codeValue: code },
    });

    // 验证时需要检查窜货逻辑

    if (!codeInfo) {
      // 插入一条验证失败的log
      await this.itemCodeVerifyLogEntity.insert({
        code,
        verifyResult: 0,
        verifyCount: 1,
        verifyUserIds: [userId.toString()],
        verifyTime: new Date(),
      });
    }
    if (codeInfo && codeInfo.isInStore === 0) {
      // 发出窜货预警事件
      await this.coolEventManager.emit('warning.create', {
        dealerId: codeInfo.currentDealerId,
        warningType: 'CROSS_AREA',
        remark: `验证码：${code}，在门店外验证`,
      });
    }

    const codeVerifyLog = await this.itemCodeVerifyLogEntity.findOne({
      where: { code },
    });

    if (!codeVerifyLog) {
      // 第一次验证，插入验证的成功的 log
      await this.itemCodeVerifyLogEntity.insert({
        code,
        productId: codeInfo.productId,
        productName: codeInfo.productName,
        brandId: codeInfo.brandId,
        brandName: codeInfo.brandName,
        verifyResult: 1,
        verifyCount: 1,
        verifyUserIds: [userId.toString()],
        verifyTime: new Date(),
      });
    } else {
      // 更新验证次数
      await this.itemCodeVerifyLogEntity.update(codeVerifyLog.id, {
        verifyCount: codeVerifyLog.verifyCount + 1,
        verifyUserIds: [...codeVerifyLog.verifyUserIds, userId.toString()],
      });
    }

    const result = await this.itemCodeVerifyLogEntity.findOne({
      where: { code },
    });

    //返回更新后的结果
    return result;
  }
}
