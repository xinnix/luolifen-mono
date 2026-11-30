import {
  ALL,
  Config,
  Middleware,
  IMiddleware,
  Inject,
  Logger,
} from '@midwayjs/core';
import { Context, NextFunction } from '@midwayjs/koa';
import { ILogger } from '@midwayjs/logger';
import { MallSignService } from '../service/sign';
import { writeOpenErrorBody } from '../open_error';

/**
 * 开放通道签名中间件
 * - /open/mall/*：强制验签（契约铁律，无关闭开关）
 * - /open/itemcode/*：按 module.mall.signMode（OPEN_MALL_SIGN_MODE，默认 log）
 *   log=带签名头才校验并记日志、不拦截；enforce=强制；off=跳过（产线升级窗口后改 enforce）
 */
@Middleware()
export class OpenSignMiddleware implements IMiddleware<Context, NextFunction> {
  @Config(ALL)
  coolConfig;

  @Config('module.mall')
  mallModuleConfig;

  @Inject()
  mallSignService: MallSignService;

  @Logger()
  logger: ILogger;

  resolve() {
    return async (ctx: Context, next: NextFunction) => {
      const path = ctx.url.split('?')[0];
      if (path.startsWith('/open/mall/')) {
        const result = await this.mallSignService.verifyRequest(ctx);
        if (result.kind === 'ok') {
          ctx.credential = result.credential;
          await next();
          return;
        }
        // 契约错误体直写响应，不进全局异常过滤器
        writeOpenErrorBody(ctx, result.status, result.code, result.message);
        return;
      }

      if (path.startsWith('/open/itemcode/')) {
        const mode = this.mallModuleConfig?.signMode || 'log';
        const hasSignHeaders = ctx.get('x-app-id') !== '';
        if (mode !== 'off' && (mode === 'enforce' || hasSignHeaders)) {
          const result = await this.mallSignService.verifyRequest(ctx);
          if (result.kind === 'ok') {
            ctx.credential = result.credential;
          } else if (mode === 'enforce') {
            writeOpenErrorBody(ctx, result.status, result.code, result.message);
            return;
          } else {
            // 日志模式：不拦截，只留痕（产线升级窗口后切 enforce）
            this.logger.warn(
              `[开放通道日志模式] ${ctx.method} ${path} 签名校验未通过: ` +
                `${result.code} ${result.message} requestId=${ctx.get(
                  'x-request-id'
                )}`
            );
          }
        }
      }
      await next();
    };
  }
}
