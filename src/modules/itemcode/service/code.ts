import { Inject, Provide } from '@midwayjs/core';
import { BaseService, CoolCommException } from '@cool-midway/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { Repository } from 'typeorm';
import { ItemCodeCodeEntity } from '../entity/code';
import axios from 'axios';
import { ProductProductEntity } from '../../product/entity/product';
import { MockProductionDataDTO } from '../controller/admin/code';
import { CodeRelationItemDTO, CodeRelationRequestDTO } from '../dto/code';

/**
 * 码信息
 */
@Provide()
export class ItemCodeCodeService extends BaseService {
  @InjectEntityModel(ItemCodeCodeEntity)
  itemCodeCodeEntity: Repository<ItemCodeCodeEntity>;

  @InjectEntityModel(ProductProductEntity)
  productProductEntity: Repository<ProductProductEntity>;

  /**
   * 生成模拟的生产线上传数据
   * @param param 参数
   */
  async mockProductionData(param: MockProductionDataDTO) {
    const {
      warehouseNo,
      storageNo,
      productNo,
      boxCount,
      count,
      sendRequest,
      apiUrl,
    } = param;

    if (!productNo) {
      throw new CoolCommException('产品编号不能为空');
    }

    try {
      // 1. 生成测试数据
      const requestData = await this.buildMockRequestData(
        warehouseNo,
        storageNo,
        productNo,
        boxCount,
        count
      );

      // 2. 如果需要发送请求
      let apiResponse = null;
      if (sendRequest && apiUrl) {
        try {
          const response = await axios.post(apiUrl, requestData, {
            headers: {
              'Content-Type': 'application/json',
            },
          });
          apiResponse = response.data;
        } catch (error) {
          console.error('API请求失败:', error);
          return {
            success: false,
            message: `API请求失败: ${error.message || '未知错误'}`,
            requestData,
            apiResponse: null,
          };
        }
      }

      return {
        success: true,
        message: sendRequest
          ? '测试数据已生成并发送请求成功'
          : '测试数据已生成',
        requestData,
        apiResponse,
      };
    } catch (error) {
      console.error('生成测试数据错误:', error);
      return {
        success: false,
        message: `生成测试数据错误: ${error.message || '未知错误'}`,
        requestData: null,
        apiResponse: null,
      };
    }
  }

  /**
   * 构建模拟请求数据
   */
  private async buildMockRequestData(
    warehouseNo: string,
    storageNo: string,
    productNo: string,
    boxCount: number,
    count: number
  ): Promise<CodeRelationRequestDTO> {
    // 1. 生成箱码和获取未使用的产品码
    const boxCodes = this.generateBoxCodes(boxCount, storageNo);
    const productCodes = await this.getUnusedCodes(count, 0); // type=0 表示产品码

    if (productCodes.length < count) {
      throw new CoolCommException(
        `未找到足够的未使用产品码，仅找到 ${productCodes.length} 个`
      );
    }

    // 2. 构建关联数据
    const coderelation: CodeRelationItemDTO[] = [];

    // 将产品码平均分配到箱码中
    const codesPerBox = Math.ceil(productCodes.length / boxCodes.length);

    // 遍历箱码
    for (let i = 0; i < boxCodes.length; i++) {
      const boxCode = boxCodes[i];
      // 计算当前箱码应该分配的产品码的起始和结束索引
      const start = i * codesPerBox;
      const end = Math.min(start + codesPerBox, productCodes.length);

      // 如果没有更多产品码可分配，则退出循环
      if (start >= productCodes.length) {
        break;
      }

      // 为当前箱码分配产品码
      for (let j = start; j < end; j++) {
        coderelation.push({
          bigserialnumber: boxCode,
          mediumserialnumber: '', // 中间层编码暂时为空
          smallserialnumber: productCodes[j],
        });
      }
    }

    // 3. 构建请求数据
    const requestData: CodeRelationRequestDTO = {
      warehouseno: warehouseNo,
      storageno: storageNo,
      productno: productNo,
      coderelation: coderelation,
    };

    return requestData;
  }

  /**
   * 生成箱码
   * @param count 需要生成的数量
   * @param storageNo 批次号
   */
  private generateBoxCodes(count: number, storageNo: string): string[] {
    const codes: string[] = [];
    const timestamp = new Date().getTime();

    for (let i = 0; i < count; i++) {
      // 使用批次号+时间戳+序号生成箱码
      codes.push(`${storageNo}${timestamp}${i.toString().padStart(5, '0')}`);
    }

    return codes;
  }

  /**
   * 获取未使用的码
   * @param count 需要的数量
   * @param type 码类型 0-产品码 2-箱码
   */
  private async getUnusedCodes(count: number, type: number): Promise<string[]> {
    const codes = await this.itemCodeCodeEntity.find({
      where: {
        type,
        status: 0, // 未使用状态
      },
      select: ['codeValue'],
      take: count,
    });

    return codes.map(code => code.codeValue);
  }
}
