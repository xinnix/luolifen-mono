import { Inject } from '@midwayjs/core';
import { CoolEvent, Event } from '@cool-midway/core';
import { WarningWarningService } from '../service/warning';

/**
 * 库存事件处理服务。
 *
 * 保留 warning.create 事件通道兼容旧调用方；业务方应直接调用
 * WarningWarningService.createWarning()，让预警行与发件箱行同事务落库，
 * 不再依赖即发即忘事件总线写发件箱。
 */
@CoolEvent()
export class InventoryWarningEvent {
  @Inject()
  warningWarningService: WarningWarningService;

  @Event('warning.create')
  async warning(data: any) {
    await this.warningWarningService.createWarning(data);
  }
}
