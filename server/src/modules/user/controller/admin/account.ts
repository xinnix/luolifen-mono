import { CoolController, BaseController } from '@cool-midway/core';
import { Body, Inject, Post } from '@midwayjs/core';
import { UserAccountEntity } from '../../entity/account';
import { UserAccountService } from '../../service/account';
import { UserInfoEntity } from '../../entity/info';
import { BrandBrandEntity } from '../../../brand/entity/brand';
import { DealerDealerEntity } from '../../../dealer/entity/dealer';
import { BaseSysUserService } from '../../../base/service/sys/user';
import { SelectQueryBuilder } from 'typeorm';

/**
 * 用户积分账户（按品牌隔离）
 *
 * 每个 row 为一个用户 × 一个品牌，LEFT JOIN user_info 展示用户基础信息，
 * LEFT JOIN brand_brand 展示品牌名称。非总部管理员仅可见其品牌权限范围内的账户。
 */
@CoolController({
  api: ['delete', 'update', 'info', 'list', 'page'],
  entity: UserAccountEntity,
  pageQueryOp: {
    // 注意：不用 fieldEq / keyWordLikeFields（二者生成参数化 :alias 占位符，
    // 而 cool-midway page 的 sqlParams 不与 getSql() 占位符对齐，且 sqlParams
    // 为实例共享、仅在 nativeQuery 末尾才清空，list/page 调用不会在开头重置，
    // 一旦有残留/并发就会导致 LIMIT 占位符错位报 ER_PARSE_ERROR）。
    // 故经销商/用户过滤均在 extend 内用内联处理（参考 info.ts）。
    select: [
      'a.*',
      'b.nickName',
      'b.phone as userPhone',
      'b.avatarUrl',
      'b.identity',
      // 员工积分存量迁移（D5-B）：identityType+identityExtId 是美丽俱乐部侧
      // staff_points_accounts 的唯一解析键（identityExtId=user_expert.id），导出专用列集靠它
      'b.identityId as identityExtId',
      // 用户（多为美容师）在 user_info 上的归属门店名；美容师账户行(accountType=1)自身的
      // dealerId/dealerName 冗余字段在销售池加分时不落值，门店展示以此字段为主
      'e.name as expertDealerName',
      'd.name as brandName',
      // 所属门店的上级经销商（两个口径并列下发，前端按各页“所属门店”列的取源顺序选取）：
      // - expertParentDealerName：用户归属门店(user_info.dealerId)的上级
      // - accountParentDealerName：账户归属经销商(user_account.dealerId)的上级，
      //   覆盖后台新增的未关联用户（无 user_info）仅有账户归属的场景
      'f.name as expertParentDealerName',
      'h.name as accountParentDealerName',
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
      {
        entity: DealerDealerEntity,
        alias: 'e',
        condition: 'b.dealerId = e.id',
        type: 'leftJoin',
      },
      {
        // 用户归属门店的上级经销商（dealer 表按不同 alias 多次 join，参考 inventory/stock.ts）
        entity: DealerDealerEntity,
        alias: 'f',
        condition: 'e.parentId = f.id',
        type: 'leftJoin',
      },
      {
        // 账户归属经销商（仅用于追溯其上级，名称取自账户冗余字段 a.dealerName）
        entity: DealerDealerEntity,
        alias: 'g',
        condition: 'a.dealerId = g.id',
        type: 'leftJoin',
      },
      {
        // 账户归属经销商的上级经销商
        entity: DealerDealerEntity,
        alias: 'h',
        condition: 'g.parentId = h.id',
        type: 'leftJoin',
      },
    ],
    extend: async (find: SelectQueryBuilder<UserAccountEntity>, ctx?: any) => {
      const admin = ctx?.admin;

      // 账户类型过滤：品牌客户视图默认只看用户账户(0)；显式传 accountType=1 时查看美容师账户
      // （沿用内联值而非参数化 andWhere，规避 sqlParams 占位符错位）
      const reqAccountType = ctx?.request?.body?.accountType;
      if (
        reqAccountType === undefined ||
        reqAccountType === null ||
        reqAccountType === ''
      ) {
        find.andWhere(`a.accountType = 0`);
      } else {
        const at = Number(reqAccountType);
        if (Number.isFinite(at)) {
          find.andWhere(`a.accountType = ${at}`);
        }
      }

      // 关键字搜索：在用户信息的 phone / nickName 与账户自有的 phone / name 中搜索
      // （后台新增的未关联客户无 user_info，仅有 a.phone / a.name，必须一并纳入才能搜到）
      // 注意：cool-midway page 通过 getSql()+sqlParams 执行原生查询，
      // extend 内若使用参数化 andWhere，参数不会被 sqlParams 收集，
      // 会造成占位符与参数数量错位（LIMIT 占位符错位报 ER_PARSE_ERROR），
      // 故用内联（转义单引号与 \ 防止注入）。
      const keyword = ctx?.request?.body?.keyWord;
      if (keyword) {
        const kw = String(keyword).replace(/\\/g, '\\\\').replace(/'/g, "\\'");
        find.andWhere(
          `(b.phone LIKE '%${kw}%' OR b.nickName LIKE '%${kw}%' OR a.phone LIKE '%${kw}%' OR a.name LIKE '%${kw}%')`
        );
      }

      // 所属用户过滤（原 fieldEq: ['a.userId']，账户详情/客户详情按用户钻取）：
      // 内联值而非参数化，避免 sqlParams 错位（见上），支持数组批量。
      const reqUserId = ctx?.request?.body?.userId;
      if (Array.isArray(reqUserId)) {
        const ids = reqUserId
          .map((id: any) => Number(id))
          .filter((n: number) => Number.isFinite(n));
        if (ids.length > 0) find.andWhere(`a.userId IN (${ids.join(',')})`);
      } else if (reqUserId || reqUserId === 0) {
        const n = Number(reqUserId);
        if (Number.isFinite(n)) find.andWhere(`a.userId = ${n}`);
      }

      // 经销商过滤（前端 POST body.dealerId，经销商详情"客户管理"用）：
      // 使用内联值而非参数化 andWhere，避免 sqlParams 错位（见上方注释）。
      // 值为 0/数字时均需支持（经销商详情页可能临时以 0 请求）。
      const reqDealerId = Number(ctx?.request?.body?.dealerId);
      if (Number.isFinite(reqDealerId)) {
        find.andWhere(`a.dealerId = ${reqDealerId}`);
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
   * 新增品牌客户账户（后台手动新增）
   * 支持：门店归属自动落到当前管理员自己的门店；手机号已注册则立即关联，未注册则待注册后自动关联
   */
  @Post('/add')
  async customAdd(@Body() body) {
    return this.ok(await this.userAccountService.addBrandCustomer(body));
  }

  /**
   * 手动调整某用户某品牌积分（自动写一条 source=MANUAL 的流水）
   * pool 缺省 0=调整用户账户购买池；传 pool=1 可调整美容师账户销售池
   */
  @Post('/adjust')
  async adjust(@Body() body) {
    const { userId, brandId, points, description, pool } = body;
    return this.ok(
      await this.userAccountService.updateUserPointsLocal({
        userId,
        points,
        detail: {
          brandId,
          source: 'MANUAL',
          description: description || '后台手动调整',
        },
        pool: Number(pool) === 1 ? 1 : 0,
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
