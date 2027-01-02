import { Inject, Provide } from '@midwayjs/core';
import {
  BaseService,
  CoolCommException,
  CoolTransaction,
} from '@cool-midway/core';
import { Equal, Repository, Not, In, IsNull, QueryRunner, EntityManager } from 'typeorm';
import { InjectEntityModel } from '@midwayjs/typeorm';
import axios from 'axios';
import { randomUUID } from 'crypto';
import { UserAccountEntity } from '../entity/account';
import { UserAccountRecordEntity } from '../entity/accountRecord';
import { ItemCodeCodeEntity } from '../../itemcode/entity/code';
import { ItemCodeClaimEntity } from '../../itemcode/entity/claim';
import { ItemCodePackLogEntity } from '../../itemcode/entity/packlog';
import { InventorySoldRecordsEntity } from '../../inventory/entity/soldRecords';
import { ProductProductEntity } from '../../product/entity/product';
import { ProductPointEntity } from '../../product/entity/point';
import { BrandConfEntity } from '../../brand/entity/conf';
import { BrandBrandEntity } from '../../brand/entity/brand';
import { BrandThemeEntity } from '../../brand/entity/theme';
import { UserWxEntity } from '../entity/wx';
import { UserInfoEntity } from '../entity/info';
import { UserExpertEntity } from '../entity/expert';
import { ConfConfEntity } from '../../globalConf/entity/conf';
import { ConfConfService } from '../../globalConf/service/conf';
import { DealerDealerEntity } from '../../dealer/entity/dealer';
import { BaseSysUserEntity } from '../../base/entity/sys/user';
import { ItemCodeBatchService } from '../../itemcode/service/batch';
import { InventoryStockService } from '../../inventory/service/stock';
import { YouzanService } from './youzan';
import { UserYzEntity } from '../entity/yz';
import {
  PHONE_AUTH_REQUIRED,
  PHONE_ALREADY_BOUND,
} from '../constant/errorCode';
import { isStaging } from '../../../comm/env';
import { WarningWarningService } from '../../warning/service/warning';
import { MallOutboxService } from '../../mall/service/outbox';
import {
  OUTBOX_EVENT_TYPES,
} from '../../mall/open_mall_contract';

/**
 * 领取被阻断错误：CoolCommException 子类，附加机器码 blockCode。
 * 会员端路径行为与原实现一致（消息不变）；商城开放通道据此把 blockCode
 * 映射为契约 409 冲突码（ALREADY_SOLD / EXCEPTION_PENDING / QUALITY_ISSUE）
 */
export class ClaimBlockError extends CoolCommException {
  blockCode: string;

  constructor(blockCode: string, message: string) {
    super(message);
    this.blockCode = blockCode;
  }
}

/**
 * 地址
 */
@Provide()
export class UserAccountService extends BaseService {
  @InjectEntityModel(UserAccountEntity)
  userAccountEntity: Repository<UserAccountEntity>;
  @InjectEntityModel(UserAccountRecordEntity)
  userAccountRecordEntity: Repository<UserAccountRecordEntity>;
  @InjectEntityModel(ItemCodeCodeEntity)
  itemCodeCodeEntity: Repository<ItemCodeCodeEntity>;
  @InjectEntityModel(ProductProductEntity)
  productProductEntity: Repository<ProductProductEntity>;
  @InjectEntityModel(ProductPointEntity)
  productPointEntity: Repository<ProductPointEntity>;
  @InjectEntityModel(BrandConfEntity)
  brandConfEntity: Repository<BrandConfEntity>;
  @InjectEntityModel(BrandBrandEntity)
  brandBrandEntity: Repository<BrandBrandEntity>;
  @InjectEntityModel(BrandThemeEntity)
  brandThemeEntity: Repository<BrandThemeEntity>;
  @InjectEntityModel(UserWxEntity)
  userWxEntity: Repository<UserWxEntity>;

  @InjectEntityModel(UserYzEntity)
  userYzEntity: Repository<UserYzEntity>;

  @InjectEntityModel(UserInfoEntity)
  userInfoEntity: Repository<UserInfoEntity>;

  @InjectEntityModel(UserExpertEntity)
  userExpertEntity: Repository<UserExpertEntity>;

  @InjectEntityModel(DealerDealerEntity)
  dealerDealerEntity: Repository<DealerDealerEntity>;

  @InjectEntityModel(BaseSysUserEntity)
  baseSysUserEntity: Repository<BaseSysUserEntity>;

  @InjectEntityModel(ConfConfEntity)
  confConfEntity: Repository<ConfConfEntity>;

  @Inject()
  confConfService: ConfConfService;

  @Inject()
  inventoryStockService: InventoryStockService;

  @Inject()
  itemCodeBatchService: ItemCodeBatchService;

  @Inject()
  youzanService: YouzanService;

  @Inject()
  warningWarningService: WarningWarningService;

  @Inject()
  mallOutboxService: MallOutboxService;

  @Inject()
  ctx;

  /**
   * 获取用户某品牌的积分账户信息（双态）：
   * - 显式传 accountType（0/1）→ 严格返回该类型的单条原始账户行（供内部精确取行，如绑定美容师）
   * - 不传 accountType（前端兼容）→ 按品牌合并视图：以用户账户（accountType=0）为主卡，
   *   若同品牌另有美容师账户（accountType=1）则把其销售积分合并进返回对象；
   *   主卡不存在时兜底返回美容师账户行（纯美容师在购买侧无账户）。
   */
  async getAccountInfoByUserId(
    userId: number,
    brandId?: number,
    dealerId?: number,
    dealerName?: string,
    accountType?: number
  ): Promise<UserAccountEntity | null> {
    if (!brandId) {
      throw new CoolCommException('缺少品牌ID');
    }
    // 显式账户类型：严格单行，不做合并
    if (accountType === 0 || accountType === 1) {
      return this.userAccountEntity.findOneBy({
        userId: userId,
        brandId: brandId,
        accountType: accountType,
      });
    }
    // 前端兼容：合并视图，以用户账户为主卡
    const res = await this.userAccountEntity.findOneBy({
      userId: userId,
      brandId: brandId,
      accountType: 0,
    });
    if (!res) {
      // 只读查询，不在此创建账户。
      // 账户只允许在「扫码领取积分」或「后台创建客户」两个入口落库；
      // 首次扫码的账户由 updateUserPointsLocal 的锁定加分流程创建（并绑定门店）。
      // 主卡不存在 → 兜底返回美容师账户行
      return this.userAccountEntity.findOneBy({
        userId: userId,
        brandId: brandId,
        accountType: 1,
      });
    }
    // 如果账户已存在但尚未绑定门店，且有门店信息可绑定
    if (!res.dealerId && dealerId) {
      res.dealerId = dealerId;
      res.dealerName = dealerName;
      await this.userAccountEntity.save(res);
    }
    // 同品牌美容师账户的销售积分合入主卡（用户账户行销售池迁移后已清零/恒为 0）
    const expertAccount = await this.userAccountEntity.findOneBy({
      userId: userId,
      brandId: brandId,
      accountType: 1,
    });
    if (expertAccount) {
      res.salePoints = expertAccount.salePoints;
      res.totalSalePoints = expertAccount.totalSalePoints;
    }
    return res;
  }

  /**
   * 客户转移：把某经销商的全部客户积分账户转移到目标门店
   * @param param { fromDealerId 原经销商ID, toDealerId 目标门店ID }
   */
  @CoolTransaction({ isolation: 'SERIALIZABLE' })
  async transferCustomers(param: any, queryRunner?: QueryRunner) {
    const { fromDealerId, toDealerId } = param || {};
    if (!fromDealerId || !toDealerId) {
      throw new CoolCommException('缺少必要参数');
    }
    if (Number(fromDealerId) === Number(toDealerId)) {
      throw new CoolCommException('目标门店不能与原经销商相同');
    }
    const target = await queryRunner.manager.findOne(DealerDealerEntity, {
      where: { id: toDealerId },
    });
    if (!target) {
      throw new CoolCommException('目标门店不存在');
    }
    const count = await queryRunner.manager.count(UserAccountEntity, {
      where: { dealerId: fromDealerId },
    });
    if (count === 0) {
      throw new CoolCommException('该经销商下没有可转移的客户账户');
    }
    // 批量更新该经销商名下所有品牌账户的归属（dealerName 为冗余字段，同步改）
    await queryRunner.manager.update(
      UserAccountEntity,
      { dealerId: fromDealerId },
      { dealerId: toDealerId, dealerName: target.name }
    );
    return { count };
  }

