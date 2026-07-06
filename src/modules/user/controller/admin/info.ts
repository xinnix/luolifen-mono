import { CoolController, BaseController } from '@cool-midway/core';
import { UserInfoEntity } from '../../entity/info';
import { DealerDealerEntity } from '../../../dealer/entity/dealer';
import { DealerDealerService } from '../../../dealer/service/dealer';
import { BaseSysUserService } from '../../../base/service/sys/user';
import { SelectQueryBuilder } from 'typeorm';

/**
 * 用户信息
 *
 * 注意：user_account 表以 (userId, brandId) 为复合唯一键，
 * 一个用户可拥有多个品牌的积分账户。若 LEFT JOIN user_account
 * 会产生重复行，故使用关联子查询：
 *   - 汇总用户在所有品牌下的积分总和
 *   - 额外返回各品牌的积分明细（JSON 串），供前端表格内多行展示
 */
@CoolController({
  api: ['add', 'delete', 'update', 'info', 'list', 'page'],
  entity: UserInfoEntity,
  pageQueryOp: {
    fieldEq: [
      'a.status',
      'a.gender',
      'a.loginType',
      'a.dealerId',
      'a.identity',
    ],
    keyWordLikeFields: ['a.nickName', 'a.phone'],
    select: [
      'a.*',
      '(SELECT COALESCE(SUM(acc.currentPoints), 0) FROM user_account acc WHERE acc.userId = a.id) as currentPoints',
      '(SELECT COALESCE(SUM(acc.totalPoints), 0) FROM user_account acc WHERE acc.userId = a.id) as totalPoints',
      `(SELECT CONCAT('[', GROUP_CONCAT(CONCAT('{"brandName":"', COALESCE(d.name, ''), '","currentPoints":', acc.currentPoints, ',"totalPoints":', acc.totalPoints, '}') SEPARATOR ','), ']') FROM user_account acc LEFT JOIN brand_brand d ON d.id = acc.brandId WHERE acc.userId = a.id) as brandAccounts`,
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
        // 总部：不做经销商过滤，但保留对前端 dealerId 下拉的支持（已在 fieldEq 中处理）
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
      const hasReqDealerId =
        Number.isFinite(reqDealerId) && reqDealerId > 0;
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
