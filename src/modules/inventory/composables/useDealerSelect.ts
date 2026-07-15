/**
 * useDealerSelect
 * 经销商选择相关逻辑——树懒加载、类型选择和品牌筛选
 *
 * 设计：dealer 相关 ref + computed 由主组件创建（需在 useAutoSave 之前定义），
 * 本 composable 接收这些 ref + computed 并创建操作函数。
 *
 * 调用顺序：创建 refs + computeds → useBrand → useAutoSave → useDealerSelect → useBinding → useScan
 */
import { type Ref } from 'vue';
import { ElMessage } from 'element-plus';

export interface DealerSelectOptions {
  service: any;
  userInfo: Ref<any>;
  currentDealer: any;
  /** 品牌筛选 ID（由主组件创建） */
  selectedBrandId: Ref<number | undefined>;
  /** 出库类型（由主组件创建） */
  selectedType: Ref<number>;
  /** dealer 状态 ref（由主组件创建） */
  selectedDealerId: Ref<number | undefined>;
  dealerSearchLoading: Ref<boolean>;
  dealerOptions: Ref<{ id: number; name: string; parentId?: number; brandIds?: number[] | string }[]>;
  dealerInfoCache: Ref<Map<number, { name: string; brandIds?: (number | string)[] | string; parentId?: number; level?: number }>>;
  dealerTreeCacheData: Ref<any[]>;
  /** 由主组件创建的 computed */
  isHeadDealer: Ref<boolean>;
  selectedDealerName: Ref<string | null>;
  /** useBrand 提供的函数 */
  userBrandOptions: Ref<{ id: number; name: string }[]>;
  filterDealersByBrand: (dealers: any[], selectedBrandId?: number) => any[];
  fetchBrandsData: () => Promise<void>;
  brandsData: Ref<{ id: number; name: string }[]>;
  parseBrandIds: (brandIds: any) => number[];
  /** 扫码列表 */
  scannedItems: Ref<any[]>;
  activeCollapseItems: Ref<string[]>;
  /** 经销商切换时的自动保存回调 */
  onDealerChanging?: {
    stopAutoSave: () => void;
    startAutoSave: () => void;
    deleteDraft: () => Promise<void>;
    incrementEpoch: () => void;
    getDraftId: () => number | null;
    setDraftId: (id: number | null) => void;
    getEditingDraft: () => boolean;
    setEditingDraft: (v: boolean) => void;
  };
}

