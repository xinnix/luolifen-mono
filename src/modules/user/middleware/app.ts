import { ALL, Config, Middleware } from '@midwayjs/core';
import { NextFunction, Context } from '@midwayjs/koa';
import { IMiddleware, Init, Inject } from '@midwayjs/core';
import * as jwt from 'jsonwebtoken';
import * as _ from 'lodash';
import { CoolCommException, CoolUrlTagData, TagTypes } from '@cool-midway/core';
import { Utils } from '../../../comm/utils';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { Repository } from 'typeorm';
import { StaffStaffEntity } from '../../staff/entity/staff';
import { DealerDealerEntity } from '../../dealer/entity/dealer';
import { BaseSysUserEntity } from '../../base/entity/sys/user';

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

  @InjectEntityModel(StaffStaffEntity)
  staffEntity: Repository<StaffStaffEntity>;

  @InjectEntityModel(BaseSysUserEntity)
  baseSysUserEntity: Repository<BaseSysUserEntity>;

  @InjectEntityModel(DealerDealerEntity)
  dealerEntity: Repository<DealerDealerEntity>;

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

            // 查询员工账号状态
            const staffInfo = await this.staffEntity.findOneBy({
              id: ctx.staff.id,
            });
            if (!staffInfo || staffInfo.status === 0) {
              ctx.status = 401;
              throw new CoolCommException('员工账号已被禁用，请联系管理员~', ctx.status);
            }

            // 查询关联的管理员账号，获取经销商信息，检查经销商状态
            if (staffInfo.adminId) {
              const adminUser = await this.baseSysUserEntity.findOneBy({
                id: staffInfo.adminId,
              });
              if (adminUser && adminUser.dealerId) {
                const dealer = await this.dealerEntity.findOneBy({
                  id: adminUser.dealerId,
                });
                if (
                  !dealer ||
                  dealer.status === 0 ||
                  dealer.isDeleted === 1
                ) {
                  ctx.status = 401;
                  throw new CoolCommException(
                    '所属经销商已被禁用，请联系管理员~',
                    ctx.status
                  );
                }
              }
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
