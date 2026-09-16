import { Inject, Post, Body } from '@midwayjs/core';
import { CoolController, BaseController } from '@cool-midway/core';
import { ItemCodeCodeEntity } from '../../entity/code';
import { ItemCodeProductBatchEntity } from '../../entity/productbatch';
import { ItemCodeCodeService } from '../../service/code';
import { BatchCheckRequestDTO, BatchCheckResponseDTO } from '../../dto/code';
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

  /**
   * 是否混入米多码
   */
  includeMiduoCode?: boolean;
}

/**
 * 码信息
 */
@CoolController({
  api: ['add', 'delete', 'update', 'info', 'list', 'page'],
  entity: ItemCodeCodeEntity,
  service: ItemCodeCodeService,
  pageQueryOp: {
    fieldEq: [
      'a.productId',
      'a.batchId',
      'a.productBatchId',
      'a.type',
      'a.currentDealerId',
      'a.transferStatus',
      'a.status',
      'a.isSold',
      'a.brandId',
      'a.exceptionPending',
      'a.exceptionType',
      'a.isDestroyed',
    ],
    fieldLike: ['a.codeValue'],
    // 关联产品批次：带出批次号与报告数量（产品批次也有 productId/brandId，故上面 fieldEq 全部加 a. 前缀避免歧义）
    join: [
      {
        entity: ItemCodeProductBatchEntity,
        alias: 'pb',
        condition: 'a.productBatchId = pb.id',
        type: 'leftJoin',
      },
    ],
    select: [
      'a.*',
      'pb.batchNo as batchNo',
      'JSON_LENGTH(pb.reports) as reportCount',
    ],
    extend: async (find, ctx) => {
      // 销毁状态过滤：默认不展示已销毁码（与库存散件等其它调用保持一致）
      // 前端显式传 isDestroyed=0/1 按参数过滤;传 includeDestroyed=true 时展示全部(含已销毁)
      const body = ctx?.request?.body || {};
      const explicit = body.isDestroyed === 0 || body.isDestroyed === 1;
      if (!explicit && !body.includeDestroyed) {
        find.andWhere('a.isDestroyed = false');
      }
    },
  },
})
export class AdminItemCodeCodeController extends BaseController {
  @Inject()
  itemCodeCodeService: ItemCodeCodeService;

  @Inject()
  ctx;

  /**
   * 获取码信息
   * @param code
   */
  @Post('/getInfoByCode')
  async getInfoByCode(
    @Body('code') code: string,
    @Body('source') source: string
  ) {
    const operatorId = this.ctx.admin.userId;
    return this.ok(
      await this.itemCodeCodeService.getInfoByCode(code, source, operatorId)
    );
  }

  @Post('/batchCheck')
  async batchCheckCodes(
    @Body() params: BatchCheckRequestDTO
  ): Promise<BatchCheckResponseDTO> {
    return await this.itemCodeCodeService.batchCheckCodes(params);
  }

  /**
   * 快速绑定产品码
   */
  @Post('/bindWithStock')
  async bindProductWithStock(@Body() params: any) {
    return this.ok(
      await this.itemCodeCodeService.bindProductWithStock({
        ...params,
        targetDealerId: params.dealerId, // 重命名为目标经销商ID
        operatorId: this.ctx.admin?.userId,
        operatorName: this.ctx.admin?.name,
      })
    );
  }

  /**
   * 撤销绑定产品码
   */
  @Post('/unbindWithStock')
  async unbindProductWithStock(@Body() params: any) {
    return this.ok(
      await this.itemCodeCodeService.unbindProductWithStock({
        code: params.code,
        operatorId: this.ctx.admin?.userId,
        operatorName: this.ctx.admin?.name,
        reason: params.reason,
      })
    );
  }

  /**
   * 搜索产品
   */
  @Post('/searchProducts')
  async searchProducts(
    @Body() params: { keyword: string; limit?: number; brandIds?: number[] }
  ) {
    return this.ok(await this.itemCodeCodeService.searchProducts(params));
  }

  /**
   * 分页查询拆箱产品码
   * 拆箱定义：1) relatedBoxCode 为空；2) 关联的箱码 packStatus=2
   */
  @Post('/pageUnboxed')
  async pageUnboxed(@Body() params: any) {
    return this.ok(await this.itemCodeCodeService.pageUnboxed(params));
  }

  /**
   * 获取码的二维码 URL
   */
  @Post('/getQrUrl')
  async getQrUrl(@Body('code') code: string) {
    return this.ok(await this.itemCodeCodeService.getQrUrl(code));
  }
}
