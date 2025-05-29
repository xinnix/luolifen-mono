import { Inject, Provide } from '@midwayjs/core';
import { BaseService, CoolCommException } from '@cool-midway/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { Repository } from 'typeorm';
import { ItemCodeBatchEntity } from '../entity/batch';
import { ItemCodeCodeEntity } from '../entity/code';
import { v4 as uuidv4 } from 'uuid';
import { BaseSysUserService } from '../../base/service/sys/user';
import { App, Config } from '@midwayjs/core';
import * as fs from 'fs';
import * as path from 'path';
import * as ExcelJS from 'exceljs';
import * as moment from 'moment';
import { PluginService } from '../../plugin/service/info';
import { BrandBrandEntity } from '../../brand/entity/brand';
import { BrandConfEntity } from '../../brand/entity/conf';
import * as crypto from 'crypto';

/**
 * 码批次
 */
@Provide()
export class ItemCodeBatchService extends BaseService {
  @InjectEntityModel(ItemCodeBatchEntity)
  itemCodeBatchEntity: Repository<ItemCodeBatchEntity>;

  @InjectEntityModel(ItemCodeCodeEntity)
  itemCodeEntity: Repository<ItemCodeCodeEntity>;

  @InjectEntityModel(BrandBrandEntity)
  brandBrandEntity: Repository<BrandBrandEntity>;

  @InjectEntityModel(BrandConfEntity)
  brandConfEntity: Repository<BrandConfEntity>;

  @Inject()
  baseSysUserService: BaseSysUserService;

  @Inject()
  ctx;

  @Config('app')
  appConfig;

  @App()
  app;

  @Inject()
  pluginService: PluginService;

  /**
   * 页面查询后的数据处理，添加每个批次的码统计信息
   */
  async page(query, options) {
    const result = await super.page(query, options);

    // 获取每个批次的码统计信息
    if (result.list && result.list.length > 0) {
      const batchIds = result.list.map(item => item.id);

      // 查询每个批次的已使用和未使用码数量
      const statusCounts = await this.itemCodeEntity
        .createQueryBuilder('code')
        .select('code.batchId', 'batchId')
        .addSelect('code.status', 'status')
        .addSelect('COUNT(code.id)', 'count')
        .where('code.batchId IN (:...batchIds)', { batchIds })
        .groupBy('code.batchId')
        .addGroupBy('code.status')
        .getRawMany();

      // 处理统计数据
      const batchStats = {};
      statusCounts.forEach(item => {
        if (!batchStats[item.batchId]) {
          batchStats[item.batchId] = {
            usedCount: 0,
            unusedCount: 0,
          };
        }

        // status: 0-未使用, 1-已使用
        if (item.status === 0) {
          batchStats[item.batchId].unusedCount = parseInt(item.count);
        } else if (item.status === 1) {
          batchStats[item.batchId].usedCount = parseInt(item.count);
        }
      });

      // 将统计数据添加到结果中
      result.list.forEach(item => {
        const stats = batchStats[item.id] || { usedCount: 0, unusedCount: 0 };
        item.usedCount = stats.usedCount;
        item.unusedCount = stats.unusedCount;
        item.totalCount = stats.usedCount + stats.unusedCount;
      });
    }

    return result;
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
    const result = await this.itemCodeEntity
      .createQueryBuilder('code')
      .where('code.codeValue LIKE :prefix', { prefix: `${codePrefix}%` })
      .orderBy('code.codeValue', 'DESC')
      .limit(1)
      .getOne();

    if (!result) {
      return 0; // 如果没有找到，返回0作为起始序列号
    }

    // 从完整码中提取序列号部分（第6-13位）
    const sequencePart = result.codeValue.substring(5, 13);
    return parseInt(sequencePart);
  }

