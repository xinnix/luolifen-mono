import { ALL, Config, Middleware } from '@midwayjs/core';
import { NextFunction, Context } from '@midwayjs/koa';
import { IMiddleware, Init, Inject } from '@midwayjs/core';
import * as jwt from 'jsonwebtoken';
import * as _ from 'lodash';
import { CoolCommException, CoolUrlTagData, TagTypes } from '@cool-midway/core';
import { Utils } from '../../../comm/utils';

/**
 * 用户
 */
@Middleware()
export class UserMiddleware implements IMiddleware<Context, NextFunction> {
  @Config(ALL)
  coolConfig;

  @Inject()
  coolUrlTagData: CoolUrlTagData;

  @Config('module.user.jwt')
  userJwtConfig;
  @Config('module.staff.jwt')
  staffJwtConfig;

  ignoreUrls: string[] = [];

  @Config('koa.globalPrefix')
  prefix;

  @Inject()
  utils: Utils;

  @Init()
  async init() {
    this.ignoreUrls = this.coolUrlTagData.byKey(TagTypes.IGNORE_TOKEN, 'app');
  }

  resolve() {
    return async (ctx: Context, next: NextFunction) => {
      // const requestData = {
      //   method: ctx.method,
      //   url: ctx.url,
      //   headers: { ...ctx.headers },
      //   body: ctx.request.body,
      //   rawBody: ctx.request.rawBody, // 需要配置 bodyParser 保留原始数据
      //   query: ctx.query,
      //   ip: ctx.ip,
      // };

      // // 2. 打印完整请求数据
      // console.log('===== 完整 HTTP 请求 =====');
      // console.log(JSON.stringify(requestData, null, 2));
      // console.log('=========================');
      let { url } = ctx;
      url = url.replace(this.prefix, '').split('?')[0];
      if (_.startsWith(url, '/app/')) {
        // 使用matchUrl方法来检查URL是否应该被忽略
        const isIgnored = this.ignoreUrls.some(pattern =>
          this.utils.matchUrl(pattern, url)
        );
        if (isIgnored) {
          await next();
          return;
        }
        const userToken = ctx.get('Authorization');
        const staffToken = ctx.get('AuthorizationStaff');
        try {
          if (userToken !== '') {
            ctx.user = jwt.verify(userToken, this.userJwtConfig.secret);
            if (ctx.user.isRefresh) {
              ctx.status = 401;
              throw new CoolCommException('用户登录失效~', ctx.status);
            }
          } else if (staffToken !== '') {
            ctx.staff = jwt.verify(staffToken, this.staffJwtConfig.secret);
            if (ctx.staff.isRefresh) {
              throw new CoolCommException('员工登录失效~', ctx.status);
            }
          } else {
            ctx.status = 401;
            throw new CoolCommException('登录失效~', ctx.status);
          }
        } catch (error) {}
      }
      await next();
    };
  }
}
