import { Inject, Post, Body } from '@midwayjs/core';
import { CoolController, BaseController } from '@cool-midway/core';
import { ItemCodeCodeEntity } from '../../entity/code';
import { ItemCodeCodeService } from '../../service/code';
import { ProductProductEntity } from '../../../product/entity/product';
import { BatchCheckRequestDTO, BatchCheckResponseDTO } from '../../dto/code';
import { ItemCodeKitOpenService } from '../../service/open/kit';
/**
 * 模拟产线测试数据DTO
 */
export class MockProductionDataDTO {
  /**
   * 仓库编号
   */
  warehouseNo: string;

  /**
   * 批次编号
   */
  storageNo: string;

  /**
   * 产品编号
   */
  productNo: string;

  /**
   * 箱码数量
   */
  boxCount: number;

  /**
   * 产品码数量
   */
  count: number;

  /**
   * 是否发送请求
   */
  sendRequest: boolean;

  /**
   * API地址
   */
  apiUrl?: string;

  /**
   * 是否混入错误数据
   */
  includeErrorData?: boolean;
}

/**
 * 码信息
 */
@CoolController({
  api: ['add', 'delete', 'update', 'info', 'list', 'page'],
  entity: ItemCodeCodeEntity,
  service: ItemCodeCodeService,
  pageQueryOp: {
    fieldEq: ['productId', 'batchId', 'codeValue'],
  },
})
export class AdminItemCodeCodeController extends BaseController {
  @Inject()
  itemCodeCodeService: ItemCodeCodeService;

  /**
   * 获取码信息
   * @param code
   */
  @Post('/getInfoByCode')
  async getInfoByCode(@Body('code') code: string) {
    return this.ok(await this.itemCodeCodeService.getInfoByCode(code));
  }

  @Post('/batchCheck')
  async batchCheckCodes(
    @Body() params: BatchCheckRequestDTO
  ): Promise<BatchCheckResponseDTO> {
    return await this.itemCodeCodeService.batchCheckCodes(params);
  }
}