  /**
   * 添加码包并生成码
   */
  async add(param) {
    // 参数检查
    if (!param.brandId) {
      throw new CoolCommException('品牌ID不能为空');
    }

    if (
      !param.generateQuantity ||
      param.generateQuantity <= 0 ||
      param.generateQuantity > 10000
    ) {
      throw new CoolCommException('生成数量必须在1-10000之间');
    }

    // 获取当前用户
    const user = await this.baseSysUserService.person(this.ctx.admin.userId);

    // 处理产品ID（产品ID非必选，默认为null）
    if (!param.productId || param.productId === -1) {
      param.productId = null;
    }

    // 创建批次
    const batch = await this.itemCodeBatchEntity.save({
      brandId: param.brandId,
      productId: param.productId,
      generateQuantity: param.generateQuantity,
      generateTime: new Date(),
      operatorId: user.id,
      type: param.type,
    });

    // 批量生成码
    const codes = [];
    const codeValues = []; // 用于生成Excel文件

    // 确定码类型和前缀
    if (param.type === 'product') {
      // 产品码 - 新格式：品牌(1) + 日期周数(4) + 序列号(6) + 校验码(1)

      // 1. 获取品牌前缀，使用A-Z表示不同品牌
      // 将brandId映射到A-Z，超过26个品牌时循环使用
      const brandIndex = (param.brandId - 1) % 26;
      const brandPrefix = String.fromCharCode(65 + brandIndex); // A=65, B=66...

      // 2. 获取当前年周数，如2410表示2024年第10周
      const weekCode = this.getCurrentWeekCode();

      // 3. 获取当前周内最大序列号
      const maxSequenceNumber = await this.getMaxSequenceNumber(
        brandPrefix,
        weekCode
      );

      // 4. 生成新的序列号并创建码
      for (let i = 0; i < param.generateQuantity; i++) {
        // 序列号从最大值+1开始，确保递增且不重复
        const sequenceNumber = maxSequenceNumber + i + 1;
        const sequenceStr = sequenceNumber.toString().padStart(6, '0');

        // 组合品牌+周数+序列号部分
        const codeWithoutCheck = `${brandPrefix}${weekCode}${sequenceStr}`;

        // 生成校验码
        const checkDigit = this.generateCheckDigit(codeWithoutCheck);

        // 最终码值：品牌(1) + 日期周数(4) + 序列号(8) + 校验码(1)
        const codeValue = `${codeWithoutCheck}${checkDigit}`;

        codes.push({
          codeValue,
          batchId: batch.id,
          brandId: param.brandId,
          productId: param.productId,
          status: 0, // 0-未使用
          type: param.type,
        });

        codeValues.push(codeValue);
      }
    } else if (param.type === 'kit') {
      // 二级包装码
      const prefix = '1K-';

      for (let i = 0; i < param.generateQuantity; i++) {
        const sequenceNum = (i + 1).toString().padStart(4, '0');
        const codeValue = `${prefix}${sequenceNum}`;

        codes.push({
          codeValue,
          batchId: batch.id,
          brandId: param.brandId,
          productId: param.productId,
          status: 0, // 0-未使用
          type: param.type,
        });

        codeValues.push(codeValue);
      }
    } else if (param.type === 'box') {
      // 三级包装码 - 新格式：X + 年月日(6位) + 字母(2位) + 序列号(4位)
      const prefix = 'X';
      const date = moment().format('YYMMDD'); // 当前日期，如241210
      const letters = 'AC'; // 固定使用'AC'作为标识

      for (let i = 0; i < param.generateQuantity; i++) {
        const sequenceNum = (i + 1).toString().padStart(4, '0');
        const codeValue = `${prefix}${date}${letters}${sequenceNum}`;

        codes.push({
          codeValue,
          batchId: batch.id,
          brandId: param.brandId,
          productId: param.productId,
          status: 0, // 0-未使用
          type: param.type,
        });

        codeValues.push(codeValue);
      }
    }

    // 批量保存码
    await this.itemCodeEntity.save(codes);

    try {
      // 生成Excel文件
      const excelFilePath = await this.generateExcel(
        batch.id,
        codeValues,
        param.brandId,
        param.productId
      );

      // 更新批次，保存Excel文件路径
      await this.itemCodeBatchEntity.update(batch.id, {
        excelPath: excelFilePath,
      });

      return {
        ...batch,
        excelPath: excelFilePath,
      };
    } catch (error) {
      console.error('生成Excel文件失败', error);
      return batch;
    }
  }

