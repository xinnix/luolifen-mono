export interface CodeRelationRequestDTO {
  warehouseno: string; // 仓库编号
  storageno: string; // 上传批次号
  productno: string; // 产品条码
  coderelation: string; // 关联数据
}

export interface CodeRelationItemDTO {
  bigserialnumber: string; // 箱子编码
  mediumserialnumber: string; // 中间层编码（预留）
  smallserialnumber: string; // 产品编码
}

/**
 * 处理结果响应
 */
export interface CodeRelationErrorDTO {
  code: number;
  smallserialnumber: string;
  reason: string;
}

export interface CodeRelationResponseDTO {
  return_code: string;
  return_message: string;
  return_data: CodeRelationErrorDTO[];
}

/**
 * 批量校验请求参数
 */
export interface BatchCheckRequestDTO {
  codes: string[]; // 码值数组
}

/**
 * 批量校验单个码的结果
 */
export interface BatchCheckResultItemDTO {
  code: string; // 码值
  type?: string; // 类型
  productName?: string; // 产品名称
  status?: number; // 状态
  reason?: string; // 校验失败原因
  [key: string]: any; // 其它补全信息
}

/**
 * 批量校验响应结构
 */
export interface BatchCheckResponseDTO {
  validCodes: BatchCheckResultItemDTO[]; // 校验通过的码
  invalidCodes: BatchCheckResultItemDTO[]; // 校验未通过的码及原因
}
