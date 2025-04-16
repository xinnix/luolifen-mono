/**
 * 箱码与产品码关联上传请求参数
 */
export interface CodeRelationItemDTO {
  bigserialnumber: string; // 箱子编码
  mediumserialnumber: string; // 中间层编码（预留）
  smallserialnumber: string; // 产品编码
}

export interface CodeRelationRequestDTO {
  warehouseno: string; // 仓库编号
  storageno: string; // 上传批次号
  productno: string; // 产品条码
  coderelation: CodeRelationItemDTO[]; // 关联数据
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
  code: number;
  data: CodeRelationErrorDTO[];
}
