import { Inject, Provide } from '@midwayjs/core';
import { BaseService, CoolCommException } from '@cool-midway/core';
import { InjectDataSource, InjectEntityModel } from '@midwayjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { ItemCodeBatchEntity } from '../entity/batch';
import { ItemCodeCodeEntity } from '../entity/code';
import { ItemCodeSequenceEntity } from '../entity/sequence';
import { v4 as uuidv4 } from 'uuid';
import { BaseSysUserService } from '../../base/service/sys/user';
import { App, Config } from '@midwayjs/core';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import * as ExcelJS from 'exceljs';
import * as moment from 'moment';
import { PluginService } from '../../plugin/service/info';
import { BrandBrandEntity } from '../../brand/entity/brand';
import { BrandConfEntity } from '../../brand/entity/conf';
import * as crypto from 'crypto';
const archiver = require('archiver');
const zipEncrypted = require('archiver-zip-encrypted');

// 单批生码数量上限（前端表单校验与后端保持一致）
const MAX_GENERATE_QUANTITY = 1000000;

// 流式生码的分块大小：仅一块的码对象驻留内存；5000×9=45000 个占位符低于 mysql2 65535 上限
export const INSERT_CHUNK_SIZE = 5000;

/**
 * 码批次
 */
@Provide()
export class ItemCodeBatchService extends BaseService {
  @InjectEntityModel(ItemCodeBatchEntity)
  itemCodeBatchEntity: Repository<ItemCodeBatchEntity>;

  @InjectEntityModel(ItemCodeCodeEntity)
  itemCodeEntity: Repository<ItemCodeCodeEntity>;

  @InjectEntityModel(ItemCodeSequenceEntity)
  itemCodeSequenceEntity: Repository<ItemCodeSequenceEntity>;

