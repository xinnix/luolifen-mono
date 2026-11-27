/**
 * useScanStatistics
 * 扫码统计计算属性——纯只读，以 scannedItems ref 为参数
 */
import { computed, type Ref } from 'vue';
import type { ScanStats, BindingStats, Statistics } from './types';

export function useScanStatistics(scannedItems: Ref<any[]>) {
  /** 扫码统计信息 */
  const scanStatistics = computed<ScanStats>(() => {
    const boxCount = scannedItems.value.filter(item => item.type === 'box').length;
    const productCount = scannedItems.value.filter(item => item.type === 'product').length;

    const brandIds = new Set<number>();
    const brandNames = new Set<string>();

    scannedItems.value.forEach(item => {
      if (item.brandId) brandIds.add(item.brandId);
      if (item.brandName) brandNames.add(item.brandName);
    });

    return { boxCount, productCount, brandCount: brandIds.size, brandNames: Array.from(brandNames) };
  });

  /** 是否包含多个品牌 */
  const hasMultipleBrands = computed(() => scanStatistics.value.brandCount > 1);

  /** 绑定统计信息 */
  const bindingStatistics = computed<BindingStats>(() => {
    const newBindingItems = scannedItems.value.filter(item => item.isNewBinding);
    const reservedItems = newBindingItems.filter(item => item.status === 'normal');

    return {
      totalNewBinding: newBindingItems.length,
      successfullyReserved: reservedItems.length,
      pendingReserve: newBindingItems.filter(item => item.status === 'binding').length,
      failedReserve: newBindingItems.filter(item => item.loadError).length,
    };
  });

  /** 详细的产品统计（按产品聚合） */
  const statistics = computed<Statistics>(() => {
    const productStats: Record<
      string,
      {
        productName: string;
        catNumber: string;
        packedBoxCount: number;
        unpackedProductCount: number;
        totalProductCount: number;
        brandId?: number;
        brandName?: string;
      }
    > = {};

    scannedItems.value.forEach(item => {
      if (item.type === 'box') {
        const productId = item.productId?.toString() || 'unknown';
        const productName =
          (item.productName || '未知产品') + (item.source === 'miduo' ? ' [米多]' : '');
        const catNumber = item.catNumber || '未知货号';

        if (!productStats[productId]) {
          productStats[productId] = {
            productName,
            catNumber,
            packedBoxCount: 0,
            unpackedProductCount: 0,
            totalProductCount: 0,
            brandId: item.brandId,
            brandName: item.brandName,
          };
        }

        if (item.status === 1) {
          productStats[productId].packedBoxCount += 1;
          productStats[productId].totalProductCount += item.productCodes?.length || 0;
        } else if (item.status === 2) {
          productStats[productId].unpackedProductCount += item.productCodes?.length || 0;
          productStats[productId].totalProductCount += item.productCodes?.length || 0;
        }
      } else if (item.type === 'product') {
        const productId = item.productId?.toString() || 'unknown';
        const productName =
          (item.productName || '未知产品') + (item.source === 'miduo' ? ' [米多]' : '');
        const catNumber = item.catNumber || '未知货号';

        if (!productStats[productId]) {
          productStats[productId] = {
            productName,
            catNumber,
            packedBoxCount: 0,
            unpackedProductCount: 0,
            totalProductCount: 0,
            brandId: item.brandId,
            brandName: item.brandName,
          };
        }

        productStats[productId].unpackedProductCount += 1;
        productStats[productId].totalProductCount += 1;
      }
    });

    const products = Object.entries(productStats).map(([productId, stats]) => ({
      productId,
      ...stats,
    }));

    return {
      products,
      totalBoxes: scannedItems.value.filter(item => item.type === 'box').length,
      totalProducts: products.reduce((sum, p) => sum + p.totalProductCount, 0),
      brandCount: new Set(products.filter(p => p.brandId).map(p => p.brandId)).size,
    };
  });

  return {
    scanStatistics,
    hasMultipleBrands,
    bindingStatistics,
    statistics,
  };
}
