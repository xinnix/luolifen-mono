import { Inject, Provide } from '@midwayjs/core';
import { BaseService, CoolCommException } from '@cool-midway/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { Repository } from 'typeorm';
import { ItemCodeCodeEntity } from '../entity/code';
import axios from 'axios';
import { ProductProductEntity } from '../../product/entity/product';
import { MockProductionDataDTO } from '../controller/admin/code';
import { CodeRelationItemDTO, CodeRelationRequestDTO } from '../dto/code';
import * as moment from 'moment';
import { ItemCodeCodeService } from './code';
import { Like } from 'typeorm';
import { ItemCodePackLogEntity } from '../entity/packlog';
/**
 * 码信息
 */
@Provide()
export class ItemCodeMockService extends BaseService {
  @InjectEntityModel(ItemCodeCodeEntity)
  itemCodeCodeEntity: Repository<ItemCodeCodeEntity>;

  @InjectEntityModel(ProductProductEntity)
  productProductEntity: Repository<ProductProductEntity>;

  @Inject()
  itemCodeCodeService: ItemCodeCodeService;

  @InjectEntityModel(ItemCodePackLogEntity)
  itemCodePackLogEntity: Repository<ItemCodePackLogEntity>;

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
      const requestDataList = await this.buildMockRequestData(
        warehouseNo,
        storageNo,
        productNo,
        boxCount,
        count
      );

      // 2. 如果需要发送请求
      let apiResponse = null;
      // if (sendRequest && apiUrl) {
      //   try {
      //     const response = await axios.post(apiUrl, requestDataList, {
      //       headers: {
      //         'Content-Type': 'application/json',
      //       },
      //     });
      //     apiResponse = response.data;
      //   } catch (error) {
      //     console.error('API请求失败:', error);
      //     return {
      //       success: false,
      //       message: `API请求失败: ${error.message || '未知错误'}`,
      //       requestData: null,
      //       apiResponse: null,
      //     };
      //   }
      // }

      // 3. 模拟发送关联请求
      apiResponse = await this.mockRelationRequest(requestDataList, apiUrl);

      return {
        success: true,
        message: sendRequest
          ? '测试数据已生成并发送请求成功'
          : '测试数据已生成',
        requestData: requestDataList,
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
  ): Promise<CodeRelationRequestDTO[]> {
    // 1. 生成箱码和获取未使用的产品码
    const boxCodes = await this.generateBoxCodes(boxCount, storageNo);
    const productCodes = await this.itemCodeCodeService.getUnusedCodes(
      count,
      productNo
    ); // type=0 表示产品码

    if (productCodes.length < count) {
      throw new CoolCommException(
        `未找到足够的未使用产品码，仅找到 ${productCodes.length} 个`
      );
    }

    // 2. 计算每箱产品数量
    const codesPerBox = Math.ceil(productCodes.length / boxCodes.length);

    // 3. 为每个箱构建单独的数据包
    const requestDataList: CodeRelationRequestDTO[] = [];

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

      // 构建当前箱的关联数据
      const coderelation: CodeRelationItemDTO[] = [];

      // 为当前箱码分配产品码
      for (let j = start; j < end; j++) {
        coderelation.push({
          bigserialnumber: boxCode,
          mediumserialnumber: '', // 中间层编码暂时为空
          smallserialnumber: productCodes[j],
        });
      }

      // 构建当前箱的请求数据包
      const boxRequestData: CodeRelationRequestDTO = {
        warehouseno: warehouseNo,
        storageno: storageNo,
        productno: productNo,
        coderelation: JSON.stringify(coderelation),
      };

      requestDataList.push(boxRequestData);
    }

    return requestDataList;
  }

  /**
   * 模拟发送关联请求
   */
  private async mockRelationRequest(
    requestDataList: CodeRelationRequestDTO[],
    apiUrl?: string
  ): Promise<void> {
    for (const requestData of requestDataList) {
      const coderelationData = JSON.parse(requestData.coderelation);

      try {
        // 添加延迟模拟真实网络请求间隔
        await new Promise(resolve => setTimeout(resolve, 500));

        console.log(
          `开始处理箱码 ${coderelationData[0].bigserialnumber} 的数据，包含 ${coderelationData.length} 个产品码`
        );

        if (apiUrl) {
          // 发送实际请求
          const response = await axios.post(apiUrl, requestData, {
            headers: {
              'Content-Type': 'application/json',
            },
          });

          console.log(
            `箱码 ${coderelationData.bigserialnumber} 请求成功:`,
            response.data
          );
        }

        // TODO: 更新数据库中的码状态等操作...
        // 1. 更新箱码状态
        // 2. 更新产品码状态
        // 3. 记录关联关系
      } catch (error) {
        console.error(
          `处理箱码 ${coderelationData.bigserialnumber} 失败:`,
          error
        );
        throw error;
      }
    }
  }

  /**
   * 生成箱码
   * @param count 需要生成的数量
   * @param storageNo 批次号
   */
  private async generateBoxCodes(
    count: number,
    storageNo: string
  ): Promise<string[]> {
    const codes: string[] = [];
    const prefix = 'X';
    const date = moment().format('YYMMDD'); // 当前日期，如241210

    // 根据当前时间判断时间段标识
    const hour = moment().hour();
    let timeIdentifier = 'A'; // 默认早上
    if (hour >= 14 && hour < 22) {
      timeIdentifier = 'B'; // 下午
    } else if (hour >= 22 || hour < 6) {
      timeIdentifier = 'C'; // 晚上
    }

    // C 表示生产线标识
    const lineIdentifier = 'C';

    // 查询当天已存在的箱码
    const existingCodes = await this.itemCodePackLogEntity.find({
      where: {
        boxCode: Like(`${prefix}${date}%`),
      },
      select: ['boxCode'],
    });

    // 将已存在的箱码转换为 Set 以便快速查找
    const existingCodeSet = new Set(existingCodes.map(log => log.boxCode));

    let sequenceNum = 1;
    while (codes.length < count) {
      const paddedSequence = sequenceNum.toString().padStart(4, '0');
      const codeValue = `${prefix}${date}${timeIdentifier}${lineIdentifier}${paddedSequence}`;

      // 检查是否已存在
      if (!existingCodeSet.has(codeValue)) {
        codes.push(codeValue);
      }
      sequenceNum++;
    }

    return codes;
  }
}
