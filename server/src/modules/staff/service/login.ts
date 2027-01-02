import { Config, Inject, Logger, ILogger, Provide } from '@midwayjs/core';
import { BaseService, CoolCommException } from '@cool-midway/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { Equal, Repository } from 'typeorm';
import { StaffStaffEntity } from '../entity/staff';
import { StaffWxService } from './wx';
import * as jwt from 'jsonwebtoken';
import { BaseSysUserEntity } from '../../base/entity/sys/user';
import { BasePersonEntity } from '../../base/entity/person';
import { UserExpertEntity } from '../../user/entity/expert';
import { UserGuideEntity } from '../../user/entity/guide';
import { v1 as uuid } from 'uuid';
import * as md5 from 'md5';
import { PluginService } from '../../plugin/service/info';
import { QYWX_NOT_BOUND, QywxSessionResult, StaffQywxService } from './qywx';
import {
  BasePersonService,
  StaffWxIdentity,
  isRealStaffUnionid,
} from '../../base/service/person';
import { StaffProvisionService } from './provision';
import { normalizePhone } from '../../base/person_backfill';
import { StaffIdentityService, StaffIdentityItem } from './identity';
import { validateNewPassword } from '../../base/password_policy';
import { BaseSmsService, smsVerifyMessage } from '../../base/service/sms';
import { Context } from '@midwayjs/koa';

/** 企业微信无感认领失败原因（qywxLogin / 开放绑定写回共用） */
export type WecomClaimFailureReason =
  | 'NO_MOBILE'
  | 'NO_PERSON_MATCH'
  | 'MULTIPLE_PERSON'
  | 'SHARED_PHONE'
  | 'WECOM_BOUND_OTHER'
  | 'STAFF_DISABLED'
  | 'CONFLICT'
  | 'UPSTREAM_ERROR';

/** 企微身份匹配方式 */
export type WecomClaimMatchedBy = 'wecom' | 'expert' | 'guide' | 'phone';

/** 开放绑定写回的线索入参（专家/美导档案 id） */
export interface WecomClaimOptions {
  matchedExpertId?: number;
  matchedGuideId?: number;
  /** 企微登录并发解析出的微信身份（openid + 真实 unionid），用于写 openid/unionid 与新占位行 */
  wxIdentity?: StaffWxIdentity | null;
}

export type WecomClaimResult =
  | {
      ok: true;
      staff: StaffStaffEntity;
      personId: number;
      matchedBy: WecomClaimMatchedBy;
    }
  | { ok: false; reason: WecomClaimFailureReason };

/** 解析后的有效线索（指向唯一在职人员主档） */
interface ResolvedWecomClue {
  personId: number;
  source: 'expert' | 'guide';
  person: any;
}

/**
 * 登录
 */
@Provide()
export class StaffLoginService extends BaseService {
  @InjectEntityModel(StaffStaffEntity)
  staffStaffEntity: Repository<StaffStaffEntity>;

  @InjectEntityModel(BaseSysUserEntity)
  baseSysUserEntity: Repository<BaseSysUserEntity>;

  @InjectEntityModel(BasePersonEntity)
  personEntity: Repository<BasePersonEntity>;

  @InjectEntityModel(UserExpertEntity)
  userExpertEntity: Repository<UserExpertEntity>;

  @InjectEntityModel(UserGuideEntity)
  userGuideEntity: Repository<UserGuideEntity>;

  @Inject()
  staffWxService: StaffWxService;

  @Inject()
  staffQywxService: StaffQywxService;

  @Inject()
  basePersonService: BasePersonService;

  @Inject()
  staffProvisionService: StaffProvisionService;

  @Inject()
  staffIdentityService: StaffIdentityService;

  @Inject()
  baseSmsService: BaseSmsService;

  @Inject()
  ctx: Context;

  @Config('module.staff.jwt')
  jwtConfig;

  @Inject()
  pluginService: PluginService;

  @Logger()
  logger: ILogger;

  /**
   * 保存微信信息
   * @param wxUserInfo
   * @param type
   * @returns
   */
  async saveWxInfo(wxUserInfo) {
    const openid = String(wxUserInfo?.openid ?? '').trim();
    const find: any = { openid };
    let wxInfo: any = await this.staffStaffEntity.findOneBy(find);
    if (wxInfo) {
      wxUserInfo.id = wxInfo.id;
    }
    // unionid 列非空：优先真实 unionid，其次沿用已有值，再退回 openid（历史口径）
    const wxIdentity = this.extractWxIdentity(wxUserInfo);
    const existingUnion = String(wxInfo?.unionid ?? '').trim();
    const storedUnionid =
      wxIdentity?.unionid ||
      existingUnion ||
      wxIdentity?.openid ||
      openid ||
      String(wxUserInfo?.unionid ?? '').trim();
    return this.staffStaffEntity.save({
      ...wxUserInfo,
      unionid: storedUnionid,
      // 实体 isDeleted 无默认值，新建必须显式置 0，否则落库为 NULL，
      // 后续按 isDeleted=0 的查询（如账号登录按手机号合并）会匹配不到
      isDeleted: wxInfo?.isDeleted ?? 0,
    });
  }

  /** 从微信用户信息提取微信身份（真实 unionid；为空/占位/与 openid 相同均视为无 unionid） */
  private extractWxIdentity(wxUserInfo: any): StaffWxIdentity | null {
    if (!wxUserInfo) {
      return null;
    }
    const openid = String(wxUserInfo.openid ?? '').trim();
    const rawUnionid = String(wxUserInfo.unionid ?? '').trim();
    const unionid =
      rawUnionid && isRealStaffUnionid(rawUnionid, openid) ? rawUnionid : null;
    if (!openid && !unionid) {
      return null;
    }
    return { openid: openid || null, unionid };
  }

  /**
   * 微信登录查找员工行：先 staff_staff.openid=openid，再 stock unionid
   * （真实 unionid / 历史 unionid 列存 openid 的兜底）
   */
  private async findStaffByWxInfo(
    wxUserInfo: any
  ): Promise<StaffStaffEntity | null> {
    const wxIdentity = this.extractWxIdentity(wxUserInfo);
    const openid = wxIdentity?.openid || '';
    if (openid) {
      const hit = await this.staffStaffEntity.findOneBy({ openid });
      if (hit && Number(hit.isDeleted ?? 0) !== 1) {
        return hit;
      }
    }
    const unionKeys: string[] = [];
    if (wxIdentity?.unionid) unionKeys.push(wxIdentity.unionid);
    const legacyUnion = String(wxUserInfo?.unionid ?? '').trim();
    if (legacyUnion && !unionKeys.includes(legacyUnion)) {
      unionKeys.push(legacyUnion);
    }
    if (openid && !unionKeys.includes(openid)) {
      unionKeys.push(openid);
    }
    for (const key of unionKeys) {
      const hit = await this.staffStaffEntity.findOneBy({ unionid: key });
      if (hit && Number(hit.isDeleted ?? 0) !== 1) {
        return hit;
      }
    }
    return null;
  }

