import { Inject, Provide, Config, InjectClient } from '@midwayjs/core';
import { BaseService, CoolCommException } from '@cool-midway/core';
import { LoginDTO } from '../../dto/login';
import { v1 as uuid } from 'uuid';
import { BaseSysUserEntity } from '../../entity/sys/user';
import { Repository } from 'typeorm';
import { InjectEntityModel } from '@midwayjs/typeorm';
import * as md5 from 'md5';
import { BaseSysRoleService } from './role';
import * as _ from 'lodash';
import { BaseSysMenuService } from './menu';
import { BaseSysDepartmentService } from './department';
import * as jwt from 'jsonwebtoken';
import { Context } from '@midwayjs/koa';
import { CachingFactory, MidwayCache } from '@midwayjs/cache-manager';
import { Utils } from '../../../../comm/utils';
import * as svgCaptcha from 'svg-captcha';
import { BaseIdentityService, IdentityItem } from '../identity';
import { BaseUserIdentityEntity } from '../../entity/sys/user_identity';
import { validateNewPassword } from '../../password_policy';

/**
 * 登录
 */
@Provide()
export class BaseSysLoginService extends BaseService {
  @InjectClient(CachingFactory, 'default')
  midwayCache: MidwayCache;

  @InjectEntityModel(BaseSysUserEntity)
  baseSysUserEntity: Repository<BaseSysUserEntity>;

  @Inject()
  baseSysRoleService: BaseSysRoleService;

  @Inject()
  baseSysMenuService: BaseSysMenuService;

  @Inject()
  baseSysDepartmentService: BaseSysDepartmentService;

  @Inject()
  baseIdentityService: BaseIdentityService;

  @Inject()
  ctx: Context;

  @Inject()
  utils: Utils;

  @Config('module.base')
  coolConfig;

  /**
   * 登录
   * @param login
   */
  async login(login: LoginDTO) {
    const { username, captchaId, verifyCode, password } = login;
    // 校验验证码
    const checkV = await this.captchaCheck(captchaId, verifyCode);
    if (!checkV) {
      throw new CoolCommException('验证码不正确');
    }
    // 用户名精确匹配（区分大小写），与创建时唯一性检查同口径
    const user = await this.baseSysUserEntity
      .createQueryBuilder('user')
      .where('user.username COLLATE utf8mb4_bin = :username', { username })
      .andWhere('user.isDeleted = 0')
      .getOne();
    // 校验用户
    if (!user) {
      throw new CoolCommException('账户或密码不正确~');
    }
    // 校验用户状态及密码
    if (user.status === 0 || user.password !== md5(password)) {
      throw new CoolCommException('账户或密码不正确~');
    }

    // 统一身份：有 base_user_identity 行 → 身份登录；无任何身份行 → legacy 兜底保持原行为
    const allRows = await this.baseIdentityService.listRows(user.id);
    const legacy = allRows.length === 0;
    const identityScoped = !legacy;
    let roleIds: number[] = [];
    let selectedIdentity: BaseUserIdentityEntity | null = null;
    let identities: IdentityItem[] = [];

    if (legacy) {
      roleIds = await this.baseSysRoleService.getByUser(user.id);
      if (_.isEmpty(roleIds)) {
        throw new CoolCommException('该用户未设置任何角色，无法登录~');
      }
    } else {
      const activeRows = allRows.filter(r => Number(r.status ?? 1) === 1);
      if (activeRows.length === 0) {
        throw new CoolCommException('该账号没有可用身份，请联系管理员~');
      }
      // 后台登录至少需要一个带后台角色的身份（GUIDE/EXPERT 等仅员工端身份不可进后台）
      const adminCapable = activeRows.filter(r => Number(r.roleId) > 0);
      if (adminCapable.length === 0) {
        throw new CoolCommException('该用户未设置任何角色，无法登录~');
      }
      identities = await this.baseIdentityService.buildItems(user.id, null);
      if (activeRows.length === 1) {
        // 单身份自动选中写入 token
        selectedIdentity = activeRows[0];
        roleIds = [Number(selectedIdentity.roleId)];
        await this.baseIdentityService.cacheIdentitySession(
          user.id,
          selectedIdentity
        );
      }
    }

    const selectedIdentityId = identityScoped
      ? selectedIdentity
        ? Number(selectedIdentity.id)
        : null
      : undefined;

    // 生成token
    const { expire, refreshExpire } = this.coolConfig.jwt.token;
    const tokenOpts = identityScoped
      ? { identityScoped: true, identityId: selectedIdentityId }
      : undefined;
    const result: any = {
      expire,
      token: await this.generateToken(user, roleIds, expire, false, tokenOpts),
      refreshExpire,
      refreshToken: await this.generateToken(
        user,
        roleIds,
        refreshExpire,
        true,
        tokenOpts
      ),
    };

    // 将用户相关信息保存到缓存
    if (legacy) {
      const perms = await this.baseSysMenuService.getPerms(roleIds);
      const departments = await this.baseSysDepartmentService.getByRoleIds(
        roleIds,
        user.username === 'admin'
      );
      await this.midwayCache.set(`admin:department:${user.id}`, departments);
      await this.midwayCache.set(`admin:perms:${user.id}`, perms);
    }
    await this.midwayCache.set(`admin:token:${user.id}`, result.token);
    await this.midwayCache.set(
      `admin:token:refresh:${user.id}`,
      result.refreshToken
    );
    await this.baseIdentityService.setMustChangePassword(
      user.id,
      Number(user.mustChangePassword) === 1
    );

    return {
      ...result,
      // 身份列表（启用）；legacy 账号为空数组
      identities,
      // 单身份自动选中时的当前身份；多身份待选 / legacy 为 null
      identity: selectedIdentity
        ? identities.find(i => i.id === Number(selectedIdentity.id)) || null
        : null,
      legacy,
      mustChangePassword: Number(user.mustChangePassword) === 1,
    };
  }

