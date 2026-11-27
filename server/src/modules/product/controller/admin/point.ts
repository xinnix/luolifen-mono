import { Inject } from '@midwayjs/core';
import { CoolController, BaseController } from '@cool-midway/core';
import { ProductPointEntity } from '../../entity/point';
import { ProductPointService } from '../../service/point';
import { ProductProductEntity } from '../../entity/product';
import { BrandBrandEntity } from '../../../brand/entity/brand';
import { BaseSysUserService } from '../../../base/service/sys/user';
import { SelectQueryBuilder } from 'typeorm';

/**
 * 产品信息
 */
@CoolController({
  api: ['add', 'delete', 'update', 'info', 'list', 'page'],
  entity: ProductPointEntity,
  service: ProductPointService,
  pageQueryOp: {
    // 不配置 keyWordLikeFields/fieldEq/fieldLike：三者生成参数化占位符，而
    // cool-midway page 通过 getSql()+sqlParams 执行（sqlParams 为实例共享、仅
    // nativeQuery 末尾清空），并发/降级单例时占位符与参数错位报 ER_PARSE_ERROR。
    // 关键字/筛选全部在 extend 内用内联值处理（转义防注入），参考 goods.ts / expert.ts。
    select: [
      'a.*',
      'b.name as productName',
      'c.name as brandName',
      'b.catNumber as productCatNumber',
      'b.price as productPrice',
    ],
    join: [
      {
        entity: ProductProductEntity,
        alias: 'b',
        condition: 'b.id = a.productId',
      },
      {
        entity: BrandBrandEntity,
        alias: 'c',
        condition: 'c.id = a.brandId',
      },
    ],
    extend: async (find: SelectQueryBuilder<ProductPointEntity>, ctx?: any) => {
      // 关键字搜索（原 keyWordLikeFields: ['name']）：point 表无 name 列，
      // 实际命中 join 表 b.name（产品名）。内联并转义防注入。
      const keyword = ctx?.request?.body?.keyWord;
      if (keyword || keyword === 0) {
        const kw = String(keyword).replace(/\\/g, '\\\\').replace(/'/g, "\\'");
        find.andWhere(`b.name LIKE '%${kw}%'`);
      }
      // 状态 / 是否活动筛选（原 fieldEq）：内联，仅接受数值
      const status = ctx?.request?.body?.status;
      if (status || status === 0) {
        const n = Number(status);
        if (Number.isFinite(n)) find.andWhere(`a.status = ${n}`);
      }
      const isActivity = ctx?.request?.body?.isActivity;
      if (isActivity || isActivity === 0) {
        const n = Number(isActivity);
        if (Number.isFinite(n)) find.andWhere(`a.isActivity = ${n}`);
      }
      // 商品名模糊筛选（原 fieldLike: b.name）
      const productName = ctx?.request?.body?.productName;
      if (productName) {
        const pn = String(productName).replace(/\\/g, '\\\\').replace(/'/g, "\\'");
        find.andWhere(`b.name LIKE '%${pn}%'`);
      }
      // 按当前管理员可管理的品牌做数据隔离
      // 超管 / 未配置 brandIds 的非超管 → 不限；其余仅看本人品牌
      const admin = ctx?.admin;
      let permittedBrandIds: number[] | null = null; // null 表示不限
      if (admin && admin.username !== 'admin') {
        const userService = await ctx.requestContext.getAsync(
          BaseSysUserService
        );
        const userInfo = await userService.person(admin.userId);
        const ids = (userInfo.brandIds || [])
          .map((id: any) => Number(id))
          .filter((n: number) => Number.isFinite(n) && n > 0);
        if (ids.length > 0) {
          permittedBrandIds = ids;
        }
      }
      // 前端下拉选的品牌（POST body.brandId），0/空视为未选
      const reqBrandId = Number(ctx?.request?.body?.brandId);
      const hasReqBrandId = Number.isFinite(reqBrandId) && reqBrandId > 0;
      if (hasReqBrandId) {
        // 指定品牌必须在权限范围内，越权则置空
        if (permittedBrandIds && !permittedBrandIds.includes(reqBrandId)) {
          find.andWhere('1 = 0');
        } else {
          find.andWhere(`a.brandId = ${reqBrandId}`);
        }
      } else if (permittedBrandIds) {
        // 未指定品牌但存在权限限制 → 仅本人品牌。
        // 使用内联值规避 cool-midway getSql()+sqlParams 参数错位问题
        find.andWhere(`a.brandId IN (${permittedBrandIds.join(',')})`);
      }
    },
  },
})
export class AdminProductPointController extends BaseController {
  @Inject()
  productPointService: ProductPointService;
}