  /**
   * 企微登录并发解析微信 code（wxCode）→ 微信身份：
   * - 未传/服务不支持/解析失败只记 warn 返回 null，绝不阻断企微登录；
   * - 校验微信 errcode（在 miniIdentityByCode 内），并过滤占位/非真实 unionid。
   */
  private async resolveWxIdentityByCode(
    wxCode?: string
  ): Promise<StaffWxIdentity | null> {
    const trimmed = typeof wxCode === 'string' ? wxCode.trim() : '';
    if (!trimmed) {
      return null;
    }
    if (
      typeof (this.staffWxService as any)?.miniIdentityByCode !== 'function'
    ) {
      return null;
    }
    try {
      const identity: any = await this.staffWxService.miniIdentityByCode(
        trimmed
      );
      const openid = String(identity?.openid ?? '').trim();
      const rawUnionid = String(identity?.unionid ?? '').trim();
      const unionid =
        rawUnionid && isRealStaffUnionid(rawUnionid, openid)
          ? rawUnionid
          : null;
      if (!openid && !unionid) {
        return null;
      }
      return { openid: openid || null, unionid };
    } catch (err: any) {
      this.logger?.warn?.(
        `企微登录解析微信 code 失败（不阻断企微登录）: ${err?.message || err}`
      );
      return null;
    }
  }

  /**
   * 统一回写微信身份到员工行与人员主档：
   * - staff_staff.openid 为空则填（冲突只 warn 不覆盖）；
   * - staff_staff.unionid 为空或占位（qywx- / admin- / demo- 前缀或 openid 顶替）则填 unionid ?? openid；
   * - 已有 personId 时写 base_person_identity：staff_openid（始终）+ unionid（仅真实 unionid）。
   */
  private async applyWxIdentityToStaff(
    staff: StaffStaffEntity,
    wxIdentity?: StaffWxIdentity | null
  ): Promise<void> {
    if (!staff?.id) {
      return;
    }
    const openid = String(wxIdentity?.openid ?? '').trim();
    const realUnionid =
      wxIdentity?.unionid &&
      isRealStaffUnionid(wxIdentity.unionid, wxIdentity.openid)
        ? String(wxIdentity.unionid).trim()
        : null;
    if (wxIdentity) {
      const patch: any = {};
      const curOpenid = String(staff.openid ?? '').trim();
      if (openid) {
        if (!curOpenid) {
          patch.openid = openid;
        } else if (curOpenid !== openid) {
          this.logger?.warn?.(
            `员工 ${staff.id} 微信 openid 冲突：已有 ${curOpenid}，新 ${openid}，不覆盖`
          );
        }
      }
      const effectiveOpenid = curOpenid || openid;
      const curUnionid = String(staff.unionid ?? '').trim();
      const nextUnionid = realUnionid || openid;
      if (nextUnionid && !isRealStaffUnionid(curUnionid, effectiveOpenid)) {
        if (curUnionid !== nextUnionid) {
          patch.unionid = nextUnionid;
        }
      } else if (realUnionid && curUnionid && curUnionid !== realUnionid) {
        this.logger?.warn?.(
          `员工 ${staff.id} 微信 unionid 冲突：已有 ${curUnionid}，新 ${realUnionid}，不覆盖`
        );
      }
      if (Object.keys(patch).length > 0) {
        await this.staffStaffEntity.update({ id: staff.id }, patch);
        Object.assign(staff, patch);
      }
    }
    if (
      staff.personId &&
      Number(staff.personId) > 0 &&
      this.basePersonService &&
      typeof (this.basePersonService as any).bindStaffWxIdentity === 'function'
    ) {
      try {
        await (this.basePersonService as any).bindStaffWxIdentity(
          staff,
          wxIdentity
            ? {
                openid: openid || null,
                unionid: realUnionid,
              }
            : null
        );
      } catch (err: any) {
        this.logger?.warn?.(
          `员工 ${staff.id} 写微信身份键失败（不影响登录）: ${
            err?.message || err
          }`
        );
      }
    }
  }

  /**
   * 小程序登录 - 支持分步登录
   * @param loginData 登录数据对象
   */
  async mini(loginData) {
    const {
      code,
      encryptedData,
      iv,
      phoneCode,
      signature,
      qywxCode,
      qywxBindToken,
    } = loginData;

    // 如果没有phoneCode，说明是第一步微信登录
    if (!phoneCode) {
      let wxUserInfo = await this.staffWxService.miniUserInfo(
        code,
        encryptedData,
        iv,
        null,
        null
      );
      if (wxUserInfo) {
        // 保存微信信息
        wxUserInfo = await this.saveWxInfo(wxUserInfo);
        return await this.wxLoginWithBind(wxUserInfo, qywxCode, qywxBindToken);
      }
    } else {
      // 如果有phoneCode，说明是完整登录（包含手机号）
      let wxUserInfo = await this.staffWxService.miniUserInfo(
        code,
        encryptedData,
        iv,
        phoneCode,
        signature
      );
      if (wxUserInfo) {
        // 保存微信信息
        wxUserInfo = await this.saveWxInfo(wxUserInfo);
        return await this.wxLoginWithBind(wxUserInfo, qywxCode, qywxBindToken);
      }
    }
  }

  /**
   * 微信登录签发 + 可选顺手绑定企业微信 userid（优先 bindToken，旧 qywxCode 兼容）
   */
  async wxLoginWithBind(wxUserInfo, qywxCode?: string, qywxBindToken?: string) {
    const result = await this.wxLoginToken(wxUserInfo);
    if (qywxBindToken || qywxCode) {
      // 与 wxLoginToken 同一查找口径（先 openid 再 unionid），确保绑定同一 staff.id
      const staff = await this.findStaffByWxInfo(wxUserInfo);
      if (staff) {
        await this.staffQywxService.bindStaff(
          staff.id,
          qywxCode,
          qywxBindToken
        );
      }
    }
    return result;
  }