export function useDealerSelect(options: DealerSelectOptions) {
  const {
    service,
    userInfo,
    currentDealer,
    selectedBrandId,
    selectedType,
    selectedDealerId,
    dealerSearchLoading,
    dealerOptions,
    dealerInfoCache,
    dealerTreeCacheData,
    isHeadDealer,
    selectedDealerName,
    userBrandOptions,
    filterDealersByBrand,
    fetchBrandsData,
    brandsData,
    parseBrandIds,
    scannedItems,
    activeCollapseItems,
    onDealerChanging,
  } = options;

  // ============ 懒加载经销商树 ============

  async function loadDealerTreeLazy(node: any, resolve: (data: any[]) => void) {
    try {
      const parentId = node.level === 0 ? userInfo.value?.dealerId : node.data.id;
      const params: any = { parentId, status: 1 };
      if (selectedBrandId.value) {
        params.brandId = selectedBrandId.value;
      }
      const res = await service.dealer.dealer.list(params);
      const children = (res || []).map((d: any) => ({
        id: d.id,
        label: d.name,
        value: d.id,
        brandIds: d.brandIds,
        parentId: d.parentId,
        level: d.level,
        isLeaf: d.level >= 2 || d.isStore === 1,
      }));
      children.forEach((c: any) => {
        dealerInfoCache.value.set(c.id, { name: c.label, brandIds: c.brandIds, parentId: c.parentId, level: c.level });
      });
      children.forEach((c: any) => {
        if (!dealerTreeCacheData.value.some(d => d.id === c.id)) {
          dealerTreeCacheData.value.push(c);
        }
      });
      resolve(children);
    } catch (error) {
      console.error('加载经销商树子节点失败:', error);
      resolve([]);
    }
  }

  // ============ 出库类型选择变化 ============

  async function handleTypeSelectChange(typeId: number) {
    selectedDealerId.value = undefined;
    dealerOptions.value = [];

    await fetchBrandsData();

    if (typeId === 0) {
      if (isHeadDealer.value && !selectedBrandId.value) {
        if (userBrandOptions.value.length > 0) {
          selectedBrandId.value = userBrandOptions.value[0].id;
        } else {
          dealerOptions.value = [];
          dealerSearchLoading.value = false;
          return;
        }
      }
      dealerSearchLoading.value = true;
      try {
        const listParams: any = { parentId: userInfo.value?.dealerId, status: 1 };
        if (isHeadDealer.value) {
          listParams.brandId = selectedBrandId.value;
        }
        const res = await service.dealer.dealer.list(listParams);
        const resultList = isHeadDealer.value ? (res || []) : filterDealersByBrand(res);
        dealerOptions.value = resultList.map((d: any) => ({
          id: d.id,
          name: d.name,
          parentId: d.parentId,
          brandIds: d.brandIds || []
        }));
        dealerOptions.value.forEach((d: any) => {
          dealerInfoCache.value.set(d.id, { name: d.name, brandIds: d.brandIds, parentId: d.parentId });
          dealerTreeCacheData.value.push({ id: d.id, label: d.name, value: d.id });
        });
        selectedDealerId.value = isHeadDealer.value ? undefined : dealerOptions.value[0]?.id;
      } catch (error) {
        console.error('搜索经销商失败:', error);
        dealerOptions.value = [];
        ElMessage.error('搜索经销商失败');
      } finally {
        dealerSearchLoading.value = false;
      }
    } else if (typeId === 1) {
      try {
        const res = await service.dealer.dealer.list({
          id: currentDealer?.parentId,
          status: 1
        });
        const filteredRes = filterDealersByBrand(res);
        selectedDealerId.value = filteredRes[0]?.id;
        dealerOptions.value = filteredRes.map((d: any) => ({
          id: d.id,
          name: d.name,
          brandIds: d.brandIds || []
        }));
      } catch (error) {
        console.error('搜索经销商失败:', error);
        dealerOptions.value = [];
        ElMessage.error('搜索上级经销商失败');
      } finally {
        dealerSearchLoading.value = false;
      }
    } else if (typeId === 2) {
      dealerSearchLoading.value = true;
      try {
        const parentId = currentDealer?.parentId;
        if (!parentId) throw new Error('未获取到当前经销商的上级');
        const res = await service.dealer.dealer.list({ parentId, status: 1 });
        const filtered = res.filter((d: any) => d.id !== userInfo.value?.dealerId);
        const filteredRes = filterDealersByBrand(filtered);
        selectedDealerId.value = filteredRes[0]?.id;
        dealerOptions.value = filteredRes.map((d: any) => ({
          id: d.id,
          name: d.name,
          brandIds: d.brandIds || []
        }));
      } catch (error) {
        console.error('搜索同级经销商失败:', error);
        dealerOptions.value = [];
        ElMessage.error('搜索同级经销商失败');
      } finally {
        dealerSearchLoading.value = false;
      }
    }
  }

  // ============ 品牌筛选变化 ============

  async function handleBrandFilterChange(brandId: number | undefined) {
    selectedBrandId.value = brandId;
    scannedItems.value = [];
    activeCollapseItems.value = [];
    selectedDealerId.value = undefined;
    dealerOptions.value = [];
    dealerInfoCache.value = new Map();
    dealerTreeCacheData.value = [];
    handleTypeSelectChange(selectedBrandId.value !== undefined ? selectedType.value : 0);
  }

  // ============ 经销商选择变化 ============

  function handleDealerSelectChange(_selectedId: number | undefined) {
    if (onDealerChanging) {
      onDealerChanging.stopAutoSave();
      onDealerChanging.incrementEpoch();

      if (onDealerChanging.getDraftId()) {
        onDealerChanging.deleteDraft();
        onDealerChanging.setDraftId(null);
        onDealerChanging.setEditingDraft(false);
      }
    }

    scannedItems.value = [];
    activeCollapseItems.value = [];

    if (onDealerChanging) {
      onDealerChanging.startAutoSave();
    }
  }

  // ============ 暴露 ============

  return {
    loadDealerTreeLazy,
    handleTypeSelectChange,
    handleBrandFilterChange,
    handleDealerSelectChange,
  };
}
