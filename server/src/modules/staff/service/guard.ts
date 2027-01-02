import { Provide, Inject } from '@midwayjs/core';
import { CoolCommException } from '@cool-midway/core';
import { StaffScope, StaffScopeService } from './scope';

/**
 * 员工路由的统一守卫(拆分方案 §5.5 接住清单、§5.7 员工 token 收口)
 *
 * 员工路由只认员工 token 解析出的范围,绝不信请求体里的经销商、门店、美导或美容师 id。
 * 这里把"取范围 + 判定门店/本人/辖区"收成一处,避免每个切片各写一遍。
 */
@Provide()
export class StaffGuardService {
  @Inject()
  ctx;

  @Inject()
  staffScopeService: StaffScopeService;

  /**
   * 取当前员工范围;登录态失效、账号停用、未关联管理员时拒绝
   */
  async currentScope(): Promise<StaffScope> {
    const staffUserId = this.ctx.staff?.id;
    if (!staffUserId) {
      throw new CoolCommException('登录失效~', 401);
    }
    const identityId = this.ctx.staff?.identityId;
    const scope =
      identityId != null &&
      typeof this.staffScopeService.resolveByIdentity === 'function'
        ? await this.staffScopeService.resolveByIdentity(
            Number(staffUserId),
            Number(identityId)
          )
        : await this.staffScopeService.resolveByStaffUserId(staffUserId);
    if (!scope) {
      throw new CoolCommException('账号不可用,请联系管理员');
    }
    return scope;
  }

  /**
   * 门店身份:STORE 或 SELF_EXPERT/SELF_GUID 且所属门店。门店身份才能做门店内的写操作。
   */
  requireStore(scope: StaffScope) {
    if (!scope.isStore) {
      throw new CoolCommException('仅门店账号可办理此操作');
    }
    return scope;
  }

  /**
   * 美导身份(业绩登记):必须有 guideId,且业务身份挂在员工账号上
   */
  requireGuide(scope: StaffScope) {
    if (!scope.guideId) {
      throw new CoolCommException('仅美导可登记业绩');
    }
    return scope;
  }

  /**
   * 判定某经销商是否在员工辖区内:HQ 全部;DEALER 为本级及下级;STORE/SELF 仅本店。
   * 与只读查询 visibleDealerIds 的口径一致。dealerPath 为该经销商的 总部→本级 链。
   */
  inDealerScope(scope: StaffScope, dealerId: number, dealerPath: number[]) {
    if (scope.scopeType === 'HQ') return true;
    if (scope.scopeType === 'DEALER') {
      return dealerPath.includes(scope.dealerId);
    }
    return dealerId === scope.dealerId;
  }
}