  @InjectDataSource()
  dataSource: DataSource;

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
        } else if (item.status == 1) {
          batchStats[item.batchId].usedCount = parseInt(item.count);
        } else if (item.status == 2) {
          batchStats[item.batchId].attachedCount = parseInt(item.count);
        }
      });

      // 将统计数据添加到结果中
      result.list.forEach(item => {
        const stats = batchStats[item.id] || { usedCount: 0, unusedCount: 0 };
        item.usedCount = stats.usedCount;
        item.unusedCount = stats.unusedCount;
        item.attachedCount = stats.attachedCount || 0;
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
      param.generateQuantity > MAX_GENERATE_QUANTITY
    ) {
      throw new CoolCommException(
        `生成数量必须在1-${MAX_GENERATE_QUANTITY}之间`
      );
    }

    // 获取当前用户
    const user = await this.baseSysUserService.person(this.ctx.admin.userId);

    // 处理产品ID（产品ID非必选，默认为null）
    if (!param.productId || param.productId === -1) {
      param.productId = null;
    }

    const type = param.type || 'product';

    // 产品码：创建批次前先原子预分配序列号区间
    // 顺序必须是「先分配后落库」——分配成功但落库失败只会烧掉一段序列号（无害）；
    // 反过来落库成功但分配失败，会产生一个没有区间的批次卡死在生成中
    let sequenceStart: string = null;
    if (type === 'product') {
      const { start } = await this.allocateSequenceRange(
        param.brandId,
        param.generateQuantity
      );
      sequenceStart = String(start);
    }

    // 创建批次
    const batch = await this.itemCodeBatchEntity.save({
      brandId: param.brandId,
      productId: param.productId,
      generateQuantity: param.generateQuantity,
      generateTime: new Date(),
      operatorId: user.id,
      type,
      status: 0, // 待生成状态
      sequenceStart,
    });

    this.coolEventManager.emit('batch.create', batch);
    return batch;
  }

  /**
   * 原子预分配序列号区间
   *
   * 并发安全的关键点：
   * 1. 懒初始化：水位行缺失时以码表存量产品码序列号真最大值（36进制数值 MAX）为基准，
   *    INSERT IGNORE 建行（唯一键兜底）——并发双方同时建行时后者空转，
   *    分配语句落在先到者写入的行值上，区间仍不重叠
   * 2. 分配：LAST_INSERT_ID(expr) 是会话级快照，UPDATE 与读回必须在同一连接执行，
   *    因此这里用 createQueryRunner 独占连接——repository.query() 两次调用走连接池
   *    不保证同连接，会话语义被破坏会导致并发分配区间重叠（勿改回）
   * @param brandId 品牌ID
   * @param quantity 本次生码数量
   * @returns 分配区间 [start, end]（闭区间，start 为批次 sequenceStart）
   */
  async allocateSequenceRange(
    brandId: number,
    quantity: number
  ): Promise<{ start: number; end: number }> {
    // ① 懒初始化水位行（幂等，普通一致性读判断是否缺行即可）
    const exists = await this.itemCodeSequenceEntity.findOne({
      where: { brandId },
    });
    if (!exists) {
      // 真最大序列号：取该品牌产品码第2-7位（6位36进制序列号）的数值最大值。
      // 注意 CONV() 返回字符串，必须 CAST 成 UNSIGNED 再 MAX——否则字典序比较下
      // '9999' > '10000'，水位会算小导致新区间与存量码重叠（唯一索引兜底报重复）
      const [row] = await this.itemCodeEntity.query(
        `SELECT COALESCE(MAX(CAST(CONV(SUBSTRING(codeValue, 2, 6), 36, 10) AS UNSIGNED)), 0) AS maxSeq
         FROM item_code_code WHERE brandId = ? AND type = 'product'`,
        [brandId]
      );
      await this.itemCodeSequenceEntity.query(
        'INSERT IGNORE INTO item_code_brand_sequence (brandId, nextSequence) VALUES (?, ?)',
        [brandId, Number(row.maxSeq)]
      );
    }

    // ② 独占连接上原子分配
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    try {
      const ret: any = await queryRunner.query(
        `UPDATE item_code_brand_sequence
         SET nextSequence = LAST_INSERT_ID(nextSequence + ?)
         WHERE brandId = ?`,
        [quantity, brandId]
      );
      if (!ret?.affectedRows) {
        throw new CoolCommException('序列号水位初始化失败，请重试');
      }
      // LAST_INSERT_ID() 返回本会话 UPDATE 赋的新值（旧水位+数量），不受并发方影响
      const rows: any[] = await queryRunner.query(
        'SELECT LAST_INSERT_ID() AS endSeq'
      );
      const end = Number(rows[0].endSeq);
      return { start: end - quantity + 1, end };
    } finally {
      await queryRunner.release();
    }
  }

  /**
   * 创建流式码包写出器（xlsx + txt）
   *
   * 使用 WorkbookWriter 流式写盘（每行 addRow 后即落盘），支撑百万行级码包
   * 而不占用内存；调用方逐行 addRow().commit() + txtStream.write()，写完后
   * worksheet.commit() + writer.commit() 并关闭 txt 流，再交给 zipAndUpload
   * 压缩上传
   * @param batchId 批次ID（用于文件命名）
   * @param brandName 品牌名称（写入每行，避免逐行查询）
   */
  async createCodeWriters(batchId: number, brandName: string) {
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
    // 下载文件名：品牌_批次_生成日期时间（xlsx 与 txt 成对，仅扩展名不同）
    const fileName = `${brandName}_${batchId}_${timestamp}.xlsx`;
    const filePath = path.join(uploadDir, fileName);
    const txtFileName = `${brandName}_${batchId}_${timestamp}.txt`;
    const txtFilePath = path.join(uploadDir, txtFileName);

    // 流式工作簿：边写边压缩落盘
    const writer = new ExcelJS.stream.xlsx.WorkbookWriter({
      filename: filePath,
    });
    const worksheet = writer.addWorksheet('Codes');

    // txt 流：纯文本码包（条码值, 二维码值），供赋码/喷码设备直接导入；
    // UTF-8 带 BOM + \r\n 行尾，兼容 Windows 记事本与老旧设备
    const txtStream = fs.createWriteStream(txtFilePath, { encoding: 'utf8' });
    txtStream.write('\ufeff条码值, 二维码值\r\n');

    // 设置列（表头加粗通过列样式实现——流式模式下行已刷出，getRow(1) 改样式不生效）
    worksheet.columns = [
      {
        header: '序号',
        key: 'index',
        width: 10,
        style: { font: { bold: true } },
      },
      {
        header: '条码值',
        key: 'code',
        width: 50,
        style: { font: { bold: true } },
      },
      {
        header: '二维码值',
        key: 'qrcode',
        width: 50,
        style: { font: { bold: true } },
      },
      {
        header: '品牌名称',
        key: 'brandName',
        width: 15,
        style: { font: { bold: true } },
      },
      {
        header: '批次ID',
        key: 'batchId',
        width: 15,
        style: { font: { bold: true } },
      },
      {
        header: '生成时间',
        key: 'createTime',
        width: 20,
        style: { font: { bold: true } },
      },
    ];

    return {
      filePath,
      fileName,
      writer,
      worksheet,
      txtFilePath,
      txtFileName,
      txtStream,
      brandName,
    };
  }

  /**
   * 压缩文件为加密 zip 并上传至存储（本地静态目录或云存储，取决于 upload 插件）
   * @param files 待压缩文件列表 [{ path: 本地路径, name: zip 内文件名 }]
   * @param zipName zip 文件名
   * @returns 上传后的访问地址与解压密码
   */
  async zipAndUpload(files: { path: string; name: string }[], zipName: string) {
    // zip 先写到系统临时目录：源文件与最终落盘（静态目录/云存储）彻底分离，
    // 上传后删除临时文件不会误删最终副本（此前源与目标是同一个文件，会被误删）
    const zipTmpPath = path.join(os.tmpdir(), zipName);

    // 创建加密的zip文件
    const output = fs.createWriteStream(zipTmpPath);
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
    for (const file of files) {
      archive.file(file.path, { name: file.name });
    }
    await archive.finalize();
    await zipPromise;

    // 删除原始文件（xlsx 与 txt 等中间产物）
    for (const file of files) {
      if (fs.existsSync(file.path)) {
        fs.unlinkSync(file.path);
      }
    }

    // 上传：key 使用静态目录相对路径（本地 hook 落盘到 <baseDir>/../public/...，
    // 云存储插件作为远程对象 key）
    let url = await this.pluginService.invoke(
      'upload',
      'uploadWithKey',
      zipTmpPath,
      `public/uploads/codebatch/${zipName}`
    );

    // 删除临时zip文件
    fs.unlinkSync(zipTmpPath);

    // URL 协议规范化：本地地址保留 http（dev 服务器无 https）；其余 http 强转 https
    // （生产 https 站点加载 http 资源会被 mixed content 拦截）
    if (
      /^http:\/\//.test(url) &&
      !/^http:\/\/(127\.0\.0\.1|localhost)/.test(url)
    ) {
      url = url.replace('http://', 'https://');
    }

    return {
      url,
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
    try {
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
    } catch (e) {
      throw new CoolCommException('解密失败');
    }
  }

  /**
   * 下载码包
   */
  async download(id, userId) {
    const batch = await this.itemCodeBatchEntity.findOne({ where: { id } });
    if (!batch) {
      throw new CoolCommException('批次不存在');
    }
    await this.itemCodeBatchEntity.update(id, {
      downloadUserIds: batch.downloadUserIds
        ? [...batch.downloadUserIds, userId]
        : [userId],
      downloadTime: new Date(),
    });
    return batch.excelPath;
  }
}
