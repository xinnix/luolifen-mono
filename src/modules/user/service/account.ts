import { Init, Inject, Provide } from '@midwayjs/core';
import { BaseService, CoolCommException, CoolTransaction } from '@cool-midway/core';
import { Equal, Repository, Not, In, IsNull, QueryRunner } from 'typeorm';
import { InjectEntityModel } from '@midwayjs/typeorm';
import axios from 'axios';
import { UserAccountEntity } from '../entity/account';
import { UserAccountRecordEntity } from '../entity/accountRecord';
import { ItemCodeCodeEntity } from '../../itemcode/entity/code';
import { ProductProductEntity } from '../../product/entity/product';
import { ProductPointEntity } from '../../product/entity/point';
import { BrandConfEntity } from '../../brand/entity/conf';
import { BrandBrandEntity } from '../../brand/entity/brand';
import { UserWxEntity } from '../entity/wx';
import { UserInfoEntity } from '../entity/info';
import { UserExpertEntity } from '../entity/expert';
import { ConfConfEntity } from '../../globalConf/entity/conf';
import { ConfConfService } from '../../globalConf/service/conf';
import { DealerDealerEntity } from '../../dealer/entity/dealer';
import { BaseSysUserEntity } from '../../base/entity/sys/user';
import { ItemCodeBatchService } from '../../itemcode/service/batch';
import { YouzanService } from './youzan';
import { UserYzEntity } from '../entity/yz';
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
  itemCodeBatchService: ItemCodeBatchService;

  @Inject()
  youzanService: YouzanService;

  @Inject()
  ctx;

  async getAccountInfoByUserId(
    userId: number,
    brandId?: number,
    dealerId?: number,
    dealerName?: string
  ): Promise<UserAccountEntity | null> {
    if (!brandId) {
      throw new CoolCommException('缺少品牌ID');
    }
    const res = await this.userAccountEntity.findOneBy({
      userId: userId,
      brandId: brandId,
    });
    if (!res) {
      // 只读查询，不在此创建账户。
      // 账户只允许在「扫码领取积分」或「后台创建客户」两个入口落库；
      // 首次扫码的账户由 updateUserPointsLocal 的锁定加分流程创建（并绑定门店）。
      return null;
    }
    // 如果账户已存在但尚未绑定门店，且有门店信息可绑定
    if (!res.dealerId && dealerId) {
      res.dealerId = dealerId;
      res.dealerName = dealerName;
      await this.userAccountEntity.save(res);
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
   * 获取用户所有品牌的积分账户（按累计积分倒序，带品牌名称/logo）
   */
  async getAccountListByUserId(userId: number) {
    const accounts = await this.userAccountEntity.find({
      where: { userId },
      order: { totalPoints: 'DESC' },
    });
    if (!accounts.length) return [];
    const brands = await this.brandBrandEntity.find({
      where: { id: In(accounts.map((a) => a.brandId)) },
    });
    const brandMap = new Map(brands.map((b) => [b.id, b]));
    return accounts.map((a) => {
      const brand = brandMap.get(a.brandId);
      return {
        id: a.id,
        userId: a.userId,
        brandId: a.brandId,
        phone: a.phone,
        currentPoints: a.currentPoints,
        totalPoints: a.totalPoints,
        brandName: brand?.name || '',
        brandLogo: brand?.logo || '',
      };
    });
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
    // 重复校验：同一品牌下同一手机号唯一（无论是否已关联）
    const exists = await this.userAccountEntity.findOne({
      where: { phone, brandId },
    });
    if (exists) {
      throw new CoolCommException('该手机号在此品牌下已有账户');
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
    }: {
      userId: number;
      points: number;
      detail?: any;
      /** 账户不存在时是否允许新建（仅「扫码领取积分」的加分流程放开；扣减与后台调整要求账户已存在） */
      allowCreate?: boolean;
      /** 新建账户时绑定的门店归属（扫码领取购买积分时传码当前门店） */
      dealerId?: number;
      dealerName?: string;
    },
    queryRunner?: QueryRunner
  ) {
    try {
      const brandId = detail?.brandId;
      if (!brandId) {
        throw new CoolCommException('积分操作缺少品牌ID');
      }
      //找到User
      const userInfo = await this.userInfoEntity.findOneBy({
        id: userId,
      });
      if (!userInfo) {
        throw new CoolCommException('用户不存在');
      }

      // 事务内悲观锁累加积分（同一行并发时串行化，且读到最新余额）
      await this.addPointsToAccountWithLock(
        queryRunner,
        userId,
        brandId,
        points,
        userInfo.phone || '',
        { allowCreate, dealerId, dealerName }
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
      userAccountRecord.status = 1;
      await queryRunner.manager.save(UserAccountRecordEntity, userAccountRecord);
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
    opts: { allowCreate?: boolean; dealerId?: number; dealerName?: string } = {}
  ) {
    let account = await queryRunner.manager.findOne(UserAccountEntity, {
      where: { userId, brandId },
      lock: { mode: 'pessimistic_write' },
    });
    if (!account) {
      // 账户创建只允许「扫码领取积分」的加分流程（allowCreate=true）发生；
      // 扣减积分（points<0）与后台调整等场景要求账户已存在，不在此新建
      if (!opts.allowCreate || points < 0) {
        throw new CoolCommException('该用户在该品牌下暂无积分账户');
      }
      // 首次建立账户（同时绑定码当前门店归属，供后续窜货检测）
      account = new UserAccountEntity();
      account.userId = userId;
      account.brandId = brandId;
      account.phone = phone;
      account.dealerId = opts.dealerId ?? null;
      account.dealerName = opts.dealerName ?? null;
      account.currentPoints = 0;
      account.totalPoints = 0;
    }
    account.currentPoints += points;
    if (points > 0) {
      account.totalPoints += points;
    }
    await queryRunner.manager.save(UserAccountEntity, account);
  }

  /**
   * 事务内扣减积分（退货回收用，允许余额为负）。
   * 调用方必须已开启事务并传入 queryRunner；与 addPointsToAccountWithLock 对称：
   * 悲观行锁 -> 扣减（不拦截负余额）-> 写一条逆向流水（source=RETURN）。
   * @param points 需扣减的积分数（正数）
   */
  async deductUserPointsInTransaction(
    {
      userId,
      points,
      detail,
    }: {
      userId: number;
      points: number;
      detail?: any;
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
    let account = await queryRunner.manager.findOne(UserAccountEntity, {
      where: { userId, brandId },
      lock: { mode: 'pessimistic_write' },
    });
    if (!account) {
      // 退货回收只对已发过分的账户生效，不在此兜底创建账户（账户创建只允许扫码领分/后台创建客户）
      throw new CoolCommException('该用户在该品牌下不存在积分账户，无法扣减积分');
    }
    account.currentPoints -= points; // 允许为负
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
    record.description = detail.description || '';
    record.brandId = brandId;
    record.status = 1;
    await queryRunner.manager.save(UserAccountRecordEntity, record);

    return { currentPoints: account.currentPoints };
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
      { allowCreate: true }
    );
    pendingRecord.status = 1;
    pendingRecord.updateTime = new Date();
    await queryRunner.manager.save(UserAccountRecordEntity, pendingRecord);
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

  async addUserPointsByCode(userId: number, EncryptedCode: string) {
    const code = this.itemCodeBatchService.decryptCode(EncryptedCode);
    // 先判断code是否存在切是否已经售卖
    const itemCode = await this.itemCodeCodeEntity.findOneBy({
      codeValue: code,
    });
    if (!itemCode) {
      throw new CoolCommException('无效的积分码');
    }
    // 找到code背后的产品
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

    const isExist = await this.userAccountRecordEntity.findOne({
      where: { userId, code, source: 'BUY_PRODUCT', status: 1 },
      order: { id: 'DESC' },
    });
    // 该码退货后复售、同一用户再次购买时允许重新领取（旧记录已被 RETURN 流水回收）
    if (isExist && !(await this.isClaimReclaimed(isExist))) {
      throw new CoolCommException('该产品销售奖励已被领取');
    }

    // 检查码是否已售出
    if (itemCode.isSold === 1) {
      throw new CoolCommException('该产品积分已被领取');
    }

    // 检查码是否处于收货异常挂起状态
    if (itemCode.exceptionPending === 1) {
      throw new CoolCommException('该产品码处于收货异常挂起状态，暂不可领取积分');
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
      this.coolEventManager.emit('warning.create', {
        dealerId: 1, // 窜货预警处理单位都是总部
        warningType: 'CROSS_AREA',
        level: 1,
        detail: `产品码：${itemCode.codeValue}，品牌${product.brandId}账户绑定的经销商为${brandAccount.dealerName}，购买了归属经销商为${itemCode.currentDealerName}的产品`,
      });
    }

    // 根据产品类型走不同积分逻辑
    if (product.isEcommerce) {
      // ======== 电商产品逻辑 ========
      // 用户扫码 → 用户到账购买积分
      await this.updateUserPointsLocal({
        userId,
        points: buyPoint,
        allowCreate: true,
        detail: {
          code: code,
          source: 'BUY_PRODUCT',
          description: product.name,
          brandId: product.brandId,
        },
        dealerId: itemCode.currentDealerId || undefined,
        dealerName: itemCode.currentDealerName || undefined,
      });

      // 标记产品码为已售出
      itemCode.isSold = 1;
      itemCode.soldTime = new Date();
      itemCode.buyerId = userId;
      await this.itemCodeCodeEntity.save(itemCode);

      // 触发产品码售出事件
      this.coolEventManager.emit('itemcode.code.sold', itemCode);

      // 检查用户是否有绑定美容师 → 自动派发销售积分（优先查本地绑定）
      let beauticianUserId: number | null = null;

      const boundAccount = await this.getUserBoundExpert(userId, product.brandId);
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
            { boundExpertId: boundAccount.boundExpertId, brandId: product.brandId, userId }
          );
        }
      } else {
        // 没有本地绑定，fallback 到外部 API
        const userInfo = await this.userInfoEntity.findOneBy({ id: userId });
        if (userInfo?.phone) {
          const beauticianPhone = await this.getUserBindBeautician(userInfo.phone, product.brandId);
          if (beauticianPhone) {
            const localExpert = await this.getLocalExpertByPhone(beauticianPhone);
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

      if (beauticianUserId) {
        const saleClaims = await this.userAccountRecordEntity.find({
          where: { code, source: 'SALE_RECOMMEND', status: 1 },
        });
        const boundary = await this.getReturnReclaimBoundary(code);
        const saleClaimed = saleClaims.some(
          (r) => boundary === null || r.id > boundary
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
      // ======== 非电商产品（读取品牌级配置） ========
      const isScoreLinked = await this.getBrandScoreLinked(product.brandId);

      if (isScoreLinked) {
        // 关联模式：先给消费者正常到账
        await this.updateUserPointsLocal({
          userId,
          points: buyPoint,
          allowCreate: true,
          detail: {
            code: code,
            source: 'BUY_PRODUCT',
            description: product.name,
            brandId: product.brandId,
          },
          dealerId: itemCode.currentDealerId || undefined,
          dealerName: itemCode.currentDealerName || undefined,
        });

        // 标记产品码为已售出
        itemCode.isSold = 1;
        itemCode.soldTime = new Date();
        itemCode.buyerId = userId;
        await this.itemCodeCodeEntity.save(itemCode);

        // 触发产品码售出事件
        this.coolEventManager.emit('itemcode.code.sold', itemCode);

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
      } else {
        // 独立模式：各自独立获取积分
        await this.updateUserPointsLocal({
          userId,
          points: buyPoint,
          allowCreate: true,
          detail: {
            code: code,
            source: 'BUY_PRODUCT',
            description: product.name,
            brandId: product.brandId,
          },
          dealerId: itemCode.currentDealerId || undefined,
          dealerName: itemCode.currentDealerName || undefined,
        });

        // 标记产品码为已售出
        itemCode.isSold = 1;
        itemCode.soldTime = new Date();
        itemCode.buyerId = userId;
        await this.itemCodeCodeEntity.save(itemCode);

        // 触发产品码售出事件
        this.coolEventManager.emit('itemcode.code.sold', itemCode);
      }
    }

    return {
      code: itemCode.codeValue,
      points: buyPoint,
    };
  }

  /**
   * 获取品牌级积分关联模式配置
   */
  private async getBrandScoreLinked(brandId: number): Promise<number> {
    const brandConf = await this.brandConfEntity.findOneBy({ brandId });
    return brandConf?.isScoreLinked ?? 0;
  }

  async addSalerPointsByCode(userId: number, EncryptedCode: string) {
    const code = this.itemCodeBatchService.decryptCode(EncryptedCode);
    // 先判断code是否存在切是否已经售卖
    const itemCode = await this.itemCodeCodeEntity.findOneBy({
      codeValue: code,
    });
    if (!itemCode) {
      throw new CoolCommException('无效的积分码');
    }
    // 找到code背后的产品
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

    let salePoint = product.salePoint;

    const productPoint = await this.productPointEntity.findOneBy({
      productId: itemCode.productId,
      status: 1,
    });
    if (productPoint) {
      salePoint = productPoint.salePoint;
    }

    const isExist = await this.userAccountRecordEntity.findOne({
      where: { userId, code, source: 'SALE_RECOMMEND', status: 1 },
      order: { id: 'DESC' },
    });
    // 该码退货后复售、同一美容师再次推荐时允许重新领取（旧记录已被 RETURN 流水回收）
    if (isExist && !(await this.isClaimReclaimed(isExist))) {
      throw new CoolCommException('该产品销售奖励已被领取');
    }

    // 根据产品类型走不同积分逻辑
    if (product.isEcommerce) {
      // ======== 电商产品逻辑 ========
      // 美容师任何时候扫码都直接到账（会员再扫也得积分）
      // 但同一码的销售积分只允许被领取一次（无论哪个美容师）
      const saleClaims = await this.userAccountRecordEntity.find({
        where: { code, source: 'SALE_RECOMMEND', status: 1 },
      });
      const boundary = await this.getReturnReclaimBoundary(code);
      const codeClaimed = saleClaims.some(
        (r) => boundary === null || r.id > boundary
      );
      if (codeClaimed) {
        throw new CoolCommException('该产品销售奖励已被领取');
      }
    } else {
      // ======== 非电商产品（读取品牌级配置） ========
      const isScoreLinked = await this.getBrandScoreLinked(product.brandId);

      if (isScoreLinked) {
        // 关联模式：检查消费者是否已扫码
        const buyerRecord = await this.userAccountRecordEntity.findOneBy({
          code,
          source: 'BUY_PRODUCT',
          status: 1,
        });

        if (!buyerRecord) {
          // 创建挂起记录前，检查该码是否已有其他用户的挂起/已领取记录
          const existingSaleRecords = await this.userAccountRecordEntity.find({
            where: { code, source: 'SALE_RECOMMEND' },
          });
          const pendingBoundary = await this.getReturnReclaimBoundary(code);
          // 仅挂起中(0)、或未被退货回收的有效领取(1)才阻挡；
          // 已失效(2，被取代的推荐/退货作废的挂起)不阻挡复售后重新推荐
          const codePendingExist = existingSaleRecords.some(
            (r) =>
              r.status === 0 ||
              (r.status === 1 &&
                (pendingBoundary === null || r.id > pendingBoundary))
          );
          if (codePendingExist) {
            throw new CoolCommException('该产品销售奖励已被领取');
          }

          const userInfo = await this.userInfoEntity.findOneBy({ id: userId });
          const record = new UserAccountRecordEntity();
          record.userId = userId;
          record.phone = userInfo?.phone || '';
          record.points = salePoint;
          record.type = 0;
          record.source = 'SALE_RECOMMEND';
          record.description = product.name;
          record.brandId = product.brandId;
          record.code = code;
          record.status = 0; // 未到账（挂起）
          await record.save();

          return {
            code: itemCode.codeValue,
            points: salePoint,
            status: 'pending',
          };
        }
        // 消费者已扫码 → 正常到账（继续走原有流程）
      }
      // 独立模式 or 消费者已扫码 → 直接到账
    }

    await this.updateUserPointsLocal({
      userId,
      points: salePoint,
      allowCreate: true,
      detail: {
        code: code,
        source: 'SALE_RECOMMEND',
        description: product.name,
        brandId: product.brandId,
      },
    });
    return {
      code: itemCode.codeValue,
      points: salePoint,
    };
  }

  /**
   * 获取用户在某品牌的本地绑定美容师ID
   * @param userId 用户ID
   * @param brandId 品牌ID
   * @returns 绑定的 UserAccountEntity 或 null
   */
  async getUserBoundExpert(userId: number, brandId: number): Promise<UserAccountEntity | null> {
    const account = await this.userAccountEntity.findOne({
      where: { userId, brandId, boundExpertId: Not(IsNull() as any) },
    });
    return account || null;
  }

  /**
   * 设置用户在某品牌的绑定美容师
   */
  async setUserBoundExpert(userId: number, brandId: number, expertId: number, expertName: string): Promise<void> {
    const account = await this.getAccountInfoByUserId(userId, brandId);
    if (!account) {
      throw new CoolCommException('该用户在该品牌下暂无积分账户，请先在品牌客户中创建账户后再绑定美容师');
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
