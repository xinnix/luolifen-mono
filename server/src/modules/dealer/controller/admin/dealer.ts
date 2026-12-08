import { Body, Get, Inject, Post, Query } from '@midwayjs/core';
import { CoolController, BaseController } from '@cool-midway/core';
import { DealerDealerEntity } from '../../entity/dealer';
import { DealerDealerService } from '../../service/dealer';
import { SelectQueryBuilder } from 'typeorm';

/**
 * 经销商
 */
@CoolController({
  api: ['add', 'update', 'info', 'delete', 'list', 'page'],
  entity: DealerDealerEntity,
  service: DealerDealerService,
  serviceApis: [
    {
      method: 'exportSubTree',
      summary: '按勾选节点一次性导出整棵子树',
    },
    { method: 'fillMissingCoordinates', summary: '补全缺失坐标的经销商' },
    { method: 'fillMissingAddresses', summary: '补全缺失地址的经销商' },
    {
      method: 'usernameNormalizePreview',
      summary: '预览规范化管理账号用户名',
    },
    {
      method: 'usernameNormalizeExecute',
      summary: '执行规范化管理账号用户名',
    },
    {
      method: 'usernameStoreLowerPreview',
      summary: '预览门店账号前缀小写化',
    },
    {
      method: 'usernameStoreLowerExecute',
      summary: '执行门店账号前缀小写化',
    },
  ],
  listQueryOp: {
    keyWordLikeFields: ['name', 'dealerCode', 'phone'],
    fieldEq: ['status', 'level', 'parentId', 'id', 'isStore'],
    addOrderBy: {
      id: 'asc',
    },
    extend: async (find: SelectQueryBuilder<DealerDealerEntity>, ctx?: any) => {
      find.andWhere('a.isDeleted = 0');

      // 品牌筛选：brandIds 是逗号分隔字符串，用 FIND_IN_SET 精确匹配
      // （fieldLike 的 LIKE '%1%' 会误匹配 11、21，故弃用）
      const reqBrandId = Number(ctx?.request?.body?.brandId);
      if (Number.isFinite(reqBrandId) && reqBrandId > 0) {
        find.andWhere(`FIND_IN_SET(${reqBrandId}, a.brandIds)`);
      }
    },

    // join: [
    //   {
    //     entity: DealerDealerEntity,
    //     alias: 'b',
    //     condition: 'a.parentId = b.id',
    //     type: 'leftJoin',
    //   },
    // ],
    // select: ['a.*', 'b.name as parentName'],
  },
  pageQueryOp: {
    fieldEq: ['parentId', 'status', 'isStore'],
    fieldLike: ['name'],
    extend: async (find: SelectQueryBuilder<DealerDealerEntity>, ctx?: any) => {
      find.andWhere('a.isDeleted = 0');
      // 品牌筛选：brandIds 是逗号分隔字符串，用 FIND_IN_SET 精确匹配
      // 注意：cool-midway page 通过 getSql()+sqlParams 执行原生查询，
      // extend 内若使用参数化 andWhere，参数不会被 sqlParams 收集，
      // 会造成占位符与参数数量错位（LIMIT 报语法错），故用内联。
      // reqBrandId 已经过 Number 校验，无注入风险。
      const reqBrandId = Number(ctx?.request?.body?.brandId);
      if (Number.isFinite(reqBrandId) && reqBrandId > 0) {
        find.andWhere(`FIND_IN_SET(${reqBrandId}, a.brandIds)`);
      }
    },
  },
})
export class AdminDealerDealerController extends BaseController {
  @Inject()
  dealerDealerService: DealerDealerService;

  /**
   * 获取经销商的所有子孙经销商
   * @param dealerId 经销商ID
   * @returns 子孙经销商列表
   */
  @Get('/getChildrenDealers')
  async getChildrenDealers(@Query('dealerId') dealerId: number) {
    const dealers = await this.dealerDealerService.getChildrenDealers(dealerId);
    return this.ok(dealers);
  }
  @Post('/import')
  async import(@Body() data: any) {
    return this.ok(await this.dealerDealerService.import(data));
  }
  @Post('/stats')
  async stats(
    @Body() params: { brandId?: number; status?: number; keyWord?: string }
  ) {
    return this.ok(await this.dealerDealerService.stats(params));
  }
  @Post('/search')
  async search(
    @Body() params: { keyWord?: string; brandId?: number; parentId: number }
  ) {
    return this.ok(await this.dealerDealerService.search(params));
  }
}