  /**
   * 企业微信登录（企微内 wx.qy.login 得 code -> userid + 可选 mobile -> 映射员工账号并签发）
   * 映射顺序：staff_staff.qywxUserId 命中 -> base_sys_user.qywxUserId 命中其关联 staff 行；
   * 均未命中且 mobile 合法时按人员主档唯一手机号自动认领（含创建占位 staff 行）；
   * 仍不命中返回 QYWX_NOT_BOUND 业务码 + 短时 bindToken，不签发 token。
   */
  async qywxLogin(params: { code: string; wxCode?: string }) {
    // 先并行解析企微 code 与微信 code（wxCode 解析失败置空，绝不阻断企微登录）
    const [session, wxIdentity] = await Promise.all([
      this.resolveQywxSession(params?.code),
      this.resolveWxIdentityByCode(params?.wxCode),
    ]);
    const userid = session.userId;
    const mobile = normalizePhone(session.mobile) || null;

    // 1、先按员工行已绑定的 qywxUserId 命中
    let staff = await this.staffStaffEntity.findOneBy({ qywxUserId: userid });

    if (!staff) {
      // 2、按后台管理员已绑定的 qywxUserId 找管理员，再找其关联的 staff 行（bindAdmin 关系：staff.adminId）
      const admin = await this.baseSysUserEntity.findOneBy({
        qywxUserId: userid,
        isDeleted: 0,
      });
      if (admin) {
        if (admin.status === 0) {
          throw new CoolCommException('该账号已被禁用，请联系管理员');
        }
        staff = await this.staffStaffEntity.findOneBy({
          adminId: admin.id,
          isDeleted: 0,
        });
        if (staff) {
          // 命中后把 userid 落到员工行，后续直接按员工行命中
          await this.staffQywxService.saveStaffQywxUserId(staff.id, userid);
        }
      }
    }

    // 3、按微信身份（openid / 真实 unionid / unionid 身份键 → 人员主档 → 员工行）命中
    if (!staff && wxIdentity) {
      const matched = await this.findStaffByWxIdentity(wxIdentity, userid);
      if (matched) {
        staff = matched;
        // 把 userid 落到员工行并写 wecom_userid 身份键，后续直接按员工行命中
        if (typeof this.staffQywxService.saveStaffQywxUserId === 'function') {
          await this.staffQywxService.saveStaffQywxUserId(staff.id, userid);
        } else {
          await this.staffStaffEntity.update(
            { id: staff.id },
            { qywxUserId: userid }
          );
          staff.qywxUserId = userid;
        }
        // 重新读取员工行，避免 saveStaffQywxUserId 内已挂接 personId 后在本地对象上丢失
        const refreshed = await this.staffStaffEntity.findOneBy({
          id: staff.id,
        });
        if (refreshed) {
          staff = refreshed;
        }
      }
    }

    // 4、仍未命中：按人员主档唯一手机号无感认领（与开放绑定写回共用，带 wxIdentity 写身份）
    if (!staff && mobile) {
      const claim: any = await this.claimWecomIdentity(
        userid,
        mobile,
        wxIdentity ? { wxIdentity } : undefined
      );
      if (claim.ok && claim.staff) {
        staff = claim.staff;
      } else if (claim.reason === 'STAFF_DISABLED') {
        throw new CoolCommException('该账号已被禁用，请联系管理员');
      }
    }

    // 5、仍未命中：返回未绑定业务码 + bindToken
    if (!staff) {
      return this.qywxNotBoundResult(userid, mobile);
    }
    if (Number(staff.status) === 0) {
      throw new CoolCommException('该账号已被禁用，请联系管理员');
    }
    // 统一回写微信身份到员工行（openid / 占位 unionid 补写）
    await this.applyWxIdentityToStaff(staff, wxIdentity);
    // 确保员工行已挂人员主档（员工票 personExtId 依赖）
    if (!staff.personId && this.basePersonService) {
      try {
        const personId = await this.basePersonService.ensureStaffPerson(staff);
        if (personId) {
          staff.personId = personId;
          // 挂接后补写 base_person_identity（staff_openid / 真实 unionid）
          await this.applyWxIdentityToStaff(staff, wxIdentity);
        }
      } catch (err: any) {
        this.logger?.warn?.(
          `员工 ${staff.id} 挂接人员主档失败（不影响登录）: ${
            err?.message || err
          }`
        );
      }
    }

    return await this.qywxLoginResult(staff);
  }

  /** 解析企微登录 code → { userId, mobile }（保留旧 code2UserId 兼容分支） */
  private async resolveQywxSession(code: string): Promise<QywxSessionResult> {
    if (typeof (this.staffQywxService as any).code2Session === 'function') {
      return await this.staffQywxService.code2Session(code);
    }
    return {
      userId: await this.staffQywxService.code2UserId(code),
      mobile: null,
    };
  }

  /**
   * 按微信身份匹配已有员工行：
   * - staff_staff.openid=openid；
   * - 真实 unionid：staff_staff.unionid=unionid，
   *   或 base_person_identity(unionid) 唯一命中有效 person → findStaffUnderPerson；
   * - 多条命中/身份键多命中只 warn 跳过；员工已绑定其他 qywxUserId 不认领。
   */
  private async findStaffByWxIdentity(
    wxIdentity: StaffWxIdentity,
    userid: string
  ): Promise<StaffStaffEntity | null> {
    if (!wxIdentity) {
      return null;
    }
    const openid = String(wxIdentity.openid ?? '').trim();
    if (openid) {
      const rows = (
        ((await this.staffStaffEntity.find({ where: { openid } })) ||
          []) as StaffStaffEntity[]
      ).filter(row => Number(row.isDeleted ?? 0) !== 1);
      if (rows.length > 1) {
        this.logger?.warn?.(
          `企业微信登录按微信 openid 命中多条 staff_staff(${rows
            .map(r => r.id)
            .join(',')})，跳过`
        );
      } else if (rows.length === 1) {
        const checked = this.ensureNotBoundToOtherQywx(
          rows[0],
          userid,
          `openid=${openid}`
        );
        if (checked) {
          return checked;
        }
      }
    }
    const unionid = String(wxIdentity.unionid ?? '').trim();
    if (!unionid) {
      return null;
    }
    const unionRows = (
      ((await this.staffStaffEntity.find({ where: { unionid } })) ||
        []) as StaffStaffEntity[]
    ).filter(row => Number(row.isDeleted ?? 0) !== 1);
    if (unionRows.length > 1) {
      this.logger?.warn?.(
        `企业微信登录按真实 unionid 命中多条 staff_staff(${unionRows
          .map(r => r.id)
          .join(',')})，跳过`
      );
      return null;
    }
    if (unionRows.length === 1) {
      return this.ensureNotBoundToOtherQywx(
        unionRows[0],
        userid,
        `unionid=${unionid}`
      );
    }
    // staff_staff 未命中：按 base_person_identity(unionid) 唯一命中 person → 其下员工行
    if (
      this.basePersonService &&
      typeof this.basePersonService.resolvePersonByIdentity === 'function'
    ) {
      try {
        const personRes = await this.basePersonService.resolvePersonByIdentity(
          'unionid',
          unionid
        );
        if (personRes?.reason === 'multi') {
          this.logger?.warn?.(
            `企业微信登录按真实 unionid 命中多个人员主档(${(
              personRes.personIds || []
            ).join(',')})，跳过`
          );
          return null;
        }
        if (personRes?.reason === 'ok' && personRes.person) {
          const personId = Number(personRes.person.id);
          // 唯一命中该 person 下仅一条有效员工行才认领；多条只 warn 跳过
          const activeStaffs = (
            ((await this.staffStaffEntity.find({
              where: { personId },
            })) || []) as StaffStaffEntity[]
          ).filter(row => Number(row.isDeleted ?? 0) !== 1);
          if (activeStaffs.length > 1) {
            this.logger?.warn?.(
              `企业微信登录按真实 unionid 命中的员工人员主档(${personId})存在多条 staff_staff(${activeStaffs
                .map(r => r.id)
                .join(',')})，跳过`
            );
            return null;
          }
          if (activeStaffs.length === 1) {
            return this.ensureNotBoundToOtherQywx(
              activeStaffs[0],
              userid,
              `personId=${personId}`
            );
          }
        } else {
          this.logger?.warn?.(
            `企业微信登录按真实 unionid 未唯一命中有效人员主档（reason=${personRes?.reason}），跳过`
          );
        }
      } catch (err: any) {
        this.logger?.warn?.(
          `企业微信登录按真实 unionid 查询人员主档失败（跳过）: ${
            err?.message || err
          }`
        );
      }
    }
    return null;
  }