  /**
   * 选择/切换身份：校验属于本人且启用 → 重新签发带 identityId 的 token，
   * 覆盖 admin:token:${userId}（单 token 机制，旧 token 立即失效）
   */
  async selectIdentity(identityId: any) {
    const admin: any = this.ctx.admin || {};
    const userId = Number(admin.userId);
    if (!Number.isFinite(userId) || userId <= 0) {
      throw new CoolCommException('登录失效~', 401);
    }
    const iid = Number(identityId);
    if (!Number.isInteger(iid) || iid <= 0) {
      throw new CoolCommException('身份参数不合法', 400);
    }
    const identity = await this.baseIdentityService.getActiveIdentityForUser(
      userId,
      iid
    );
    if (!identity) {
      throw new CoolCommException('身份不存在或已停用', 403);
    }
    const user = await this.baseSysUserEntity.findOneBy({ id: userId });
    if (!user || Number(user.isDeleted) === 1 || Number(user.status) === 0) {
      throw new CoolCommException('账号不存在或已禁用~', 401);
    }

    const roleIds = this.baseIdentityService.identityRoleIds(identity);
    await this.baseIdentityService.cacheIdentitySession(userId, identity);

    const { expire, refreshExpire } = this.coolConfig.jwt.token;
    const tokenOpts = { identityScoped: true, identityId: iid };
    const token = await this.generateToken(
      user,
      roleIds,
      expire,
      false,
      tokenOpts
    );
    const refreshToken = await this.generateToken(
      user,
      roleIds,
      refreshExpire,
      true,
      tokenOpts
    );
    await this.midwayCache.set(`admin:token:${userId}`, token);
    await this.midwayCache.set(`admin:token:refresh:${userId}`, refreshToken);

    const items = await this.baseIdentityService.buildItems(userId, iid);
    const item = items.find(i => i.id === iid) || null;
    return {
      expire,
      token,
      refreshExpire,
      refreshToken,
      identity: item,
    };
  }

  /**
   * 修改密码（登录后强制改密 / 个人修改共用）：
   * 校验旧密码、新密码强度、不得与旧密码或初始密码相同；
   * 写新密码 + passwordV+1（旧 token 立即失效）+ mustChangePassword=0，返回新 token
   */
  async changePassword(oldPassword: any, newPassword: any) {
    const admin: any = this.ctx.admin || {};
    const userId = Number(admin.userId);
    if (!Number.isFinite(userId) || userId <= 0) {
      throw new CoolCommException('登录失效~', 401);
    }
    const user = await this.baseSysUserEntity.findOneBy({ id: userId });
    if (!user || Number(user.isDeleted) === 1) {
      throw new CoolCommException('用户不存在');
    }
    if (
      !oldPassword ||
      md5(String(oldPassword)) !== String(user.password || '')
    ) {
      throw new CoolCommException('原密码错误');
    }
    const policyErr = validateNewPassword(newPassword, {
      oldPassword: String(oldPassword),
      phone: user.phone,
    });
    if (policyErr) {
      throw new CoolCommException(policyErr);
    }
    const newPasswordV = Number(user.passwordV || 1) + 1;
    await this.baseSysUserEntity.update(
      { id: userId },
      {
        password: md5(String(newPassword)),
        passwordV: newPasswordV,
        mustChangePassword: 0,
        updateTime: new Date(),
      }
    );
    await this.midwayCache.set(`admin:passwordVersion:${userId}`, newPasswordV);
    await this.baseIdentityService.setMustChangePassword(userId, false);

    const identityScoped = !!admin.identityScoped;
    const identityId = admin.identityId ?? null;
    const roleIds = Array.isArray(admin.roleIds) ? admin.roleIds : [];
    const freshUser: any = {
      ...user,
      passwordV: newPasswordV,
      mustChangePassword: 0,
    };
    const { expire, refreshExpire } = this.coolConfig.jwt.token;
    const tokenOpts = identityScoped
      ? { identityScoped: true, identityId }
      : undefined;
    const token = await this.generateToken(
      freshUser,
      roleIds,
      expire,
      false,
      tokenOpts
    );
    const refreshToken = await this.generateToken(
      freshUser,
      roleIds,
      refreshExpire,
      true,
      tokenOpts
    );
    await this.midwayCache.set(`admin:token:${userId}`, token);
    await this.midwayCache.set(`admin:token:refresh:${userId}`, refreshToken);
    return {
      expire,
      token,
      refreshExpire,
      refreshToken,
      mustChangePassword: false,
    };
  }

