//对接有赞接口，给用户积分
import { Config, Init, Provide } from '@midwayjs/core';
import { BaseService, CoolCache } from '@cool-midway/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { Repository } from 'typeorm';
import { UserInfoEntity } from '../entity/info';
import axios from 'axios';
import { CoolCommException } from '@cool-midway/core';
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
    const res = await axios.post(
      'https://open.youzanyun.com/auth/token',
      {
        authorize_type: 'silent',
        client_id,
        client_secret,
        grant_id: kdt_id,
        refresh: true,
      },
      {
        headers: { 'Content-Type': 'application/json' },
      }
    );
    if (res.data.code == 200) {
      return res.data.data;
    } else {
      throw new CoolCommException(res.data.message);
    }
  }

  // // 获取美业token
  // @CoolCache(6000)
  // async getMeiToken(kdt_id) {
  //   const token = await this.getYouzanToken(kdt_id);
  //   const params = {
  //     dept_id: 1,
  //   };
  //   const res = await axios.post(
  //     `https://open.youzanyun.com/api/youzan.mei.dept.bind/3.0.0?access_token=${token.access_token}`,
  //     {
  //       params: JSON.stringify(params), // 将params转换为JSON字符串
  //     }
  //   );

  //   if (res.data.code == 200) {
  //     return res.data.data;
  //   } else {
  //     throw new CoolCommException(res.data.message);
  //   }
  // }

  // 增加积分
  async addPoints(
    yz_open_id: string,
    points: number,
    remark: string,
    node_kdt_id: string
  ) {
    const token = await this.getYouzanToken(node_kdt_id);

    // 构建请求参数，按照有赞API格式
    const data = {
      points,
      yz_open_id,
      node_kdt_id,
      remark,
    };

    const response = await axios.post(
      `https://open.youzanyun.com/api/youzan.mei.points.increase/4.0.0?access_token=${token.access_token}`,
      data,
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
      `https://open.youzanyun.com/api/youzan.mei.points.decrease/4.0.0?access_token=${token.access_token}`,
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

  //获取用户信息
  async getYzUserInfo(phone, kdt_id) {
    const token = await this.getYouzanToken(kdt_id);
    const data = {
      mobile: phone,
    };
    const response = await axios.post(
      `https://open.youzanyun.com/api/youzan.user.basic.get/3.0.1?access_token=${token.access_token}`,
      data, // 将params转换为JSON字符串
      {
        headers: {
          'Content-Type': 'application/json',
        },
      }
    );
    if (response.data.code == 200) {
      return response.data.data;
    } else {
      return null;
    }
  }

  //用手机号创建新客户
  async createYzCustomer(phone: string, kdt_id: string) {
    const token = await this.getYouzanToken(kdt_id);
    const data = {
      customer_mobile: phone,
      customer_remark_name: phone,
      customer_name: phone,
      customer_gender: 0,
      is_member: 0,
    };
    const response = await axios.post(
      `https://open.youzanyun.com/api/youzan.mei.customer.add/4.0.0?access_token=${token.access_token}`,
      data,
      {
        headers: {
          'Content-Type': 'application/json',
        },
      }
    );
    if (response.data.code == 200) {
      return response.data.data;
    } else {
      throw new CoolCommException(response.data.message);
    }
  }

  async getCustomerDetailByMobile(phone: string, kdt_id: string) {
    const token = await this.getYouzanToken(kdt_id);
    const data = {
      customer_archives_get_req_v4: {
        mobile: phone,
      },
    };
    const response = await axios.post(
      `https://open.youzanyun.com/api/youzan.mei.customer.query.bymobile/4.0.0?access_token=${token.access_token}`,
      data,
      {
        headers: {
          'Content-Type': 'application/json',
        },
      }
    );
    if (response.data.code == 200) {
      return response.data.data;
    } else {
      return null;
    }
  }

  async createYzCustomerMember(yz_open_id: string, kdt_id: string) {
    const token = await this.getYouzanToken(kdt_id);
    const data = {
      yz_open_id,
      member_info: {
        member_src_way: 0,
        member_created_at: new Date().getTime(),
        member_src_channel: 0,
      },
    };
    const response = await axios.post(
      `https://open.youzanyun.com/api/youzan.scrm.customer.create.member/1.0.0?access_token=${token.access_token}`,
      data,
      {
        headers: {
          'Content-Type': 'application/json',
        },
      }
    );
    if (response.data.code == 200) {
      return response.data.data;
    } else {
      throw new CoolCommException(response.data.message);
    }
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

    // 根据新的API返回格式进行判断
    // 成功条件：code === 200 && success === true
    if (responseData.code === 200 && responseData.success === true) {
      // 返回成功结果
      return {
        success: true,
        data: responseData.data,
        message: responseData.message || `${operation}成功`,
        trace_id: responseData.trace_id,
      };
    }

    // 处理错误情况
    // 错误条件：code !== 200 || success === false
    if (responseData.success === false || responseData.code !== 200) {
      const errorMessage = this.getErrorMessage(
        responseData.code,
        responseData.message
      );
      throw new Error(`${operation}失败：${errorMessage}`);
    }

    // 兜底处理：如果没有明确的成功或失败标识，根据code判断
    if (responseData.code !== 200) {
      const errorMessage = this.getErrorMessage(
        responseData.code,
        responseData.message
      );
      throw new Error(`${operation}失败：${errorMessage}`);
    }

    // 默认返回成功（向后兼容）
    return {
      success: true,
      data: responseData.data,
      message: responseData.message || `${operation}成功`,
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
      // 积分相关错误码
      142100106: '重复操作，该积分记录已存在',
      142100107: '用户不存在',
      142100108: '积分不足',
      142100109: '积分配置错误',
      142100110: '操作频率过快，请稍后重试',

      // 权限相关错误码
      230100014: '无权操作该节点，节点不是授权主体或其子节点',

      // HTTP状态码
      401: '访问token无效或已过期',
      403: '权限不足',
      404: '接口不存在',
      500: '服务器内部错误',
    };

    return errorMap[code] || message || `未知错误 (错误码: ${code})`;
  }
}
