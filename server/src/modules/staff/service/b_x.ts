import { Provide, Inject } from '@midwayjs/core';
import { CoolCommException } from '@cool-midway/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { Repository, Equal } from 'typeorm';
import { StaffGuardService } from './guard';
import { StaffScope } from './scope';
import { DealerDealerEntity } from '../../dealer/entity/dealer';
import { UserExpertEntity } from '../../user/entity/expert';
import { UserGuideEntity } from '../../user/entity/guide';
import { UserGuidePerformanceRecordEntity } from '../../user/entity/guidePerformanceRecord';
import { UserGuidePerformanceService } from '../../user/service/performance';
import { CouponService } from '../../coupon/service/coupon';
import { UserAccountService } from '../../user/service/account';
import { UserInfoEntity } from '../../user/entity/info';
import { ItemCodeCodeEntity } from '../../itemcode/entity/code';
import { ProductProductEntity } from '../../product/entity/product';
import { StaffProvisionService } from './provision';

/**
 * 接住清单的员工路由服务(拆分方案 §5.5)
 *
 * 业绩登记、美容师注册、产品手册。所有范围判定都来自员工 token 解析出的 StaffScope,
 * 请求体里的 dealerId、guideId、expertId 一律不信。
 */
@Provide()
export class StaffBXService {
  @InjectEntityModel(DealerDealerEntity)
  dealerEntity: Repository<DealerDealerEntity>;

  @InjectEntityModel(UserExpertEntity)
  expertEntity: Repository<UserExpertEntity>;

  @InjectEntityModel(UserGuideEntity)
  guideEntity: Repository<UserGuideEntity>;

  @InjectEntityModel(UserGuidePerformanceRecordEntity)
  performanceEntity: Repository<UserGuidePerformanceRecordEntity>;

  @InjectEntityModel(ItemCodeCodeEntity)
  itemCodeEntity: Repository<ItemCodeCodeEntity>;

  @InjectEntityModel(ProductProductEntity)
  productEntity: Repository<ProductProductEntity>;

  @Inject()
  guard: StaffGuardService;

  @Inject()
  performanceService: UserGuidePerformanceService;

  @Inject()
  staffProvisionService: StaffProvisionService;

  @Inject()
  couponService: CouponService;

  @Inject()
  accountService: UserAccountService;

  @InjectEntityModel(UserInfoEntity)
  userInfoEntity: Repository<UserInfoEntity>;

  /**
   * 业绩登记:美导本人在员工端扫码登记。美导身份取自登录态,不再由请求体的 userId 决定。
   * 码必须归属本人所在门店或美导辖区内,复用 UserGuidePerformanceService 的门店与距离校验。
   */
  async addPerformance(
    scope: StaffScope,
    body: { code: string; latitude?: number; longitude?: number }
  ) {
    this.guard.requireGuide(scope);
    const guide = await this.guideEntity.findOneBy({
      id: Equal(scope.guideId),
    });
    if (!guide || guide.status !== 1) {
      throw new CoolCommException('美导档案不可用');
    }
    const codeInfo = await this.itemCodeEntity.findOneBy({
      codeValue: body.code,
    });
    if (!codeInfo) {
      throw new CoolCommException('无效的码');
    }
    const dealer = codeInfo.currentDealerId
      ? await this.dealerEntity.findOneBy({ id: codeInfo.currentDealerId })
      : null;
    // 码所在经销商的 总部→本级 链:DEALER 辖区看链上是否含员工本级
    const codeDealerPath = dealer ? await this.dealerPathOf(dealer) : [];
    if (
      !dealer ||
      !this.guard.inDealerScope(scope, dealer.id, codeDealerPath)
    ) {
      throw new CoolCommException('该码不在您的业绩登记范围内');
    }
    // 产品信息由服务端从码反查,不信客户端回传
    const product = codeInfo.productId
      ? await this.productEntity.findOneBy({ id: Equal(codeInfo.productId) })
      : null;
    return this.performanceService.recordForGuide(guide, {
      code: body.code,
      latitude: body.latitude,
      longitude: body.longitude,
      productId: product?.id,
      productName: product?.name,
      brandId: product?.brandId,
      brandName: product?.brandName,
    });
  }

