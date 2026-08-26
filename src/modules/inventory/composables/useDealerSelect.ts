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
import { ElMessage, ElMessageBox } from 'element-plus';

export interface DealerSelectOptions {
  service: any;
  userInfo: Ref<any>;
  currentDealer: Ref<any | null>;
  /** 品牌筛选 ID（由主组件创建） */
  selectedBrandId: Ref<number | undefined>;
  /** 出库类型（由主组件创建） */
  selectedType: Ref<number>;
  /** dealer 状态 ref（由主组件创建） */
  selectedDealerId: Ref<number | undefined>;
  dealerSearchLoading: Ref<boolean>;
  dealerOptions: Ref<{ id: number; name: string; dealerCode?: string; parentId?: number; brandIds?: number[] | string }[]>;
  dealerInfoCache: Ref<Map<number, { name: string; dealerCode?: string; brandIds?: (number | string)[] | string; parentId?: number; level?: number }>>;
  dealerTreeCacheData: Ref<any[]>;
  /** 由主组件创建的 computed */
  isHeadDealer: Ref<boolean>;
  /** 是否允许调拨（总部或区域经销商），由主组件创建的 computed */
  canTransfer: Ref<boolean>;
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
    waitForSaveComplete: () => Promise<void>;
    incrementEpoch: () => void;
    getDraftId: () => number | null;
    setDraftId: (id: number | null) => void;
    getEditingDraft: () => boolean;
    setEditingDraft: (v: boolean) => void;
  };
  /** 源经销商选择（总部调拨用） */
  sourceDealerId?: Ref<number | undefined>;
  sourceDealerOptions?: Ref<{ id: number; name: string; dealerCode?: string; parentId?: number; brandIds?: (number | string)[] | string }[]>;
  sourceDealerLoading?: Ref<boolean>;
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
    canTransfer,
    selectedDealerName,
    userBrandOptions,
    filterDealersByBrand,
    fetchBrandsData,
    brandsData,
    parseBrandIds,
    scannedItems,
    activeCollapseItems,
    onDealerChanging,
    sourceDealerId,
    sourceDealerOptions,
    sourceDealerLoading,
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
      const children = (res || []).map((d: any) => {
        // 树节点 label 拼接经销商编号，便于用户核认；name 保留纯名称供缓存/提交使用
        const label = d.dealerCode ? `${d.name} (${d.dealerCode})` : d.name;
        return {
          id: d.id,
          name: d.name,
          label,
          value: d.id,
          dealerCode: d.dealerCode,
          brandIds: d.brandIds,
          parentId: d.parentId,
          level: d.level,
          isLeaf: d.level >= 2 || d.isStore === 1,
        };
      });
      children.forEach((c: any) => {
        dealerInfoCache.value.set(c.id, { name: c.name, dealerCode: c.dealerCode, brandIds: c.brandIds, parentId: c.parentId, level: c.level });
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
      if (!selectedBrandId.value) {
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
        if (selectedBrandId.value) {
          listParams.brandId = selectedBrandId.value;
        }
        const res = await service.dealer.dealer.list(listParams);
        const resultList = filterDealersByBrand(res || [], selectedBrandId.value);
        dealerOptions.value = resultList.map((d: any) => ({
          id: d.id,
          name: d.name,
          dealerCode: d.dealerCode,
          parentId: d.parentId,
          brandIds: d.brandIds || []
        }));
        dealerOptions.value.forEach((d: any) => {
          dealerInfoCache.value.set(d.id, { name: d.name, dealerCode: d.dealerCode, brandIds: d.brandIds, parentId: d.parentId });
          dealerTreeCacheData.value.push({ id: d.id, label: d.dealerCode ? `${d.name} (${d.dealerCode})` : d.name, value: d.id });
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
        // 退货时只能选择总部和自己的上级
        const allDealers: any[] = [];

        // 1. 加载总部（dealerId === 1）
        try {
          const hqRes = await service.dealer.dealer.list({ id: 1, status: 1 });
          if (hqRes && hqRes.length > 0) {
            allDealers.push(hqRes[0]);
          }
        } catch (e) {
          console.error('获取总部信息失败:', e);
        }

        // 2. 加载上级经销商（如果存在且不是总部）
        if (currentDealer.value?.parentId && currentDealer.value.parentId !== 1) {
          try {
            const parentRes = await service.dealer.dealer.list({
              id: currentDealer.value.parentId,
              status: 1
            });
            if (parentRes && parentRes.length > 0) {
              allDealers.push(parentRes[0]);
            }
          } catch (e) {
            console.error('获取上级经销商信息失败:', e);
          }
        }

        const filteredRes = filterDealersByBrand(allDealers);
        // 退货时默认选择上级经销商（如果有），没有则选择总部
        const defaultDealer = currentDealer.value?.parentId
          ? filteredRes.find(d => d.id === currentDealer.value.parentId)
          : undefined;
        selectedDealerId.value = defaultDealer?.id || filteredRes[0]?.id;
        dealerOptions.value = filteredRes.map((d: any) => ({
          id: d.id,
          name: d.name,
          dealerCode: d.dealerCode,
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
      if (canTransfer.value) {
        // 调拨：总部加载各区域经销商、区域经销商加载其下辖门店，作为源经销商选项
        dealerSearchLoading.value = true;
        if (sourceDealerLoading) sourceDealerLoading.value = true;
        try {
          if (selectedBrandId.value === undefined && userBrandOptions.value.length > 0) {
            selectedBrandId.value = userBrandOptions.value[0].id;
          }
          const listParams: any = { parentId: userInfo.value?.dealerId, status: 1 };
          if (selectedBrandId.value) {
            listParams.brandId = selectedBrandId.value;
          }
          const res = await service.dealer.dealer.list(listParams);
          const filteredRes = filterDealersByBrand(res, selectedBrandId.value);
          if (sourceDealerOptions) {
            sourceDealerOptions.value = filteredRes.map((d: any) => ({
              id: d.id,
              name: d.name,
              dealerCode: d.dealerCode,
              parentId: d.parentId,
              level: d.level,
              brandIds: d.brandIds || [],
            }));
            sourceDealerOptions.value.forEach((d: any) => {
              dealerInfoCache.value.set(d.id, { name: d.name, dealerCode: d.dealerCode, brandIds: d.brandIds, parentId: d.parentId, level: d.level });
            });
          }
          // 不设置 selectedDealerId（等选完源经销商再加载目标经销商）
          if (sourceDealerId) sourceDealerId.value = undefined;
          selectedDealerId.value = undefined;
          dealerOptions.value = [];
        } catch (error) {
          console.error('搜索源经销商失败:', error);
          if (sourceDealerOptions) sourceDealerOptions.value = [];
          dealerOptions.value = [];
          ElMessage.error('搜索源经销商失败');
        } finally {
          dealerSearchLoading.value = false;
          if (sourceDealerLoading) sourceDealerLoading.value = false;
        }
      } else {
        // 门店等无调拨权限的经销商不应看到调拨，此处为兼容旧逻辑
        dealerSearchLoading.value = true;
        try {
          const parentId = currentDealer.value?.parentId;
          if (!parentId) throw new Error('未获取到当前经销商的上级');
          const res = await service.dealer.dealer.list({ parentId, status: 1 });
          const filtered = res.filter((d: any) => d.id !== userInfo.value?.dealerId);
          const filteredRes = filterDealersByBrand(filtered);
          selectedDealerId.value = filteredRes[0]?.id;
          dealerOptions.value = filteredRes.map((d: any) => ({
            id: d.id,
            name: d.name,
            dealerCode: d.dealerCode,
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
  }

  // ============ 品牌筛选变化 ============

  async function handleBrandFilterChange(brandId: number | undefined) {
    // 如果有已扫描数据，先确认是否继续，并清理草稿避免残留
    if (onDealerChanging && scannedItems.value.length > 0) {
      try {
        await ElMessageBox.confirm(
          '切换品牌将清空当前已扫描的商品，是否继续？',
          '确认切换',
          { type: 'warning', confirmButtonText: '确认', cancelButtonText: '取消' }
        );
      } catch {
        // 用户取消，不做任何操作
        return;
      }
      onDealerChanging.stopAutoSave();
      await onDealerChanging.waitForSaveComplete();
      onDealerChanging.incrementEpoch();
      if (onDealerChanging.getDraftId()) {
        await onDealerChanging.deleteDraft();
        onDealerChanging.setDraftId(null);
        onDealerChanging.setEditingDraft(false);
      }
    }

    selectedBrandId.value = brandId;
    scannedItems.value = [];
    activeCollapseItems.value = [];
    selectedDealerId.value = undefined;
    dealerOptions.value = [];
    dealerInfoCache.value = new Map();
    dealerTreeCacheData.value = [];
    if (sourceDealerId) sourceDealerId.value = undefined;
    if (sourceDealerOptions) sourceDealerOptions.value = [];
    handleTypeSelectChange(selectedBrandId.value !== undefined ? selectedType.value : 0);
  }

  // ============ 源经销商选择变化（总部调拨用） ============

  async function handleSourceDealerChange(sourceId: number | undefined) {
    if (sourceDealerId) sourceDealerId.value = sourceId;

    // 清空目标经销商和扫码列表
    if (onDealerChanging) {
      onDealerChanging.stopAutoSave();
      await onDealerChanging.waitForSaveComplete();
      onDealerChanging.incrementEpoch();
      if (onDealerChanging.getDraftId()) {
        await onDealerChanging.deleteDraft();
        onDealerChanging.setDraftId(null);
        onDealerChanging.setEditingDraft(false);
      }
    }
    selectedDealerId.value = undefined;
    dealerOptions.value = [];
    scannedItems.value = [];
    activeCollapseItems.value = [];

    if (!sourceId || !canTransfer.value) return;

    // 加载目标经销商（源经销商的同级，不含源经销商自身）
    dealerSearchLoading.value = true;
    try {
      // 获取源经销商的父级ID
      let parentId: number | undefined;
      const fromCache = dealerInfoCache.value.get(sourceId);
      if (fromCache) {
        parentId = fromCache.parentId;
      } else {
        // 如果不在缓存中，通过 API 获取
        const info = await service.dealer.dealer.info({ id: sourceId });
        if (info) {
          parentId = info.parentId;
          dealerInfoCache.value.set(sourceId, {
            name: info.name,
            dealerCode: info.dealerCode,
            brandIds: info.brandIds,
            parentId: info.parentId,
            level: info.level,
          });
        }
      }

      if (parentId) {
        const params: any = { parentId, status: 1 };
        if (selectedBrandId.value) {
          params.brandId = selectedBrandId.value;
        }
        const res = await service.dealer.dealer.list(params);
        // 过滤掉源经销商自身
        const filtered = (res || []).filter((d: any) => d.id !== sourceId);
        const filteredRes = filterDealersByBrand(filtered, selectedBrandId.value);
        selectedDealerId.value = filteredRes[0]?.id;
        dealerOptions.value = filteredRes.map((d: any) => ({
          id: d.id,
          name: d.name,
          dealerCode: d.dealerCode,
          parentId: d.parentId,
          brandIds: d.brandIds || [],
        }));
        dealerOptions.value.forEach((d: any) => {
          dealerInfoCache.value.set(d.id, { name: d.name, dealerCode: d.dealerCode, brandIds: d.brandIds, parentId: d.parentId });
        });
        if (dealerOptions.value.length === 0) {
          ElMessage.warning('该经销商没有可调拨的同级经销商');
        }
      } else {
        ElMessage.warning('源经销商没有上级，无法加载同级经销商');
      }
    } catch (error) {
      console.error('加载目标经销商失败:', error);
      dealerOptions.value = [];
      ElMessage.error('加载目标经销商失败');
    } finally {
      dealerSearchLoading.value = false;
    }

    if (onDealerChanging && sourceId) {
      onDealerChanging.startAutoSave();
    }
  }

  // ============ 经销商选择变化 ============

  async function handleDealerSelectChange(_selectedId: number | undefined) {
    // 如果有已扫描数据，先确认是否继续
    if (onDealerChanging && scannedItems.value.length > 0) {
      try {
        await ElMessageBox.confirm(
          '切换经销商是否需要清空已扫码列表？',
          '确认切换',
          { type: 'warning', confirmButtonText: '确认', cancelButtonText: '取消' }
        );
      } catch {
        // 用户取消，不做任何操作
        return;
      }
      onDealerChanging.stopAutoSave();
      // 等待正在进行的自动保存完成，避免与 deleteDraft 竞态导致 500
      await onDealerChanging.waitForSaveComplete();
      onDealerChanging.incrementEpoch();

      if (onDealerChanging.getDraftId()) {
        await onDealerChanging.deleteDraft();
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

  // ============ 总部/普通模式：收货方关键字检索（平铺结果） ============

  /**
   * 从后端检索当前经销商下的所有下级（含门店，跨层级）收货方。
   * 结果平铺返回供选择；同时把命中项缓存进 dealerInfoCache / dealerTreeCacheData，
   * 保证选择后名称、代理品牌等展示能正常解析。
   */
  async function searchDealersForHead(keyWord: string): Promise<any[]> {
    const kw = (keyWord || '').trim();
    if (!kw) return [];
    const params: any = { parentId: userInfo.value?.dealerId, status: 1, keyWord: kw };
    if (selectedBrandId.value) {
      params.brandId = selectedBrandId.value;
    }
    const res = await service.dealer.dealer.search(params);
    const rows = (res || []).map((d: any) => ({
      id: d.id,
      name: d.name,
      dealerCode: d.dealerCode,
      level: d.level,
      label: d.dealerCode ? `${d.name} (${d.dealerCode})` : d.name,
      brandIds: d.brandIds,
      parentId: d.parentId,
    }));
    rows.forEach((r: any) => {
      dealerInfoCache.value.set(r.id, {
        name: r.name,
        dealerCode: r.dealerCode,
        brandIds: r.brandIds,
        parentId: r.parentId,
        level: r.level,
      });
      if (!dealerTreeCacheData.value.some((x: any) => x.id === r.id)) {
        dealerTreeCacheData.value.push({ id: r.id, label: r.label, value: r.id });
      }
    });
    return rows;
  }

  // ============ 暴露 ============

  return {
    loadDealerTreeLazy,
    handleTypeSelectChange,
    handleBrandFilterChange,
    handleDealerSelectChange,
    handleSourceDealerChange,
    searchDealersForHead,
  };
}
