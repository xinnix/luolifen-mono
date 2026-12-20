import { CoolController, BaseController } from '@cool-midway/core';
import { Body, Get, Inject, Post, Query } from '@midwayjs/core';
import { StaffGuardService } from '../../service/guard';
import { StaffGuideService } from '../../service/guide';
import { StaffStaffEntity } from '../../entity/staff';

/**
 * 员工端美导巡店与下辖门店接口（/app/staff/guide/*）
 * 身份与门店范围一律取自员工 token 解析出的范围，请求体里的 guideId/dealerId 一律不信。
 */
@CoolController({ api: [], entity: StaffStaffEntity })
export class AppStaffGuideController extends BaseController {
  @Inject()
  ctx;

  @Inject()
  guard: StaffGuardService;

  @Inject()
  guideService: StaffGuideService;

  @Get('/stores', { summary: '美导下辖门店列表' })
  async stores() {
    const scope = await this.guard.currentScope();
    return this.ok(await this.guideService.getStores(scope));
  }

  @Post('/checkin', { summary: '美导巡店签到' })
  async checkin(@Body() body) {
    const scope = await this.guard.currentScope();
    return this.ok(await this.guideService.checkin(scope, body));
  }

  @Get('/visits', { summary: '美导近期签到记录' })
  async visits(@Query('days') days: string) {
    const scope = await this.guard.currentScope();
    return this.ok(await this.guideService.visits(scope, days));
  }
}
