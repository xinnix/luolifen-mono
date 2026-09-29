import { Inject, Logger } from '@midwayjs/core';
import { CoolCommException, CoolEvent, Event } from '@cool-midway/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { Repository } from 'typeorm';

import { ILogger } from '@midwayjs/logger';
import * as fs from 'fs';
import { ItemCodeCodeEntity } from '../entity/code';
import { ItemCodeBatchEntity } from '../entity/batch';
import { INSERT_CHUNK_SIZE, ItemCodeBatchService } from '../service/batch';
import * as moment from 'moment';
import { BrandBrandEntity } from '../../brand/entity/brand';

/**
 * 码包生成事件处理
 *
 * 批次在创建阶段（service/batch.ts add）已通过水位表原子预分配序列号区间
 * （sequenceStart），本事件按区间分块流式生成：生成一块 → 参数化多值 INSERT →
 * 流式写入 Excel → 更新进度。全程 try/catch 兜底，任何失败都会把批次置为
 * 生成失败（status=2）并记录摘要，杜绝批次永久卡在「生成中」。
 */
@CoolEvent()
export class ItemCodeBatchEvent {
  @InjectEntityModel(ItemCodeCodeEntity)
  itemcodeCodeEntity: Repository<ItemCodeCodeEntity>;
  @InjectEntityModel(BrandBrandEntity)
  brandBrandEntity: Repository<BrandBrandEntity>;
  @InjectEntityModel(ItemCodeBatchEntity)
  itemcodeBatchEntity: Repository<ItemCodeBatchEntity>;
  @Inject()
  itemcodeBatchService: ItemCodeBatchService;
  @Logger()
  logger: ILogger;

