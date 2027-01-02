import { Body, Get, Inject, Post } from '@midwayjs/core';
import {
  CoolController,
  BaseController,
  CoolCommException,
} from '@cool-midway/core';
import { Context } from '@midwayjs/koa';
import { BaseIdentityService } from '../../service/identity';
import { BaseSysLoginService } from '../../service/sys/login';

/**
 * 当前登录人的业务身份（列表 / 选择切换）
 *
 * 路由前缀：/admin/base/identity/*（已登录即访问，待选身份/强改密状态下由 authority 放行）。
 */
@CoolController()
export class BaseIdentityController extends BaseController {
  @Inject()
  baseIdentityService: BaseIdentityService;

  @Inject()
  baseSysLoginService: BaseSysLoginService;

  @Inject()
  ctx: Context;

  @Get('/list', { summary: '当前登录人可用身份列表' })
  async list() {
    const admin: any = this.ctx?.admin || {};
    if (!admin.userId) {
      throw new CoolCommException('登录失效~', 401);
    }
    const list = await this.baseIdentityService.buildItems(
      Number(admin.userId),
      admin.identityId ?? null
    );
    return this.ok({ list });
  }

  @Post('/select', { summary: '选择/切换身份并重新签发 token' })
  async select(@Body('identityId') identityId: number) {
    return this.ok(await this.baseSysLoginService.selectIdentity(identityId));
  }
}
