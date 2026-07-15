/**
 * 出库/入库共享类型定义
 */

/** 扫码模式 */
export type ScanMode = 'normal' | 'undo' | 'bind';

/** 码来源 */
export type CodeSource = 'normal' | 'miduo';

/** 码类型 */
export type CodeType = 'box' | 'product';

/** 状态值 */
export type ItemStatus = 'loading' | 'binding' | 'normal' | 'error';

/** 扫码项——箱码 */
export interface BoxItem {
  code: string;
  type: 'box';
  source: CodeSource;
  packlogId?: number;
  status: ItemStatus;
  productName: string;
  productId: number | null;
  catNumber?: string;
  brandId?: number;
  brandName?: string;
  /** 箱内的产品码列表 */
  productCodes: string[];
  isExpanded: boolean;
  loadError: boolean;
  errorMessage: string;
  isNewBinding?: boolean;
}

/** 扫码项——产品码 */
export interface ProductItem {
  code: string;
  type: 'product';
  source: CodeSource;
  productName: string;
  productId: number | null;
  catNumber?: string;
  brandId?: number;
  brandName?: string;
  /** 散件没有 productCodes */
  productCodes: null;
  isExpanded: boolean;
  loadError: boolean;
  errorMessage: string;
  status?: ItemStatus;
  isNewBinding?: boolean;
}

/** 扫码项联合类型 */
export type ScannedItem = BoxItem | ProductItem;

/** 最近扫码反馈 */
export interface LastScannedFeedback {
  code: string;
  type: CodeType | 'import';
  productName: string;
  productId?: number | null;
  action: 'add' | 'undo' | 'bind';
  source?: CodeSource;
  productCodes?: string[] | null;
}

/** 扫码统计 */
export interface ScanStats {
  boxCount: number;
  productCount: number;
  brandCount: number;
  brandNames: string[];
}

/** 绑定统计 */
export interface BindingStats {
  totalNewBinding: number;
  successfullyReserved: number;
  pendingReserve: number;
  failedReserve: number;
}

/** 产品聚合统计 */
export interface ProductStatEntry {
  productId: string;
  productName: string;
  catNumber: string;
  packedBoxCount: number;
  unpackedProductCount: number;
  totalProductCount: number;
  brandId?: number;
  brandName?: string;
}

/** 统计结果 */
export interface Statistics {
  products: ProductStatEntry[];
  totalBoxes: number;
  totalProducts: number;
  brandCount: number;
}