  /**
   * 获取用户所有品牌的积分账户（按品牌合并视图）
   * - 每个品牌返回一张卡：以用户账户（accountType=0）为主卡，合并同品牌美容师账户（accountType=1）的销售积分；
   * - 纯美容师（无用户账户）时以美容师账户为主卡。
   * 保持"每品牌一张卡"的结构，供前端以 brandId 为键渲染（避免同品牌两条账户拆成两张卡）。
   */
  async getAccountListByUserId(userId: number) {
    const accounts = await this.userAccountEntity.find({
      where: { userId },
    });
    if (!accounts.length) return [];
    const brands = await this.brandBrandEntity.find({
      where: { id: In(accounts.map(a => a.brandId)) },
    });
    const brandMap = new Map(brands.map(b => [b.id, b]));
    // 主题按品牌 themeCode 批量查（启用中），随账户下发给小程序做换肤；
    // code 悬空或主题禁用时 theme 为 null，客户端兜底默认主题
    const themeCodes = brands.map(b => b.themeCode).filter(c => !!c);
    const themes = themeCodes.length
      ? await this.brandThemeEntity.find({
          where: { code: In(themeCodes), status: 1 },
        })
      : [];
    const themeMap = new Map(themes.map(t => [t.code, t]));
    // 按品牌分组：每组最多一条用户账户（0）+ 一条美容师账户（1）
    const byBrand = new Map<
      number,
      { main?: UserAccountEntity; expert?: UserAccountEntity }
    >();
    for (const a of accounts) {
      const g = byBrand.get(a.brandId) || {};
      if (a.accountType === 1 && !g.expert) {
        g.expert = a;
      } else if (!g.main) {
        g.main = a;
      }
      byBrand.set(a.brandId, g);
    }
    const list: any[] = [];
    for (const [brandId, g] of byBrand) {
      const main = g.main || g.expert; // 主卡：用户账户优先，纯美容师用美容师账户
      if (!main) continue;
      const brand = brandMap.get(brandId);
      list.push({
        id: main.id,
        userId: userId,
        brandId: brandId,
        accountType: main.accountType,
        phone: main.phone,
        currentPoints: main.currentPoints,
        totalPoints: main.totalPoints,
        // 销售积分：主卡是美容师账户则取自身；否则合并同品牌美容师账户
        salePoints:
          main.accountType === 1 ? main.salePoints : g.expert?.salePoints ?? 0,
        totalSalePoints:
          main.accountType === 1
            ? main.totalSalePoints
            : g.expert?.totalSalePoints ?? 0,
        brandName: brand?.name || '',
        brandLogo: brand?.logo || '',
        // 品牌主题（小程序内容主色换肤配置源；空/悬空/禁用 → null，客户端用默认主题）
        theme: brand?.themeCode
          ? this.pickTheme(themeMap.get(brand.themeCode))
          : null,
        // 该品牌是否存在美容师账户（accountType=1）；前端美容师模式仅展示有销售积分账户的品牌
        hasExpertAccount: !!g.expert,
      });
    }
    // 按主卡累计积分倒序（保持原有排序口径）
    list.sort((x, y) => y.totalPoints - x.totalPoints);
    return list;
  }

  /**
   * 提取下发小程序的主题色板字段（白名单收敛，避免整行实体外泄）
   */
  private pickTheme(theme?: BrandThemeEntity) {
    if (!theme) return null;
    return {
      code: theme.code,
      name: theme.name,
      primaryColor: theme.primaryColor,
      primaryColorDark: theme.primaryColorDark,
      primaryColorLight: theme.primaryColorLight,
      primaryBg: theme.primaryBg,
      primaryBorder: theme.primaryBorder,
      points: theme.points,
    };
  }

  /**
   * 后台新增品牌客户账户
   * - 门店/经销商管理员新增时，把账户关联到自己门店下（dealerId/dealerName）
   * - 情形A：手机号已在小程序注册并授权 → 立即匹配 userId、isBound=1
   * - 情形B：手机号未注册 → userId 为空、isBound=0，待用户注册授权后自动关联
   * - 同一品牌下同一手机号不可重复建账户（新增前检查用户是否已有账户）
   */
  async addBrandCustomer(param: {
    name: string;
    phone: string;
    brandId: number;
    dealerId?: number;
  }) {
    const { name, phone, brandId, dealerId: inputDealerId } = param;
    if (!name || !phone || !brandId) {
      throw new CoolCommException('姓名、手机号、品牌为必填项');
    }
    if (!/^1\d{10}$/.test(phone)) {
      throw new CoolCommException('手机号格式不正确');
    }
    // 校验品牌存在
    const brand = await this.brandBrandEntity.findOne({
      where: { id: brandId },
    });
    if (!brand) {
      throw new CoolCommException('品牌不存在');
    }
    // 重复校验：同一品牌下同一手机号仅对用户账户唯一（美容师账户不占用户客户位）
    const exists = await this.userAccountEntity.findOne({
      where: { phone, brandId, accountType: 0 },
    });
    if (exists) {
      throw new CoolCommException('该手机号在此品牌下已有客户账户');
    }
    // 经销商归属（门店）：优先请求体显式 dealerId（总部店铺详情页可指认门店），
    // 否则回退到当前登录管理员自己的门店；两者皆无则不落门店
    const operatorId = this.ctx.staff?.adminId || this.ctx.admin?.userId;
    const operator = operatorId
      ? await this.baseSysUserEntity.findOne({ where: { id: operatorId } })
      : null;
    let dealerId = inputDealerId || operator?.dealerId;
    let dealerName = '';
    if (dealerId) {
      const dealer = await this.dealerDealerEntity.findOne({
        where: { id: dealerId },
      });
      if (!dealer) {
        throw new CoolCommException('经销商不存在');
      }
      dealerId = dealer.id;
      dealerName = dealer.name;
    }
    // 情形A：手机号已匹配到注册小程序用户 → 立即关联
    const user = await this.userInfoEntity.findOneBy({ phone });
    let userId: number | null = null;
    let isBound = 0;
    if (user) {
      userId = user.id;
      isBound = 1;
      // 用户尚无真实姓名时，把后台录入的姓名回填为真实姓名
      if (!user.realName) {
        await this.userInfoEntity.update({ id: user.id }, { realName: name });
      }
    }
    return this.userAccountEntity.save({
      name,
      phone,
      brandId,
      accountType: 0, // 后台新增客户恒为用户账户
      userId,
      isBound,
      dealerId: dealerId || null,
      dealerName,
      currentPoints: 0,
      totalPoints: 0,
    });
  }

  async updateUserPointsInYz({
    userId,
    brandId,
    points,
    detail,
  }: {
    userId: number;
    brandId: number;
    points: number;
    detail?: any;
  }) {
    const userInfo = await this.userInfoEntity.findOneBy({
      id: userId,
    });
    if (!userInfo) {
      throw new CoolCommException('用户不存在');
    }

    //找到 品牌配置
    const brandConf = await this.brandConfEntity.findOneBy({
      brandId: brandId,
    });
    if (!brandConf) {
      throw new CoolCommException('品牌配置不存在');
    }

    const userAccountRecord = new UserAccountRecordEntity();
    userAccountRecord.userId = userId;
    // phone 可空兜底，避免无手机号用户插入 NOT NULL 列失败
    userAccountRecord.phone = userInfo.phone || '';
    userAccountRecord.points = points;
    userAccountRecord.createTime = new Date();
    userAccountRecord.code = detail.code || '';
    userAccountRecord.source = detail.source || '';
    userAccountRecord.description = detail.description || '';
    // 记录品牌，否则前端按品牌过滤时看不到流水
    userAccountRecord.brandId = brandId;
    await userAccountRecord.save();

    let userYz = await this.userYzEntity.findOneBy({
      userId,
      brandId,
    });

    try {
      if (!userYz) {
        let openid = '';
        const yzUser = await this.youzanService.getCustomerDetailByMobile(
          userInfo.phone,
          brandConf.youzanKdtId
        );

        if (!yzUser) {
          //创建有赞客户
          const yzCustomer = await this.youzanService.createYzCustomer(
            userInfo.phone,
            brandConf.youzanKdtId
          );
          await this.youzanService.createYzCustomerMember(
            yzCustomer.yz_open_id,
            brandConf.youzanKdtId
          );

          openid = yzCustomer.yz_open_id;
        } else {
          openid = yzUser.yz_open_id;
          if (!yzUser.is_level_member) {
            await this.youzanService.createYzCustomerMember(
              yzUser.yz_open_id,
              brandConf.youzanKdtId
            );
          }
        }
        userYz = new UserYzEntity();
        userYz.userId = userInfo.id;
        userYz.openid = openid;
        userYz.brandId = brandConf.brandId;
        await this.userYzEntity.save(userYz);
      }

      const res = await this.youzanService.addPoints(
        userYz.openid,
        points,
        '积分增加',
        brandConf.youzanKdtId
      );
      // 在系统里同步记录积分情况。
      userAccountRecord.status = 1;
      await userAccountRecord.save();
    } catch (error) {
      console.error('有赞积分增加失败:', error.message);
      throw new CoolCommException(`积分增加失败：${error.message}`);
    }
  }

