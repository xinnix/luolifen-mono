//对接有赞接口，给用户积分
import { Config, Init, Provide } from '@midwayjs/core';
import { BaseService, CoolCache } from '@cool-midway/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { Repository } from 'typeorm';
import { UserInfoEntity } from '../entity/info';
import axios from 'axios';
/**
 * 描述
 */
@Provide()
export class YouzanService extends BaseService {
  @InjectEntityModel(UserInfoEntity)
  userInfoEntity: Repository<UserInfoEntity>;

  @Config('module.user.youzan')
  youzanConfig;

  @Init()
  async init() {
    await super.init();
    this.setEntity(this.userInfoEntity);
  }

  /**
   * 获取有赞的token
   */
  @CoolCache(6000)
  async getYouzanToken(kdt_id) {
    const client_id = this.youzanConfig.client_id;
    const client_secret = this.youzanConfig.client_secret;
    const token = await axios.post(
      'https://open.youzanyun.com/auth/token',
      {
        grant_type: 'silent',
        client_id,
        client_secret,
        grant_id: kdt_id,
        refresh: false,
      },
      {
        headers: { 'Content-Type': 'application/json' },
      }
    );
    return token.data;
  }

  // 增加积分
  async addPoints(
    phone: string,
    points: number,
    recordId: string,
    reason: string,
    kdt_id: string
  ) {
    const token = await this.getYouzanToken(kdt_id);

    // 构建请求参数，按照有赞API格式
    const params = {
      reason,
      points,
      biz_value: recordId,
      user: {
        account_type: 2,
        account_id: phone,
      },
    };

    const response = await axios.post(
      `https://open.youzanyun.com/api/youzan.crm.customer.points.increase/4.0.0?access_token=${token.access_token}`,
      {
        params: JSON.stringify(params), // 将params转换为JSON字符串
      },
      {
        headers: {
          'Content-Type': 'application/json',
        },
      }
    );

    return this.handleYouzanResponse(response.data, '积分增加');
  }

  // 减少积分
  async reducePoints(
    phone: string,
    points: number,
    recordId: string,
    reason: string,
    kdt_id: string
  ) {
    const token = await this.getYouzanToken(kdt_id);

    // 构建请求参数，按照有赞API格式
    const params = {
      points: points,
      reason: reason,
      biz_value: recordId, // 业务标识
      user: {
        account_type: 2,
        account_id: phone,
      },
    };

    const response = await axios.post(
      `https://open.youzanyun.com/api/youzan.crm.customer.points.decrease/4.0.0?access_token=${token.access_token}`,
      {
        params: JSON.stringify(params), // 将params转换为JSON字符串
      },
      {
        headers: {
          'Content-Type': 'application/json',
        },
      }
    );

    return this.handleYouzanResponse(response.data, '积分减少');
  }

  /**
   * 处理有赞API返回数据
   * @param responseData 有赞API返回的数据
   * @param operation 操作描述，用于错误信息
   * @returns 处理结果
   */
  private handleYouzanResponse(responseData: any, operation: string) {
    // 检查HTTP响应是否成功
    if (!responseData) {
      throw new Error(`${operation}失败：未收到响应数据`);
    }

    // 检查有赞API返回的基本状态
    if (responseData.success === false) {
      // 处理明确的错误响应
      const errorMessage = this.getErrorMessage(
        responseData.code,
        responseData.message
      );
      throw new Error(`${operation}失败：${errorMessage}`);
    }

    // 检查HTTP状态码
    if (responseData.code !== 200) {
      const errorMessage = this.getErrorMessage(
        responseData.code,
        responseData.message
      );
      throw new Error(`${operation}失败：${errorMessage}`);
    }

    // 检查业务逻辑是否成功
    if (responseData.data && responseData.data.is_success !== undefined) {
      // is_success可能是字符串"true"/"false"或布尔值true/false
      const isSuccess =
        responseData.data.is_success === true ||
        responseData.data.is_success === 'true';

      if (!isSuccess) {
        // 业务逻辑失败，但HTTP请求成功
        const errorMsg =
          responseData.data.error_message ||
          responseData.message ||
          '操作执行失败';
        throw new Error(`${operation}失败：${errorMsg}`);
      }
    }

    // 返回成功结果
    return {
      success: true,
      data: responseData.data,
      message: `${operation}成功`,
      trace_id: responseData.trace_id,
    };
  }

  /**
   * 根据错误码获取友好的错误信息
   * @param code 错误码
   * @param message 原始错误信息
   * @returns 友好的错误信息
   */
  private getErrorMessage(code: number, message: string): string {
    const errorMap: { [key: number]: string } = {
      142100106: '重复操作，该积分记录已存在',
      142100107: '用户不存在',
      142100108: '积分不足',
      142100109: '积分配置错误',
      142100110: '操作频率过快，请稍后重试',
      401: '访问token无效或已过期',
      403: '权限不足',
      404: '接口不存在',
      500: '服务器内部错误',
    };

    return errorMap[code] || message || `未知错误 (错误码: ${code})`;
  }
}
