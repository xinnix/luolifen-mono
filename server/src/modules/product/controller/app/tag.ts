import { Body, Inject, Post, Provide } from '@midwayjs/core';
import { CoolController, BaseController } from '@cool-midway/core';
import { ProductTagService } from '../../service/productTag';
import { ProductTagEntity } from '../../entity/productTag';

/**
 * 产品标签管理端控制器
 */
@Provide()
@CoolController({
  api: ['add', 'delete', 'update', 'info', 'list', 'page'],
  entity: ProductTagEntity,
  service: ProductTagService,
})
export class AppProductTagController extends BaseController {
  @Inject()
  productTagService: ProductTagService;

  /**
   * 根据ID获取标签列表
   */
  @Post('/getByIds')
  async getByIds(@Body() body: { tagIds: number[] }) {
    return this.ok(await this.productTagService.getByIds(body.tagIds));
  }
}