  /**
   * 本地更新用户积分（账户余额 + 积分流水）
   * 余额与流水在同一事务内写入，避免“余额已变、流水缺失”的不一致；
   * 账户读取用悲观行锁，避免并发扫码互相覆盖余额（丢失更新）；
   * phone 做可空兜底，避免无手机号用户插入 NOT NULL 列失败。
   */
  @CoolTransaction({ isolation: 'SERIALIZABLE' })
  async updateUserPointsLocal(
    {
      userId,
      points,
      detail,
      allowCreate = false,
      dealerId,
      dealerName,
      pool = 0,
    }: {
      userId: number;
      points: number;
      detail?: any;
      /** 账户不存在时是否允许新建（仅「扫码领取积分」的加分流程放开；扣减与后台调整要求账户已存在） */
      allowCreate?: boolean;
      /** 新建账户时绑定的门店归属（扫码领取购买积分时传码当前门店） */
      dealerId?: number;
      dealerName?: string;
      /** 积分池 0购买 1销售（销售积分记入 salePoints，仅美容师商城兑换可扣） */
      pool?: number;
    },
    queryRunner?: QueryRunner
  ) {
    // 积分池只允许 0购买 / 1销售，与账户类型一一对应
    if (pool !== 0 && pool !== 1) {
      throw new CoolCommException('无效的积分池');
    }
    try {
      await this.awardUserPointsInTx(queryRunner, {
        userId,
        points,
        detail,
        allowCreate,
        dealerId,
        dealerName,
        pool,
      });
    } catch (error) {
      console.error('本地积分更新失败:', error.message, {
        userId,
        brandId: detail?.brandId,
        source: detail?.source,
        code: detail?.code,
        orderNum: detail?.orderNum,
        points,
      });
      throw new CoolCommException(`积分更新失败：${error.message}`);
    }
  }

  /**
   * 在给定事务内给用户品牌积分账户加分并写流水（调用方必须已开启事务）。
   * 与 updateUserPointsLocal 共用同一实现；扫码领分在业务事务内调用，
   * 保证「锁码复查 → 加分 → 置已售出」整体原子。
   */
  private async awardUserPointsInTx(
    queryRunner: QueryRunner,
    {
      userId,
      points,
      detail,
      allowCreate = false,
      dealerId,
      dealerName,
      pool = 0,
    }: {
      userId: number;
      points: number;
      detail?: any;
      allowCreate?: boolean;
      dealerId?: number;
      dealerName?: string;
      pool?: number;
    }
  ) {
    const brandId = detail?.brandId;
    if (!brandId) {
      throw new CoolCommException('积分操作缺少品牌ID');
    }
    // 找到用户（事务内读取）
    const userInfo = await queryRunner.manager.findOne(UserInfoEntity, {
      where: { id: userId },
    });
    if (!userInfo) {
      throw new CoolCommException('用户不存在');
    }

    // 领分场景（allowCreate）：先按手机号把导入的挂起账户关联进当前用户再加分，
    // 避免 addPointsToAccountWithLock 新建出「有 userId 无 phone」的孪生账户；
    // accountType 与积分池一一对应（购买→用户账户0，销售→美容师账户1）。
    if (allowCreate && points > 0 && userInfo.phone) {
      await this.associatePendingAccountsInTx(queryRunner, {
        userId,
        phone: userInfo.phone,
        brandId,
        accountType: pool,
      });
    }

    // 事务内悲观锁累加积分（同一行并发时串行化，且读到最新余额）
    await this.addPointsToAccountWithLock(
      queryRunner,
      userId,
      brandId,
      points,
      userInfo.phone || '',
      { allowCreate, dealerId, dealerName, pool }
    );

    const userAccountRecord = new UserAccountRecordEntity();
    userAccountRecord.userId = userId;
    userAccountRecord.phone = userInfo.phone || '';
    userAccountRecord.points = points;
    userAccountRecord.type = points > 0 ? 0 : 1;
    userAccountRecord.createTime = new Date();
    userAccountRecord.code = detail.code || '';
    userAccountRecord.orderNum = detail.orderNum || '';
    userAccountRecord.source = detail.source || '';
    userAccountRecord.description = detail.description || '';
    userAccountRecord.brandId = brandId;
    userAccountRecord.pool = pool;
    userAccountRecord.status = 1;
    const savedRecord = await queryRunner.manager.save(
      UserAccountRecordEntity,
      userAccountRecord
    );

    // D5-A 补埋：销售积分直领到账（sourceType=CLAIM）。单点覆盖 claimSalePointsInTx
    // 三条直领支路（电商 / 关联模式·消费者已扫码 / 独立模式）与电商产品消费者扫码
    // 派发（distributeSalePointsToExpert → updateUserPointsLocal，独立事务），同一
    // award 调用只发一次；激活（ACTIVATE 桩走 addPointsToAccountWithLock）与退货
    // 回收（RETURN 桩走 deduct）不经此处，不会双发。emit 与业务同事务，失败不阻断。
    if (pool === 1 && detail.source === 'SALE_RECOMMEND' && points > 0) {
      await this.emitStaffPointsChanged(queryRunner, {
        brandId,
        userId,
        credentialId: String(savedRecord.id),
        amount: points,
        sourceType: 'CLAIM',
        sourceId: String(savedRecord.id),
        dedupeKey: `staff-points-claim-${savedRecord.id}`,
        relatedId: savedRecord.id,
      });
    }
  }

  /**
   * 事务内把「同手机号+同品牌+同账户类型、userId 为空」的导入账户关联到当前用户：
   * - 该用户同键已有账户 → 挂起账户的积分/姓名/门店并入既有账户后删除（避免撞 (userId,brandId,accountType) 唯一索引）；
   * - 否则仅回填 userId、isBound=1（挂起行即成为用户账户行，不新建）。
   * 被「扫码领分」（awardUserPointsInTx）与「绑定手机号事件」（associatePendingAccountsForUser）复用，
   * 避免扫码领分新建出与导入账户长期无法合并的孪生账户。
   * 锁序固定：item_code → 挂起账户 → 用户账户，与既有 item_code 行锁不构成环；单行失败不中断批次。
   */
  private async associatePendingAccountsInTx(
    queryRunner: QueryRunner,
    {
      userId,
      phone,
      brandId,
      accountType,
    }: { userId: number; phone: string; brandId?: number; accountType?: number }
  ) {
    if (!userId || !phone) return;
    const where: any = { phone, userId: IsNull() };
    if (brandId != null) where.brandId = brandId;
    if (accountType != null) where.accountType = accountType;
    const pendingList = await queryRunner.manager.find(UserAccountEntity, {
      where,
      lock: { mode: 'pessimistic_write' },
    });
    for (const account of pendingList) {
      try {
        // 该用户同品牌同类型已有账户 → 合并进既有账户后删除挂起行
        const existing = await queryRunner.manager.findOne(UserAccountEntity, {
          where: {
            userId,
            brandId: account.brandId,
            accountType: account.accountType ?? 0,
          },
          lock: { mode: 'pessimistic_write' },
        });
        if (existing) {
          existing.currentPoints += account.currentPoints || 0;
          existing.totalPoints += account.totalPoints || 0;
          existing.salePoints += account.salePoints || 0;
          existing.totalSalePoints += account.totalSalePoints || 0;
          existing.isBound = 1;
          if (!existing.name && account.name) {
            existing.name = account.name;
          }
          if (!existing.dealerId && account.dealerId) {
            existing.dealerId = account.dealerId;
            existing.dealerName = account.dealerName;
          }
          await queryRunner.manager.save(UserAccountEntity, existing);
          await queryRunner.manager.delete(UserAccountEntity, account.id);
        } else {
          // 无既有账户：回填 userId/isBound，挂起行即成为用户账户行
          account.userId = userId;
          account.isBound = 1;
          await queryRunner.manager.save(UserAccountEntity, account);
        }
        // 顺带把账户录入的姓名回填为用户真实姓名（用户尚无姓名时）
        if (account.name) {
          const user = await queryRunner.manager.findOne(UserInfoEntity, {
            where: { id: userId },
          });
          if (user && !user.realName) {
            user.realName = account.name;
            await queryRunner.manager.save(UserInfoEntity, user);
          }
        }
      } catch (error) {
        console.error('关联挂起账户失败:', error.message, {
          accountId: account.id,
          userId,
        });
      }
    }
  }

  /**
   * 绑定手机号事件用：事务内把该手机号下所有未关联的品牌客户账户关联到当前用户（与扫码领分共用实现）
   */
  @CoolTransaction({ isolation: 'SERIALIZABLE' })
  async associatePendingAccountsForUser(
    { userId, phone }: { userId: number; phone: string },
    queryRunner?: QueryRunner
  ) {
    await this.associatePendingAccountsInTx(queryRunner, { userId, phone });
  }

