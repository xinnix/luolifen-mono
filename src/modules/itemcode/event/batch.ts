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
 *
 * MySQL性能优化建议（针对大批量插入）：
 * 1. 临时调整MySQL配置：
 *    - innodb_buffer_pool_size = 2G (或更大)
 *    - innodb_log_file_size = 256M
 *    - innodb_log_buffer_size = 64M
 *    - innodb_flush_log_at_trx_commit = 2 (批量插入时临时调整)
 *    - innodb_doublewrite = 0 (批量插入时临时关闭)
 *
 * 2. 批量插入前执行：
 *    - SET autocommit = 0;
 *    - SET unique_checks = 0;
 *    - SET foreign_key_checks = 0;
 *
 * 3. 批量插入后执行：
 *    - COMMIT;
 *    - SET autocommit = 1;
 *    - SET unique_checks = 1;
 *    - SET foreign_key_checks = 1;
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
      // 产品码 - 新格式：品牌码(1位) + 序列号(6位) + 校验码(1位) = 8位总长度
      // 序列号和校验码支持字母数字混合编码

      // 1. 获取品牌前缀
      const brand = await this.brandBrandEntity.findOne({
        where: { id: batch.brandId },
      });
      const brandPrefix = brand.codePrefix; // 品牌码，1位

      // 2. 获取当前品牌的最大序列号
      const maxSequenceNumber = await this.getMaxSequenceNumber(batch.brandId);

      // 3. 生成新的序列号并创建码
      this.logger.info(
        `开始生成产品码，品牌: ${brandPrefix}, 起始序列号: ${
          maxSequenceNumber + 1
        }, 数量: ${batch.generateQuantity}`
      );

      // 先生成所有码值
      for (let i = 0; i < batch.generateQuantity; i++) {
        // 序列号从最大值+1开始，确保递增且不重复
        const sequenceNumber = maxSequenceNumber + i + 1;

        // 将序列号转换为6位字母数字混合编码
        const sequenceStr = this.numberToAlphanumeric(sequenceNumber, 6);

        // 组合品牌码+序列号部分（7位）
        const codeWithoutCheck = `${brandPrefix}${sequenceStr}`;

        // 生成校验码（1位，支持字母数字）
        const checkDigit = this.generateCheckDigit(codeWithoutCheck);

        // 最终码值：品牌码(1) + 序列号(6) + 校验码(1) = 8位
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

      // 生成完毕后，统一检查重复码
      const generatedCodeValues = codes.map(code => code.codeValue);
      const existingCodes = await this.itemcodeCodeEntity.find({
        where: { codeValue: In(generatedCodeValues) },
        select: ['codeValue'],
      });

      if (existingCodes.length > 0) {
        const duplicateCodes = existingCodes.map(code => code.codeValue);
        this.logger.error(`发现重复产品码: ${duplicateCodes.join(', ')}`);
        throw new CoolCommException(
          `生成的产品码中存在重复码: ${duplicateCodes.join(
            ', '
          )}，请检查序列号计算逻辑`
        );
      }
    }

    // 批量保存码 - 使用高性能的批量插入
    await this.batchInsertCodes(codes);
    this.logger.info('产品码创建完成');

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
      endSequenceNumber: codeValues[codeValues.length - 1],
    });
    this.logger.info('产品码批次创建事件处理完成', {
      batchId: batch.id,
      excelPath,
    });
  }
  /**
   * 将数字转换为字母数字混合编码
   * @param number 要转换的数字
   * @param length 目标长度
   * @returns 字母数字混合编码字符串
   */
  numberToAlphanumeric(number: number, length: number): string {
    // 使用36进制编码（0-9, A-Z），提供更大的编码空间
    const base36 = number.toString(36).toUpperCase();

    // 如果长度不足，前面补0
    return base36.padStart(length, '0');
  }

  /**
   * 将字母数字混合编码转换为数字
   * @param alphanumeric 字母数字编码字符串
   * @returns 对应的数字
   */
  alphanumericToNumber(alphanumeric: string): number {
    return parseInt(alphanumeric, 36);
  }

  /**
   * 生成校验码
   * @param code 需要生成校验码的字符串（7位：品牌码+序列号）
   * @returns 校验码（1位字母或数字）
   */
  generateCheckDigit(code: string): string {
    // 采用加权和模36的方法，结果可以是0-9或A-Z
    const weights = [3, 5, 7, 9, 11, 13, 17]; // 7个权重对应7位码
    let sum = 0;

    // 对每个字符进行加权
    for (let i = 0; i < code.length; i++) {
      // 将字符转为数字值
      let charValue = 0;
      const char = code.charAt(i);
      if (/[0-9]/.test(char)) {
        charValue = parseInt(char); // 0-9 -> 0-9
      } else if (/[A-Z]/.test(char)) {
        charValue = char.charCodeAt(0) - 55; // A-Z -> 10-35
      }

      // 加权求和
      sum += charValue * weights[i % weights.length];
    }

    // 计算校验位（模36，结果可以是0-35）
    const checkValue = sum % 36;

    // 将校验值转换为字符（0-9或A-Z）
    if (checkValue < 10) {
      return checkValue.toString(); // 0-9
    } else {
      return String.fromCharCode(checkValue + 55); // A-Z
    }
  }

  /**
   * 验证产品码格式和校验码
   * @param code 8位产品码
   * @returns 验证结果
   */
  validateProductCode(code: string): { valid: boolean; error?: string } {
    // 检查长度
    if (code.length !== 8) {
      return { valid: false, error: '产品码长度必须为8位' };
    }

    // 检查字符格式（只允许0-9和A-Z）
    if (!/^[0-9A-Z]{8}$/.test(code)) {
      return { valid: false, error: '产品码只能包含数字和大写字母' };
    }

    // 提取各部分
    const brandCode = code.substring(0, 1); // 品牌码
    const sequenceCode = code.substring(1, 7); // 序列号
    const providedCheckDigit = code.substring(7, 8); // 校验码

    // 重新计算校验码
    const codeWithoutCheck = brandCode + sequenceCode;
    const calculatedCheckDigit = this.generateCheckDigit(codeWithoutCheck);

    // 验证校验码
    if (providedCheckDigit !== calculatedCheckDigit) {
      return {
        valid: false,
        error: `校验码错误，期望: ${calculatedCheckDigit}，实际: ${providedCheckDigit}`,
      };
    }

    return { valid: true };
  }

  /**
   * 高性能批量插入码数据
   * @param codes 要插入的码数组
   */
  async batchInsertCodes(codes: any[]): Promise<void> {
    // 根据数据量选择不同的插入策略
    if (codes.length < 5000) {
      await this.batchInsertWithTypeORM(codes);
    } else {
      await this.batchInsertWithRawSQL(codes);
    }
  }

  /**
   * 使用TypeORM批量插入（适合中小批量数据）
   * @param codes 要插入的码数组
   */
  private async batchInsertWithTypeORM(codes: any[]): Promise<void> {
    const batchSize = 1000; // 每批插入1000条记录
    const totalBatches = Math.ceil(codes.length / batchSize);

    this.logger.info(
      `使用TypeORM批量插入 ${codes.length} 条码数据，分 ${totalBatches} 批处理`
    );

    for (let i = 0; i < totalBatches; i++) {
      const startIndex = i * batchSize;
      const endIndex = Math.min(startIndex + batchSize, codes.length);
      const batch = codes.slice(startIndex, endIndex);

      try {
        await this.itemcodeCodeEntity
          .createQueryBuilder()
          .insert()
          .into(ItemCodeCodeEntity)
          .values(batch)
          .execute();

        // 记录进度
        if ((i + 1) % 10 === 0 || i === totalBatches - 1) {
          this.logger.info(
            `已插入 ${endIndex}/${codes.length} 条码数据 (${Math.round(
              ((i + 1) / totalBatches) * 100
            )}%)`
          );
        }
      } catch (error) {
        this.logger.error(`批量插入第 ${i + 1} 批数据失败:`, error);
        throw new CoolCommException(`批量插入码数据失败: ${error.message}`);
      }
    }

    this.logger.info(`TypeORM批量插入完成，共插入 ${codes.length} 条码数据`);
  }

  /**
   * 使用原生SQL批量插入（适合大批量数据，性能最优）
   * @param codes 要插入的码数组
   */
  private async batchInsertWithRawSQL(codes: any[]): Promise<void> {
    const batchSize = 5000; // 大批量数据使用更大的批次
    const totalBatches = Math.ceil(codes.length / batchSize);

    this.logger.info(
      `使用原生SQL批量插入 ${codes.length} 条码数据，分 ${totalBatches} 批处理`
    );

    try {
      // 优化MySQL设置以提升批量插入性能
      await this.itemcodeCodeEntity.query('SET autocommit = 0');
      await this.itemcodeCodeEntity.query('SET unique_checks = 0');
      await this.itemcodeCodeEntity.query('SET foreign_key_checks = 0');

      for (let i = 0; i < totalBatches; i++) {
        const startIndex = i * batchSize;
        const endIndex = Math.min(startIndex + batchSize, codes.length);
        const batch = codes.slice(startIndex, endIndex);

        try {
          // 构建批量插入SQL，使用MySQL2兼容的参数化查询
          const placeholders = batch
            .map(() => '(?, ?, ?, ?, ?, ?, ?, ?, ?)')
            .join(',');

          const sql = `
            INSERT INTO item_code_code 
            (codeValue, batchId, brandId, brandName, productId, status, type, createTime, updateTime) 
            VALUES ${placeholders}
          `;

          // 准备参数数组
          const parameters: any[] = [];
          const currentTime = new Date();
          batch.forEach(code => {
            parameters.push(
              code.codeValue,
              code.batchId,
              code.brandId,
              code.brandName,
              code.productId || null,
              code.status,
              code.type,
              currentTime,
              currentTime
            );
          });

          await this.itemcodeCodeEntity.query(sql, parameters);

          // 记录进度
          if ((i + 1) % 5 === 0 || i === totalBatches - 1) {
            this.logger.info(
              `已插入 ${endIndex}/${codes.length} 条码数据 (${Math.round(
                ((i + 1) / totalBatches) * 100
              )}%)`
            );
          }
        } catch (error) {
          this.logger.error(`原生SQL批量插入第 ${i + 1} 批数据失败:`, error);
          throw new CoolCommException(`批量插入码数据失败: ${error.message}`);
        }
      }

      // 提交事务并恢复MySQL设置
      await this.itemcodeCodeEntity.query('COMMIT');
      await this.itemcodeCodeEntity.query('SET autocommit = 1');
      await this.itemcodeCodeEntity.query('SET unique_checks = 1');
      await this.itemcodeCodeEntity.query('SET foreign_key_checks = 1');

      this.logger.info(`原生SQL批量插入完成，共插入 ${codes.length} 条码数据`);
    } catch (error) {
      // 发生错误时回滚并恢复设置
      try {
        await this.itemcodeCodeEntity.query('ROLLBACK');
        await this.itemcodeCodeEntity.query('SET autocommit = 1');
        await this.itemcodeCodeEntity.query('SET unique_checks = 1');
        await this.itemcodeCodeEntity.query('SET foreign_key_checks = 1');
      } catch (rollbackError) {
        this.logger.error('回滚事务失败:', rollbackError);
      }
      throw error;
    }
  }

  /**
   * 获取当前品牌的最大序列号
   * @param brandId 品牌ID
   * @returns 最大序列号（数字）
   */
  async getMaxSequenceNumber(brandId: number): Promise<number> {
    // 查询该品牌下所有产品码中的最大序列号
    // 通过直接查询 item_code_code 表获取该品牌的最新产品码
    const latestCode = await this.itemcodeCodeEntity
      .createQueryBuilder('code')
      .where('code.brandId = :brandId', { brandId })
      .andWhere('code.type = :type', { type: 'product' })
      .orderBy('code.id', 'DESC')
      .getOne();

    if (!latestCode || !latestCode.codeValue) {
      // 如果没有找到产品码，从0开始
      this.logger.info(`品牌 ${brandId} 没有找到现有产品码，从序列号1开始`);
      return 0;
    }

    // 从最后一个产品码中提取序列号部分
    const lastCodeValue = latestCode.codeValue;
    if (lastCodeValue.length >= 7) {
      // 提取序列号部分（第2-7位，6位字符）
      const sequenceStr = lastCodeValue.substring(1, 7);
      // 将字母数字编码转换为数字
      const maxSequence = this.alphanumericToNumber(sequenceStr);
      this.logger.info(
        `品牌 ${brandId} 最大序列号: ${maxSequence} (来自产品码: ${lastCodeValue})`
      );
      return maxSequence;
    }

    this.logger.warn(`品牌 ${brandId} 产品码格式异常: ${lastCodeValue}`);
    return 0;
  }
}