  /** 校验命中的员工行未被其他企微 userid 占用（占用则 warn 跳过） */
  private ensureNotBoundToOtherQywx(
    staff: StaffStaffEntity,
    userid: string,
    source: string
  ): StaffStaffEntity | null {
    if (staff.qywxUserId && String(staff.qywxUserId) !== String(userid)) {
      this.logger?.warn?.(
        `企业微信登录按微信身份命中员工 ${staff.id}(${source}) 已绑定其他企微 userid ${staff.qywxUserId}，跳过`
      );
      return null;
    }
    return staff;
  }

  /** 未绑定业务返回（携带短时 bindToken，保持 code=QYWX_NOT_BOUND 约定） */
  private qywxNotBoundResult(
    userid: string,
    mobile: string | null,
    message = '企业微信账号未绑定员工账号，请使用微信或账号密码登录'
  ) {
    const res: any = {
      code: QYWX_NOT_BOUND,
      message,
    };
    if (typeof this.staffQywxService.createBindToken === 'function') {
      res.bindToken = this.staffQywxService.createBindToken(userid, mobile);
    }
    return res;
  }

  /**
   * 按企业微信 userid + 规范化手机号在人员主档无感认领员工账号（批 3 抽取，
   * qywxLogin 与开放绑定写回 bind_wecom_identity 共用）：
   * - 手机号不合法/缺失 → NO_MOBILE；
   * - wecom_userid 已绑定某 person：与其线索/手机号唯一命中冲突 → WECOM_BOUND_OTHER，
   *   一致或没有冲突候选 → 幂等成功返回该 person（matchedBy=wecom）；
   * - 否则优先用专家/美导线索（user_expert.personId / user_guide.personId）：
   *   线索失效（档案不存在/未挂 personId）记 warn 回落手机号规则；线索与手机号
   *   唯一命中 person 冲突 → CONFLICT；
   * - 手机号 shared / 多命中 / 无命中 → 不猜；
   * - 命中唯一有效 person 后找该 person 下 staff 行（personId 直查 → adminId 反查 →
   *   provision → 新建占位行），写回 staff_staff.qywxUserId/personId、
   *   base_sys_user.personId，写 phone/wecom_userid 身份键（verified，唯一性校验）；
   * - 员工已禁用 → STAFF_DISABLED；上游/数据库异常 → UPSTREAM_ERROR（只记 warn 不抛）。
   */
  async claimWecomIdentity(
    userid: string,
    mobile?: string | null,
    options?: WecomClaimOptions
  ): Promise<WecomClaimResult> {
    const normalized = normalizePhone(mobile);
    if (!normalized) {
      return { ok: false, reason: 'NO_MOBILE' };
    }
    const uid = String(userid ?? '').trim();
    if (!uid || !this.basePersonService) {
      this.logger?.warn?.('企业微信登录自动认领缺少 userid 或人员主档服务');
      return { ok: false, reason: 'UPSTREAM_ERROR' };
    }
    try {
      return await this.claimWecomIdentityInner(uid, normalized, options);
    } catch (err: any) {
      this.logger?.warn?.(
        `企业微信登录自动认领异常（回落未绑定）: ${err?.message || err}`
      );
      return { ok: false, reason: 'UPSTREAM_ERROR' };
    }
  }