  /**
   * 验证码
   * @param width 宽
   * @param height 高
   */
  async captcha(width = 150, height = 50, color = '#fff') {
    const svg = svgCaptcha.create({
      // ignoreChars: 'qwertyuiopasdfghjklzxcvbnmQWERTYUIOPASDFGHJKLZXCVBNM',
      width,
      height,
      noise: 3,
    });
    const result = {
      captchaId: uuid(),
      data: svg.data.replace(/"/g, "'"),
    };
    // 文字变白
    const rpList = [
      '#111',
      '#222',
      '#333',
      '#444',
      '#555',
      '#666',
      '#777',
      '#888',
      '#999',
    ];
    rpList.forEach(rp => {
      result.data = result.data['replaceAll'](rp, color);
    });

    // Convert SVG to base64
    const base64Data = Buffer.from(result.data).toString('base64');
    result.data = `data:image/svg+xml;base64,${base64Data}`;

    // 半小时过期
    await this.midwayCache.set(
      `verify:img:${result.captchaId}`,
      svg.text.toLowerCase(),
      1800 * 1000
    );
    return result;
  }

  /**
   * 退出登录
   */
  async logout() {
    if (!this.coolConfig.jwt.sso) return;
    const { userId } = this.ctx.admin;
    await this.midwayCache.del(`admin:department:${userId}`);
    await this.midwayCache.del(`admin:perms:${userId}`);
    await this.midwayCache.del(`admin:token:${userId}`);
    await this.midwayCache.del(`admin:token:refresh:${userId}`);
    await this.midwayCache.del(`admin:passwordVersion:${userId}`);
  }

  /**
   * 检验图片验证码
   * @param captchaId 验证码ID
   * @param value 验证码
   */
  async captchaCheck(captchaId, value) {
    const rv = await this.midwayCache.get(`verify:img:${captchaId}`);
    if (!rv || !value || value.toLowerCase() !== rv) {
      return false;
    } else {
      this.midwayCache.del(`verify:img:${captchaId}`);
      return true;
    }
  }

  /**
   * 生成token
   * @param user 用户对象
   * @param roleIds 角色集合
   * @param expire 过期
   * @param isRefresh 是否是刷新
   */
  async generateToken(
    user,
    roleIds,
    expire,
    isRefresh?,
    identityOpts?: { identityScoped?: boolean; identityId?: number | null }
  ) {
    await this.midwayCache.set(
      `admin:passwordVersion:${user.id}`,
      user.passwordV
    );
    const tokenInfo: any = {
      isRefresh: false,
      roleIds,
      username: user.username,
      name: user.name,
      userId: user.id,
      passwordVersion: user.passwordV,
      tenantId: user['tenantId'],
    };
    // 统一身份 token：带 identityScoped 标记；legacy token 保持原载荷结构
    if (identityOpts?.identityScoped) {
      tokenInfo.identityScoped = true;
      tokenInfo.identityId =
        identityOpts.identityId != null
          ? Number(identityOpts.identityId)
          : null;
    }
    if (isRefresh) {
      tokenInfo.isRefresh = true;
    }
    return jwt.sign(tokenInfo, this.coolConfig.jwt.secret, {
      expiresIn: expire,
    });
  }

  /**
   * 刷新token
   * @param token
   */
  async refreshToken(token: string) {
    const decoded = jwt.verify(token, this.coolConfig.jwt.secret);
    if (decoded && decoded['isRefresh']) {
      delete decoded['exp'];
      delete decoded['iat'];

      const { expire, refreshExpire } = this.coolConfig.jwt.token;
      decoded['isRefresh'] = false;
      const result = {
        expire,
        token: jwt.sign(decoded, this.coolConfig.jwt.secret, {
          expiresIn: expire,
        }),
        refreshExpire,
        refreshToken: '',
      };
      decoded['isRefresh'] = true;
      result.refreshToken = jwt.sign(decoded, this.coolConfig.jwt.secret, {
        expiresIn: refreshExpire,
      });
      await this.midwayCache.set(
        `admin:passwordVersion:${decoded['userId']}`,
        decoded['passwordVersion']
      );
      await this.midwayCache.set(
        `admin:token:${decoded['userId']}`,
        result.token
      );
      return result;
    }
  }
}
