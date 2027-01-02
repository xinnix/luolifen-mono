import { Inject, Provide } from '@midwayjs/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { In, IsNull, Repository } from 'typeorm';
import { v1 as uuid } from 'uuid';
import * as md5 from 'md5';
import { BaseSysUserEntity } from '../../base/entity/sys/user';
import { BaseSysRoleEntity } from '../../base/entity/sys/role';
import { BaseSysUserRoleEntity } from '../../base/entity/sys/user_role';
import { UserGuideEntity } from '../../user/entity/guide';
import { UserExpertEntity } from '../../user/entity/expert';
import { StaffScopeService } from './scope';
import { BasePersonService } from '../../base/service/person';
import {
  PersonIdentityService,
  normalizeIdentityPhone,
} from '../../base/service/person_identity';

/**
 * 自动供给角色定义(name 唯一;menuIdList 空 = 无后台菜单权限,纯小程序登录身份)
 */
const PROVISION_ROLES = [
  { name: 'self_guide', label: '美导', source: 'guide' },
  { name: 'self_expert', label: '美容师', source: 'expert' },
] as const;

type ProvisionSource = (typeof PROVISION_ROLES)[number]['source'];

export interface ProvisionResult {
  /** 管理员账号 id(base_sys_user.id) */
  adminId: number;
  /** 本次是否新建(false = 已有账号直接命中) */
  created: boolean;
  /** 供给来源档案类型(仅新建时有意义) */
  source?: ProvisionSource;
}

/**
 * 员工账号自动供给(美导/美容师登录员工端的账号派生)
 *
 * 主数据源是 user_guide / user_expert 档案,base_sys_user 员工账号是派生物:
 * 登录查无可关联账号时按手机号自动建号,新增/导入档案时预建,两者幂等。
 * 口径:openspec add-self-staff-login design §1。
 */
@Provide()
export class StaffProvisionService {
  @InjectEntityModel(BaseSysUserEntity)
  baseSysUserEntity: Repository<BaseSysUserEntity>;

  @InjectEntityModel(BaseSysRoleEntity)
  baseSysRoleEntity: Repository<BaseSysRoleEntity>;

  @InjectEntityModel(BaseSysUserRoleEntity)
  baseSysUserRoleEntity: Repository<BaseSysUserRoleEntity>;

  @InjectEntityModel(UserGuideEntity)
  guideEntity: Repository<UserGuideEntity>;

  @InjectEntityModel(UserExpertEntity)
  expertEntity: Repository<UserExpertEntity>;

  @Inject()
  staffScopeService: StaffScopeService;

  @Inject()
  basePersonService: BasePersonService;

  @Inject()
  personIdentityService: PersonIdentityService;

  /**
   * 幂等建供给角色(按 name 查找,无则建),返回 name → roleId
   */
  async ensureRoles(): Promise<Map<string, number>> {
    const names = PROVISION_ROLES.map(r => r.name);
    const existing = await this.baseSysRoleEntity.findBy({ name: In(names) });
    const map = new Map(existing.map(r => [r.name, r.id]));
    for (const def of PROVISION_ROLES) {
      if (map.has(def.name)) {
        continue;
      }
      const role = await this.baseSysRoleEntity.save({
        userId: '1',
        name: def.name,
        label: def.label,
        level: 0,
        remark: '员工端自动账号供给角色(无后台菜单权限)',
        menuIdList: [],
        departmentIdList: [],
        relevance: false,
      });
      map.set(def.name, role.id);
    }
    return map;
  }