  /** claimWecomIdentity 的主体（异常统一由外层转 UPSTREAM_ERROR） */
  private async claimWecomIdentityInner(
    userid: string,
    normalized: string,
    options?: WecomClaimOptions
  ): Promise<WecomClaimResult> {
    // 0) 解析专家/美导线索（仅开放绑定写回传；无效线索记 warn 后回落手机号规则）
    const clueResult = await this.resolveWecomClue(options);
    if (clueResult.kind === 'conflict') {
      return { ok: false, reason: 'CONFLICT' };
    }
    const clue = clueResult.kind === 'ok' ? clueResult.clue : null;

    let person: any;
    let personId: number;
    let matchedBy: WecomClaimMatchedBy;

    // a) WECOM_USERID 已绑定：一致性校验后幂等返回，或冲突不覆盖
    const wecomPersonIds = await this.basePersonService.getIdentityPersonIds(
      'wecom_userid',
      userid
    );
    if (wecomPersonIds.length > 0) {
      const uniqueIds = Array.from(new Set(wecomPersonIds.map(Number)));
      if (uniqueIds.length > 1) {
        this.logger?.warn?.(
          `企微身份绑定放弃：wecom_userid ${userid} 已绑定其他人员主档 ${uniqueIds.join(
            ','
          )}`
        );
        return { ok: false, reason: 'WECOM_BOUND_OTHER' };
      }
      const boundId = uniqueIds[0];
      if (clue && clue.personId !== boundId) {
        this.logger?.warn?.(
          `企微身份绑定放弃：wecom_userid ${userid} 已绑定其他人员主档 ${boundId}，与${
            clue.source === 'expert' ? '专家' : '美导'
          }线索 ${clue.personId} 不一致`
        );
        return { ok: false, reason: 'WECOM_BOUND_OTHER' };
      }
      const phoneRes = await this.basePersonService.resolvePersonByPhone(
        normalized
      );
      if (
        phoneRes.reason === 'ok' &&
        phoneRes.person &&
        Number(phoneRes.person.id) !== boundId
      ) {
        this.logger?.warn?.(
          `企微身份绑定放弃：wecom_userid ${userid} 已绑定其他人员主档 ${boundId}，与手机号唯一命中人员主档 ${phoneRes.person.id} 不一致`
        );
        return { ok: false, reason: 'WECOM_BOUND_OTHER' };
      }
      person =
        phoneRes.reason === 'ok' &&
        phoneRes.person &&
        Number(phoneRes.person.id) === boundId
          ? phoneRes.person
          : await this.loadCluePerson(boundId);
      if (!person) {
        person = { id: boundId, name: '' };
      }
      personId = boundId;
      matchedBy = 'wecom';
    } else if (clue) {
      // b) 无企微绑定但命中有效线索：与手机号唯一命中冲突则 CONFLICT，否则线索优先
      const phoneRes = await this.basePersonService.resolvePersonByPhone(
        normalized
      );
      if (
        phoneRes.reason === 'ok' &&
        phoneRes.person &&
        Number(phoneRes.person.id) !== clue.personId
      ) {
        this.logger?.warn?.(
          `企微身份绑定冲突：${
            clue.source === 'expert' ? '专家' : '美导'
          }线索指向人员主档 ${clue.personId}，手机号唯一命中人员主档 ${
            phoneRes.person.id
          }`
        );
        return { ok: false, reason: 'CONFLICT' };
      }
      person = clue.person;
      personId = clue.personId;
      matchedBy = clue.source;
    } else {
      // c) 手机号规则：唯一命中在职未合并非公用号 person 才绑定
      const resolved = await this.basePersonService.resolvePersonByPhone(
        normalized
      );
      if (resolved.reason !== 'ok' || !resolved.person) {
        if (resolved.reason === 'shared' || resolved.reason === 'multi') {
          this.logger?.warn?.(
            `企业微信登录自动认领放弃：手机号命中 ${resolved.reason} (${
              (resolved.personIds || []).join(',') || '-'
            })`
          );
        }
        if (resolved.reason === 'shared') {
          return { ok: false, reason: 'SHARED_PHONE' };
        }
        if (resolved.reason === 'multi') {
          return { ok: false, reason: 'MULTIPLE_PERSON' };
        }
        return { ok: false, reason: 'NO_PERSON_MATCH' };
      }
      person = resolved.person;
      personId = Number(person.id);
      matchedBy = 'phone';
    }

    if (!Number.isFinite(personId) || personId <= 0) {
      return { ok: false, reason: 'NO_PERSON_MATCH' };
    }

    const adminByQywx = await this.baseSysUserEntity.findOneBy({
      qywxUserId: userid,
      isDeleted: 0,
    });
    if (adminByQywx) {
      if (adminByQywx.personId && Number(adminByQywx.personId) !== personId) {
        this.logger?.warn?.(
          `企业微信登录自动认领放弃：wecom_userid ${userid} 已绑定管理员所属其他人员主档 ${adminByQywx.personId}`
        );
        return { ok: false, reason: 'WECOM_BOUND_OTHER' };
      }
    }

    // b) 找该 person 下的 staff_staff：personId 直查 → adminId 反查 → provision → 新建占位行
    let staff = await this.findStaffUnderPerson(personId);
    if (!staff) {
      const admins = (await this.baseSysUserEntity.find({
        where: { personId },
      })) as BaseSysUserEntity[];
      const adminIds = (admins || [])
        .filter(item => Number(item.isDeleted ?? 0) !== 1)
        .map(item => Number(item.id))
        .filter(id => Number.isFinite(id) && id > 0);
      staff = await this.findStaffByAdmins(adminIds);
    }

    let provision: any = null;
    if (!staff) {
      try {
        if (this.staffProvisionService?.provisionByPhone) {
          provision = await this.staffProvisionService.provisionByPhone(
            normalized
          );
        }
      } catch (err: any) {
        this.logger?.warn?.(
          `企业微信登录自动认领 provisionByPhone 失败（继续建占位行）: ${
            err?.message || err
          }`
        );
      }
      if (provision?.adminId) {
        staff = await this.findStaffByAdmins([Number(provision.adminId)]);
      }
      if (!staff) {
        // 有微信身份时新占位行写真实 openid/unionid（unionid 缺失用 openid），无则保持原占位
        const wxIdentity = options?.wxIdentity || null;
        const placeholderOpenid = wxIdentity
          ? String(wxIdentity.openid ?? '').trim()
          : '';
        const placeholderRealUnionid =
          wxIdentity && wxIdentity.unionid
            ? String(wxIdentity.unionid).trim()
            : '';
        const placeholderUnionid = wxIdentity
          ? placeholderRealUnionid || placeholderOpenid || `qywx-${userid}`
          : `qywx-${userid}`;
        const created = await this.staffStaffEntity.save({
          openid: placeholderOpenid,
          unionid: placeholderUnionid,
          nickname: person?.name || '',
          avatar: '',
          gender: 0,
          phone: normalized,
          adminId: provision?.adminId ? Number(provision.adminId) : null,
          personId,
          qywxUserId: userid,
          status: 1,
          isDeleted: 0,
        } as any);
        staff = created;
        if (!staff?.id) {
          staff = await this.staffStaffEntity.findOneBy({
            unionid: placeholderUnionid,
          });
        }
        if (!staff) {
          this.logger?.warn?.(
            `企业微信登录自动认领创建员工占位行失败: personId=${personId}`
          );
          return { ok: false, reason: 'UPSTREAM_ERROR' };
        }
      }
    }

    if (staff.personId && Number(staff.personId) !== personId) {
      this.logger?.warn?.(
        `企业微信登录自动认领放弃：员工 ${staff.id} 已挂其他人员主档 ${staff.personId}`
      );
      return { ok: false, reason: 'WECOM_BOUND_OTHER' };
    }

    let admin: BaseSysUserEntity | null = null;
    if (staff.adminId) {
      admin = await this.baseSysUserEntity.findOneBy({ id: staff.adminId });
      if (admin?.personId && Number(admin.personId) !== personId) {
        this.logger?.warn?.(
          `企业微信登录自动认领放弃：管理员 ${admin.id} 已挂其他人员主档 ${admin.personId}`
        );
        return { ok: false, reason: 'WECOM_BOUND_OTHER' };
      }
    }

    if (Number(staff.status) === 0) {
      return { ok: false, reason: 'STAFF_DISABLED' };
    }

    // c) 写回 staff_staff.qywxUserId、personId，确保 base_sys_user.personId 已挂
    await this.staffStaffEntity.update(
      { id: staff.id },
      { qywxUserId: userid, personId }
    );
    staff.qywxUserId = userid;
    staff.personId = personId;
    if (admin && !admin.personId) {
      await this.baseSysUserEntity.update({ id: admin.id }, { personId });
      admin.personId = personId;
    }

    // d) 写 base_person_identity：phone + wecom_userid（verified，幂等去重，唯一性校验）
    const phoneRes = await this.basePersonService.bindIdentity({
      personId,
      identityType: 'phone',
      identityValue: normalized,
      sourceTable: 'staff_staff',
      sourceId: Number(staff.id),
      isPrimary: 1,
      verified: 1,
    });
    if (!phoneRes.ok) {
      this.logger?.warn?.(
        `企业微信登录认领写 phone 身份键失败: ${phoneRes.reason} ${(
          phoneRes.conflictPersonIds || []
        ).join(',')}`
      );
    }
    await this.staffQywxService.saveStaffQywxUserId(staff.id, userid);

    // 带上微信身份时补写 staff_openid / 真实 unionid 身份（冲突不覆盖）
    if (options?.wxIdentity) {
      await this.applyWxIdentityToStaff(staff, options.wxIdentity);
    }

    return { ok: true, staff, personId, matchedBy };
  }

  /**
   * 解析专家/美导线索：专家优先；两条线索指向不同 person → conflict；
   * 线索失效（档案不存在/已删/未挂 personId/person 非在职已合并）记 warn 返回 none
   * （由调用方回落手机号规则，不直接报错）。
   */
  private async resolveWecomClue(
    options?: WecomClaimOptions
  ): Promise<
    | { kind: 'none' }
    | { kind: 'ok'; clue: ResolvedWecomClue }
    | { kind: 'conflict' }
  > {
    const expertId = Number(options?.matchedExpertId);
    const guideId = Number(options?.matchedGuideId);
    const hasExpert = Number.isFinite(expertId) && expertId > 0;
    const hasGuide = Number.isFinite(guideId) && guideId > 0;
    if (!hasExpert && !hasGuide) {
      return { kind: 'none' };
    }
    const expertClue = hasExpert ? await this.lookupExpertClue(expertId) : null;
    const guideClue = hasGuide ? await this.lookupGuideClue(guideId) : null;
    if (expertClue && guideClue && expertClue.personId !== guideClue.personId) {
      this.logger?.warn?.(
        `企微身份绑定线索冲突：专家线索 ${expertId} → person ${expertClue.personId}，美导线索 ${guideId} → person ${guideClue.personId}`
      );
      return { kind: 'conflict' };
    }
    if (expertClue) {
      return { kind: 'ok', clue: expertClue };
    }
    if (guideClue) {
      return { kind: 'ok', clue: guideClue };
    }
    return { kind: 'none' };
  }

