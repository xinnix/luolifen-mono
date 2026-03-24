import { CoolController, BaseController } from '@cool-midway/core';
import { ItemCodeKitLogEntity } from '../../entity/kitlog';
import { ItemcodeKitLogService } from '../../service/kitlog';
import { Inject, Post, Body } from '@midwayjs/core';
import { BaseSysUserService } from '../../../base/service/sys/user';
import { MockKitBindDataDTO } from '../../dto/kit';
import { ItemCodeMockService } from '../../service/mock';

/**
 * 绑定日志
 */
@CoolController({
  api: ['add', 'delete', 'update', 'info', 'list', 'page'],
  entity: ItemCodeKitLogEntity,
  service: ItemcodeKitLogService,
  pageQueryOp: {
    fieldEq: ['status'],
    fieldLike: ['productName', 'mainCode', 'brandName'],
    where: async (ctx, options) => {
      const { bindCode, brandName } = ctx.request.body;
      const wheres = [];
      if (bindCode) {
        // 使用 FIND_IN_SET 查询逗号分隔的数组
        wheres.push([
          `FIND_IN_SET(:bindCode, bindCodes) > 0`,
          { bindCode }
        ]);
      }
      return wheres;
    }
  },
})
export class AdminItemCodeKitlogController extends BaseController {
  @Inject()
  itemcodeKitLogService: ItemcodeKitLogService;

  @Inject()
  baseSysUserService: BaseSysUserService;

  @Inject()
  itemCodeMockService: ItemCodeMockService;

  @Inject()
  ctx;

  /**
   * 获取码信息
   */
  @Post('/getCodeInfo')
  async getCodeInfo(@Body('code') code: string) {
    return this.ok(await this.itemcodeKitLogService.getCodeInfo(code));
  }

  /**
   * 生成模拟套盒绑定数据
   * @param params 参数
   */
  @Post('/mockKitBindData')
  async mockKitBindData(@Body() params: MockKitBindDataDTO) {
    return this.ok(await this.itemCodeMockService.mockKitBindData(params));
  }

  /**
   * 绑定码到套盒
   */
  // @Post('/bindCodes')
  // async bindCodes(@Body() body: any) {
  //   const { bindDatas, remark } = body;
  //   const userId = this.ctx.admin.userId;
  //   return this.ok(
  //     await this.itemcodeBindLogService.bindCodes(userId, bindDatas, remark)
  //   );
  // }

  /**
   * 解绑码
   */
  @Post('/revertKitLog')
  async revertKitLog(@Body() body: any) {
    const { kitLogId } = body;
    const userId = this.ctx.admin.userId;
    return this.ok(
      await this.itemcodeKitLogService.revertKitLog(userId, kitLogId)
    );
  }

  /**
   * 获取绑定详情
   */
  @Post('/getKitLogDetail')
  async getKitLogDetail(@Body('id') id: number) {
    return this.ok(await this.itemcodeKitLogService.getKitLogDetail(id));
  }
}
