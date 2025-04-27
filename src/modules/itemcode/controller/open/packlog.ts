import { Inject } from '@midwayjs/core';
import { Body, Controller, Post } from '@midwayjs/core';
import {
  BaseController,
  CoolController,
  CoolTag,
  TagTypes,
} from '@cool-midway/core';
import { ItemCodePackLogOpenService } from '../../service/open/packlog';
import {
  CodeRelationRequestDTO,
  CodeRelationResponseDTO,
} from '../../dto/code';

/**
 * 码信息 - 开放API
 */
@CoolController({
  description: '码信息 - 开放API',
})
export class OpenItemCodePackLogController extends BaseController {
  @Inject()
  itemCodePackLogOpenService: ItemCodePackLogOpenService;

  /**
   * 接收生产线上回传的箱码和产品码绑定数据
   * @param params 请求参数
   */
  @CoolTag(TagTypes.IGNORE_TOKEN)
  @Post('/relation')
  async relation(
    @Body() params: CodeRelationRequestDTO
  ): Promise<CodeRelationResponseDTO> {
    return await this.itemCodePackLogOpenService.relation(params);
  }
}
