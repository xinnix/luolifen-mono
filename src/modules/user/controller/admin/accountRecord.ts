import { CoolController, BaseController } from '@cool-midway/core';
import { UserAccountRecordEntity } from '../../entity/accountRecord';
import { UserAccountEntity } from '../../entity/account';
import { BrandBrandEntity } from '../../../brand/entity/brand';
import { BaseSysUserService } from '../../../base/service/sys/user';
import { SelectQueryBuilder } from 'typeorm';

/**
 * 用户微信信息
 */
@CoolController({
  api: ['add', 'delete', 'update', 'info', 'list', 'page'],
  entity: UserAccountRecordEntity,
  pageQueryOp: {
    // 不配置 fieldEq/keyWordLikeFields：参数化占位符会与共享 sqlParams 错位报
    // ER_PARSE_ERROR（原因见 goods.ts 注释），关键字/类型/来源筛选在 extend 内内联处理。
    extend: async (find: SelectQueryBuilder<UserAccountRecordEntity>, ctx?: any) => {
      // 关键字搜索（原 keyWordLikeFields: ['phone','code']）：内联并转义防注入
      const keyword = ctx?.request?.body?.keyWord;
      if (keyword || keyword === 0) {
        const kw = String(keyword).replace(/\\/g, '\\\\').replace(/'/g, "\\'");
        find.andWhere(`(a.phone LIKE '%${kw}%' OR a.code LIKE '%${kw}%')`);
      }
      // 类型筛选（原 fieldEq: ['type']）：内联，仅接受数值
      const type = ctx?.request?.body?.type;
      if (type || type === 0) {
        const n = Number(type);
        if (Number.isFinite(n)) find.andWhere(`a.type = ${n}`);
      }
      // 来源筛选（原 fieldEq: ['source']）：source 为字符串列，数值直接拼、非数值转义
      const source = ctx?.request?.body?.source;
      if (source || source === 0) {
        const n = Number(source);
        if (Number.isFinite(n)) {
          find.andWhere(`a.source = ${n}`);
        } else {
          const s = String(source).replace(/\\/g, '\\\\').replace(/'/g, "\\'");
          find.andWhere(`a.source = '${s}'`);
        }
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
export class AdminUserAccountRecordController extends BaseController {}