  /**
   * 事务内对用户品牌积分账户做“读-加-写”，用悲观行锁（SELECT ... FOR UPDATE）防止并发丢失更新。
   * 并发时后到的事务会等前一个提交后，读到最新余额再累加，而不是覆盖旧值。
   * 账户不存在时：仅「扫码领取积分」的加分流程（allowCreate=true 且 points>0）允许新建；
   * 其余场景（扣减/后台调整）要求账户已存在，否则抛错。锁上的空区会被后续请求复用，不会重复创建。
   */
  private async addPointsToAccountWithLock(
    queryRunner: QueryRunner,
    userId: number,
    brandId: number,
    points: number,
    phone: string,
    opts: {
      allowCreate?: boolean;
      dealerId?: number;
      dealerName?: string;
      /** 积分池 0购买 1销售（与账户类型一一对应：0用户账户 1美容师账户） */
      pool?: number;
    } = {}
  ) {
    const pool = opts.pool ?? 0;
    // 按积分池定位对应账户类型的行：购买池→用户账户(0)，销售池→美容师账户(1)
    let account = await queryRunner.manager.findOne(UserAccountEntity, {
      where: { userId, brandId, accountType: pool },
      lock: { mode: 'pessimistic_write' },
    });
    if (!account) {
      // 账户创建只允许「扫码领取积分」的加分流程（allowCreate=true）发生；
      // 扣减积分（points<0）与后台调整等场景要求账户已存在，不在此新建
      if (!opts.allowCreate || points < 0) {
        throw new CoolCommException('该用户在该品牌下暂无积分账户');
      }
      // 防御守卫：同一手机号已被其他账号在该品牌下建立账户 → 拒绝新建。
      // 正常同号多账号已在「绑定手机号」时被拦截，此处兜底防绕过（unionid 与账号未统一场景）。
      if (phone) {
        const bound = await queryRunner.manager.findOne(UserAccountEntity, {
          where: { phone, brandId, accountType: pool, userId: Not(userId) },
          lock: { mode: 'pessimistic_write' },
        });
        if (bound) {
          throw new CoolCommException(
            '该手机号已绑定其他账号，请联系客服',
            PHONE_ALREADY_BOUND
          );
        }
      }
      // 首次建立账户（同时绑定码当前门店归属，供后续窜货检测）；
      // 账户类型随积分池：购买池→用户账户，销售池→美容师账户
      account = new UserAccountEntity();
      account.userId = userId;
      account.brandId = brandId;
      account.accountType = pool;
      account.phone = phone;
      // 扫码领分即视为当前小程序用户已关联本账户（userId 已回填）；
      // 否则后台客户列表会一直显示”未关联”（同品牌同用户同类型唯一，无需再等绑定手机号回填）
      account.isBound = 1;
      account.dealerId = opts.dealerId ?? null;
      account.dealerName = opts.dealerName ?? null;
      account.currentPoints = 0;
      account.totalPoints = 0;
      account.salePoints = 0;
      account.totalSalePoints = 0;
    }
    if (pool === 1) {
      // 销售池扣减在行锁内校验非负，防止美容师商城兑换把销售积分扣成负数
      if (points < 0 && account.salePoints + points < 0) {
        throw new CoolCommException('销售积分不足，无法兑换');
      }
      account.salePoints += points;
      if (points > 0) {
        account.totalSalePoints += points;
      }
    } else {
      // 购买池维持现状：不校验余额（历史允许为负）
      account.currentPoints += points;
      if (points > 0) {
        account.totalPoints += points;
      }
    }
    await queryRunner.manager.save(UserAccountEntity, account);
  }

  /**
   * 事务内扣减积分（退货回收用，允许余额为负）。
   * 调用方必须已开启事务并传入 queryRunner；与 addPointsToAccountWithLock 对称：
   * 悲观行锁 -> 扣减（不拦截负余额）-> 写一条逆向流水（source=RETURN）。
   * @param points 需扣减的积分数（正数）
   * @param pool 积分池 0购买 1销售；按发放时的积分池分别回收（销售积分扣 salePoints，购买积分扣 currentPoints）
   */
  async deductUserPointsInTransaction(
    {
      userId,
      points,
      detail,
      pool = 0,
    }: {
      userId: number;
      points: number;
      detail?: any;
      /** 积分池 0购买 1销售 */
      pool?: number;
    },
    queryRunner: QueryRunner
  ) {
    const brandId = detail?.brandId;
    if (!brandId) {
      throw new CoolCommException('积分操作缺少品牌ID');
    }
    const userInfo = await this.userInfoEntity.findOneBy({
      id: userId,
    });
    if (!userInfo) {
      throw new CoolCommException('用户不存在');
    }

    // 悲观行锁读取（与加分同款），避免并发丢失更新
    // 按积分池定位对应账户类型行：购买池→用户账户(0)，销售池→美容师账户(1)
    let account = await queryRunner.manager.findOne(UserAccountEntity, {
      where: { userId, brandId, accountType: pool },
      lock: { mode: 'pessimistic_write' },
    });
    if (!account) {
      // 退货回收只对已发过分的账户生效，不在此兜底创建账户（账户创建只允许扫码领分/后台创建客户）
      throw new CoolCommException(
        '该用户在该品牌下不存在积分账户，无法扣减积分'
      );
    }
    if (pool === 1) {
      // 销售池退货回收允许为负（与购买池一致）；兑换场景的余额校验在 addPointsToAccountWithLock 内做
      account.salePoints -= points;
    } else {
      account.currentPoints -= points; // 允许为负
    }
    await queryRunner.manager.save(UserAccountEntity, account);

    const record = new UserAccountRecordEntity();
    record.userId = userId;
    record.phone = userInfo.phone || '';
    record.points = -points; // 负数
    record.type = 1; // 减少
    record.createTime = new Date();
    record.code = detail.code || '';
    record.orderNum = detail.orderNum || '';
    record.source = detail.source || 'RETURN';
    record.pool = pool; // 与发放时一致：0购买 1销售
    record.description = detail.description || '';
    record.brandId = brandId;
    record.status = 1;
    const savedRecord = await queryRunner.manager.save(
      UserAccountRecordEntity,
      record
    );

    return {
      currentPoints: account.currentPoints,
      salePoints: account.salePoints,
      recordId: savedRecord.id, // RETURN 负流水 id（D5-A 员工积分扣回的幂等凭证）
    };
  }

  /**
   * 激活挂起的销售积分记录（加积分到账户 + 标记到账）
   * 事务 + 行锁：同一码被并发扫描时只会激活一次，防止重复加分
   */
  @CoolTransaction({ isolation: 'SERIALIZABLE' })
  async activatePendingSalePoints(
    pendingRecordId: number,
    queryRunner?: QueryRunner
  ) {
    const pendingRecord = await queryRunner.manager.findOne(
      UserAccountRecordEntity,
      {
        where: { id: pendingRecordId, source: 'SALE_RECOMMEND', status: 0 },
        lock: { mode: 'pessimistic_write' },
      }
    );
    if (!pendingRecord) {
      // 已被其他并发请求激活
      return;
    }
    if (!pendingRecord.brandId) {
      throw new CoolCommException('挂起积分记录缺少品牌ID');
    }
    await this.addPointsToAccountWithLock(
      queryRunner,
      pendingRecord.userId,
      pendingRecord.brandId,
      pendingRecord.points,
      pendingRecord.phone || '',
      { allowCreate: true, pool: 1 }
    );
    pendingRecord.status = 1;
    pendingRecord.updateTime = new Date();
    await queryRunner.manager.save(UserAccountRecordEntity, pendingRecord);

    // D5-A 员工积分事件（与激活同事务 emit，激活回滚事件行同回滚；emit 落行故障由
    // MallOutboxService.emit 自吞，不阻断激活）。契约键表见 mall/open_mall_contract
    // OUTBOX_PAYLOAD_CONTRACT（两仓 SSOT）：
    // - sourceType=ACTIVATE，credentialId=挂起记录 id 字符串化（商城幂等键）；
    // - amount=激活数额（正数）。
    await this.emitStaffPointsChanged(queryRunner, {
      brandId: pendingRecord.brandId,
      userId: pendingRecord.userId,
      credentialId: String(pendingRecord.id),
      amount: pendingRecord.points,
      sourceType: 'ACTIVATE',
      sourceId: String(pendingRecord.id),
      dedupeKey: `staff-points-activate-${pendingRecord.id}`,
      relatedId: pendingRecord.id,
    });
  }

  /**
   * D5-A：发 staff.points_changed（销售积分判定 → 美丽俱乐部按凭证入账/扣回）。
   *
   * 目标账户照实解析（2026-12-09 核实）：销售积分领取人是 user_info（identity='expert'，
   * 领取入口已拦截非美容师），identityExtId 取其档案 user_expert.id（identityId），
   * 不是 user_info.id；guide 身份当前无销售积分流，契约保留值域。
   * 事务上下文必传（emit 行与业务同提交/同回滚）；解析不到专家档案（数据异常）时
   * 告警跳过不臆造身份；任何故障不抛出（emit 落行失败自吞，业务不受影响）。
   */
  async emitStaffPointsChanged(
    tx: QueryRunner | EntityManager,
    params: {
      brandId: number;
      /** 销售积分领取人的 user_info.id（identity='expert'） */
      userId: number;
      /** 幂等凭证 id（挂起记录 id / RETURN 负流水 id / CLAIM 流水行 id），商城按它去重入账 */
      credentialId: string;
      /** 入账数额（扣回为负） */
      amount: number;
      sourceType: 'CLAIM' | 'ACTIVATE' | 'RETURN';
      /** 来源单据 id（挂起记录 / 退货单 / CLAIM 即流水行 id） */
      sourceId: string;
      dedupeKey: string;
      /** outbox relatedId（流水/退货单行 id，可空） */
      relatedId?: number;
    }
  ): Promise<void> {
    try {
      const manager: EntityManager =
        (tx as QueryRunner).manager ?? (tx as EntityManager);
      const userInfo = await manager.findOne(UserInfoEntity, {
        where: { id: params.userId },
      });
      const expertId = Number(userInfo?.identityId);
      if (
        !userInfo ||
        userInfo.identity !== 'expert' ||
        !Number.isInteger(expertId) ||
        expertId <= 0
      ) {
        console.warn(
          `[员工积分事件] 用户 ${params.userId} 非美容师档案，跳过事件 ${params.dedupeKey}`
        );
        return;
      }
      const expert = await manager.findOne(UserExpertEntity, {
        where: { id: expertId },
      });
      await this.mallOutboxService.emit({
        type: OUTBOX_EVENT_TYPES.STAFF_POINTS_CHANGED,
        payload: {
          brandId: params.brandId,
          identityType: 'expert',
          identityExtId: userInfo.identityId,
          credentialId: params.credentialId,
          amount: params.amount,
          sourceType: params.sourceType,
          sourceId: params.sourceId,
          dealerExternalId: expert?.dealerId ?? undefined,
          dealerPath: expert?.dealerId != null ? [expert.dealerId] : [],
        },
        brandId: params.brandId,
        relatedType: 'user_account_record',
        relatedId: params.relatedId,
        dedupeKey: params.dedupeKey,
        queryRunner: tx,
      });
    } catch (e) {
      console.error(
        '[员工积分事件] 发送失败（不影响主流程）:',
        (e as Error).message,
        { dedupeKey: params.dedupeKey, credentialId: params.credentialId }
      );
    }
  }

