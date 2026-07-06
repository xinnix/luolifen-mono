import { CoolController, BaseController } from '@cool-midway/core';
import { Body, Inject, Post } from '@midwayjs/core';
import { UserAccountEntity } from '../../entity/account';
import { UserAccountService } from '../../service/account';
import { UserInfoEntity } from '../../entity/info';
import { BrandBrandEntity } from '../../../brand/entity/brand';
import { BaseSysUserService } from '../../../base/service/sys/user';
import { SelectQueryBuilder } from 'typeorm';

/**
 * 用户积分账户（按品牌隔离）
 *
 * 每个 row 为一个用户 × 一个品牌，LEFT JOIN user_info 展示用户基础信息，
 * LEFT JOIN brand_brand 展示品牌名称。非总部管理员仅可见其品牌权限范围内的账户。
 */
@CoolController({
  api: ['add', 'delete', 'update', 'info', 'list', 'page'],
  entity: UserAccountEntity,
  pageQueryOp: {
    fieldEq: ['a.userId', 'a.brandId'],
    select: [
      'a.*',
      'b.nickName',
      'b.phone as userPhone',
      'b.avatarUrl',
      'b.identity',
      'd.name as brandName',
    ],
    join: [
      {
        entity: UserInfoEntity,
        alias: 'b',
        condition: 'a.userId = b.id',
        type: 'leftJoin',
      },
      {
        entity: BrandBrandEntity,
        alias: 'd',
        condition: 'a.brandId = d.id',
        type: 'leftJoin',
      },
    ],
    extend: async (find: SelectQueryBuilder<UserAccountEntity>, ctx?: any) => {
      const admin = ctx?.admin;

      // 关键字搜索：在用户信息的 phone / nickName 中搜索
      const keyword = ctx?.request?.body?.keyWord;
      if (keyword) {
        find.andWhere(
          '(b.phone LIKE :keyword OR b.nickName LIKE :keyword)',
          { keyword: `%${keyword}%` }
        );
      }

      // 品牌权限过滤：非超管仅返回其品牌范围内的账户
      if (admin && admin.username !== 'admin') {
        const userService = await ctx.requestContext.getAsync(
          BaseSysUserService
        );
        const userInfo = await userService.person(admin.userId);
        const adminBrandIds =
          userInfo?.brandIds
            ?.filter(Boolean)
            .map(Number)
            .filter(Boolean) || [];
        if (adminBrandIds.length > 0) {
          find.andWhere('a.brandId IN (:...brandIds)', {
            brandIds: adminBrandIds,
          });
        } else {
          find.andWhere('1 = 0');
        }
      }
    },
  },
})
export class AdminUserAccountController extends BaseController {
  @Inject()
  userAccountService: UserAccountService;

  /**
   * 手动调整某用户某品牌积分（自动写一条 source=MANUAL 的流水）
   */
  @Post('/adjust')
  async adjust(@Body() body) {
    const { userId, brandId, points, description } = body;
    return this.ok(
      await this.userAccountService.updateUserPointsLocal({
        userId,
        points,
        detail: {
          brandId,
          source: 'MANUAL',
          description: description || '后台手动调整',
        },
      })
    );
  }

  /**
   * 设置用户在某品牌的绑定美容师
   */
  @Post('/bindExpert')
  async bindExpert(@Body() body) {
    const { userId, brandId, expertId, expertName } = body;
    await this.userAccountService.setUserBoundExpert(userId, brandId, expertId, expertName);
    return this.ok();
  }
}
