import { Inject } from '@midwayjs/core';
import { Body, Controller, Post } from '@midwayjs/core';
import {
  BaseController,
  CoolController,
  CoolTag,
  TagTypes,
} from '@cool-midway/core';
import { ItemCodeKitOpenService } from '../../service/open/kitlog';
import { KitBindRequestDTO, KitBindResponseDTO } from '../../dto/kit';

/**
 * 码信息 - 开放API
 */
@CoolController({
  description: '开放API - 套装码',
})
export class OpenItemCodeKitController extends BaseController {
  @Inject()
  itemCodeKitOpenService: ItemCodeKitOpenService;

  // /**
  //  * 接收生产线上回传的箱码和产品码绑定数据
  //  * @param params 请求参数
  //  */
  // @CoolTag(TagTypes.IGNORE_TOKEN)
  // @Post('/saveBindLog')
  // async saveBindLog(
  //   @Body() params: KitBindRequestDTO
  // ): Promise<KitBindResponseDTO> {
  //   return await this.itemCodeKitOpenService.saveBindLog(params);
  // }

  /**
   * 接收生产线上回传的箱码和产品码绑定数据
   * @param params 请求参数
   */
  @CoolTag(TagTypes.IGNORE_TOKEN)
  @Post('/bind')
  async bind(@Body() params: KitBindRequestDTO): Promise<KitBindResponseDTO> {
    return await this.itemCodeKitOpenService.bind(params);
  }
}
