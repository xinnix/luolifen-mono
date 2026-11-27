/**
 * 套盒内部商品明细
 */
export interface KitChildrenDTO {
  serialNo: string; // 商品条码，必填
  goodsName?: string; // 商品名称，非必填
}

/**
 * 套盒绑定请求参数
 */
export interface KitBindRequestDTO {
  name: string; // 套盒商品名称
  brand: string; // 品牌
  productno: string; // 正品码，对应 barcode 字段
  serialNo: string; // 套盒商品条码，对应箱装产品的"smallserialnumber"
  line: string; // 产线
  goodsId: number; // 套盒商品 id
  createTime?: string; // 生产时间
  createBy?: string; // 作业员
  updateTime?: string;
  updateBy?: string;
  children: KitChildrenDTO[]; // 套盒内部商品明细
}

/**
 * 套盒绑定错误信息
 */
export interface KitBindErrorDTO {
  code: number;
  serialNo: string;
  reason: string;
}

/**
 * 套盒绑定响应
 */
export interface KitBindResponseDTO {
  code: number;
  data: KitBindErrorDTO[];
}

export interface MockKitBindDataDTO {
  mainProductNo: string;
  subProductNo: string;
  kitCount: number;
  childrenCount: number;
  line: string;
  sendRequest: boolean;
  apiUrl?: string;
  includeErrorData?: boolean;
  includeMiduoCode?: boolean;
}