  /** 专家线索：user_expert.id → personId */
  private async lookupExpertClue(
    id: number
  ): Promise<ResolvedWecomClue | null> {
    // 非法 id（undefined/NaN/非正数）不查库，直接视为线索失效
    if (!Number.isInteger(Number(id)) || Number(id) <= 0) {
      return null;
    }
    if (!this.userExpertEntity) {
      this.logger?.warn?.('企微身份绑定专家线索不可用：缺少 userExpertEntity');
      return null;
    }
    const row = await this.userExpertEntity.findOneBy({ id: Number(id) });
    if (!row || Number(row.isDeleted ?? 0) === 1) {
      this.logger?.warn?.(
        `企微身份绑定专家线索失效：user_expert#${id} 不存在或已删除，回落手机号规则`
      );
      return null;
    }
    const personId = Number(row.personId);
    if (!Number.isFinite(personId) || personId <= 0) {
      this.logger?.warn?.(
        `企微身份绑定专家线索失效：user_expert#${id} 未挂人员主档，回落手机号规则`
      );
      return null;
    }
    const person = await this.loadCluePerson(personId, `user_expert#${id}`);
    if (!person) {
      return null;
    }
    return { personId, source: 'expert', person };
  }

  /** 美导线索：user_guide.id → personId */
  private async lookupGuideClue(id: number): Promise<ResolvedWecomClue | null> {
    // 非法 id（undefined/NaN/非正数）不查库，直接视为线索失效
    if (!Number.isInteger(Number(id)) || Number(id) <= 0) {
      return null;
    }
    if (!this.userGuideEntity) {
      this.logger?.warn?.('企微身份绑定美导线索不可用：缺少 userGuideEntity');
      return null;
    }
    const row = await this.userGuideEntity.findOneBy({ id: Number(id) });
    if (!row || Number(row.isDeleted ?? 0) === 1) {
      this.logger?.warn?.(
        `企微身份绑定美导线索失效：user_guide#${id} 不存在或已删除，回落手机号规则`
      );
      return null;
    }
    const personId = Number(row.personId);
    if (!Number.isFinite(personId) || personId <= 0) {
      this.logger?.warn?.(
        `企微身份绑定美导线索失效：user_guide#${id} 未挂人员主档，回落手机号规则`
      );
      return null;
    }
    const person = await this.loadCluePerson(personId, `user_guide#${id}`);
    if (!person) {
      return null;
    }
    return { personId, source: 'guide', person };
  }

  /**
   * 读取线索指向/已绑定的人员主档：无 personEntity（单测精简注入）时返回最小对象；
   * 主档不存在/已合并/非在职时记 warn 返回 null。
   */
  private async loadCluePerson(
    personId: number,
    label = `person#${personId}`
  ): Promise<any | null> {
    if (!this.personEntity) {
      return { id: personId, name: '' };
    }
    const person = await this.personEntity.findOneBy({ id: personId });
    if (!person) {
      this.logger?.warn?.(
        `企微身份绑定线索失效：${label} 指向的人员主档 ${personId} 不存在`
      );
      return null;
    }
    const merged =
      Number(person.status) === 2 ||
      (person.mergedIntoId != null && Number(person.mergedIntoId) > 0);
    if (merged || Number(person.status) !== 1) {
      this.logger?.warn?.(
        `企微身份绑定线索失效：${label} 指向的人员主档 ${personId} 非在职或已合并`
      );
      return null;
    }
    return person;
  }

  /** 该 person 下的 staff_staff（未删除，多条取启用且最新并 warn） */
  private async findStaffUnderPerson(
    personId: number
  ): Promise<StaffStaffEntity | null> {
    const rows = ((await this.staffStaffEntity.find({
      where: { personId },
    })) || []) as StaffStaffEntity[];
    const active = rows.filter(row => Number(row.isDeleted ?? 0) !== 1);
    return this.pickStaffRow(active, `personId=${personId}`);
  }

  /** 按 adminId 列表反查 staff_staff（未删除，多条取启用且最新并 warn） */
  private async findStaffByAdmins(
    adminIds: number[]
  ): Promise<StaffStaffEntity | null> {
    const rows: StaffStaffEntity[] = [];
    for (const adminId of adminIds) {
      const list = ((await this.staffStaffEntity.find({
        where: { adminId },
      })) || []) as StaffStaffEntity[];
      rows.push(...list);
    }
    const active = rows.filter(row => Number(row.isDeleted ?? 0) !== 1);
    return this.pickStaffRow(active, `adminId=${adminIds.join(',')}`);
  }

  /** 多条取启用且 id 最新（id 递增）；多条时 warn */
  private pickStaffRow(
    rows: StaffStaffEntity[],
    source: string
  ): StaffStaffEntity | null {
    if (!rows || rows.length === 0) {
      return null;
    }
    if (rows.length > 1) {
      this.logger?.warn?.(
        `企业微信登录自动认领命中多条 staff_staff(${source}): ${rows
          .map(r => r.id)
          .join(',')}，取启用且最新一条`
      );
    }
    const sorted = [...rows].sort((a, b) => {
      const aActive = Number(a.status) === 1 ? 0 : 1;
      const bActive = Number(b.status) === 1 ? 0 : 1;
      if (aActive !== bActive) {
        return aActive - bActive;
      }
      return Number(b.id) - Number(a.id);
    });
    return sorted[0];
  }

  /**
   * 企业微信登录签发结果（结构对齐 accountLogin，含 token 与员工信息）
   */
  private async qywxLoginResult(staff: StaffStaffEntity) {
    const admin = staff.adminId
      ? await this.baseSysUserEntity.findOneBy({ id: staff.adminId })
      : null;
    const identities = await this.resolveLoginIdentities(staff);
    const single = this.pickSingleIdentity(identities);
    const data = await this.token({
      id: staff.id,
      ...(single ? { identityId: single.identityId } : {}),
    });
    return {
      ...data,
      staffId: staff.id,
      adminId: staff.adminId || null,
      nickname: admin?.name || admin?.nickName || staff.nickname || '',
      avatar: admin?.headImg || staff.avatar || '',
      dealerName: admin?.dealerName || '',
      phone: admin?.phone || staff.phone || '',
      identities,
      identityId: single ? single.identityId : null,
      // 企微登录不强制改密
      mustChangePassword: false,
    };
  }

  /** 登录响应附带的可选身份列表（失败不影响登录） */
  private async resolveLoginIdentities(
    staff: StaffStaffEntity,
    currentIdentityId?: number | null
  ): Promise<StaffIdentityItem[]> {
    if (
      !this.staffIdentityService ||
      typeof this.staffIdentityService.listByStaffUserId !== 'function'
    ) {
      return [];
    }
    try {
      return await this.staffIdentityService.listByStaffUserId(
        Number(staff.id),
        currentIdentityId ?? null
      );
    } catch (err: any) {
      this.logger?.warn?.(
        `员工 ${staff.id} 拉取身份列表失败（不影响登录）: ${
          err?.message || err
        }`
      );
      return [];
    }
  }

