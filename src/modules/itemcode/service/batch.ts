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
const archiver = require('archiver');
const zipEncrypted = require('archiver-zip-encrypted');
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
      status: 0, // 待生成状态
    });

    this.coolEventManager.emit('batch.create', batch);
    return batch;
  }

  /**
   * 生成Excel文件
   */
  async generateExcel(batchId, codeValues, brandId) {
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
    const zipFileName = `batch_${batchId}_${timestamp}.zip`;
    const zipFilePath = path.join(uploadDir, zipFileName);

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

    // 创建加密的zip文件
    const output = fs.createWriteStream(zipFilePath);
    if (!archiver.isRegisteredFormat('zip-encrypted')) {
      archiver.registerFormat('zip-encrypted', zipEncrypted);
    }
    const password = Math.random().toString(36).substring(2, 8); // 随机生成 6 位数密码
    const archive = archiver('zip-encrypted', {
      zlib: { level: 9 },
      forceLocalTime: true,
      encryptionMethod: 'zip20',
      password: password,
    });

    // 监听所有archive数据都已经写入底层流
    const zipPromise = new Promise((resolve, reject) => {
      output.on('close', () => resolve(true));
      archive.on('error', err => reject(err));
    });

    archive.pipe(output);
    archive.file(filePath, { name: fileName });
    await archive.finalize();
    await zipPromise;

    // 删除原始的Excel文件
    fs.unlinkSync(filePath);

    // 用上传插件把zip文件上传至阿里云
    const url = await this.pluginService.invoke(
      'upload',
      'uploadWithKey',
      zipFilePath,
      zipFilePath
    );

    // 删除本地zip文件
    fs.unlinkSync(zipFilePath);

    return {
      excelPath: url.replace('http', 'https'),
      password,
    };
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
      const { excelPath, password } = await this.generateExcel(
        id,
        codeValues,
        batch.brandId
      );

      // 更新批次
      await this.itemCodeBatchEntity.update(id, {
        excelPath,
        password,
      });

      return excelPath;
    }

    return batch.excelPath;
  }
}
