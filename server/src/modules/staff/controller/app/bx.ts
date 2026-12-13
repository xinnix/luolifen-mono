import { CoolController, BaseController } from '@cool-midway/core';
import { Body, Fields, Files, Get, Inject, Post, Query } from '@midwayjs/core';
import { StaffBXService } from '../../service/b_x';
import { StaffVoiceService } from '../../service/voice';
import { StaffGuardService } from '../../service/guard';
import { StaffScopeService } from '../../service/scope';
import { StaffStaffEntity } from '../../entity/staff';
import { z } from 'zod';

/**
 * 员工端接住清单接口(拆分方案 §5.5):业绩登记、美容师注册、产品手册。
 * 员工 token 解析范围后再执行;请求体里的 dealerId/guideId/expertId/userId 一律不信。
 */
@CoolController({ api: [], entity: StaffStaffEntity })
export class AppStaffBXController extends BaseController {
  @Inject()
  ctx;

  @Inject()
  bxService: StaffBXService;

  @Inject()
  voiceService: StaffVoiceService;

  @Inject()
  guard: StaffGuardService;

  @Post('/performance/add', { summary: '员工端业绩登记(美导)' })
  async addPerformance(@Body() body) {
    const parsed = z
      .object({
        code: z.string().min(1, '码不能为空'),
        latitude: z.number().optional(),
        longitude: z.number().optional(),
      })
      .safeParse(body ?? {});
    if (!parsed.success) {
      throw new Error(parsed.error.issues[0]?.message || '参数错误');
    }
    const scope = await this.guard.currentScope();
    return this.ok(await this.bxService.addPerformance(scope, parsed.data));
  }

  @Post('/expert/register', { summary: '员工端美容师注册(门店)' })
  async registerExpert(@Body() body) {
    const parsed = z
      .object({
        name: z.string().min(1, '姓名不能为空'),
        phone: z.string().regex(/^1[3-9]\d{9}$/, '手机号格式不正确'),
      })
      .safeParse(body ?? {});
    if (!parsed.success) {
      throw new Error(parsed.error.issues[0]?.message || '参数错误');
    }
    const scope = await this.guard.currentScope();
    return this.ok(await this.bxService.registerExpert(scope, parsed.data));
  }

  @Post('/sale-points/activate', { summary: '员工端激活销售积分(美容师)' })
  async activateSalePoints(@Body() body) {
    const parsed = z
      .object({ code: z.string().min(1, '码不能为空') })
      .safeParse(body ?? {});
    if (!parsed.success) {
      throw new Error(parsed.error.issues[0]?.message || '参数错误');
    }
    const scope = await this.guard.currentScope();
    return this.ok(await this.bxService.activateSalePoints(scope, parsed.data));
  }

  @Post('/coupon/verify', { summary: '员工端存量券到店核销(门店柜台)' })
  async verifyCoupon(@Body() body) {
    const parsed = z
      .object({
        userCouponId: z.number().int().positive('券ID不正确'),
        verifyCode: z.string().min(1, '核销码不能为空'),
      })
      .safeParse(body ?? {});
    if (!parsed.success) {
      throw new Error(parsed.error.issues[0]?.message || '参数错误');
    }
    const scope = await this.guard.currentScope();
    return this.ok(await this.bxService.verifyCoupon(scope, parsed.data));
  }

  @Post('/voice/transcribe', { summary: '员工端口述语音转写(口述业绩用)' })
  async transcribeVoice(
    @Files() files: Array<{ data: Buffer; size?: number; filename?: string }>,
    @Fields() _fields: Record<string, any>
  ) {
    // 语音是通用工具:只验登录与账号可用,不消费门店/品牌范围
    await this.guard.currentScope();
    return this.ok(await this.voiceService.transcribe(files?.[0]));
  }

  @Get('/product/manual', { summary: '员工端产品手册' })
  async productManual(@Query('productId') productId: string) {
    const id = Number(productId);
    if (!Number.isInteger(id) || id <= 0) {
      throw new Error('产品ID不正确');
    }
    const scope = await this.guard.currentScope();
    return this.ok(await this.bxService.productManual(scope, id));
  }
}