  /**
   * 激活销售积分(美容师):员工端以本人身份领取销售积分。
   * 美容师身份取自员工范围(scope.expertId),映射到对应的消费者账号后复用既有领取规则。
   */
  async activateSalePoints(scope: StaffScope, body: { code: string }) {
    if (!scope.expertId) {
      throw new CoolCommException('仅美容师可激活销售积分');
    }
    const userInfo = await this.userInfoEntity.findOneBy({
      identity: 'expert',
      identityId: scope.expertId,
    });
    if (!userInfo) {
      throw new CoolCommException('请先在美丽俱乐部完成美容师身份绑定');
    }
    return this.accountService.addSalerPointsByCode(userInfo.id, body.code);
  }

  /**
   * 存量券到店核销(拆分方案 §5.5 与 N4):只允许门店柜台身份(STORE 或 SELF_EXPERT,且所属为门店)。
   * HQ 与 DEALER 不做柜台验券。核销员工与门店写入审计列,同一张券行锁串行化。
   */
  async verifyCoupon(
    scope: StaffScope,
    body: { userCouponId: number; verifyCode: string }
  ) {
    if (!scope.isStore) {
      throw new CoolCommException('仅门店账号可核销券');
    }
    if (scope.scopeType !== 'STORE' && scope.scopeType !== 'SELF_EXPERT') {
      throw new CoolCommException('当前身份不可核销券');
    }
    return this.couponService.verifyCoupon(body.userCouponId, body.verifyCode, {
      staffId: scope.staffUserId,
      dealerId: scope.dealerId,
    });
  }

  /**
   * 经销商的 总部→本级 id 链(与 StaffScopeService.buildDealerPath 口径一致)
   */
  private async dealerPathOf(dealer: DealerDealerEntity): Promise<number[]> {
    const path: number[] = [dealer.id];
    let parentId = dealer.parentId;
    let guard = 20;
    while (parentId && guard-- > 0) {
      path.unshift(parentId);
      const parent = await this.dealerEntity.findOneBy({ id: Equal(parentId) });
      parentId = parent?.parentId;
    }
    return path;
  }

  /**
   * 美容师注册:门店账号登记本店美容师。门店由员工范围决定,不接受请求体中的 dealerId。
   * 手机号与美导、美容师的唯一性规则沿用 UserExpertService.add 的口径。
   */
  async registerExpert(
    scope: StaffScope,
    body: { name: string; phone: string }
  ) {
    this.guard.requireStore(scope);
    const name = String(body?.name ?? '').trim();
    const phone = String(body?.phone ?? '').trim();
    if (!name) throw new CoolCommException('姓名不能为空');
    if (!/^1[3-9]\d{9}$/.test(phone)) {
      throw new CoolCommException('手机号格式不正确');
    }
    const isGuide = await this.guideEntity.findOneBy({ phone });
    if (isGuide) {
      throw new CoolCommException('该手机号已绑定美导，该用户只能拥有一种身份');
    }
    const isExist = await this.expertEntity.findOneBy({ phone });
    if (isExist) {
      throw new CoolCommException('该手机号已被绑定美容师，请联系管理员');
    }
    const dealer = await this.dealerEntity.findOneBy({ id: scope.dealerId });
    if (!dealer) {
      throw new CoolCommException('门店不存在');
    }
    const parentDealer = dealer.parentId
      ? await this.dealerEntity.findOneBy({ id: dealer.parentId })
      : null;
    const expert = await this.expertEntity.save({
      name,
      phone,
      dealerId: dealer.id,
      area: dealer.province + '/' + dealer.city + '/' + dealer.district,
      address: dealer.address,
      salerCode: Math.random().toString(36).substring(2, 8).toUpperCase(),
      dealerName: parentDealer
        ? parentDealer.name + '-' + parentDealer.dealerCode
        : '',
      storeName: dealer.name + '-' + dealer.dealerCode,
      createType: '员工端录入',
      createBy: scope.name || '门店员工',
      status: 0,
      applyTime: new Date().toISOString(),
    });
    // 同步预建员工端可关联账号(失败静默,登录时会兜底)
    await this.staffProvisionService.tryProvision(phone);
    return expert;
  }

  /**
   * 产品手册:读产品表的手册字段与基础信息。只读,按员工品牌范围过滤。
   */
  async productManual(scope: StaffScope, productId: number) {
    const product = await this.productEntity.findOneBy({
      id: Equal(productId),
    });
    if (!product) {
      throw new CoolCommException('产品不存在');
    }
    if (
      scope.brandIds.length > 0 &&
      !scope.brandIds.includes(product.brandId)
    ) {
      throw new CoolCommException('该产品不在您的代理品牌范围内');
    }
    return {
      id: product.id,
      name: product.name,
      brandId: product.brandId,
      brandName: product.brandName,
      mainImage: product.mainImage,
      manual: product.manual,
    };
  }
}
