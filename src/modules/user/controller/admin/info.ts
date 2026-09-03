import { CoolController, BaseController } from '@cool-midway/core';
import { UserInfoEntity } from '../../entity/info';
import { DealerDealerEntity } from '../../../dealer/entity/dealer';
import { DealerDealerService } from '../../../dealer/service/dealer';
import { BaseSysUserService } from '../../../base/service/sys/user';
import { SelectQueryBuilder } from 'typeorm';

/**
 * 用户信息
 *
 * 注意：user_account 表以 (userId, brandId, accountType) 为复合唯一键，
 * 一个用户可拥有多个品牌的积分账户（每个品牌还有用户/美容师两种账户类型）。
 * 若 LEFT JOIN user_account 会产生重复行，故使用关联子查询：
 *   - 汇总用户在所有品牌下的积分总和（仅统计用户账户，美容师账户不叠加）
 *   - 额外返回各品牌的积分明细（JSON 串），供前端表格内多行展示
 */
@CoolController({
  api: ['add', 'delete', 'update', 'info', 'list', 'page'],
  entity: UserInfoEntity,
  pageQueryOp: {
    // 注意：本页不用 fieldEq / keyWordLikeFields —— 二者均生成参数化占位符，
    // 而 cool-midway page 通过 getSql()+sqlParams 执行，sqlParams 为实例共享、
    // 仅在 nativeQuery 末尾清空，list/page 调用不会在开头重置，一旦有残留/并发
    // 就会导致占位符与参数错位报 ER_PARSE_ERROR。故 keyword / 等值筛选均在
    // extend 内用内联值处理（参考 account.ts）。
    select: [
      'a.*',
      '(SELECT COALESCE(SUM(acc.currentPoints), 0) FROM user_account acc WHERE acc.userId = a.id AND acc.accountType = 0) as currentPoints',
      '(SELECT COALESCE(SUM(acc.totalPoints), 0) FROM user_account acc WHERE acc.userId = a.id AND acc.accountType = 0) as totalPoints',
      `(SELECT CONCAT('[', GROUP_CONCAT(CONCAT('{"brandName":"', COALESCE(d.name, ''), '","currentPoints":', acc.currentPoints, ',"totalPoints":', acc.totalPoints, '}') SEPARATOR ','), ']') FROM user_account acc LEFT JOIN brand_brand d ON d.id = acc.brandId WHERE acc.userId = a.id AND acc.accountType = 0) as brandAccounts`,
      'c.name as dealerName1',
    ],
    join: [
      {
        entity: DealerDealerEntity,
        alias: 'c',
        condition: 'a.dealerId = c.id',
      },
    ],
    extend: async (find: SelectQueryBuilder<UserInfoEntity>, ctx?: any) => {
      const admin = ctx?.admin;
      const body = ctx?.request?.body || {};

      // 关键字搜索：keyWord 在昵称/手机号中模糊搜索。
      // 不用 keyWordLikeFields（参数化占位符，见上方注释），内联并转义反斜杠与单引号。
      const keyword = body.keyWord;
      if (keyword || keyword === 0) {
        const kw = String(keyword).replace(/\\/g, '\\\\').replace(/'/g, "\\'");
        find.andWhere(`(a.nickName LIKE '%${kw}%' OR a.phone LIKE '%${kw}%')`);
      }

      // 原 fieldEq 等值筛选：参数化占位符同样会与 sqlParams 错位，改内联。
      // 数字字段数值化校验后内联；identity 为字符串转义后内联。
      const inlEq = (col: string, val: any) => {
        if (val === undefined || val === null || val === '') return;
        if (typeof val === 'number' && Number.isFinite(val)) {
          find.andWhere(`${col} = ${val}`);
        } else {
          const v = String(val).replace(/\\/g, '\\\\').replace(/'/g, "\\'");
          find.andWhere(`${col} = '${v}'`);
        }
      };
      inlEq('a.status', body.status);
      inlEq('a.gender', body.gender);
      inlEq('a.loginType', body.loginType);
      inlEq('a.identity', body.identity);

      // 总部管理员：所属经销商 level=0，或超管 admin 账号 → 看全部（含无归属用户）
      const isHeadquarters = async () => {
        if (!admin) return false;
        if (admin.username === 'admin') return true;
        const userService = await ctx.requestContext.getAsync(
          BaseSysUserService
        );
        const userInfo = await userService.person(admin.userId);
        return userInfo?.dealer?.level === 0;
      };

      if (await isHeadquarters()) {
        // 总部：不做经销商范围过滤，但保留对前端 dealerId 筛选的支持
        // （fieldEq 已移除，此处内联，参考 account.ts）。
        const hqDealerId = Number(body.dealerId);
        if (Number.isFinite(hqDealerId) && hqDealerId > 0) {
          find.andWhere(`a.dealerId = ${hqDealerId}`);
        }
        return;
      }

      // 经销商管理员（地区/门店）：仅看本经销商及所有子孙经销商的用户
      const userService = await ctx.requestContext.getAsync(BaseSysUserService);
      const userInfo = await userService.person(admin.userId);
      const ownDealerId = Number(userInfo?.dealerId);

      // 迭代展开整棵子树：本经销商 + 所有子孙
      const visibleIds = new Set<number>();
      if (Number.isFinite(ownDealerId) && ownDealerId > 0) {
        visibleIds.add(ownDealerId);
        const dealerService = await ctx.requestContext.getAsync(
          DealerDealerService
        );
        const repo = dealerService.dealerDealerEntity;
        let layer: number[] = [ownDealerId];
        while (layer.length > 0) {
          const rows = await repo.find({
            where: layer.map(id => ({ parentId: id, isDeleted: 0 })),
          });
          const next: number[] = [];
          for (const r of rows) {
            const cid = Number(r.id);
            if (Number.isFinite(cid) && cid > 0 && !visibleIds.has(cid)) {
              visibleIds.add(cid);
              next.push(cid);
            }
          }
          layer = next;
        }
      }

      if (visibleIds.size === 0) {
        // 无可见经销商 → 返回空（也排除了无归属用户）
        find.andWhere('1 = 0');
        return;
      }

      const scope = Array.from(visibleIds); // 均为正整数，内联安全

      // 前端搜索项选了 dealerId 时，必须在可见范围内，否则越权置空
      const reqDealerId = Number(ctx?.request?.body?.dealerId);
      const hasReqDealerId = Number.isFinite(reqDealerId) && reqDealerId > 0;
      if (hasReqDealerId) {
        if (!scope.includes(reqDealerId)) {
          find.andWhere('1 = 0');
        } else {
          find.andWhere(`a.dealerId = ${reqDealerId}`);
        }
      } else {
        // cool-midway 声明式 page 用 getSql()+sqlParams 执行，extend 内的参数化
        // andWhere 不会被 sqlParams 收集，会造成占位符与参数数量错位，
        // 故用内联值（scope 均为过滤后的正整数，无注入风险）。
        find.andWhere(`a.dealerId IN (${scope.join(',')})`);
      }
    },
  },
})
export class AdminUserInfoController extends BaseController {}