  /**
   * 按手机号供给管理员账号(幂等)
   *
   * 已有同手机号账号 → 不重复建号,但仍须回填档案(adminUserId/personId 仅空写)
   * 并写/补 GUIDE 或 EXPERT 业务身份行(P0 统一人员账号修复:此前直接 early return
   * 导致已有账号人员无法回填档案、无身份数据);
   * 无账号 → 查启用档案(美导优先,与 scope 判序一致;同表多条取 id 最小)
   * → 建号(随机密码不可后台登录,挂档案归属经销商,绑最小角色,mustChangePassword=1)
   * → 回填档案 adminUserId(仅空值,不覆盖人工指认) + personId(仅空值)
   * → 写业务身份行。
   * 查无账号且查无档案返回 null,调用方维持「查无此人」口径。
   */
  async provisionByPhone(phone: string): Promise<ProvisionResult | null> {
    const clean = normalizeIdentityPhone(phone) || String(phone || '').trim();
    if (!/^1[3-9]\d{9}$/.test(clean)) {
      return null;
    }

    // 1、已有同手机号账号(id 最小,口径稳定)
    const existAdmin = await this.baseSysUserEntity.findOne({
      where: { phone: clean, isDeleted: 0 },
      order: { id: 'ASC' },
    });

    // 2、查启用档案:美导优先;档案 isDeleted 无默认值,存量可能是 NULL,OR 兼容
    const guide = await this.guideEntity.findOne({
      where: [
        { phone: clean, status: 1, isDeleted: 0 },
        { phone: clean, status: 1, isDeleted: IsNull() as any },
      ],
      order: { id: 'ASC' },
    });
    const expert = guide
      ? null
      : await this.expertEntity.findOne({
          where: [
            { phone: clean, status: 1, isDeleted: 0 },
            { phone: clean, status: 1, isDeleted: IsNull() as any },
          ],
          order: { id: 'ASC' },
        });
    const profile = guide ?? expert;

    // 3、已有账号:不重复建号,但回填档案与身份行(修复此前早退跳过回填)
    if (existAdmin) {
      if (profile) {
        const source: ProvisionSource = guide ? 'guide' : 'expert';
        await this.syncProfileBinding(existAdmin, profile, source, clean);
      }
      return { adminId: existAdmin.id, created: false };
    }

    if (!profile) {
      return null;
    }
    const source: ProvisionSource = guide ? 'guide' : 'expert';
    const roleDef = PROVISION_ROLES.find(r => r.source === source);

    // 4、建号:username 语义唯一(编号缺失回退手机号;仍冲突加档案 id 后缀)
    const roleMap = await this.ensureRoles();
    const roleId = roleDef ? roleMap.get(roleDef.name) : undefined;
    const code =
      source === 'guide'
        ? (profile as UserGuideEntity).guideCode
        : (profile as UserExpertEntity).salerCode;
    let username = `${source}_${code || 'p' + clean}`;
    const existUsername = await this.baseSysUserEntity.findOneBy({ username });
    if (existUsername) {
      username = `${username}_${profile.id}`;
    }

    let adminId: number;
    let created = true;
    let adminRow: BaseSysUserEntity = null;
    try {
      const admin = await this.baseSysUserEntity.save({
        username,
        // 随机密码:持有人不知晓,不能用于管理后台登录
        password: md5(uuid()),
        mustChangePassword: 1,
        name: profile.name || username,
        nickName: profile.name || username,
        phone: clean,
        dealerId: profile.dealerId || 1,
        dealerName: profile.dealerName || '',
        status: 1,
        isDeleted: 0,
        remark: `员工端自动建号 来源:${
          source === 'guide' ? 'user_guide' : 'user_expert'
        }#${profile.id}`,
      });
      adminId = admin.id;
      adminRow = admin;
    } catch (e) {
      // 并发兜底:同手机号并发建号时重查一次,查不到才向上抛
      const again = await this.baseSysUserEntity.findOne({
        where: { phone: clean, isDeleted: 0 },
        order: { id: 'ASC' },
      });
      if (!again) {
        throw e;
      }
      adminId = again.id;
      created = false;
      adminRow = again;
    }

    // 5、绑最小角色(幂等,已绑不重复插)
    if (roleId) {
      const has = await this.baseSysUserRoleEntity.findOneBy({
        userId: adminId,
        roleId,
      });
      if (!has) {
        await this.baseSysUserRoleEntity.save({ userId: adminId, roleId });
      }
    }

    // 6、回填档案 adminUserId(仅空值;不覆盖人工指认,同回填 SQL 口径)
    // 7、挂接人员主档 + 写 phone 身份键 + 回填档案 personId + 写业务身份行
    if (adminRow) {
      await this.syncProfileBinding(adminRow, profile, source, clean, roleId);
    } else {
      // 并发兜底分支:重查得到的账号行也需要补档案回填与身份
      const againRow = await this.baseSysUserEntity.findOne({
        where: { id: adminId },
      });
      if (againRow) {
        await this.syncProfileBinding(againRow, profile, source, clean, roleId);
      }
    }
    // 注:供给新建的账号此前不可能已被 scope 缓存引用,无需清缓存(60s TTL 兜底)

    return { adminId, created, source };
  }