  /** 唯一业务身份（单身份自动进） */
  private pickSingleIdentity(
    identities: StaffIdentityItem[]
  ): StaffIdentityItem | null {
    if (identities.length !== 1) return null;
    const item = identities[0];
    return item && item.identityId != null ? item : null;
  }

  /**
   * 账号密码登录（安卓 App / 非微信环境）
   * 复用后台管理员(base_sys_user)的账号体系校验，登录后仍签发 staff token，
   * 使 staff 端现有接口与鉴权中间件无需改动。
   * 账号字段支持用户名（精确匹配）或手机号（用户名查不到且输入为合法手机号时回退按手机号匹配），
   * 兼容「手机号 + 手机号后六位」等账号习惯。
   * @param params { username, password }
   */
  async accountLogin(params: {
    username: string;
    password: string;
    qywxCode?: string;
    qywxBindToken?: string;
  }) {
    // 1、用后台管理员表校验账号密码
    // 用户名精确匹配（区分大小写），与创建时唯一性检查同口径
    let user = await this.baseSysUserEntity
      .createQueryBuilder('user')
      .where('user.username COLLATE utf8mb4_bin = :username', {
        username: params.username,
      })
      .andWhere('user.isDeleted = 0')
      .getOne();
    // 用户名未命中且输入是手机号：按手机号回退匹配（同手机号多账号时取密码命中的启用账号）
    const loginPhone = normalizePhone(params.username);
    if (!user && loginPhone) {
      const hashed = md5(params.password);
      const phoneAccounts = await this.baseSysUserEntity.find({
        where: { phone: loginPhone, isDeleted: 0 },
        order: { id: 'ASC' },
      });
      const matched = phoneAccounts.filter(a => a.password === hashed);
      user = matched.find(a => a.status !== 0) || matched[0] || null;
    }
    if (!user || user.status === 0 || user.password !== md5(params.password)) {
      throw new CoolCommException('账户或密码不正确');
    }

    return this.completeAccountLogin(user, {
      fallbackNickname: params.username,
      qywxCode: params.qywxCode,
      qywxBindToken: params.qywxBindToken,
      bypassMustChange: false,
    });
  }

  /**
   * 账号登录后段（密码登录 / 短信登录共用）：
   * 找/建员工行并绑定 adminId → 企微绑定（可选）→ 签发 staff token + 身份列表。
   */
  private async completeAccountLogin(
    user: BaseSysUserEntity,
    opts: {
      fallbackNickname?: string;
      qywxCode?: string;
      qywxBindToken?: string;
      bypassMustChange?: boolean;
    }
  ) {
    // 2、找/建 staff 记录并绑定 adminId（决策：登录时自动创建）
    let staff = await this.staffStaffEntity.findOneBy({
      adminId: user.id,
      isDeleted: 0,
    });
    if (!staff) {
      // 若该手机号已存在独立 staff 记录（如之前微信登录创建过但未绑定），先尝试按手机号匹配合并
      if (user.phone) {
        const byPhone = await this.staffStaffEntity.findOneBy({
          phone: user.phone,
          isDeleted: 0,
        });
        if (byPhone && !byPhone.adminId) {
          await this.staffStaffEntity.update(
            { id: byPhone.id },
            { adminId: user.id, phone: user.phone }
          );
          staff = await this.staffStaffEntity.findOneBy({ id: byPhone.id });
        }
      }
      if (!staff) {
        staff = await this.staffStaffEntity.save({
          openid: '',
          unionid: `admin-${user.id}`,
          nickname: user.nickName || user.username,
          avatar: user.headImg || '',
          phone: user.phone || '',
          adminId: user.id,
          status: 1,
          isDeleted: 0,
        });
        // 新建员工行挂接人员主档（失败不影响登录）
        if (this.basePersonService) {
          try {
            const personId = await this.basePersonService.ensureStaffPerson(
              staff
            );
            if (personId) {
              staff.personId = personId;
            }
          } catch (err: any) {
            this.logger?.warn?.(
              `账号登录新建员工 ${staff.id} 挂接人员主档失败（不影响登录）: ${
                err?.message || err
              }`
            );
          }
        }
      }
    }
    if (staff.status === 0) {
      throw new CoolCommException('该账号已被禁用，请联系管理员');
    }

    // 2.5、若从企微环境回落而来，顺手绑定企业微信 userid（优先 bindToken，失败不影响登录）
    if (opts.qywxBindToken || opts.qywxCode) {
      await this.staffQywxService.bindStaff(
        staff.id,
        opts.qywxCode,
        opts.qywxBindToken
      );
    }

    // 3、签发 staff token（现有通用方法）+ 统一身份列表
    const identities = await this.resolveLoginIdentities(staff);
    const single = this.pickSingleIdentity(identities);
    const data = await this.token({
      id: staff.id,
      ...(single ? { identityId: single.identityId } : {}),
    });
    // 附带账号展示信息，供小程序多账号快照直接入列，无需二次请求
    return {
      ...data,
      staffId: staff.id,
      adminId: user.id,
      nickname:
        user.name ||
        user.nickName ||
        staff.nickname ||
        opts.fallbackNickname ||
        '',
      avatar: user.headImg || staff.avatar || '',
      dealerName: user.dealerName || '',
      phone: user.phone || staff.phone || '',
      identities,
      identityId: single ? single.identityId : null,
      // 短信登录视为已证明手机号：不强制改密（不改 DB 原值）
      mustChangePassword: opts.bypassMustChange
        ? false
        : Number(user.mustChangePassword) === 1,
    };
  }

  /** 按规范化手机号查启用账号（与账号登录手机号匹配同口径，id 升序） */
  private async findActiveAccountsByPhone(normalizedPhone: string) {
    if (!normalizedPhone) return [];
    // 手机号落库格式可能不统一（带空格/连字符/+86），按规范化结果全量匹配
    const rows = await this.baseSysUserEntity.find({});
    return (rows || [])
      .filter(
        a =>
          Number(a.isDeleted ?? 0) !== 1 &&
          Number(a.status) !== 0 &&
          normalizePhone(a.phone) === normalizedPhone
      )
      .sort((a, b) => Number(a.id) - Number(b.id));
  }

  /**
   * 发送员工端登录短信验证码（公开接口）
   * 账号不存在也返回成功且不真发短信，避免暴露账号是否存在。
   */
  async sendLoginSms(rawPhone: any, ip?: string) {
    const phone = normalizePhone(rawPhone);
    if (!phone) {
      throw new CoolCommException('手机号格式不正确');
    }
    await this.baseSmsService?.assertIpLimit?.(
      'staff-login-send',
      String(ip || ''),
      20,
      600
    );
    const accounts = await this.findActiveAccountsByPhone(phone);
    await this.baseSmsService.sendCode('staffLogin', phone, {
      deliver: accounts.length > 0,
    });
    return { sent: true };
  }

