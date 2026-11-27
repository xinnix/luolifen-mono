import { Body, Get, Inject, Post, Provide } from '@midwayjs/core';
import { CoolController, BaseController } from '@cool-midway/core';
import { ResetDbService } from '../../service/reset';

/**
 * 数据重置
 */
@Provide()
@CoolController()
export class AdminResetDbController extends BaseController {
  @Inject()
  resetDbService: ResetDbService;

  /**
   * 可重置数据表清单（按域分组 + 行数）
   */
  @Get('/list', { summary: '数据重置-表清单' })
  async list() {
    this.resetDbService.checkSuperAdmin();
    return this.ok(await this.resetDbService.getTables());
  }

  /**
   * 执行重置
   */
  @Post('/reset', { summary: '数据重置-执行重置' })
  async reset(@Body() body: { tables?: string[] }) {
    return this.ok(await this.resetDbService.reset(body?.tables));
  }
}
