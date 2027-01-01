import { CoolController, BaseController } from '@cool-midway/core';
import { Body, Inject, Post } from '@midwayjs/core';
import { StaffTicketService } from '../../service/ticket';

/**
 * 员工票(拆分方案 §3:员工 token 换短时票,再凭票去美丽俱乐部换商城会话)
 */
@CoolController()
export class AppStaffTicketController extends BaseController {
  @Inject()
  staffTicketService: StaffTicketService;

  @Post('/issue', { summary: '签发员工票(120 秒有效,10 次/分钟)' })
  async issue(@Body() body) {
    // 可选 staffId：切换到同人名下另一员工身份；不传时行为与原逻辑一致
    const staffId = body?.staffId;
    return this.ok(
      await this.staffTicketService.issue(
        staffId === undefined || staffId === null ? undefined : staffId
      )
    );
  }
}