  /**
   * 员工端短信验证码登录（公开接口）
   * 复用账号登录的账号匹配（同手机号多旧账号取 min(id)）+ 员工行 + 身份列表返回结构；
   * 短信登录视为已证明手机号，不触发 mustChangePassword 强制改密。
   */
  async smsLogin(params: {
    phone: string;
    code: string;
    qywxCode?: string;
    qywxBindToken?: string;
  }) {
    const phone = normalizePhone(params?.phone);
    if (!phone) {
      throw new CoolCommException('请输入正确的手机号');
    }
    const verify = await this.baseSmsService.verifyCode(
      'staffLogin',
      phone,
      params?.code
    );
    if (!verify.ok) {
      throw new CoolCommException(smsVerifyMessage(verify));
    }
    const accounts = await this.findActiveAccountsByPhone(phone);
    if (accounts.length === 0) {
      throw new CoolCommException('账号不存在或已停用');
    }
    const user = accounts[0];
    return this.completeAccountLogin(user, {
      fallbackNickname: user.username,
      qywxCode: params?.qywxCode,
      qywxBindToken: params?.qywxBindToken,
      bypassMustChange: true,
    });
  }

  /**
   * 员工端修改密码（账号登录遇到 mustChangePassword=1 时强制先改密）：
   * 校验旧密码、新密码强度（与后台同规则）、不能与原密码/初始密码相同；
   * 写新密码 + passwordV+1 + mustChangePassword=0。
   */
  async changePassword(params: { oldPassword: string; newPassword: string }) {
    const staffId = Number(this.ctx?.staff?.id);
    if (!Number.isFinite(staffId) || staffId <= 0) {
      throw new CoolCommException('登录失效~', 401);
    }
    const staff = await this.staffStaffEntity.findOneBy({ id: staffId });
    if (!staff || Number(staff.status) === 0) {
      throw new CoolCommException('该账号已被禁用，请联系管理员');
    }
    if (!staff.adminId) {
      throw new CoolCommException('该账号未关联登录账号，无法修改密码');
    }
    const user = await this.baseSysUserEntity.findOneBy({
      id: staff.adminId,
    });
    if (!user || Number(user.isDeleted) === 1) {
      throw new CoolCommException('关联账号不存在');
    }
    const oldPassword = params?.oldPassword;
    const newPassword = params?.newPassword;
    if (
      !oldPassword ||
      md5(String(oldPassword)) !== String(user.password || '')
    ) {
      throw new CoolCommException('原密码错误');
    }
    const policyErr = validateNewPassword(newPassword, {
      oldPassword: String(oldPassword),
      phone: user.phone || staff.phone,
    });
    if (policyErr) {
      throw new CoolCommException(policyErr);
    }
    const newPasswordV = Number(user.passwordV || 1) + 1;
    await this.baseSysUserEntity.update(
      { id: user.id },
      {
        password: md5(String(newPassword)),
        passwordV: newPasswordV,
        mustChangePassword: 0,
        updateTime: new Date(),
      }
    );
    return { mustChangePassword: false };
  }

  /**
   * 微信登录 获得token
   * @param wxUserInfo 微信用户信息
   * @returns
   */
  async wxLoginToken(wxUserInfo) {
    const wxIdentity = this.extractWxIdentity(wxUserInfo);
    let userInfo: any = await this.findStaffByWxInfo(wxUserInfo);
    if (!userInfo) {
      // const file = await this.pluginService.getInstance('upload');
      // const avatarUrl = await file.downAndUpload(
      //   wxUserInfo.avatarUrl,
      //   uuid() + '.png'
      // );
      const storedUnionid =
        wxIdentity?.unionid ||
        wxIdentity?.openid ||
        String(wxUserInfo?.unionid ?? '').trim() ||
        String(wxUserInfo?.openid ?? '').trim();
      userInfo = await this.staffStaffEntity.save({
        unionid: storedUnionid,
        openid: wxIdentity?.openid || String(wxUserInfo?.openid ?? '').trim(),
        nickname: wxUserInfo.nickName,
        avatar: wxUserInfo.avatarUrl,
        gender: wxUserInfo.gender,
        isDeleted: 0,
      });
    } else if (userInfo.status === 0) {
      throw new CoolCommException('该账号已被禁用，请联系管理员');
    }
    // 命中后补写微信身份（staff_staff.openid/unionid 占位回填 + 人员主档身份键）
    await this.applyWxIdentityToStaff(userInfo, wxIdentity);
    // 挂接人员主档：按真实 unionid 唯一命中或 phone 唯一命中，否则新建（失败不影响登录）
    if (!userInfo.personId && this.basePersonService) {
      try {
        const personId = await this.basePersonService.ensureStaffPerson(
          userInfo
        );
        if (personId) {
          userInfo.personId = personId;
          await this.applyWxIdentityToStaff(userInfo, wxIdentity);
        }
      } catch (err: any) {
        this.logger?.warn?.(
          `微信登录员工 ${userInfo.id} 挂接人员主档失败（不影响登录）: ${
            err?.message || err
          }`
        );
      }
    }
    const identities = await this.resolveLoginIdentities(userInfo);
    const single = this.pickSingleIdentity(identities);
    const data = await this.token({
      id: userInfo.id,
      ...(single ? { identityId: single.identityId } : {}),
    });
    return {
      ...data,
      identities,
      identityId: single ? single.identityId : null,
      mustChangePassword: false,
    };
  }

  /**
   * 刷新token
   * @param refreshToken
   */
  async refreshToken(refreshToken) {
    try {
      const info = jwt.verify(refreshToken, this.jwtConfig.secret);
      if (!info['isRefresh']) {
        throw new CoolCommException('token类型非refreshToken');
      }
      const userInfo = await this.staffStaffEntity.findOneBy({
        id: info['id'],
      });
      if (!userInfo || userInfo.status === 0) {
        throw new CoolCommException('该账号已被禁用，请联系管理员');
      }
      // 保留已选业务身份
      const tokenInfo: any = { id: userInfo.id };
      if (info['identityId'] !== undefined && info['identityId'] !== null) {
        tokenInfo.identityId = Number(info['identityId']);
      }
      return this.token(tokenInfo);
    } catch (e) {
      throw new CoolCommException(
        '刷新token失败，请检查refreshToken是否正确或过期'
      );
    }
  }

  /**
   * 获得token
   * @param info
   * @returns
   */
  async token(info) {
    const { expire, refreshExpire } = this.jwtConfig;
    return {
      expire,
      token: await this.generateToken(info),
      refreshExpire,
      refreshToken: await this.generateToken(info, true),
    };
  }

  /**
   * 生成token
   * @param tokenInfo 信息
   */
  async generateToken(info, isRefresh = false) {
    const { expire, refreshExpire, secret } = this.jwtConfig;
    const user = await this.staffStaffEntity.findOneBy({ id: Equal(info.id) });
    const tokenInfo = {
      isRefresh,
      ...info,
      tenantId: user?.tenantId,
      adminId: user?.adminId,
    };
    return jwt.sign(tokenInfo, secret, {
      expiresIn: isRefresh ? refreshExpire : expire,
    });
  }
}