  /**
   * 产品码最近一次退货回收边界（RETURN 负流水中 id 最大的一条）。
   * 领取记录 id 小于该边界，说明其积分已被退货回收，不再视作有效领取，
   * 也不阻挡复售后的重新领取。
   */
  private async getReturnReclaimBoundary(code: string): Promise<number | null> {
    const lastReturn = await this.userAccountRecordEntity.findOne({
      where: { code, source: 'RETURN' },
      order: { id: 'DESC' },
    });
    return lastReturn?.id ?? null;
  }

  /**
   * 领取记录是否已被退货回收
   */
  private async isClaimReclaimed(
    record: Pick<UserAccountRecordEntity, 'id' | 'code'>
  ): Promise<boolean> {
    const boundary = await this.getReturnReclaimBoundary(record.code);
    return boundary !== null && record.id < boundary;
  }

  /**
   * 查询某码的积分领取状态（供扫码验真页直接把按钮置为「已领取」，避免用户点击后才发现）
   * 与领取接口的拦截口径一致：
   * - buyPointClaimed：购买积分是否已被领取（isSold 为权威标记）
   * - salePointClaimed：销售奖励是否已被领取或挂起占用（有效/挂起记录且未被退货回收）
   */
  async getCodeClaimStatus(code: string) {
    const itemCode = await this.itemCodeCodeEntity.findOneBy({
      codeValue: code,
    });
    const buyPointClaimed = itemCode?.isSold === 1;

    let salePointClaimed = false;
    if (itemCode) {
      const saleRecords = await this.userAccountRecordEntity.find({
        where: { code, source: 'SALE_RECOMMEND' },
      });
      for (const record of saleRecords) {
        if (
          (record.status === 0 || record.status === 1) &&
          !(await this.isClaimReclaimed(record))
        ) {
          salePointClaimed = true;
          break;
        }
      }
    }

    return { buyPointClaimed, salePointClaimed };
  }

  // 临时把有赞积分注释掉，现在用户也在系统内积分
  // async addUserPointsByCode(userId: number, EncryptedCode: string) {
  //   const code = this.itemCodeBatchService.decryptCode(EncryptedCode);
  //   // 先判断code是否存在且是否已经售卖
  //   const itemCode = await this.itemCodeCodeEntity.findOneBy({
  //     codeValue: code,
  //   });
  //   if (!itemCode) {
  //     throw new CoolCommException('无效的积分码');
  //   } else if (itemCode.isSold) {
  //     throw new CoolCommException('该产品积分已被领取');
  //   }
  //   const product = await this.productProductEntity.findOneBy({
  //     id: itemCode.productId,
  //   });
  //   let buyPoint = product.buyPoint;
  //   const productPoint = await this.productPointEntity.findOneBy({
  //     productId: itemCode.productId,
  //     status: 1,
  //   });
  //   if (productPoint) {
  //     buyPoint = productPoint.buyPoint;
  //   }

  //   // 判断当前码的经销商和用户绑定的经销商是否一致
  //   const user = await this.userInfoEntity.findOneBy({
  //     id: userId,
  //   });
  //   if (!user) {
  //     throw new CoolCommException('用户不存在');
  //   }
  //   if (!user.dealerId && itemCode.isInStore) {
  //     user.dealerId = itemCode.currentDealerId;
  //     user.dealerName = itemCode.currentDealerName;
  //     await this.userInfoEntity.save(user);
  //   } else {
  //     if (user.dealerId !== itemCode.currentDealerId) {
  //       this.coolEventManager.emit('warning.create', {
  //         dealerId: 1, // 窜货预警处理单位都是总部
  //         warningType: 'CROSS_AREA',
  //         level: 1,
  //         detail: `产品码：${itemCode.codeValue}，用户绑定的经销商为${user.dealerName}，购买了归属经销商为${itemCode.currentDealerName}的产品`,
  //       });
  //     }
  //   }

  //   // 实际加积分
  //   await this.updateUserPointsInYz({
  //     userId,
  //     brandId: product.brandId,
  //     points: buyPoint,
  //     detail: {
  //       code: code,
  //       source: 'BUY_PRODUCT',
  //       description: product.name,
  //     },
  //   });

  //   // 临时屏蔽销售的积分逻辑
  //   // 找到与之相关的销售积分记录
  //   // const salerPoints = await this.userAccountRecordEntity.find({
  //   //   where: {
  //   //     code: code,
  //   //     source: 'SALE_RECOMMEND',
  //   //     status: 0,
  //   //   },
  //   //   order: {
  //   //     id: 'DESC',
  //   //   },
  //   // });
  //   // if (salerPoints.length > 0) {
  //   //   const salerPoint = salerPoints[0];
  //   //   // 将最近的销售积分记录增加积分并设置为已到账
  //   //   await this.updateUserPoints({
  //   //     userId: salerPoint.userId,
  //   //     appId,
  //   //     points: salerPoint.points,
  //   //   });
  //   //   salerPoint.status = 1; // 已到账
  //   //   await this.userAccountRecordEntity.save(salerPoint);
  //   //   // 将其余销售积分记录设置为已过期
  //   //   await this.userAccountRecordEntity.update(
  //   //     {
  //   //       code: code,
  //   //       source: 'SALE_RECOMMEND',
  //   //       status: 0,
  //   //     },
  //   //     {
  //   //       status: 2, // 已过期
  //   //     }
  //   //   );
  //   //   itemCode.recommenderId = salerPoint.userId; // 设置推荐人ID
  //   // }
  //   itemCode.soldTime = new Date();
  //   itemCode.isSold = 1; // 已售卖
  //   itemCode.buyerId = userId; // 设置购买人ID

  //   await this.itemCodeCodeEntity.save(itemCode);
  //   this.coolEventManager.emit('itemcode.code.sold', itemCode);
  //   return {
  //     code: itemCode.codeValue,
  //     points: buyPoint,
  //   };
  // }