  @Event('batch.create')
  async handleBatchCreate(batch: ItemCodeBatchEntity) {
    // 半成品文件路径（xlsx/txt），失败时清理避免磁盘泄漏
    let excelFilePath: string | null = null;
    let txtFilePath: string | null = null;
    let txtStream: fs.WriteStream = null;
    let lastCodeValue: string = undefined;
    try {
      this.logger.info('码包批次生成开始', {
        batchId: batch.id,
        quantity: batch.generateQuantity,
        type: batch.type,
      });

      // 1. 品牌信息
      const brand = await this.brandBrandEntity.findOne({
        where: { id: batch.brandId },
      });
      if (!brand) {
        throw new CoolCommException(`品牌不存在: ${batch.brandId}`);
      }

      // 2. 序列号区间：批次创建时已预分配；旧数据/手工插入缺失时兜底补分配
      let start = Number(batch.sequenceStart);
      if (!start || start < 1) {
        this.logger.warn(
          `批次 ${batch.id} 缺少预分配区间，兜底补分配（旧数据兼容）`
        );
        start = (
          await this.itemcodeBatchService.allocateSequenceRange(
            batch.brandId,
            batch.generateQuantity
          )
        ).start;
      }
      const end = start + batch.generateQuantity - 1;

      // 3. 流式 Excel 写出器
      await this.itemcodeBatchEntity.update(batch.id, {
        progress: 2,
        progressText: '准备生成',
      });
      const {
        filePath,
        fileName,
        writer,
        worksheet,
        txtFilePath: txtPath,
        txtFileName,
        txtStream: stream,
      } = await this.itemcodeBatchService.createCodeWriters(
        batch.id,
        brand.name
      );
      excelFilePath = filePath;
      txtFilePath = txtPath;
      txtStream = stream;

      try {
        if (batch.type === 'product') {
          // 4. 分块流式生成（每块仅 INSERT_CHUNK_SIZE 条码对象驻留内存）
          const excelTime = moment().format('YYYY-MM-DD HH:mm:ss');
          let inserted = 0;
          let rowIndex = 0;

          for (
            let seqStart = start;
            seqStart <= end;
            seqStart += INSERT_CHUNK_SIZE
          ) {
            const seqEnd = Math.min(seqStart + INSERT_CHUNK_SIZE - 1, end);
            const count = seqEnd - seqStart + 1;

            // 4.1 生成本块码值与插入参数
            const placeholders: string[] = [];
            const parameters: any[] = [];
            const codeValues: string[] = [];
            const now = new Date();
            for (let seq = seqStart; seq <= seqEnd; seq++) {
              const sequenceStr = this.numberToAlphanumeric(seq, 6);
              const codeWithoutCheck = `${brand.codePrefix}${sequenceStr}`;
              const codeValue = `${codeWithoutCheck}${this.generateCheckDigit(
                codeWithoutCheck
              )}`;
              codeValues.push(codeValue);
              placeholders.push('(?, ?, ?, ?, ?, ?, ?, ?, ?)');
              parameters.push(
                codeValue,
                batch.id,
                batch.brandId,
                brand.name,
                batch.productId || null,
                0, // 0-未使用
                batch.type,
                now,
                now
              );
            }

            // 4.2 参数化多值 INSERT（单语句自原子；序列号区间已预分配，
            // 不会与任何批次重叠，无需查重）
            await this.insertCodeChunk(placeholders.join(','), parameters);
            inserted += count;
            lastCodeValue = codeValues[codeValues.length - 1];

            // 4.3 流式写入 Excel 行与 txt 行（二维码值同源，加密只算一次）
            for (const codeValue of codeValues) {
              rowIndex += 1;
              const qrcode = `https://yima.luolifen.cn/verify/${this.itemcodeBatchService.encryptCode(
                codeValue
              )}`;
              worksheet
                .addRow({
                  index: rowIndex,
                  code: codeValue,
                  qrcode,
                  brandName: brand.name,
                  batchId: batch.id,
                  createTime: excelTime,
                })
                .commit();
              // txt 行：条码值, 二维码值（与 Excel 的 qrcode 列完全同源）
              txtStream.write(`${codeValue}, ${qrcode}\r\n`);
            }

            // 4.4 更新进度（每块一次单行主键 UPDATE，100万=200次，无压力）
            const progress = Math.min(
              80,
              5 + Math.floor((inserted / batch.generateQuantity) * 75)
            );
            await this.itemcodeBatchEntity.update(batch.id, {
              progress,
              progressText: `生成码 ${inserted}/${batch.generateQuantity}`,
            });

            if ((inserted / INSERT_CHUNK_SIZE) % 20 === 0) {
              this.logger.info(
                `批次 ${batch.id} 已插入 ${inserted}/${batch.generateQuantity} 条码数据`
              );
            }
          }
        }

        // 结束工作表与工作簿（kit/box 无码行，维持历史行为生成空码包）
        await worksheet.commit();
        await writer.commit();
        // 关闭 txt 流（表头已写，kit/box 空码包即仅含表头）
        await new Promise<void>((resolve, reject) =>
          txtStream.end(err => (err ? reject(err) : resolve()))
        );
      } catch (e) {
        // 清理半成品 xlsx 后交给外层统一落失败状态
        if (excelFilePath && fs.existsSync(excelFilePath)) {
          try {
            fs.unlinkSync(excelFilePath);
          } catch {
            // 清理失败不影响主流程
          }
        }
        throw e;
      }

      // 5. 压缩加密并上传（xlsx 与 txt 打进同一个加密 zip）
      await this.itemcodeBatchEntity.update(batch.id, {
        progress: 85,
        progressText: '压缩上传中',
      });
      const { url, password } = await this.itemcodeBatchService.zipAndUpload(
        [
          { path: filePath, name: fileName },
          { path: txtFilePath, name: txtFileName },
        ],
        fileName.replace(/\.xlsx$/, '.zip')
      );
      excelFilePath = null;
      txtFilePath = null;

      // 6. 完成
      await this.itemcodeBatchEntity.update(batch.id, {
        status: 1,
        progress: 100,
        progressText: '生成完成',
        excelPath: url,
        password,
        endSequenceNumber: lastCodeValue,
      });
      this.logger.info('码包批次生成完成', {
        batchId: batch.id,
        excelPath: url,
      });
    } catch (e) {
      // txt 流可能未关闭，强杀避免句柄泄漏（end 后再 destroy 是无害空操作）
      if (txtStream) {
        txtStream.destroy();
      }
      if (excelFilePath && fs.existsSync(excelFilePath)) {
        try {
          fs.unlinkSync(excelFilePath);
        } catch {
          // 清理失败不影响主流程
        }
      }
      if (txtFilePath && fs.existsSync(txtFilePath)) {
        try {
          fs.unlinkSync(txtFilePath);
        } catch {
          // 清理失败不影响主流程
        }
      }
      this.logger.error(`批次 ${batch.id} 码包生成失败`, e);
      // 失败落库（根治"永远卡生成中"）；连失败落库本身也要兜底
      await this.itemcodeBatchEntity
        .update(batch.id, {
          status: 2,
          progressText: String(e?.message || '生成失败').substring(0, 90),
        })
        .catch(err =>
          this.logger.error(`批次 ${batch.id} 失败状态写入失败`, err)
        );
    }
  }

  /**
   * 参数化多值 INSERT 一块码数据
   * 单条语句自原子，无需跨语句事务；占位符数量已在分块时控制在 mysql2 上限内
   */
  private async insertCodeChunk(
    placeholdersSql: string,
    parameters: any[]
  ): Promise<void> {
    const sql = `
      INSERT INTO item_code_code
      (codeValue, batchId, brandId, brandName, productId, status, type, createTime, updateTime)
      VALUES ${placeholdersSql}
    `;
    await this.itemcodeCodeEntity.query(sql, parameters);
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
}
