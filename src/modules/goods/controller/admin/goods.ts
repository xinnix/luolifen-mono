import { Inject } from '@midwayjs/core';
import { CoolController, BaseController } from '@cool-midway/core';
import { GoodsGoodsEntity } from '../../entity/goods';
import { GoodsGoodsService } from '../../service/goods';
import { BrandBrandEntity } from '../../../brand/entity/brand';
import { GoodsStockEntity } from '../../entity/stock';
import { BaseSysUserService } from '../../../base/service/sys/user';
import { SelectQueryBuilder } from 'typeorm';

/**
 * 商品信息
 */
@CoolController({
  api: ['add', 'delete', 'update', 'info', 'list', 'page'],
  entity: GoodsGoodsEntity,
  service: GoodsGoodsService,
  insertParam: ctx => {
    return {
      // 获得当前登录的后台用户ID，需要请求头传Authorization参数
      operatorId: ctx.admin.userId,
    };
  },
  pageQueryOp: {
    // 注意：本页不用 keyWordLikeFields —— 它生成参数化占位符，而 cool-midway page
    // 通过 getSql()+sqlParams 执行（sqlParams 为实例共享、仅在 nativeQuery 末尾清空），
    // 并发/降级单例时会造成占位符与参数错位报 ER_PARSE_ERROR（如 `name like 0 ... LIMIT ?`）。
    // 关键字搜索在 extend 内用内联值处理（转义反斜杠与单引号，防注入），参考 expert.ts / info.ts。
    select: ['a.*', 'b.currentStockQuantity', 'b.totalStockQuantity'],
    join: [
      {
        entity: GoodsStockEntity,
        alias: 'b',
        condition: 'a.id = b.goodsId',
      },
    ],

    extend: async (find: SelectQueryBuilder<GoodsGoodsEntity>, ctx?: any) => {
      find.andWhere('a.isDeleted = 0');
      // 关键字搜索：按商品名模糊匹配（内联值而非参数化，理由见上）
      const keyword = ctx?.request?.body?.keyWord;
      if (keyword || keyword === 0) {
        const kw = String(keyword).replace(/\\/g, '\\\\').replace(/'/g, "\\'");
        find.andWhere(`a.name LIKE '%${kw}%'`);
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
        // 注意：cool-midway page 通过 getSql()+sqlParams 执行原生查询，
        // extend 内若使用参数化 andWhere，参数不会被 sqlParams 收集，
        // 会造成占位符与参数数量错位（LIMIT 报语法错），故用内联。
        // permittedBrandIds 已是过滤后的正整数，无注入风险。
        find.andWhere(`a.brandId IN (${permittedBrandIds.join(',')})`);
      }
    },
  },
})
export class AdminGoodsGoodsController extends BaseController {
  @Inject()
  goodsGoodsService: GoodsGoodsService;
}