  /**
   * 消费者扫码领取购买积分。
   * 并发安全：领取（锁码复查 → 加分 → 置已售出）在 claimBuyPointsInTx 的独立事务内原子完成，
   * 同一码被并发扫描时只有首个请求能通过，其余在锁内读到 isSold=1 被拒绝，杜绝重复领分。
   */
  async addUserPointsByCode(userId: number, EncryptedCode: string) {
    // 强制手机号：手机号是与后台导入积分账户关联的唯一凭证，未授权则拒绝领分（前端已在弹窗拦截，此处为后端兜底）
    const userInfo = await this.userInfoEntity.findOneBy({ id: userId });
    if (!userInfo) {
      throw new CoolCommException('用户不存在');
    }
    if (!userInfo.phone) {
      throw new CoolCommException(
        '请先授权手机号后，才能领取积分',
        PHONE_AUTH_REQUIRED
      );
    }
    // 美容师仅可领取自家门店产品的销售奖励，不开放用户积分领取（前端已不显示按钮，此处为后端兜底）
    if (userInfo.identity === 'expert') {
      throw new CoolCommException('美容师仅可领取自家门店产品的销售奖励');
    }
    const code = this.itemCodeBatchService.decryptCode(EncryptedCode);

    // ===== 阶段一：无锁读取与前置校验（快速失败，可能含外部接口，不持锁） =====
    const itemCode = await this.itemCodeCodeEntity.findOneBy({
      codeValue: code,
    });
    if (!itemCode) {
      throw new CoolCommException('无效的积分码');
    }
    // 找到 code 背后的产品
    const product = await this.productProductEntity.findOneBy({
      id: itemCode.productId,
    });
    if (!product) {
      throw new CoolCommException('产品不存在');
    }

    // 质量问题货品不可二次销售
    if (itemCode.isQualityIssue) {
      throw new CoolCommException('该产品存在质量问题，无法领取积分');
    }

    // 产品码是否已超过积分期限
    if (await this.confConfService.isProductCodeExpired(itemCode)) {
      throw new CoolCommException('该产品码已超过积分期限，无法领取积分');
    }

    // 快速失败（并发重复领取的权威拦截在阶段二锁内复查）
    if (itemCode.isSold === 1) {
      throw new CoolCommException('该产品积分已被领取');
    }

    // 收货异常挂起
    if (itemCode.exceptionPending === 1) {
      throw new CoolCommException(
        '该产品码处于收货异常挂起状态，暂不可领取积分'
      );
    }

    let buyPoint = product.buyPoint;
    let salePoint = product.salePoint;

    const productPoint = await this.productPointEntity.findOneBy({
      productId: itemCode.productId,
      status: 1,
    });
    if (productPoint) {
      buyPoint = productPoint.buyPoint;
      salePoint = productPoint.salePoint;
    }

    // 该码退货后复售、同一用户再次购买时允许重新领取（旧记录已被 RETURN 流水回收）
    const isExist = await this.userAccountRecordEntity.findOne({
      where: { userId, code, source: 'BUY_PRODUCT', status: 1 },
      order: { id: 'DESC' },
    });
    if (isExist && !(await this.isClaimReclaimed(isExist))) {
      throw new CoolCommException('该产品销售奖励已被领取');
    }

    // 按品牌账户维度检查窜货。
    // 账户不存在（用户首次扫码）时无历史门店归属可比对，直接跳过；
    // 新账户的门店绑定由下方加分落库时写入 currentDealerId。
    const brandAccount = await this.getAccountInfoByUserId(
      userId,
      product.brandId,
      itemCode.currentDealerId || undefined,
      itemCode.currentDealerName || undefined
    );
    if (
      brandAccount?.dealerId &&
      brandAccount.dealerId !== itemCode.currentDealerId
    ) {
      await this.warningWarningService.createWarning({
        dealerId: 1, // 窜货预警处理单位都是总部
        warningType: 'CROSS_AREA',
        level: 1,
        productName: product.name,
        detail: `产品码：${itemCode.codeValue}，品牌${product.brandId}账户绑定的经销商为${brandAccount.dealerName}，购买了归属经销商为${itemCode.currentDealerName}的产品`,
      });
    }

    // 电商产品：确认是否给绑定美容师派发销售积分（优先本地绑定，fallback 外部接口）
    let beauticianUserId: number | null = null;
    if (product.isEcommerce) {
      const boundAccount = await this.getUserBoundExpert(
        userId,
        product.brandId
      );
      if (boundAccount?.boundExpertId) {
        // 校验绑定美容师在 user_info 中确实存在，避免脏绑定派发给不存在的用户
        const boundUser = await this.userInfoEntity.findOneBy({
          id: boundAccount.boundExpertId,
        });
        if (boundUser) {
          beauticianUserId = boundAccount.boundExpertId;
        } else {
          console.error(
            '本地绑定美容师在 user_info 中不存在，跳过派发销售积分:',
            {
              boundExpertId: boundAccount.boundExpertId,
              brandId: product.brandId,
              userId,
            }
          );
        }
      } else {
        // 没有本地绑定，fallback 到外部 API（userInfo 已在方法开头按手机号强制校验时读取）
        if (userInfo?.phone) {
          const beauticianPhone = await this.getUserBindBeautician(
            userInfo.phone,
            product.brandId
          );
          if (beauticianPhone) {
            const localExpert = await this.getLocalExpertByPhone(
              beauticianPhone
            );
            if (localExpert) {
              const expertUser = await this.userInfoEntity.findOneBy({
                identityId: localExpert.id,
                identity: 'expert',
              });
              if (expertUser) {
                beauticianUserId = expertUser.id;
              }
            }
          }
        }
      }
    }

    // ===== 阶段二：原子领取（独立事务锁码，串行化并发，防重复领分） =====
    // 售出的库存扣减/拆箱/售出快照在事务内同步完成（原 emit('itemcode.code.sold') 事件为 fire-and-forget，失败会静默丢失）
    await this.claimBuyPointsInTx({
      userId,
      code,
      buyPoint,
      brandId: product.brandId,
      productName: product.name,
      dealerId: itemCode.currentDealerId || undefined,
      dealerName: itemCode.currentDealerName || undefined,
      phone: userInfo.phone,
    });

    // ===== 阶段三：领取已提交后的下发（不再持锁；失败不影响消费者已到账积分） =====
    // 售出的库存扣减/拆箱/售出快照已在 claimBuyPointsInTx 事务内同步完成
    //（原 emit('itemcode.code.sold') 事件为 fire-and-forget，失败会静默丢失）

    if (product.isEcommerce) {
      if (beauticianUserId) {
        const saleClaims = await this.userAccountRecordEntity.find({
          where: { code, source: 'SALE_RECOMMEND', status: 1 },
        });
        const boundary = await this.getReturnReclaimBoundary(code);
        const saleClaimed = saleClaims.some(
          r => boundary === null || r.id > boundary
        );
        if (!saleClaimed && salePoint > 0) {
          await this.distributeSalePointsToExpert(
            beauticianUserId,
            code,
            salePoint,
            product.name,
            product.brandId
          );
        }
      }
    } else {
      const isScoreLinked = await this.getBrandScoreLinked(product.brandId);
      if (isScoreLinked) {
        // 检查是否有挂起的销售积分记录（美容师先扫码）
        const pendingRecord = await this.userAccountRecordEntity.findOneBy({
          code,
          source: 'SALE_RECOMMEND',
          status: 0,
        });
        if (pendingRecord) {
          // 激活挂起记录：加积分到账户 + 改状态（事务+行锁，防止并发重复激活重复加分）
          // 挂起的是美容师的销售积分，激活失败不能影响消费者已到账的购买积分
          try {
            await this.activatePendingSalePoints(pendingRecord.id);
          } catch (error) {
            console.error(
              '激活挂起销售积分失败(不影响消费者积分):',
              error.message,
              { pendingRecordId: pendingRecord.id, code }
            );
          }
        }
      }
    }

    return {
      code: itemCode.codeValue,
      points: buyPoint,
    };
  }

  /**
   * 领取公共段①：锁码。该码所有领取操作的串行化点——会员端扫码领分与商城开放通道核销
   * 复用同一把 item_code 行锁（pessimistic_write，均在 SERIALIZABLE 事务内，定制方案 §6.3）
   */
  async lockCodeForClaim(
    queryRunner: QueryRunner,
    code: string
  ): Promise<ItemCodeCodeEntity> {
    const locked = await queryRunner.manager.findOne(ItemCodeCodeEntity, {
      where: { codeValue: code },
      lock: { mode: 'pessimistic_write' },
    });
    if (!locked) {
      throw new CoolCommException('无效的积分码');
    }
    return locked;
  }

  /**
   * 领取公共段②：锁内权威复查（并发时后到者在此读到已提交的 isSold=1 而拦截）。
   * 抛 ClaimBlockError（携带机器码），会员端消息与原实现一致
   */
  async recheckCodeClaimable(locked: ItemCodeCodeEntity): Promise<void> {
    if (locked.isSold === 1) {
      throw new ClaimBlockError('ALREADY_SOLD', '该产品积分已被领取');
    }
    if (locked.exceptionPending === 1) {
      throw new ClaimBlockError(
        'EXCEPTION_PENDING',
        '该产品码处于收货异常挂起状态，暂不可领取积分'
      );
    }
    if (locked.isQualityIssue) {
      throw new ClaimBlockError(
        'QUALITY_ISSUE',
        '该产品存在质量问题，无法领取积分'
      );
    }
  }

  /**
   * 领取公共段③：核销写——置已售出 + 扣库存 + 拆箱 + 售出快照 + 核销流水行
   * （定制方案 §6.3：每次核销一行，channel 区分商城/会员端，复售后重领会新增一行）
   * 商城路径 buyerUserId 为 null（本地无该会员），审计信息由 claim 行的 memberRef/phone 承载
   */
  async writeOffCodeInTx(
    queryRunner: QueryRunner,
    locked: ItemCodeCodeEntity,
    opts: {
      channel: 'mall' | 'member';
      buyerUserId?: number | null;
      operatorName?: string;
      claim: {
        claimId: string;
        claimRequestId?: string | null;
        memberRef?: string | null;
        phone?: string | null;
        points: number;
        productId?: number | null;
        expertBonus?: ItemCodeClaimEntity['expertBonus'];
      };
    }
  ): Promise<ItemCodeClaimEntity> {
    // 标记产品码为已售出
    locked.isSold = 1;
    locked.soldTime = new Date();
    locked.buyerId = opts.buyerUserId ?? null;
    await queryRunner.manager.save(ItemCodeCodeEntity, locked);

    // ===== 售出伴生写（同一事务内完成，替代原事件异步处理，避免静默丢失） =====

    // 1. 扣减码所在经销商库存（与原事件逻辑一致：每码固定扣 1）
    if (locked.currentDealerId != null && locked.productId != null) {
      await this.inventoryStockService.handleStockDecrease(
        locked.currentDealerId,
        locked.productId,
        1,
        '系统',
        '售出：' + locked.codeValue,
        queryRunner
      );
    }

    // 2. 售出箱内单品时同步"拆箱"：把所属整箱标记为已拆包（纯拆箱动作，不清 relatedBoxCode）
    // where 带 packStatus:1 天然幂等：已拆的箱不再覆盖
    if (locked.relatedBoxCode) {
      await queryRunner.manager.update(
        ItemCodePackLogEntity,
        {
          boxCode: locked.relatedBoxCode,
          status: 1, // 已确认的箱
          packStatus: 1, // 仅已打包的箱需拆；已拆或无效行不覆盖
        },
        {
          packStatus: 2, // 已拆包
          unpackTime: new Date(),
          unpackOperatorId: opts.buyerUserId ?? null,
          unpackOperatorName: opts.operatorName ?? '消费者扫码售出',
        }
      );
    }

    // 3. 记录售出快照（原事件异步落库同样会静默丢失）
    await queryRunner.manager.save(InventorySoldRecordsEntity, {
      codeValue: locked.codeValue,
      productId: locked.productId,
      productName: locked.productName,
      buyerId: locked.buyerId,
      brandId: locked.brandId,
      brandName: locked.brandName,
      catNumber: locked.catNumber,
      soldDealerId: locked.currentDealerId,
      soldDealerName: locked.currentDealerName,
      soldTime: new Date(),
    });

    // 4. 核销流水行（§6.3：每次核销一行）
    const claimRow = new ItemCodeClaimEntity();
    // 显式赋值：insert 后实体的 createTime 不会自动回填（对外 soldAt 取该值）
    claimRow.createTime = new Date();
    claimRow.claimId = opts.claim.claimId;
    claimRow.codeValue = locked.codeValue;
    claimRow.channel = opts.channel;
    claimRow.claimRequestId = opts.claim.claimRequestId ?? null;
    claimRow.memberRef = opts.claim.memberRef ?? null;
    claimRow.phone = opts.claim.phone ?? null;
    claimRow.points = opts.claim.points;
    claimRow.status = 'CLAIMED';
    claimRow.brandId = locked.brandId;
    claimRow.productId = opts.claim.productId ?? null;
    claimRow.expertBonus = opts.claim.expertBonus ?? null;
    await queryRunner.manager.save(ItemCodeClaimEntity, claimRow);

    return claimRow;
  }

