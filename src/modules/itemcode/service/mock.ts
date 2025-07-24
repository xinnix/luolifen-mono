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
import { ItemCodeKitLogEntity } from '../entity/kitlog';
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

  @InjectEntityModel(ItemCodeKitLogEntity)
  itemCodeKitLogEntity: Repository<ItemCodeKitLogEntity>;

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
      includeErrorData = false,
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
        count,
        includeErrorData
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
   * 生成模拟的套盒绑定数据
   * @param param 参数
   */
  async mockKitBindData(param: any) {
    const {
      mainProductNo,
      subProductNo,
      kitCount,
      childrenCount,
      line,
      sendRequest,
      apiUrl,
      includeErrorData = false,
    } = param;

    if (!mainProductNo || !subProductNo) {
      throw new CoolCommException('主码产品编号和下挂产品编号不能为空');
    }

    try {
      // 1. 生成测试数据
      const requestDataList = await this.buildMockKitBindRequestData(
        mainProductNo,
        subProductNo,
        kitCount,
        childrenCount,
        line,
        includeErrorData
      );

      // 2. 如果需要发送请求
      let apiResponse = null;
      if (sendRequest && apiUrl) {
        try {
          apiResponse = await this.mockKitBindRequest(requestDataList, apiUrl);
        } catch (error) {
          console.error('API请求失败:', error);
          return {
            success: false,
            message: `API请求失败: ${error.message || '未知错误'}`,
            requestData: null,
            apiResponse: null,
          };
        }
      }

      return {
        success: true,
        message: sendRequest
          ? '测试数据已生成并发送请求成功'
          : '测试数据已生成',
        requestData: requestDataList,
        apiResponse,
      };
    } catch (error) {
      console.error('生成套盒绑定测试数据错误:', error);
      return {
        success: false,
        message: `生成套盒绑定测试数据错误: ${error.message || '未知错误'}`,
        requestData: null,
        apiResponse: null,
      };
    }
  }

  /**
   * 构建模拟请求数据（包含错误数据）
   */
  private async buildMockRequestData(
    warehouseNo: string,
    storageNo: string,
    productNo: string,
    boxCount: number,
    count: number,
    includeErrorData: boolean
  ): Promise<CodeRelationRequestDTO[]> {
    // 1. 计算箱数分配
    let normalBoxCount = boxCount;
    let errorBoxCount = 0;

    if (includeErrorData) {
      // 错误箱占总箱数的 20%，最少 1 个，最多 3 个
      errorBoxCount = Math.min(Math.max(Math.floor(boxCount * 0.2), 1), 3);
      normalBoxCount = boxCount - errorBoxCount;
    }

    console.log(
      `箱数分配：正常箱 ${normalBoxCount} 个，错误箱 ${errorBoxCount} 个，总产品数 ${count}`
    );

    // 2. 生成正常箱数据
    const normalDataList: CodeRelationRequestDTO[] = [];

    if (normalBoxCount > 0) {
      // 计算每个正常箱应该包含的产品数量
      const productsPerNormalBox = Math.floor(count / boxCount);
      const remainingProducts = count % boxCount;

      // 生成箱码
      const boxCodes = await this.generateBoxCodes(normalBoxCount, storageNo);

      // 获取未使用的产品码
      const totalNormalProducts =
        productsPerNormalBox * normalBoxCount +
        Math.min(remainingProducts, normalBoxCount);
      const productCodes = await this.itemCodeCodeService.getUnusedCodes(
        totalNormalProducts,
        productNo
      );

      if (productCodes.length < totalNormalProducts) {
        throw new CoolCommException(
          `未找到足够的未使用产品码，仅找到 ${productCodes.length} 个，需要 ${totalNormalProducts} 个`
        );
      }

      let productIndex = 0;

      // 为每个正常箱构建数据
      for (let i = 0; i < normalBoxCount; i++) {
        const boxCode = boxCodes[i];

        // 计算当前箱应该包含的产品数量
        let currentBoxProductCount = productsPerNormalBox;
        if (i < remainingProducts) {
          currentBoxProductCount += 1; // 前几个箱多分配一个产品
        }

        // 构建当前箱的关联数据
        const coderelation: CodeRelationItemDTO[] = [];

        // 为当前箱分配产品码
        for (
          let j = 0;
          j < currentBoxProductCount && productIndex < productCodes.length;
          j++
        ) {
          coderelation.push({
            bigserialnumber: boxCode,
            mediumserialnumber: '', // 中间层编码暂时为空
            smallserialnumber: productCodes[productIndex],
          });
          productIndex++;
        }

        // 构建当前箱的请求数据包
        const boxRequestData: CodeRelationRequestDTO = {
          warehouseno: warehouseNo,
          storageno: storageNo,
          productno: productNo,
          coderelation: JSON.stringify(coderelation),
        };

        normalDataList.push(boxRequestData);
      }
    }

    // 3. 生成错误箱数据
    let errorDataList: CodeRelationRequestDTO[] = [];

    if (includeErrorData && errorBoxCount > 0) {
      // 获取错误数据源
      const existingBoxCodes = await this.getExistingBoxCodes();
      const usedProductCodes = await this.getUsedProductCodes();
      const nonExistentProductNos = await this.getNonExistentProductNos();

      // 生成错误箱数据
      errorDataList = await this.generateErrorTestData(
        warehouseNo,
        storageNo,
        productNo,
        existingBoxCodes,
        usedProductCodes,
        nonExistentProductNos,
        errorBoxCount
      );
    }

    // 4. 合并数据并确保总箱数不超过 boxCount
    const allData = [...normalDataList, ...errorDataList];

    // 如果总箱数超过 boxCount，进行截取
    if (allData.length > boxCount) {
      console.log(`总箱数 ${allData.length} 超过限制 ${boxCount}，进行截取`);
      return allData.slice(0, boxCount);
    }

    console.log(
      `最终生成数据：正常箱 ${normalDataList.length} 个，错误箱 ${errorDataList.length} 个，总计 ${allData.length} 个箱（米多码已通过 getUnusedCodes 自动混入）`
    );

    return allData;
  }

  /**
   * 构建模拟套盒绑定请求数据
   */
  private async buildMockKitBindRequestData(
    mainProductNo: string,
    subProductNo: string,
    kitCount: number,
    childrenCount: number,
    line: string,
    includeErrorData: boolean
  ): Promise<any[]> {
    // 1. 计算正常套数和错误套数
    let normalKitCount = kitCount;
    let errorKitCount = 0;

    if (includeErrorData) {
      // 错误套占总套数的 20%，最少 1 个，最多 3 个
      errorKitCount = Math.min(Math.max(Math.floor(kitCount * 0.2), 1), 3);
      normalKitCount = kitCount - errorKitCount;
    }

    console.log(
      `套数分配：正常套 ${normalKitCount} 个，错误套 ${errorKitCount} 个`
    );

    // 2. 生成正常套盒数据
    const normalDataList: any[] = [];

    if (normalKitCount > 0) {
      // 获取主码产品信息
      const mainProduct = await this.productProductEntity.findOne({
        where: { productno: mainProductNo },
      });

      if (!mainProduct) {
        throw new Error(`未找到主码产品: ${mainProductNo}`);
      }

      // 获取下挂产品信息
      const subProduct = await this.productProductEntity.findOne({
        where: { productno: subProductNo },
      });

      if (!subProduct) {
        throw new Error(`未找到下挂产品: ${subProductNo}`);
      }

      // 生成套盒码
      const kitCodes = await this.itemCodeCodeService.getUnusedCodes(
        normalKitCount,
        mainProductNo
      );
      if (kitCodes.length < kitCount) {
        throw new Error(
          `未找到足够的未使用套盒码，仅找到 ${kitCodes.length} 个，需要 ${kitCount} 个`
        );
      }
      // 获取未使用的下挂产品码
      const totalSubProducts = normalKitCount * childrenCount;
      const subProductCodes = await this.itemCodeCodeService.getUnusedCodes(
        totalSubProducts,
        subProductNo,
        kitCodes
      );

      if (subProductCodes.length < totalSubProducts) {
        throw new CoolCommException(
          `未找到足够的未使用下挂产品码，仅找到 ${subProductCodes.length} 个，需要 ${totalSubProducts} 个`
        );
      }

      let subProductIndex = 0;

      // 为每个正常套盒构建数据
      for (let i = 0; i < normalKitCount; i++) {
        const kitCode = kitCodes[i];

        // 构建当前套盒的下挂产品列表
        const children: any[] = [];

        // 为当前套盒分配下挂产品码
        for (
          let j = 0;
          j < childrenCount && subProductIndex < subProductCodes.length;
          j++
        ) {
          children.push({
            serialNo: subProductCodes[subProductIndex],
            goodsName: subProduct.name,
          });
          subProductIndex++;
        }

        // 构建当前套盒的请求数据
        const kitRequestData = {
          name: mainProduct.name,
          brand: mainProduct.brandName,
          productno: mainProductNo,
          serialNo: kitCode,
          line: line,
          goodsId: mainProduct.id,
          createTime: new Date().toISOString(),
          createBy: '测试工具',
          children: children,
        };

        normalDataList.push(kitRequestData);
      }
    }

    // 3. 生成错误套盒数据
    let errorDataList: any[] = [];

    if (includeErrorData && errorKitCount > 0) {
      // 获取错误数据源
      const existingKitCodes = await this.getExistingKitCodes();
      const usedProductCodes = await this.getUsedProductCodes();
      const nonExistentProductNos = await this.getNonExistentProductNos();

      // 生成错误套盒数据
      errorDataList = await this.generateErrorKitBindData(
        mainProductNo,
        subProductNo,
        childrenCount,
        line,
        existingKitCodes,
        usedProductCodes,
        nonExistentProductNos,
        errorKitCount
      );
    }

    // 4. 合并数据并确保总套数不超过 kitCount
    const allData = [...normalDataList, ...errorDataList];

    // 如果总套数超过 kitCount，进行截取
    if (allData.length > kitCount) {
      console.log(`总套数 ${allData.length} 超过限制 ${kitCount}，进行截取`);
      return allData.slice(0, kitCount);
    }

    console.log(
      `最终生成数据：正常套 ${normalDataList.length} 个，错误套 ${errorDataList.length} 个，总计 ${allData.length} 个套盒（米多码已通过 getUnusedCodes 自动混入）`
    );

    return allData;
  }

  /**
   * 模拟发送关联请求
   */
  private async mockRelationRequest(
    requestDataList: CodeRelationRequestDTO[],
    apiUrl?: string
  ): Promise<any[]> {
    const result: any[] = [];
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
            `箱码 ${coderelationData[0].bigserialnumber} 请求成功:`,
            response.data
          );
          result.push(response.data);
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
    return result;
  }

  /**
   * 模拟套盒绑定请求，逐个发送
   * @param requestDataList 请求数据列表
   * @param apiUrl API地址
   */
  private async mockKitBindRequest(
    requestDataList: any[],
    apiUrl?: string
  ): Promise<any[]> {
    const result: any[] = [];
    for (const requestData of requestDataList) {
      try {
        // 添加延迟模拟真实网络请求间隔
        await new Promise(resolve => setTimeout(resolve, 500));

        console.log(
          `开始处理套盒码 ${requestData.serialNo} 的数据，包含 ${
            requestData.children?.length || 0
          } 个下挂产品码`
        );

        if (apiUrl) {
          // 发送实际请求
          const response = await axios.post(apiUrl, requestData, {
            headers: {
              'Content-Type': 'application/json',
            },
          });

          console.log(
            `套盒码 ${requestData.serialNo} 请求成功:`,
            response.data
          );
          result.push(response.data);
        }

        // TODO: 更新数据库中的码状态等操作...
        // 1. 更新套盒码状态
        // 2. 更新下挂产品码状态
        // 3. 记录绑定关系
      } catch (error) {
        console.error(`处理套盒码 ${requestData.serialNo} 失败:`, error);
        throw error;
      }
    }
    return result;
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

  /**
   * 获取已存在的箱码
   */
  private async getExistingBoxCodes(): Promise<string[]> {
    const existingPackLogs = await this.itemCodePackLogEntity.find({
      select: ['boxCode'],
      where: { boxCode: Like('%') },
    });
    return existingPackLogs.map(log => log.boxCode).filter(Boolean);
  }

  /**
   * 获取已存在的套盒码
   */
  private async getExistingKitCodes(): Promise<string[]> {
    const existingKitLogs = await this.itemCodeKitLogEntity.find({
      select: ['mainCode'],
      where: { mainCode: Like('%') },
    });
    return existingKitLogs.map(log => log.mainCode).filter(Boolean);
  }

  /**
   * 获取已使用的产品码
   */
  private async getUsedProductCodes(): Promise<string[]> {
    const usedCodes = await this.itemCodeCodeEntity.find({
      select: ['codeValue'],
      where: {
        type: 'product',
        status: 1, // 已使用的状态
      },
    });
    return usedCodes.map(code => code.codeValue);
  }

  /**
   * 获取不存在的产品编号
   */
  private async getNonExistentProductNos(): Promise<string[]> {
    // 生成一些不存在的产品编号
    return [
      'NON_EXISTENT_001',
      'NON_EXISTENT_002',
      'NON_EXISTENT_003',
      'INVALID_PRODUCT_001',
      'INVALID_PRODUCT_002',
    ];
  }

  /**
   * 生成错误测试数据
   */
  private async generateErrorTestData(
    warehouseNo: string,
    storageNo: string,
    productNo: string,
    existingBoxCodes: string[],
    usedProductCodes: string[],
    nonExistentProductNos: string[],
    errorBoxCount: number
  ): Promise<CodeRelationRequestDTO[]> {
    const errorDataList: CodeRelationRequestDTO[] = [];

    console.log(`开始生成 ${errorBoxCount} 个错误箱...`);

    // 定义错误类型及其生成函数
    const errorTypes = [
      // 1. 错误类型1：箱码已存在
      async () => {
        if (existingBoxCodes.length > 0) {
          const existingBoxCode = existingBoxCodes[0];
          const errorProductCodes =
            await this.itemCodeCodeService.getUnusedCodes(
              5, // 每个错误箱包含5个产品
              productNo
            );

          if (errorProductCodes.length >= 5) {
            const coderelation: CodeRelationItemDTO[] = errorProductCodes
              .slice(0, 5)
              .map(code => ({
                bigserialnumber: existingBoxCode, // 使用已存在的箱码
                mediumserialnumber: '',
                smallserialnumber: code,
              }));

            return {
              warehouseno: warehouseNo,
              storageno: storageNo,
              productno: productNo,
              coderelation: JSON.stringify(coderelation),
            };
          }
        }
        return null;
      },

      // 2. 错误类型2：产品码在数据库里找不到
      async () => {
        const nonExistentProductCodes = [
          'NON_EXISTENT_CODE_001',
          'NON_EXISTENT_CODE_002',
          'NON_EXISTENT_CODE_003',
          'NON_EXISTENT_CODE_004',
          'NON_EXISTENT_CODE_005',
        ];

        const errorBoxCodes = await this.generateBoxCodes(1, storageNo);
        if (errorBoxCodes.length > 0) {
          const coderelation: CodeRelationItemDTO[] =
            nonExistentProductCodes.map(code => ({
              bigserialnumber: errorBoxCodes[0],
              mediumserialnumber: '',
              smallserialnumber: code, // 使用不存在的产品码
            }));

          return {
            warehouseno: warehouseNo,
            storageno: storageNo,
            productno: productNo,
            coderelation: JSON.stringify(coderelation),
          };
        }
        return null;
      },

      // 3. 错误类型3：产品编号在产品库里找不到
      async () => {
        if (nonExistentProductNos.length > 0) {
          const errorBoxCodes = await this.generateBoxCodes(1, storageNo);
          const errorProductCodes =
            await this.itemCodeCodeService.getUnusedCodes(4, productNo);

          if (errorBoxCodes.length > 0 && errorProductCodes.length >= 4) {
            const coderelation: CodeRelationItemDTO[] = errorProductCodes
              .slice(0, 4)
              .map(code => ({
                bigserialnumber: errorBoxCodes[0],
                mediumserialnumber: '',
                smallserialnumber: code,
              }));

            return {
              warehouseno: warehouseNo,
              storageno: storageNo,
              productno: nonExistentProductNos[0], // 使用不存在的产品编号
              coderelation: JSON.stringify(coderelation),
            };
          }
        }
        return null;
      },

      // 4. 错误类型4：已使用的产品码
      async () => {
        if (usedProductCodes.length > 0) {
          const errorBoxCodes = await this.generateBoxCodes(1, storageNo);

          if (errorBoxCodes.length > 0) {
            const coderelation: CodeRelationItemDTO[] = usedProductCodes
              .slice(0, 5)
              .map(code => ({
                bigserialnumber: errorBoxCodes[0],
                mediumserialnumber: '',
                smallserialnumber: code, // 使用已使用的产品码
              }));

            return {
              warehouseno: warehouseNo,
              storageno: storageNo,
              productno: productNo,
              coderelation: JSON.stringify(coderelation),
            };
          }
        }
        return null;
      },

      // 5. 错误类型5：混合错误（同时包含已使用和未使用的产品码）
      async () => {
        if (usedProductCodes.length > 0) {
          const errorBoxCodes = await this.generateBoxCodes(1, storageNo);
          const validProductCodes =
            await this.itemCodeCodeService.getUnusedCodes(3, productNo);

          if (errorBoxCodes.length > 0 && validProductCodes.length >= 3) {
            const mixedCodes = [
              validProductCodes[0], // 有效的产品码
              usedProductCodes[0], // 已使用的产品码
              validProductCodes[1], // 有效的产品码
              usedProductCodes[1] || 'MIXED_ERROR_CODE_001', // 已使用的产品码或错误码
              validProductCodes[2], // 有效的产品码
            ];

            const coderelation: CodeRelationItemDTO[] = mixedCodes.map(
              code => ({
                bigserialnumber: errorBoxCodes[0],
                mediumserialnumber: '',
                smallserialnumber: code,
              })
            );

            return {
              warehouseno: warehouseNo,
              storageno: storageNo,
              productno: productNo,
              coderelation: JSON.stringify(coderelation),
            };
          }
        }
        return null;
      },
    ];

    // 循环生成错误箱，直到达到指定数量
    let generatedCount = 0;
    let typeIndex = 0;

    while (
      generatedCount < errorBoxCount &&
      typeIndex < errorTypes.length * 2
    ) {
      const errorTypeIndex = typeIndex % errorTypes.length;
      const errorType = errorTypes[errorTypeIndex];

      try {
        const errorData = await errorType();
        if (errorData) {
          errorDataList.push(errorData);
          generatedCount++;

          const errorTypeNames = [
            '箱码已存在',
            '产品码不存在',
            '产品编号不存在',
            '已使用的产品码',
            '混合错误',
          ];

          console.log(
            `生成错误箱${errorTypeIndex + 1}：${
              errorTypeNames[errorTypeIndex]
            } - 第${generatedCount}个箱`
          );
        }
      } catch (error) {
        console.log(`生成错误箱${errorTypeIndex + 1}失败，跳过`);
      }

      typeIndex++;
    }

    console.log(`错误箱生成完成，共生成 ${errorDataList.length} 个错误箱`);

    return errorDataList;
  }

  /**
   * 生成错误套盒绑定数据
   */
  private async generateErrorKitBindData(
    mainProductNo: string,
    subProductNo: string,
    childrenCount: number,
    line: string,
    existingKitCodes: string[],
    usedProductCodes: string[],
    nonExistentProductNos: string[],
    errorKitCount: number
  ): Promise<any[]> {
    const errorDataList: any[] = [];

    console.log(`开始生成 ${errorKitCount} 个错误套盒...`);

    // 获取主码产品信息
    const mainProduct = await this.productProductEntity.findOne({
      where: { productno: mainProductNo },
    });

    // 获取下挂产品信息
    const subProduct = await this.productProductEntity.findOne({
      where: { productno: subProductNo },
    });

    // 定义错误类型及其生成函数
    const errorTypes = [
      // 1. 错误类型1：套盒码已存在
      async () => {
        if (existingKitCodes.length > 0) {
          const existingKitCode = existingKitCodes[0];
          const errorSubProductCodes =
            await this.itemCodeCodeService.getUnusedCodes(
              childrenCount,
              subProductNo
            );

          if (errorSubProductCodes.length >= childrenCount) {
            const children = errorSubProductCodes
              .slice(0, childrenCount)
              .map(code => ({
                serialNo: code,
                goodsName: subProduct?.name || '未知产品',
              }));

            return {
              name: mainProduct?.name || '未知产品',
              brand: mainProduct?.brandName || '未知品牌',
              productno: mainProductNo,
              serialNo: existingKitCode, // 使用已存在的套盒码
              line: line,
              goodsId: mainProduct?.id || 0,
              createTime: new Date().toISOString(),
              createBy: '测试工具',
              children: children,
            };
          }
        }
        return null;
      },

      // 2. 错误类型2：下挂产品码不存在
      async () => {
        const nonExistentSubProductCodes = [
          'NON_EXISTENT_SUB_001',
          'NON_EXISTENT_SUB_002',
          'NON_EXISTENT_SUB_003',
        ];

        const errorKitCodes = await this.itemCodeCodeService.getUnusedCodes(
          1,
          mainProductNo
        );
        if (errorKitCodes.length > 0) {
          const children = nonExistentSubProductCodes.map(code => ({
            serialNo: code, // 使用不存在的下挂产品码
            goodsName: subProduct?.name || '未知产品',
          }));

          return {
            name: mainProduct?.name || '未知产品',
            brand: mainProduct?.brandName || '未知品牌',
            productno: mainProductNo,
            serialNo: errorKitCodes[0],
            line: line,
            goodsId: mainProduct?.id || 0,
            createTime: new Date().toISOString(),
            createBy: '测试工具',
            children: children,
          };
        }
        return null;
      },

      // 3. 错误类型3：主码产品编号不存在
      async () => {
        if (nonExistentProductNos.length > 0) {
          const errorKitCodes = await this.itemCodeCodeService.getUnusedCodes(
            1,
            mainProductNo
          );
          const errorSubProductCodes =
            await this.itemCodeCodeService.getUnusedCodes(
              childrenCount,
              subProductNo
            );

          if (
            errorKitCodes.length > 0 &&
            errorSubProductCodes.length >= childrenCount
          ) {
            const children = errorSubProductCodes
              .slice(0, childrenCount)
              .map(code => ({
                serialNo: code,
                goodsName: subProduct?.name || '未知产品',
              }));

            return {
              name: '未知产品',
              brand: '未知品牌',
              productno: nonExistentProductNos[0], // 使用不存在的主码产品编号
              serialNo: errorKitCodes[0],
              line: line,
              goodsId: 0,
              createTime: new Date().toISOString(),
              createBy: '测试工具',
              children: children,
            };
          }
        }
        return null;
      },

      // 4. 错误类型4：已使用的下挂产品码
      async () => {
        if (usedProductCodes.length > 0) {
          const errorKitCodes = await this.itemCodeCodeService.getUnusedCodes(
            1,
            mainProductNo
          );

          if (errorKitCodes.length > 0) {
            const children = usedProductCodes
              .slice(0, childrenCount)
              .map(code => ({
                serialNo: code, // 使用已使用的下挂产品码
                goodsName: subProduct?.name || '未知产品',
              }));

            return {
              name: mainProduct?.name || '未知产品',
              brand: mainProduct?.brandName || '未知品牌',
              productno: mainProductNo,
              serialNo: errorKitCodes[0],
              line: line,
              goodsId: mainProduct?.id || 0,
              createTime: new Date().toISOString(),
              createBy: '测试工具',
              children: children,
            };
          }
        }
        return null;
      },

      // 5. 错误类型5：混合错误（同时包含已使用和未使用的下挂产品码）
      async () => {
        if (usedProductCodes.length > 0) {
          const errorKitCodes = await this.itemCodeCodeService.getUnusedCodes(
            1,
            mainProductNo
          );
          const validSubProductCodes =
            await this.itemCodeCodeService.getUnusedCodes(
              Math.ceil(childrenCount / 2),
              subProductNo
            );

          if (
            errorKitCodes.length > 0 &&
            validSubProductCodes.length >= Math.ceil(childrenCount / 2)
          ) {
            const mixedCodes = [];

            // 混合有效和无效的码
            for (let i = 0; i < childrenCount; i++) {
              if (i % 2 === 0 && validSubProductCodes[i / 2]) {
                mixedCodes.push(validSubProductCodes[i / 2]); // 有效的下挂产品码
              } else if (usedProductCodes[i % usedProductCodes.length]) {
                mixedCodes.push(usedProductCodes[i % usedProductCodes.length]); // 已使用的下挂产品码
              } else {
                mixedCodes.push(`MIXED_ERROR_CODE_${i + 1}`); // 错误码
              }
            }

            const children = mixedCodes.map(code => ({
              serialNo: code,
              goodsName: subProduct?.name || '未知产品',
            }));

            return {
              name: mainProduct?.name || '未知产品',
              brand: mainProduct?.brandName || '未知品牌',
              productno: mainProductNo,
              serialNo: errorKitCodes[0],
              line: line,
              goodsId: mainProduct?.id || 0,
              createTime: new Date().toISOString(),
              createBy: '测试工具',
              children: children,
            };
          }
        }
        return null;
      },
    ];

    // 循环生成错误套盒，直到达到指定数量
    let generatedCount = 0;
    let typeIndex = 0;

    while (
      generatedCount < errorKitCount &&
      typeIndex < errorTypes.length * 2
    ) {
      const errorTypeIndex = typeIndex % errorTypes.length;
      const errorType = errorTypes[errorTypeIndex];

      try {
        const errorData = await errorType();
        if (errorData) {
          errorDataList.push(errorData);
          generatedCount++;

          const errorTypeNames = [
            '套盒码已存在',
            '下挂产品码不存在',
            '主码产品编号不存在',
            '已使用的下挂产品码',
            '混合错误',
          ];

          console.log(
            `生成错误套盒${errorTypeIndex + 1}：${
              errorTypeNames[errorTypeIndex]
            } - 第${generatedCount}个套盒`
          );
        }
      } catch (error) {
        console.log(`生成错误套盒${errorTypeIndex + 1}失败，跳过`);
      }

      typeIndex++;
    }

    console.log(`错误套盒生成完成，共生成 ${errorDataList.length} 个错误套盒`);

    return errorDataList;
  }
}
