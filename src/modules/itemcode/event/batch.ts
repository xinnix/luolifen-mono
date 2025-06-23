import { Inject, Logger } from '@midwayjs/core';
import { CoolCommException, CoolEvent, Event } from '@cool-midway/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { In, Repository } from 'typeorm';

import { ILogger } from '@midwayjs/logger';
import { ItemCodeCodeEntity } from '../entity/code';
import { DealerDealerEntity } from '../../dealer/entity/dealer';
import { ItemCodeBatchEntity } from '../entity/batch';
import { ItemCodeBatchService } from '../service/batch';
import * as moment from 'moment';
import { BrandBrandEntity } from '../../brand/entity/brand';
/**
 * 库存事件处理服务
 */
@CoolEvent()
export class ItemCodeBatchEvent {
  @InjectEntityModel(ItemCodeCodeEntity)
  itemcodeCodeEntity: Repository<ItemCodeCodeEntity>;
  @InjectEntityModel(DealerDealerEntity)
  dealerDealerEntity: Repository<DealerDealerEntity>;
  @InjectEntityModel(ItemCodeBatchEntity)
  itemcodeBatchEntity: Repository<ItemCodeBatchEntity>;
  @InjectEntityModel(BrandBrandEntity)
  brandBrandEntity: Repository<BrandBrandEntity>;
  @Inject()
  itemcodeBatchService: ItemCodeBatchService;
  @Logger()
  logger: ILogger;
  @Event('batch.create')
  async handleBatchCreate(batch: ItemCodeBatchEntity) {
    this.logger.info('产品码批次创建事件处理', {
      batchId: batch.id,
      quantity: batch.generateQuantity,
      createTime: new Date(),
    });
    // 批量生成码
    const codes = [];
    const codeValues = []; // 用于生成Excel文件

    // 确定码类型和前缀
    if (batch.type === 'product') {
      // 产品码 - 新格式：品牌(1) + 日期周数(4) + 序列号(6) + 校验码(1)

      // 1. 获取品牌前缀，使用A-Z表示不同品牌
      const brand = await this.brandBrandEntity.findOne({
        where: { id: batch.brandId },
      });
      const brandPrefix = brand.codePrefix;

      // 2. 获取当前年周数，如2410表示2024年第10周
      const weekCode = this.getCurrentWeekCode();

      // 3. 获取当前周内最大序列号
      const maxSequenceNumber = await this.getMaxSequenceNumber(
        brandPrefix,
        weekCode
      );

      // 4. 生成新的序列号并创建码
      for (let i = 0; i < batch.generateQuantity; i++) {
        // 序列号从最大值+1开始，确保递增且不重复
        const sequenceNumber = maxSequenceNumber + i + 1;
        const sequenceStr = sequenceNumber.toString().padStart(6, '0');

        // 组合品牌+周数+序列号部分
        const codeWithoutCheck = `${brandPrefix}${weekCode}${sequenceStr}`;

        // 生成校验码
        const checkDigit = this.generateCheckDigit(codeWithoutCheck);

        // 最终码值：品牌(1) + 日期周数(4) + 序列号(6) + 校验码(1)
        const codeValue = `${codeWithoutCheck}${checkDigit}`;

        codes.push({
          codeValue,
          batchId: batch.id,
          brandId: batch.brandId,
          brandName: brand.name,
          productId: batch.productId,
          status: 0, // 0-未使用
          type: batch.type,
        });

        codeValues.push(codeValue);
      }
    } else if (batch.type === 'kit') {
      // 二级包装码
      // const prefix = '1K-';
      // for (let i = 0; i < batch.generateQuantity; i++) {
      //   const sequenceNum = (i + 1).toString().padStart(4, '0');
      //   const codeValue = `${prefix}${sequenceNum}`;
      //   codes.push({
      //     codeValue,
      //     batchId: batch.id,
      //     brandId: batch.brandId,
      //     productId: batch.productId,
      //     status: 0, // 0-未使用
      //     type: batch.type,
      //   });
      //   codeValues.push(codeValue);
      // }
    }

    // 批量保存码
    await this.itemcodeCodeEntity.save(codes);

    // 生成Excel文件
    const { excelPath, password } =
      await this.itemcodeBatchService.generateExcel(
        batch.id,
        codeValues,
        batch.brandId
      );

    // 更新批次状态
    await this.itemcodeBatchEntity.update(batch.id, {
      status: 1,
      excelPath,
      password,
    });
    this.logger.info('产品码批次创建事件处理完成', {
      batchId: batch.id,
      excelPath,
    });
  }
  /**
   * 生成校验码
   * @param code 需要生成校验码的字符串
   * @returns 校验码（1位数字）
   */
  generateCheckDigit(code: string): string {
    // 采用加权和模11的方法
    const weights = [3, 5, 7, 9, 11, 13];
    let sum = 0;

    // 对每个字符进行加权
    for (let i = 0; i < code.length; i++) {
      // 将字符转为数字，对于字母使用ASCII码值减55（A=10, B=11...）
      let charValue = 0;
      const char = code.charAt(i);
      if (/[0-9]/.test(char)) {
        charValue = parseInt(char);
      } else if (/[A-Z]/.test(char)) {
        charValue = char.charCodeAt(0) - 55;
      }

      // 加权求和
      sum += charValue * weights[i % weights.length];
    }

    // 计算校验位
    const checkDigit = (sum % 10).toString();
    return checkDigit;
  }

  /**
   * 获取当前周在当年中的周数，例如：2024年第10周返回2410
   */
  getCurrentWeekCode(): string {
    const now = moment();
    const year = now.format('YY'); // 年份，如24
    const week = now.isoWeek().toString().padStart(2, '0'); // 周数，如01、10
    return year + week;
  }

  /**
   * 获取当前周内最大的序列号
   * @param brandPrefix 品牌前缀
   * @param weekCode 周代码
   */
  async getMaxSequenceNumber(
    brandPrefix: string,
    weekCode: string
  ): Promise<number> {
    // 构建前缀匹配模式
    const codePrefix = `${brandPrefix}${weekCode}`;

    // 查询当前周内最大序列号
    const result = await this.itemcodeCodeEntity
      .createQueryBuilder('code')
      .where('code.codeValue LIKE :prefix', { prefix: `${codePrefix}%` })
      .orderBy('code.codeValue', 'DESC')
      .limit(1)
      .getOne();

    if (!result) {
      return 0; // 如果没有找到，返回0作为起始序列号
    }

    // 从完整码中提取序列号部分 序列号部分为 6 位长度
    const sequencePart = result.codeValue.substring(5, 11);
    return parseInt(sequencePart);
  }
}
