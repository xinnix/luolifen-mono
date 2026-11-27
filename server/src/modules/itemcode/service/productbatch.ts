import { Provide } from '@midwayjs/core';
import { BaseService, CoolCommException } from '@cool-midway/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { In, Repository } from 'typeorm';
import {
  ItemCodeProductBatchEntity,
  ProductBatchReport,
} from '../entity/productbatch';
import { ItemCodeCodeEntity } from '../entity/code';
import { ProductProductEntity } from '../../product/entity/product';

/**
 * 产品批次
 */
@Provide()
export class ItemCodeProductBatchService extends BaseService {
  @InjectEntityModel(ItemCodeProductBatchEntity)
  productBatchEntity: Repository<ItemCodeProductBatchEntity>;

  @InjectEntityModel(ItemCodeCodeEntity)
  itemCodeEntity: Repository<ItemCodeCodeEntity>;

  @InjectEntityModel(ProductProductEntity)
  productProductEntity: Repository<ProductProductEntity>;

  /**
   * 依据所选产品反填品牌/货号等冗余字段（全仓约定：标量冗余，不建外键）。
   */
  private async fillProductDenorm(data: any) {
    if (!data?.productId) {
      return;
    }
    const product = await this.productProductEntity.findOneBy({
      id: data.productId,
    });
    if (product) {
      data.productName = product.name;
      data.catNumber = product.catNumber;
      data.brandId = product.brandId;
      data.brandName = product.brandName;
    }
  }

  /**
   * 规整报告列表：兼容前端回传的 url 字符串数组或对象数组，
   * 统一为 {name,url} 且过滤掉无 url 的脏数据。
   */
  private normalizeReports(reports: any): ProductBatchReport[] {
    if (!Array.isArray(reports)) {
      return [];
    }
    return reports
      .map(r =>
        typeof r === 'string' ? { name: '', url: r } : { name: r?.name || '', url: r?.url }
      )
      .filter(r => !!r.url);
  }

  /**
   * 批次号格式校验：仅允许字母与数字（禁止汉字、空格、符号），不强制两者都含。
   */
  private validateBatchNo(batchNo: any) {
    if (typeof batchNo !== 'string' || !/^[A-Za-z0-9]+$/.test(batchNo)) {
      throw new CoolCommException('批次号只能包含字母和数字，不能包含汉字或其他字符');
    }
  }

  async add(data: any) {
    this.validateBatchNo(data?.batchNo);
    await this.fillProductDenorm(data);
    data.reports = this.normalizeReports(data.reports);
    data.isDeleted = 0;
    return await this.productBatchEntity.save(data);
  }

  async update(param: any) {
    const { id, ...data } = param;
    // 仅在本次提交带 batchNo 时校验（部分更新不传则跳过）
    if (data.batchNo !== undefined) {
      this.validateBatchNo(data.batchNo);
    }
    await this.fillProductDenorm(data);
    if (data.reports !== undefined) {
      data.reports = this.normalizeReports(data.reports);
    }
    await this.productBatchEntity.update(id, data);
  }

  /**
   * 软删除：只标记 isDeleted，不改数据。
   */
  async delete(ids: any) {
    const list = Array.isArray(ids) ? ids : [ids];
    await this.productBatchEntity.update({ id: In(list) }, { isDeleted: 1 });
  }

  /**
   * 指派：把产品批次写到箱内所有未销毁的码上，支持多箱批量（boxCodes）或单箱（boxCode）。
   * 拆包(packStatus=2)不解除箱籍，relatedBoxCode 仍在，故散出的码也一并归属，符合"箱及箱内产品同批次"。
   * 改派幂等：再次 assign 直接覆盖。
   */
  async assignBatch(data: any) {
    const productBatchId = data?.productBatchId;
    // 兼容单箱 boxCode 与批量 boxCodes，去重
    const boxCodes: string[] = Array.from(
      new Set(
        (Array.isArray(data?.boxCodes) ? data.boxCodes : [data?.boxCode])
          .filter(c => typeof c === 'string' && c.trim())
          .map(c => c.trim())
      )
    );
    if (!productBatchId) {
      throw new CoolCommException('产品批次ID不能为空');
    }
    if (boxCodes.length === 0) {
      throw new CoolCommException('箱码不能为空');
    }
    const batch = await this.productBatchEntity.findOneBy({
      id: productBatchId,
      isDeleted: 0,
    });
    if (!batch) {
      throw new CoolCommException('产品批次不存在');
    }

    // 校验：批次所属产品必须与每箱内产品一致（同产品即同货号），防止把报告绑错产品
    const codes = await this.itemCodeEntity.find({
      where: { relatedBoxCode: In(boxCodes), isDestroyed: 0 },
      select: ['relatedBoxCode', 'productId', 'catNumber'],
    });
    // 按箱归组，逐箱校验非空且产品一致
    const codesByBox = new Map<string, { productId: number }[]>();
    for (const c of codes) {
      const list = codesByBox.get(c.relatedBoxCode) || [];
      list.push(c);
      codesByBox.set(c.relatedBoxCode, list);
    }
    for (const boxCode of boxCodes) {
      const boxCodesList = codesByBox.get(boxCode);
      if (!boxCodesList || boxCodesList.length === 0) {
        throw new CoolCommException(`箱 ${boxCode} 内没有可绑定的产品码`);
      }
      const mismatched = boxCodesList.some(
        c => Number(c.productId) !== Number(batch.productId)
      );
      if (mismatched) {
        throw new CoolCommException(
          `箱 ${boxCode} 内产品与批次所属产品（货号 ${
            batch.catNumber || batch.productId
          }）货号不一致，无法绑定`
        );
      }
    }

    const res = await this.itemCodeEntity.update(
      { relatedBoxCode: In(boxCodes), isDestroyed: 0 },
      { productBatchId }
    );
    return { affected: res.affected || 0, boxCount: boxCodes.length };
  }

  /**
   * 撤销指派：清空该箱内码的产品批次（运营纠错用）。
   */
  async unassignBatch(data: any) {
    const boxCode = data?.boxCode;
    if (!boxCode) {
      throw new CoolCommException('箱码不能为空');
    }
    const res = await this.itemCodeEntity.update(
      { relatedBoxCode: boxCode },
      { productBatchId: null }
    );
    return { affected: res.affected || 0 };
  }
}