  /**
   * 回填档案 adminUserId/personId（仅空写，不覆盖人工指认）、挂接人员主档并写/补业务身份行。
   * 任一步失败只告警不阻断供给主流程（登录时 provisioning 仍会兜底）。
   */
  private async syncProfileBinding(
    admin: BaseSysUserEntity,
    profile: UserGuideEntity | UserExpertEntity,
    source: ProvisionSource,
    cleanPhone: string,
    knownRoleId?: number
  ): Promise<void> {
    const sourceTable = source === 'guide' ? 'user_guide' : 'user_expert';
    const isGuide = source === 'guide';
    const identityType = isGuide ? 'GUIDE' : 'EXPERT';
    const label = isGuide ? '美导' : '美容师';
    const guideProfile = profile as any;

    // 1) 人员主档：按 personId / 手机号唯一命中或新建（basePersonService 口径）
    let personId: number | null =
      admin.personId && Number(admin.personId) > 0
        ? Number(admin.personId)
        : null;
    if (!personId && this.basePersonService) {
      try {
        personId = await this.basePersonService.ensurePersonForBaseUser(
          admin,
          cleanPhone
        );
      } catch (e: any) {
        console.warn(
          `[staff-provision] 手机号 ${cleanPhone} 挂接人员主档失败（不阻断供给）: ${
            e?.message || e
          }`
        );
      }
    }

    // 2) 回填档案 adminUserId / personId（均仅空写，不覆盖人工指认）
    try {
      const profilePatch: any = {};
      if (!profile.adminUserId && admin.id) {
        profilePatch.adminUserId = admin.id;
      }
      if (
        personId &&
        (!profile.personId || Number(profile.personId) <= 0)
      ) {
        profilePatch.personId = personId;
      }
      if (Object.keys(profilePatch).length > 0) {
        if (isGuide) {
          await this.guideEntity.update(profile.id, profilePatch);
        } else {
          await this.expertEntity.update(profile.id, profilePatch);
        }
        Object.assign(profile, profilePatch);
      }
    } catch (e: any) {
      console.warn(
        `[staff-provision] 回填档案 ${sourceTable}#${profile.id} 失败（不阻断供给）: ${
          e?.message || e
        }`
      );
    }

    // 3) 写/补业务身份行（sourceTable=user_guide|user_expert，sourceId=profile.id）
    if (!this.personIdentityService) {
      return;
    }
    try {
      let roleId = knownRoleId;
      if (!roleId) {
        const roleDef = PROVISION_ROLES.find(r => r.source === source);
        const roleMap = await this.ensureRoles();
        roleId = roleDef ? roleMap.get(roleDef.name) : undefined;
      }
      await this.personIdentityService.upsertIdentity(admin.id, {
        identityType,
        roleId: roleId || null,
        dealerId: profile.dealerId || 1,
        brandId: isGuide ? Number(guideProfile.brandId || 0) : 0,
        sourceTable,
        sourceId: profile.id,
        label,
        status: 1,
      });
    } catch (e: any) {
      console.warn(
        `[staff-provision] 写业务身份 ${identityType} 失败（不阻断供给）: ${
          e?.message || e
        }`
      );
    }
  }

  /**
   * 单行预建(新增/导入档案后调用):失败静默记日志,
   * 登录时 provisioning 是权威兜底,此处失败不阻断档案写入。
   */
  async tryProvision(phone: string): Promise<ProvisionResult | null> {
    try {
      return await this.provisionByPhone(phone);
    } catch (e: any) {
      console.warn(
        `[staff-provision] 手机号 ${(
          phone || ''
        ).trim()} 预建账号失败(登录时会重试):`,
        e?.message || e
      );
      return null;
    }
  }
}
