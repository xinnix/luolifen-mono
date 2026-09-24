import { Inject } from '@midwayjs/core';
import {
  CoolController,
  BaseController,
  CoolUrlTag,
  TagTypes,
} from '@cool-midway/core';
import { BrandBrandEntity } from '../../entity/brand';
import { BrandBrandService } from '../../service/brand';
import { SelectQueryBuilder } from 'typeorm';
import { Get, Query } from '@midwayjs/core';

/**
 * 品牌
 */
@CoolUrlTag({
  key: TagTypes.IGNORE_TOKEN,
  value: ['findByCodePrefix', 'findByAppId', 'logoList'],
})
@CoolController({
  api: ['add', 'delete', 'update', 'info', 'list', 'page'],
  entity: BrandBrandEntity,
  service: BrandBrandService,
  pageQueryOp: {
    keyWordLikeFields: ['a.name'],
    fieldEq: ['a.status'],
    extend: async (find: SelectQueryBuilder<BrandBrandEntity>) => {
      find.andWhere('isDeleted = 0');
    },
    select: ['a.*'],
  },
  listQueryOp: {
    extend: async (find: SelectQueryBuilder<BrandBrandEntity>) => {
      find.andWhere('isDeleted = 0');
    },
    select: ['a.*'],
  },
})
export class AppBrandBrandController extends BaseController {
  @Inject()
  brandBrandService: BrandBrandService;

  @Get('/findByCodePrefix')
  async findByCodePrefix(@Query('codePrefix') codePrefix: string) {
    return this.ok(
      await this.brandBrandService.findByCodePrefix(codePrefix)
    );
  }

  @Get('/findByAppId')
  async findByAppId(@Query('appId') appId: string) {
    return this.ok(
      await this.brandBrandService.findByAppId(appId)
    );
  }

  @Get('/logoList')
  async logoList() {
    return this.ok(await this.brandBrandService.listLogos());
  }
}