  /**
   * 生成Excel文件
   */
  async generateExcel(batchId, codeValues, brandId, productId) {
    // 创建文件夹
    const uploadDir = path.join(
      this.appConfig?.staticPath || 'public',
      'uploads',
      'codebatch'
    );
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true });
    }

    const timestamp = moment().format('YYYYMMDDHHmmss');
    const fileName = `batch_${batchId}_${timestamp}.xlsx`;
    const filePath = path.join(uploadDir, fileName);

    // 创建Excel工作簿和工作表
    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet('Codes');
    // 拿到所有品牌列表
    const brandList = await this.brandBrandEntity.find();
    const brandConf = await this.brandConfEntity.find();

    // 设置列
    worksheet.columns = [
      { header: '序号', key: 'index', width: 10 },
      { header: '条码值', key: 'code', width: 50 },
      { header: '二维码值', key: 'qrcode', width: 50 },
      { header: '品牌名称', key: 'brandName', width: 15 },
      { header: '批次ID', key: 'batchId', width: 15 },
      { header: '生成时间', key: 'createTime', width: 20 },
    ];

    // 添加数据
    const now = moment().format('YYYY-MM-DD HH:mm:ss');
    codeValues.forEach((code, index) => {
      worksheet.addRow({
        index: index + 1,
        code: code,
        qrcode: `https://${
          brandConf.find(item => item.brandId === brandId)?.domain
        }/verify/${this.encryptCode(code)}`,
        brandName: brandList.find(item => item.id === brandId)?.name,
        batchId: batchId,
        createTime: now,
      });
    });

    // 设置表头样式
    worksheet.getRow(1).font = { bold: true };

    // 保存Excel文件
    await workbook.xlsx.writeFile(filePath);
    // 用上传插件把文件上传至阿里云
    const res = await this.pluginService.invoke(
      'upload',
      'uploadWithKey',
      filePath,
      filePath
    );
    // 返回相对路径
    return res;
  }

  //对 code 进行加密并加 base64
  encryptCode(code: string) {
    const base64ToBase64URL = base64 => {
      return base64
        .replace(/\+/g, '-') // 替换 + 为 -
        .replace(/\//g, '_') // 替换 / 为 _
        .replace(/=+$/, ''); // 移除末尾的等号
    };
    const key = '1234567890123456';
    const iv = '1234567890123456';
    const cipher = crypto.createCipheriv('aes-128-cbc', key, iv);
    let encrypted = cipher.update(code, 'utf8', 'base64');
    encrypted += cipher.final('base64');
    return base64ToBase64URL(encrypted);
  }

  //对 code 进行解密
  decryptCode(code: string) {
    const base64URLToBase64 = base64url => {
      let base64 = base64url.replace(/-/g, '+').replace(/_/g, '/');
      // 补足等号使长度满足 4 的倍数
      const padLength = 4 - (base64.length % 4);
      if (padLength !== 4) base64 += '='.repeat(padLength);
      return base64;
    };
    const base64Code = base64URLToBase64(code);
    const key = '1234567890123456';
    const iv = '1234567890123456';
    const decipher = crypto.createDecipheriv('aes-128-cbc', key, iv);
    let decrypted = decipher.update(base64Code, 'base64', 'utf8');
    decrypted += decipher.final('utf8');
    return decrypted;
  }

  /**
   * 下载码包
   */
  async download(id) {
    const batch = await this.itemCodeBatchEntity.findOne({ where: { id } });
    if (!batch) {
      throw new CoolCommException('批次不存在');
    }

    if (!batch.excelPath) {
      // 如果没有Excel文件，重新生成
      const codes = await this.itemCodeEntity.find({ where: { batchId: id } });

      if (codes.length === 0) {
        throw new CoolCommException('该批次没有生成码');
      }

      const codeValues = codes.map(item => item.codeValue);
      const excelFilePath = await this.generateExcel(
        id,
        codeValues,
        batch.brandId,
        batch.productId
      );

      // 更新批次
      await this.itemCodeBatchEntity.update(id, { excelPath: excelFilePath });

      return excelFilePath;
    }

    return batch.excelPath;
  }
}