  /**
   * 消费者扫码领分的原子领取：同一事务内「锁 item_code → 复查未售出/异常挂起/质量问题 → 本地加分 → 核销写」。
   * 并发扫同一码时只有首个请求能拿到 item_code 行锁通过复查；其余在锁释放后读到已提交的 isSold=1 被拒绝。
   * 定制方案 §6.3 拆分后：本方法=核销段（lockCodeForClaim/recheckCodeClaimable/writeOffCodeInTx）
   * + 本地加分段（awardUserPointsInTx）；商城开放通道只走核销段（见 mall/service/open/code.ts）。
   */
  @CoolTransaction({ isolation: 'SERIALIZABLE' })
  async claimBuyPointsInTx(
    {
      userId,
      code,
      buyPoint,
      brandId,
      productName,
      dealerId,
      dealerName,
      phone,
    }: {
      userId: number;
      code: string;
      buyPoint: number;
      brandId: number;
      productName: string;
      dealerId?: number;
      dealerName?: string;
      phone?: string;
    },
    queryRunner?: QueryRunner
  ): Promise<ItemCodeCodeEntity> {
    // 锁码：该码所有领取操作的串行化点（商城核销复用同一把锁）
    const locked = await this.lockCodeForClaim(queryRunner, code);
    // 锁内权威复查
    await this.recheckCodeClaimable(locked);

    // M3-R 首次判定（加分前查同事务视图，本条加分记录尚未落库）：
    // 该用户此前无有效购买积分流水 = 首次领取。并发同用户领不同码存在极小竞态窗口
    // （不同码不同行锁），可接受——最坏两条都标记首次，各建一次新客回访。
    let isFirst = false;
    if (queryRunner) {
      const priorClaims = await queryRunner.manager.count(UserAccountRecordEntity, {
        where: { userId, source: 'BUY_PRODUCT', status: 1 },
      });
      isFirst = priorClaims === 0;
    }

    // 用户积分到账（本地加分段；账户不存在时按扫码领分入口创建并绑定门店）
    await this.awardUserPointsInTx(queryRunner, {
      userId,
      points: buyPoint,
      allowCreate: true,
      detail: {
        code: code,
        source: 'BUY_PRODUCT',
        description: productName,
        brandId: brandId,
      },
      dealerId,
      dealerName,
    });

    // 核销写：置已售出 + 扣库存 + 拆箱 + 售出快照 + 核销流水（channel=member）
    await this.writeOffCodeInTx(queryRunner, locked, {
      channel: 'member',
      buyerUserId: userId,
      claim: {
        claimId: `m_${randomUUID().replace(/-/g, '')}`,
        memberRef: String(userId),
        phone: phone ?? null,
        points: buyPoint,
      },
    });

    // M3-R 顾客类事件（与核销同事务落发件箱行，业务回滚事件行同回滚）：
    // customer.points_claimed 恒发；首次领取同事务再发 customer.points_claimed_first。
    // 契约键表见 mall/open_mall_contract OUTBOX_PAYLOAD_CONTRACT（两仓 SSOT，一字不差）。
    // 范围标记照货事件同款：码归属门店 dealerExternalId + [同 id] 路径。
    if (queryRunner) {
      const payload = {
        brandId: brandId,
        phone: phone ?? '',
        isFirst,
        productId: locked.productId,
        productName,
        dealerExternalId: locked.currentDealerId,
        dealerPath: locked.currentDealerId != null ? [locked.currentDealerId] : [],
      };
      await this.mallOutboxService.emit({
        type: OUTBOX_EVENT_TYPES.CUSTOMER_POINTS_CLAIMED,
        payload,
        brandId,
        relatedType: 'item_code_code',
        relatedId: locked.id,
        dedupeKey: `points-claimed-${userId}-${code}`,
        queryRunner,
      });
      if (isFirst) {
        await this.mallOutboxService.emit({
          type: OUTBOX_EVENT_TYPES.CUSTOMER_POINTS_CLAIMED_FIRST,
          payload: { ...payload, isFirst: true },
          brandId,
          relatedType: 'item_code_code',
          relatedId: locked.id,
          dedupeKey: `points-claimed-first-${userId}-${code}`,
          queryRunner,
        });
      }
    }

    return locked;
  }

  /**
   * 获取品牌级积分关联模式配置
   */
  private async getBrandScoreLinked(brandId: number): Promise<number> {
    const brandConf = await this.brandConfEntity.findOneBy({ brandId });
    return brandConf?.isScoreLinked ?? 0;
  }

  /**
   * 美容师扫码领取销售积分。
   * 并发安全：同一码的销售积分只允许一份有效领取/挂起，判定在 claimSalePointsInTx 的
   * 独立事务内以 item_code 行锁串行化，并发重复扫码只有一个通过复查。
   */
  async addSalerPointsByCode(userId: number, EncryptedCode: string) {
    // 强制手机号：美容师领销售奖励同样要求已授权手机号（前端弹窗拦截，此处后端兜底）
    const userInfo = await this.userInfoEntity.findOneBy({ id: userId });
    if (!userInfo) {
      throw new CoolCommException('用户不存在');
    }
    if (!userInfo.phone) {
      throw new CoolCommException(
        '请先授权手机号后，才能领取销售奖励',
        PHONE_AUTH_REQUIRED
      );
    }
    const code = this.itemCodeBatchService.decryptCode(EncryptedCode);

    // ===== 阶段一：无锁读取与前置校验（快速失败，不持锁） =====
    const itemCode = await this.itemCodeCodeEntity.findOneBy({
      codeValue: code,
    });
    if (!itemCode) {
      throw new CoolCommException('无效的积分码');
    }
    // 找到 code 背后的产品
    const product = await this.productProductEntity.findOneBy({
      id: itemCode.productId,
    });
    if (!product) {
      throw new CoolCommException('产品不存在');
    }

    // 质量问题货品不可二次销售
    if (itemCode.isQualityIssue) {
      throw new CoolCommException('该产品存在质量问题，无法领取销售积分');
    }

    // 产品码是否已超过积分期限
    if (await this.confConfService.isProductCodeExpired(itemCode)) {
      throw new CoolCommException('该产品码已超过积分期限，无法领取销售积分');
    }

    // 销售奖励仅限美容师领取（前端仅美容师显示按钮，此处为后端兜底，防绕过前端直调接口）。
    // 门店归属限制：电商产品码不经过门店流转，美容师均可领取，不受归属门店限制；
    // 非电商产品仅限自家门店（码当前归属经销商），门店不一致（含码未归属门店）时拒绝
    const expertId = Number(userInfo.identityId);
    if (
      userInfo.identity !== 'expert' ||
      !Number.isInteger(expertId) ||
      expertId <= 0
    ) {
      throw new CoolCommException('仅美容师可领取销售奖励');
    }
    if (!product.isEcommerce) {
      const expert = await this.userExpertEntity.findOneBy({ id: expertId });
      if (!expert?.dealerId || expert.dealerId !== itemCode.currentDealerId) {
        throw new CoolCommException('仅可领取自家门店产品的销售奖励');
      }
    }

    let salePoint = product.salePoint;
    const productPoint = await this.productPointEntity.findOneBy({
      productId: itemCode.productId,
      status: 1,
    });
    if (productPoint) {
      salePoint = productPoint.salePoint;
    }

    // ===== 阶段二：原子领取/挂起（独立事务锁码，锁内复查后到者被拦截） =====
    const result = await this.claimSalePointsInTx({
      userId,
      code,
      salePoint,
      brandId: product.brandId,
      productName: product.name,
      isEcommerce: !!product.isEcommerce,
      isScoreLinked: (await this.getBrandScoreLinked(product.brandId)) === 1,
    });

    if (result.pending) {
      return {
        code: itemCode.codeValue,
        points: salePoint,
        status: 'pending',
      };
    }
    return {
      code: itemCode.codeValue,
      points: salePoint,
    };
  }

