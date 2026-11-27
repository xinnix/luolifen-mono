import { Inject, Get, Query } from '@midwayjs/core';
import { CoolController, BaseController } from '@cool-midway/core';
import { ItemCodeBatchEntity } from '../../entity/batch';
import { ItemCodeBatchService } from '../../service/batch';
import { BaseSysUserEntity } from '../../../base/entity/sys/user';
import { BrandBrandEntity } from '../../../brand/entity/brand';
import { Context } from '@midwayjs/koa';

/**
 * 码批次
 */
@CoolController({
  api: ['add', 'delete', 'update', 'info', 'list', 'page'],
  entity: ItemCodeBatchEntity,
  service: ItemCodeBatchService,
  pageQueryOp: {
    fieldEq: [
      {
        column: 'a.brandId',
        requestParam: 'brandId',
      },
      {
        column: 'a.status',
        requestParam: 'status',
      },
    ],
    keyWordLikeFields: [],
    where: async ctx => {
      if (!ctx.request.body.generateTime) {
        return;
      }
      const [startTime, endTime] = ctx.request.body.generateTime;
      const where = [];
      if (startTime && endTime) {
        where.push([
          'a.generateTime >= :startTime AND a.generateTime <= :endTime',
          { startTime, endTime },
        ]);
      }
      return where;
    },
    join: [
      {
        entity: BaseSysUserEntity,
        alias: 'b',
        condition: 'a.operatorId = b.id',
        type: 'leftJoin',
      },
      {
        entity: BrandBrandEntity,
        alias: 'c',
        condition: 'a.brandId = c.id',
        type: 'leftJoin',
      },
    ],
    select: ['a.*', 'b.name as operatorName', 'c.name as brandName'],
  },
})
export class AdminItemCodeBatchController extends BaseController {
  @Inject()
  itemCodeBatchService: ItemCodeBatchService;

  @Inject()
  ctx: Context;

  /**
   * 下载码包Excel文件
   */
  @Get('/download')
  async download(@Query('id') id: number) {
    if (!id) {
      return this.fail('批次ID不能为空');
    }
    const userId = this.ctx.admin.userId;

    try {
      const excelPath = await this.itemCodeBatchService.download(id, userId);
      return this.ok(excelPath);
    } catch (error) {
      return this.fail(error.message || '下载失败');
    }
  }
}
