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
   * 已有同手机号账号 → 直接返回不建不覆盖;
   * 无账号 → 查启用档案(美导优先,与 scope 判序一致;同表多条取 id 最小)
   * → 建号(随机密码不可后台登录,挂档案归属经销商,绑最小角色)
   * → 回填档案 adminUserId(仅空值,不覆盖人工指认)。
   * 查无档案返回 null,调用方维持「查无此人」口径。
   */
  async provisionByPhone(phone: string): Promise<ProvisionResult | null> {
    const clean = (phone || '').trim();
    if (!/^1[3-9]\d{9}$/.test(clean)) {
      return null;
    }

    // 1、已有同手机号账号:直接返回(id 最小,口径稳定)
    const existAdmin = await this.baseSysUserEntity.findOne({
      where: { phone: clean, isDeleted: 0 },
      order: { id: 'ASC' },
    });
    if (existAdmin) {
      return { adminId: existAdmin.id, created: false };
    }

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
    if (!profile) {
      return null;
    }
    const source: ProvisionSource = guide ? 'guide' : 'expert';
    const roleDef = PROVISION_ROLES.find(r => r.source === source);

    // 3、建号:username 语义唯一(编号缺失回退手机号;仍冲突加档案 id 后缀)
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
    }

    // 3.5、新建账号时挂接人员主档并写 phone 身份键（失败不阻断供给旧流程）
    if (adminRow && this.basePersonService) {
      try {
        await this.basePersonService.ensurePersonForBaseUser(adminRow, clean);
      } catch (e: any) {
        console.warn(
          `[staff-provision] 手机号 ${clean} 挂接人员主档失败（不阻断供给）: ${
            e?.message || e
          }`
        );
      }
    }

    // 4、绑最小角色(幂等,已绑不重复插)
    if (roleId) {
      const has = await this.baseSysUserRoleEntity.findOneBy({
        userId: adminId,
        roleId,
      });
      if (!has) {
        await this.baseSysUserRoleEntity.save({ userId: adminId, roleId });
      }
    }

    // 5、回填档案 adminUserId(仅空值;不覆盖人工指认,同回填 SQL 口径)
    if (!profile.adminUserId) {
      if (source === 'guide') {
        await this.guideEntity.update(profile.id, { adminUserId: adminId });
      } else {
        await this.expertEntity.update(profile.id, { adminUserId: adminId });
      }
    }
    // 注:供给新建的账号此前不可能已被 scope 缓存引用,无需清缓存(60s TTL 兜底)

    return { adminId, created, source };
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