  /**
   * 销售积分的原子领取/挂起。同一事务内锁 item_code 作串行化点，锁内复查：
   * - 电商产品：同一码销售积分只允许一份有效领取（无论哪个美容师），直接到账；
   * - 关联模式且消费者未扫码：只允许一条挂起，其余美容师被拦截；
   * - 关联模式·消费者已扫码 / 独立模式：直接到账。
   */
  @CoolTransaction({ isolation: 'SERIALIZABLE' })
  async claimSalePointsInTx(
    {
      userId,
      code,
      salePoint,
      brandId,
      productName,
      isEcommerce,
      isScoreLinked,
    }: {
      userId: number;
      code: string;
      salePoint: number;
      brandId: number;
      productName: string;
      isEcommerce: boolean;
      isScoreLinked: boolean;
    },
    queryRunner?: QueryRunner
  ): Promise<{ pending?: boolean }> {
    // 锁码：该码所有领取/挂起操作的串行化点
    const locked = await queryRunner.manager.findOne(ItemCodeCodeEntity, {
      where: { codeValue: code },
      lock: { mode: 'pessimistic_write' },
    });
    if (!locked) {
      throw new CoolCommException('无效的积分码');
    }
    if (locked.isQualityIssue) {
      throw new CoolCommException('该产品存在质量问题，无法领取销售积分');
    }

    // 锁内复查：同一美容师同码已有有效领取（旧记录已被退货回收则不阻挡）
    const isExist = await this.userAccountRecordEntity.findOne({
      where: { userId, code, source: 'SALE_RECOMMEND', status: 1 },
      order: { id: 'DESC' },
    });
    if (isExist && !(await this.isClaimReclaimed(isExist))) {
      throw new CoolCommException('该产品销售奖励已被领取');
    }

    if (isEcommerce) {
      // ======== 电商产品逻辑：同一码销售积分只允许领取一次（无论哪个美容师） ========
      const saleClaims = await this.userAccountRecordEntity.find({
        where: { code, source: 'SALE_RECOMMEND', status: 1 },
      });
      const boundary = await this.getReturnReclaimBoundary(code);
      const codeClaimed = saleClaims.some(
        r => boundary === null || r.id > boundary
      );
      if (codeClaimed) {
        throw new CoolCommException('该产品销售奖励已被领取');
      }
      await this.awardUserPointsInTx(queryRunner, {
        userId,
        points: salePoint,
        allowCreate: true,
        pool: 1,
        detail: {
          code,
          source: 'SALE_RECOMMEND',
          description: productName,
          brandId,
        },
      });
    } else if (isScoreLinked) {
      // ======== 关联模式 ========
      const buyerRecord = await queryRunner.manager.findOne(
        UserAccountRecordEntity,
        {
          where: { code, source: 'BUY_PRODUCT', status: 1 },
        }
      );

      if (!buyerRecord) {
        // 创建挂起记录前，检查该码是否已有其他美容师的挂起/有效领取记录
        const existingSaleRecords = await this.userAccountRecordEntity.find({
          where: { code, source: 'SALE_RECOMMEND' },
        });
        const pendingBoundary = await this.getReturnReclaimBoundary(code);
        // 仅挂起中(0)、或未被退货回收的有效领取(1)才阻挡；
        // 已失效(2，被取代的推荐/退货作废的挂起)不阻挡复售后重新推荐
        const codePendingExist = existingSaleRecords.some(
          r =>
            r.status === 0 ||
            (r.status === 1 &&
              (pendingBoundary === null || r.id > pendingBoundary))
        );
        if (codePendingExist) {
          throw new CoolCommException('该产品销售奖励已被领取');
        }

        const userInfo = await queryRunner.manager.findOne(UserInfoEntity, {
          where: { id: userId },
        });
        const record = new UserAccountRecordEntity();
        record.userId = userId;
        record.phone = userInfo?.phone || '';
        record.points = salePoint;
        record.type = 0;
        record.source = 'SALE_RECOMMEND';
        record.description = productName;
        record.brandId = brandId;
        record.code = code;
        record.status = 0; // 未到账（挂起）
        record.pool = 1; // 销售积分挂起记录标记销售池，激活时加进 salePoints
        await queryRunner.manager.save(UserAccountRecordEntity, record);

        return { pending: true };
      }
      // 消费者已扫码 → 正常到账
      await this.awardUserPointsInTx(queryRunner, {
        userId,
        points: salePoint,
        allowCreate: true,
        pool: 1,
        detail: {
          code,
          source: 'SALE_RECOMMEND',
          description: productName,
          brandId,
        },
      });
    } else {
      // ======== 独立模式：直接到账 ========
      await this.awardUserPointsInTx(queryRunner, {
        userId,
        points: salePoint,
        allowCreate: true,
        pool: 1,
        detail: {
          code,
          source: 'SALE_RECOMMEND',
          description: productName,
          brandId,
        },
      });
    }
    return {};
  }

  /**
   * 获取用户在某品牌的本地绑定美容师ID
   * 绑定关系属于用户账户（accountType=0）
   * @param userId 用户ID
   * @param brandId 品牌ID
   * @returns 绑定的 UserAccountEntity 或 null
   */
  async getUserBoundExpert(
    userId: number,
    brandId: number
  ): Promise<UserAccountEntity | null> {
    const account = await this.userAccountEntity.findOne({
      where: {
        userId,
        brandId,
        accountType: 0,
        boundExpertId: Not(IsNull() as any),
      },
    });
    return account || null;
  }

  /**
   * 设置用户在某品牌的绑定美容师（绑定关系写在用户账户 accountType=0 上）
   */
  async setUserBoundExpert(
    userId: number,
    brandId: number,
    expertId: number,
    expertName: string
  ): Promise<void> {
    // 用显式单行查询而非兼容合并视图，确保写回用户账户行
    const account = await this.userAccountEntity.findOneBy({
      userId,
      brandId,
      accountType: 0,
    });
    if (!account) {
      throw new CoolCommException(
        '该用户在该品牌下暂无客户账户，请先在品牌客户中创建账户后再绑定美容师'
      );
    }
    account.boundExpertId = expertId;
    account.boundExpertName = expertName;
    await this.userAccountEntity.save(account);
  }

  /**
   * 获取用户绑定的美容师信息(从外部接口)
   * @param memberPhone 用户手机号
   * @param brandId 品牌ID，用于查找品牌级 API 渠道标识
   * @returns 美容师手机号或null
   */
  private async getUserBindBeautician(
    memberPhone: string,
    brandId?: number
  ): Promise<string | null> {
    // 测试环境不调用外部接口，避免把手机号带出去
    if (isStaging()) {
      return null;
    }
    try {
      // 从品牌配置中获取绑定查询接口渠道标识
      let channel = 'meishifen'; // 默认值
      if (brandId) {
        const brandConf = await this.brandConfEntity.findOneBy({ brandId });
        if (brandConf?.boundApiChannel) {
          channel = brandConf.boundApiChannel;
        }
      }
      const apiUrl = `https://adminapi.luolifen.cn/member/weiXin/wx/getUserBindBeautianByPhone/flag-channel/${channel}?memberPhone=${memberPhone}`;

      const response = await axios.get(apiUrl, {
        timeout: 5000, // 5秒超时
      });

      // 检查返回状态
      if (
        response.data &&
        response.data.code === 200 &&
        response.data.status === 1
      ) {
        const beauticianData = response.data.data;
        if (beauticianData && beauticianData.phone) {
          return beauticianData.phone;
        }
      }

      return null;
    } catch (error) {
      // 记录错误日志,但不阻断主流程
      console.error('获取用户绑定美容师信息失败:', error.message);
      return null;
    }
  }

  /**
   * 通过手机号匹配本地美容师
   * @param phone 美容师手机号
   * @returns 美容师实体或null
   */
  private async getLocalExpertByPhone(
    phone: string
  ): Promise<UserExpertEntity | null> {
    try {
      const expert = await this.userExpertEntity.findOne({
        where: {
          phone: phone,
          status: 1, // 启用状态
        },
      });

      return expert || null;
    } catch (error) {
      console.error('查询本地美容师失败:', error.message);
      return null;
    }
  }

  /**
   * 给美容师派发销售积分
   * @param expertId 美容师ID
   * @param code 产品码
   * @param salePoint 销售积分
   * @param productName 产品名称
   */
  private async distributeSalePointsToExpert(
    expertId: number,
    code: string,
    salePoint: number,
    productName: string,
    brandId: number
  ): Promise<void> {
    try {
      await this.updateUserPointsLocal({
        userId: expertId,
        points: salePoint,
        allowCreate: true,
        pool: 1,
        detail: {
          code: code,
          source: 'SALE_RECOMMEND',
          description: productName,
          brandId: brandId,
        },
      });

      console.log(`成功给美容师(ID:${expertId})派发销售积分:${salePoint}`);
    } catch (error) {
      console.error('给美容师派发销售积分失败:', error.message);
      // 不抛出异常,避免影响用户领取购买积分
    }
  }
}
function NOT(
  arg0: number
): number | import('typeorm').FindOperator<number> | undefined {
  throw new Error('Function not implemented.');
}
