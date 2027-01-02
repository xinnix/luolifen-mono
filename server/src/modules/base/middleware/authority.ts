import { App, Config, Inject, Middleware } from '@midwayjs/core';
import * as _ from 'lodash';
import { CoolCommException, CoolUrlTagData, TagTypes } from '@cool-midway/core';
import * as jwt from 'jsonwebtoken';
import { NextFunction, Context } from '@midwayjs/koa';
import {
  IMiddleware,
  IMidwayApplication,
  Init,
  InjectClient,
} from '@midwayjs/core';
import { CachingFactory, MidwayCache } from '@midwayjs/cache-manager';
import { Utils } from '../../../comm/utils';
import { BaseIdentityService } from '../service/identity';
import {
  IDENTITY_SELECT_REQUIRED,
  PASSWORD_CHANGE_REQUIRED,
  isIdentitySelectAllowed,
  isPasswordChangeAllowed,
  normalizeAdminUrl,
} from '../identity_error';

/**
 * 权限校验
 *
 * 统一身份（P1）：
 * - 强改密（mustChangePassword=1）：仅放行改密/个人信息/登出/身份列表与选择，其余返回业务码 PASSWORD_CHANGE_REQUIRED；
 * - 多身份待选（token.identityScoped && identityId=null）：仅放行身份列表/选择等，其余返回 IDENTITY_SELECT_REQUIRED；
 * - 已选身份：校验身份仍存在且启用，权限取 admin:perms:${userId}:${identityId}，单 token 生效（旧 token 立即 401）；
 * - legacy 账号（无身份行，token 无 identityScoped）：保持原 union 权限逻辑不变。
 */
@Middleware()
export class BaseAuthorityMiddleware
  implements IMiddleware<Context, NextFunction>
{
  @Config('koa.globalPrefix')
  prefix;

  @Config('module.base')
  jwtConfig;

  @InjectClient(CachingFactory, 'default')
  midwayCache: MidwayCache;

  @Inject()
  coolUrlTagData: CoolUrlTagData;

  @Inject()
  baseIdentityService: BaseIdentityService;

  @App()
  app: IMidwayApplication;

  @Inject()
  utils: Utils;

  ignoreUrls: string[] = [];

  @Init()
  async init() {
    this.ignoreUrls = this.coolUrlTagData.byKey(TagTypes.IGNORE_TOKEN, 'admin');
  }

  resolve() {
    return async (ctx: Context, next: NextFunction) => {
      let statusCode = 200;
      let { url } = ctx;
      url = url.replace(this.prefix, '').split('?')[0];
      const token = ctx.get('Authorization');
      const adminUrl = '/admin/';
      // 路由地址为 admin前缀的 需要权限校验
      if (_.startsWith(url, adminUrl)) {
        try {
          ctx.admin = jwt.verify(token, this.jwtConfig.jwt.secret);
          if (ctx.admin.isRefresh) {
            ctx.status = 401;
            throw new CoolCommException('登录失效~', ctx.status);
          }
        } catch (error) {}
        // 使用matchUrl方法来检查URL是否应该被忽略
        const isIgnored = this.ignoreUrls.some(pattern =>
          this.utils.matchUrl(pattern, url)
        );
        if (isIgnored) {
          await next();
          return;
        }
        if (ctx.admin) {
          const admin: any = ctx.admin;
          const rToken = await this.midwayCache.get(
            `admin:token:${admin.userId}`
          );
          // 判断密码版本是否正确
          const passwordV = await this.midwayCache.get(
            `admin:passwordVersion:${admin.userId}`
          );
          if (passwordV != admin.passwordVersion) {
            throw new CoolCommException('登录失效~', 401);
          }

          const identityScoped = !!admin.identityScoped;

          // 统一身份账号单 token 生效：旧 token（重新登录/切换身份后）立即失效
          if (identityScoped && rToken !== token) {
            throw new CoolCommException('登录失效~', 401);
          }

          // 强制改密：除白名单外一律返回业务码（HTTP 200 + code）
          const mustChange =
            await this.baseIdentityService.isMustChangePassword(admin.userId);
          if (mustChange && !isPasswordChangeAllowed(url)) {
            ctx.status = 200;
            ctx.body = {
              code: PASSWORD_CHANGE_REQUIRED,
              message: '首次登录请先修改初始密码',
            };
            return;
          }

          // 多身份待选：除白名单外一律返回业务码
          if (
            identityScoped &&
            admin.identityId == null &&
            !isIdentitySelectAllowed(url)
          ) {
            ctx.status = 200;
            ctx.body = {
              code: IDENTITY_SELECT_REQUIRED,
              message: '请先选择登录身份',
            };
            return;
          }

          // 已选身份：校验身份仍存在且启用（停用/删除后下次请求即拒绝）
          if (identityScoped && admin.identityId != null) {
            const identity =
              await this.baseIdentityService.getActiveIdentityForUser(
                admin.userId,
                admin.identityId
              );
            if (!identity) {
              throw new CoolCommException('登录失效~', 401);
            }
          }

          // 身份自服务接口（列表/选择）登录后可访问，不要求菜单权限
          if (normalizeAdminUrl(url).startsWith('/admin/base/identity/')) {
            await next();
            return;
          }

          // 超管拥有所有权限
          if (admin.username == 'admin' && !admin.isRefresh) {
            if (rToken !== token && this.jwtConfig.jwt.sso) {
              throw new CoolCommException('登录失效~', 401);
            } else {
              await next();
              return;
            }
          }
          // 要登录每个人都有权限的接口
          if (
            new RegExp(`^${adminUrl}?.*/comm/`).test(url) ||
            // 字典接口
            url == '/admin/dict/info/data'
          ) {
            await next();
            return;
          }
          // 如果传的token是refreshToken则校验失败
          if (admin.isRefresh) {
            throw new CoolCommException('登录失效~', 401);
          }
          if (!rToken) {
            throw new CoolCommException('登录失效或无权限访问~', 401);
          }
          if (!identityScoped && rToken !== token && this.jwtConfig.jwt.sso) {
            statusCode = 401;
          } else {
            let perms: string[] = [];
            if (identityScoped) {
              // per-identity 权限（身份 roleId 为空 → 无后台权限）
              perms = await this.baseIdentityService.getPermsForIdentity(
                admin.userId,
                admin.identityId
              );
            } else {
              perms = await this.midwayCache.get(`admin:perms:${admin.userId}`);
            }
            if (!_.isEmpty(perms)) {
              perms = perms.map(e => {
                return e.replace(/:/g, '/');
              });
              if (!perms.includes(url.split('?')[0].replace('/admin/', ''))) {
                statusCode = 403;
              }
            } else {
              statusCode = 403;
            }
          }
        } else {
          statusCode = 401;
        }
        if (statusCode > 200) {
          throw new CoolCommException('登录失效或无权限访问~', statusCode);
        }
      }
      await next();
    };
  }
}
