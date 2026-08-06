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
    fieldEq: ['a.userId', 'a.dealerId'],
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
        find.andWhere('(b.phone LIKE :keyword OR b.nickName LIKE :keyword)', {
          keyword: `%${keyword}%`,
        });
      }

      // 品牌数据隔离：超管 / 未配置 brandIds 的非超管 → 不限；其余仅看本人品牌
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
        // 会造成占位符与参数数量错位，故用内联。
        // permittedBrandIds 已是过滤后的正整数，无注入风险。
        find.andWhere(`a.brandId IN (${permittedBrandIds.join(',')})`);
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
    await this.userAccountService.setUserBoundExpert(
      userId,
      brandId,
      expertId,
      expertName
    );
    return this.ok();
  }

  /**
   * 客户转移：把某经销商的全部客户转移到目标门店
   */
  @Post('/transfer')
  async transfer(@Body() body) {
    return this.ok(await this.userAccountService.transferCustomers(body));
  }
}
