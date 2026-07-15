/**
 * useBrand
 * 品牌数据获取 + 品牌匹配过滤逻辑
 * 与 ReturnInboundPanel 共享
 *
 * 设计：接受 ref 参数（如 dealerOptions），使 checkBrandMatch 等函数签名保持不变，
 * 调用方无需修改每处调用，只需一次初始化。
 */
import { computed, ref, type Ref } from 'vue';
import { ElMessage } from 'element-plus';

interface BrandItem {
  id: number;
  name: string;
}

export function useBrand(
  service: any,
  userInfo: Ref<any>,
  dealerOptions: Ref<any[]>,
  dealerInfoCache: Ref<Map<number, any>>,
  selectedDealerId: Ref<number | undefined>,
) {
  const brandsData = ref<BrandItem[]>([]);
  const brandsLoading = ref(false);

  // ============ 纯函数 ============

  /** 统一解析 brandIds（逗号分隔字符串 / 字符串数组 / 数字数组）为数字数组 */
  function parseBrandIds(brandIds: (number | string)[] | string | undefined | null): number[] {
    if (!brandIds) return [];
    if (typeof brandIds === 'string') {
      return brandIds
        .split(',')
        .map(id => parseInt(id.trim()))
        .filter(id => !isNaN(id));
    }
    if (Array.isArray(brandIds)) {
      return brandIds
        .map(id => {
          if (typeof id === 'string') return parseInt(id.trim());
          if (typeof id === 'number') return id;
          return NaN;
        })
        .filter(id => !isNaN(id));
    }
    return [];
  }

  /** 检查商品品牌是否在代理商代理的品牌列表中 */
  function checkBrandMatch(productBrandId: number): boolean {
    if (selectedDealerId.value == null) return false;

    let selectedDealer = dealerOptions.value.find(d => d.id === selectedDealerId.value);
    if (!selectedDealer) {
      const cached = dealerInfoCache.value.get(selectedDealerId.value);
      if (cached) selectedDealer = cached;
    }
    if (!selectedDealer || !selectedDealer.brandIds) return false;

    const brandIdArray = parseBrandIds(selectedDealer.brandIds);
    return brandIdArray.includes(productBrandId);
  }

  /** 检查商品品牌是否在用户可出货品牌列表中 */
  function checkUserBrandMatch(productBrandId: number): boolean {
    if (!userInfo.value?.brandIds || !productBrandId) return false;
    const userBrandIds = parseBrandIds(userInfo.value.brandIds);
    return userBrandIds.includes(productBrandId);
  }

  /** 过滤经销商列表，只保留代理品牌与用户品牌有交集的经销商 */
  function filterDealersByBrand(dealers: any[], selectedBrandId?: number): any[] {
    if (!dealers || dealers.length === 0) return dealers;

    const userBrandIds = parseBrandIds(userInfo.value?.brandIds);
    if (userBrandIds.length === 0) {
      console.warn('用户没有品牌信息，无法筛选经销商');
      return [];
    }

    const filteredDealers = dealers.filter(dealer => {
      const dealerBrandIds = parseBrandIds(dealer.brandIds);
      if (dealerBrandIds.length === 0) return false;

      if (selectedBrandId) {
        return dealerBrandIds.includes(selectedBrandId);
      } else {
        return dealerBrandIds.some(brandId => userBrandIds.includes(brandId));
      }
    });

    const filterDesc = selectedBrandId ? `品牌[${selectedBrandId}]` : '品牌交集';
    console.log(`${filterDesc}过滤结果: 原始经销商数量 ${dealers.length}, 过滤后数量 ${filteredDealers.length}`);
    return filteredDealers;
  }

  /** 获取品牌数据 */
  async function fetchBrandsData() {
    if (brandsData.value.length > 0) return;

    brandsLoading.value = true;
    try {
      const res = await service.brand.brand.list();
      brandsData.value = res.map((brand: any) => ({
        id: brand.id,
        name: brand.name
      }));
      console.log('品牌数据获取成功:', brandsData.value);
    } catch (error) {
      console.error('获取品牌数据失败:', error);
      ElMessage.error('获取品牌数据失败');
    } finally {
      brandsLoading.value = false;
    }
  }

  // ============ 计算属性 ============

  /** 当前用户可服务的品牌列表 */
  const userServiceableBrands = computed(() => {
    if (!userInfo.value?.brandIds || brandsData.value.length === 0) return [];

    const userBrandIds = parseBrandIds(userInfo.value.brandIds);
    return userBrandIds
      .map(brandId => brandsData.value.find(brand => brand.id === brandId))
      .filter(brand => brand) as BrandItem[];
  });

  /** 品牌筛选下拉框选项：当前管理员可管理的品牌列表 */
  const userBrandOptions = computed(() => {
    if (!userInfo.value?.brandIds || brandsData.value.length === 0) return [];
    const userBrandIds = parseBrandIds(userInfo.value.brandIds);
    return userBrandIds
      .map(brandId => brandsData.value.find(brand => brand.id === brandId))
      .filter(brand => brand) as BrandItem[];
  });

  return {
    brandsData,
    brandsLoading,
    parseBrandIds,
    checkBrandMatch,
    checkUserBrandMatch,
    filterDealersByBrand,
    fetchBrandsData,
    userServiceableBrands,
    userBrandOptions,
  };
}
