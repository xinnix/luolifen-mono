import {
  CoolController,
  BaseController,
  CoolUrlTag,
  TagTypes,
} from '@cool-midway/core';
import { ConfConfEntity } from '../../entity/conf';
/**
 * 全局配置（小程序端）
 *
 * 只开放 list：它免登录，userapp 启动时靠它拿店铺小程序 appid、客服电话等配置。
 * 企微 corpSecret 不能出给前端，返回前删掉。其余字段小程序都要用，所以不用字段白名单
 * （以后给表加字段，白名单会漏掉）。
 */
@CoolUrlTag({
  key: TagTypes.IGNORE_TOKEN,
  value: ['list'],
})
@CoolController({
  api: ['list'],
  entity: ConfConfEntity,
})
export class AppConfController extends BaseController {
  async list() {
    const res = (await super.list()) as {
      code: number;
      message: string;
      data?: Partial<ConfConfEntity>[];
    };
    for (const row of res.data ?? []) {
      delete row.corpSecret;
    }
    return res;
  }
}
