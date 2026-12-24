/**
 * useAutoSave
 * 自动保存 + 草稿管理逻辑
 *
 * 设计：管理自动保存定时器、草稿 CRUD、表单重置。
 * handleDialogClose / handleMinimize / confirmOutbound / editDraft / openNew
 * 等因需要 emit 或跨 composable 调用，留在主组件中作为"胶水函数"。
 */
import { ref, onUnmounted, onBeforeUnmount, onMounted, type Ref } from 'vue';
import { ElMessage } from 'element-plus';
import { generateOutboundOrderNumber } from './useCodeValidation';

/**
 * 自动保存总开关
 * 2026-09 曾因竞态关闭:自动保存的 update(status: 2) 晚于 outBound 落库,
 * 把已出库的单据打回"暂存中"(码仍是转运中),之后暂存单上的删除按钮
 * 会把在途单物理删除。
 * 2026-10 恢复开启,防护均已核验在位:
 * - 前端:confirmOutbound 先 stopAutoSave 再发 outBound(失败才 startAutoSave),
 *   isSubmitting 旗标在提交期间拦住自动保存/暂存/缩小/删草稿等一切单据写入
 * - 服务端:InventoryTransferService.update 字段白名单(非暂存单仅允许物流字段,
 *   status/scannedMetadata 一律拒收) + delete 门禁(仅暂存可删 + 单内码在途拒删)
 */
const AUTO_SAVE_ENABLED = true;

/**
 * 自动保存的可选定制项（默认行为即出库面板语义，快捷退货等场景按需覆盖）
 */
export interface AutoSaveOptions {
  /** 自定义草稿字段构造（返回除 id 外的完整 draftData）；不传则按出库语义构造 */
  buildDraftData?: (validItems: any[]) => Record<string, any>;
  /** resetForm 时刷新单号（自行写入外部单号 ref）；不传则写入出库单号生成器结果 */
  refreshOrderNumber?: () => void;
  /** 提交进行中的提示文案；默认「正在提交出库，请稍候」 */
  submitHint?: string;
}

export function useAutoSave(
  service: any,
  scannedItems: Ref<any[]>,
  selectedDealerId: Ref<number | undefined>,
  selectedType: Ref<number>,
  selectedDealerName: { value: string | null },
  selectedBrandId: Ref<number | undefined>,
  brandsData: Ref<{ id: number; name: string }[]>,
  outboundOrderNumber: Ref<string>,
  userInfo: Ref<any>,
  sourceDealerId?: Ref<number | undefined>,
  remark?: Ref<string>,
  options?: AutoSaveOptions,
) {
  // ============ 状态 ============
  const isEditingDraft = ref(false);
  const currentDraftId = ref<number | null>(null);
  // 出库请求在途旗标:提交出库期间拦住自动保存/暂存/删草稿等一切单据写入,
  // 防止与 outBound 并发的 update(status:2)/add 把单据打回暂存或产生含在途码的僵尸草稿
  const isSubmitting = ref(false);

  const autoSaveTimer = ref<ReturnType<typeof setInterval> | null>(null);
  const autoSaveInterval = ref(5000);
  const lastAutoSaveTime = ref<Date | null>(null);
  const isAutoSaving = ref(false);
  const saveEpoch = ref(0); // 从 let 改为 ref，async/await 后引用稳定
  const saveDebounceTimer = ref<ReturnType<typeof setTimeout> | null>(null);

  // ============ 自动保存函数 ============

  // 构造草稿字段（除 id 外）：默认按出库语义；快捷退货等场景通过 options.buildDraftData 覆盖
  function buildDraftPayload(validItems: any[]) {
    if (options?.buildDraftData) {
      return options.buildDraftData(validItems);
    }
    return {
      transferOrderNumber: outboundOrderNumber.value,
      type: selectedType.value,
      fromDealerId: selectedType.value === 2 && sourceDealerId?.value ? sourceDealerId.value : (userInfo.value?.dealerId),
      fromDealerName: userInfo.value?.dealerName,
      toDealerId: selectedDealerId.value,
      toDealerName: selectedDealerName.value,
      brandId: selectedBrandId.value,
      brandName: selectedBrandId.value ? (brandsData.value.find((b: any) => b.id === selectedBrandId.value)?.name || '') : '',
      scannedMetadata: validItems,
      remark: remark?.value?.trim() || undefined,
      status: 2,
    };
  }

  const submitWarningText = () => options?.submitHint || '正在提交出库，请稍候';

  function debouncedAutoSave() {
    if (!AUTO_SAVE_ENABLED) return;
    if (saveDebounceTimer.value) {
      clearTimeout(saveDebounceTimer.value);
    }
    saveDebounceTimer.value = setTimeout(() => {
      performAutoSave();
    }, 1000);
  }

  // 等待正在进行的自动保存完成（防止竞态条件）
  async function waitForSaveComplete(timeout = 10000): Promise<void> {
    if (!isAutoSaving.value) return;
    const start = Date.now();
    while (isAutoSaving.value && Date.now() - start < timeout) {
      await new Promise(r => setTimeout(r, 50));
    }
  }

  function startAutoSave() {
    if (!AUTO_SAVE_ENABLED) return;
    stopAutoSave();

    autoSaveTimer.value = setInterval(async () => {
      if (selectedDealerId.value && scannedItems.value.length > 0 && !isAutoSaving.value) {
        await performAutoSave();
      }
    }, autoSaveInterval.value);

    console.log('自动保存已启动，间隔：', autoSaveInterval.value / 1000, '秒');
  }

  function stopAutoSave() {
    if (autoSaveTimer.value) {
      clearInterval(autoSaveTimer.value);
      autoSaveTimer.value = null;
      console.log('自动保存已停止');
    }
    if (saveDebounceTimer.value) {
      clearTimeout(saveDebounceTimer.value);
      saveDebounceTimer.value = null;
    }
  }

  async function performAutoSave(force = false): Promise<boolean> {
    if (isAutoSaving.value) {
      console.log('自动保存正在进行中，跳过本次保存');
      return false;
    }

    if (isSubmitting.value) {
      console.log('出库提交中，跳过自动保存');
      return false;
    }

    if (!selectedDealerId.value || scannedItems.value.length === 0) {
      console.log('缺少必要条件，跳过自动保存');
      return false;
    }

    if (!force && lastAutoSaveTime.value) {
      const timeDiff = Date.now() - lastAutoSaveTime.value.getTime();
      if (timeDiff < 5000) {
        console.log('距离上次保存时间过短，跳过本次保存');
        return false;
      }
    }

    isAutoSaving.value = true;
    console.log('开始执行自动保存...');

    try {
      // loading/binding 为前端在途中间态，不得写入草稿：恢复时不会有请求去推进它，会永久卡住出库校验
      const validItems = scannedItems.value.filter(
        (item: any) =>
          !item.loadError && item.status !== 'loading' && item.status !== 'binding'
      );

      if (validItems.length === 0) {
        console.log('没有有效的商品数据，跳过自动保存');
        return false;
      }

      const draftData: any = {
        id: currentDraftId.value,
        ...buildDraftPayload(validItems),
      };

      const epoch = saveEpoch.value;

      // API 调用前检查 epoch，避免经销商/品牌切换后仍发起无效请求导致 500
      if (epoch !== saveEpoch.value) {
        console.log('状态已变更，跳过本次自动保存请求');
        return false;
      }

      if (isEditingDraft.value && currentDraftId.value) {
        console.log('更新暂存数据:', currentDraftId.value);
        await service.inventory.transfer.update(draftData);
        if (epoch !== saveEpoch.value) {
          console.log('经销商已切换，丢弃更新结果');
          return false;
        }
      } else {
        console.log('创建新的暂存数据');
        const result = await service.inventory.transfer.add(draftData);
        if (epoch !== saveEpoch.value) {
          console.log('经销商已切换，丢弃新建结果');
          return false;
        }
        if (result && result.id) {
          currentDraftId.value = result.id;
          isEditingDraft.value = true;
        }
      }

      lastAutoSaveTime.value = new Date();
      console.log('自动保存成功，时间：', lastAutoSaveTime.value.toLocaleTimeString());
      return true;
    } catch (error: any) {
      console.error('自动保存失败:', error);
      return false;
    } finally {
      isAutoSaving.value = false;
    }
  }

  async function manualSave() {
    if (isSubmitting.value) {
      ElMessage.warning(submitWarningText());
      return;
    }

    // 等待正在进行的自动保存完成
    await waitForSaveComplete();

    if (!selectedDealerId.value || scannedItems.value.length === 0) {
      ElMessage.warning('请先选择目标经销商并添加产品');
      return;
    }

    ElMessage.info('正在保存数据...');
    const saved = await performAutoSave(true);
    if (saved) {
      ElMessage.success('数据保存成功');
    } else {
      ElMessage.warning('没有可保存的有效数据（所有项目可能仍在加载中或加载失败）');
    }
  }

  // ============ 草稿 CRUD ============

  function resetForm() {
    scannedItems.value = [];
    selectedDealerId.value = undefined;
    selectedType.value = 0;
    isEditingDraft.value = false;
    currentDraftId.value = null;
    lastAutoSaveTime.value = null;
    isAutoSaving.value = false;
    if (remark) {
      remark.value = '';
    }
    // 预生成新的出库单号：缩小后面板会被重置但不会重新调用 openNew，
    // 若不在此刷新，下一次缩小会复用同一单号，导致多个缩小单号一致
    if (options?.refreshOrderNumber) {
      options.refreshOrderNumber();
    } else {
      outboundOrderNumber.value = generateOutboundOrderNumber();
    }
  }

  async function deleteDraft() {
    if (isSubmitting.value) {
      console.log('出库提交中，跳过删除草稿');
      return;
    }

    if (!currentDraftId.value) {
      console.log('没有草稿ID，跳过删除');
      return;
    }

    try {
      await service.inventory.transfer.delete({ ids: [currentDraftId.value] });
      console.log('草稿删除成功:', currentDraftId.value);
      currentDraftId.value = null;
      isEditingDraft.value = false;
    } catch (error: any) {
      console.error('删除草稿失败:', error);
    }
  }

  async function saveDraft(userInfo: any, emitRefresh: () => void, autoClose = false): Promise<number | null> {
    if (isSubmitting.value) {
      ElMessage.warning(submitWarningText());
      return null;
    }

    // 等待正在进行的自动保存完成，避免并发请求导致 500
    await waitForSaveComplete();

    if (!selectedDealerId.value || scannedItems.value.length === 0) {
      ElMessage.warning('请先选择目标经销商并添加产品');
      return null;
    }

    // 同自动保存：过滤掉 loadError 与 loading/binding 在途中间态
    const validItems = scannedItems.value.filter(
      (item: any) =>
        !item.loadError && item.status !== 'loading' && item.status !== 'binding'
    );

    if (validItems.length === 0) {
      ElMessage.warning('没有有效的商品数据可以暂存');
      return null;
    }

    const draftData: any = {
      id: currentDraftId.value,
      ...buildDraftPayload(validItems),
    };

    try {
      let savedId: number | null = null;
      ElMessage.info('正在保存暂存数据...');

      if (isEditingDraft.value && currentDraftId.value) {
        await service.inventory.transfer.update(draftData);
        savedId = currentDraftId.value;
        ElMessage.success('暂存数据更新成功');
      } else {
        const result = await service.inventory.transfer.add(draftData);
        savedId = result?.id || null;
        if (savedId) {
          currentDraftId.value = savedId;
          isEditingDraft.value = true;
        }
        ElMessage.success('数据暂存成功');
      }

      emitRefresh();

      if (autoClose) {
        stopAutoSave();
        resetForm();
      }

      return savedId;
    } catch (error: any) {
      console.error('暂存失败:', error);
      ElMessage.error(`暂存失败: ${error.message || '请稍后重试'}`);
      return null;
    }
  }

  // ============ 生命周期 ============

  // 页面隐藏时兜底保存（保存监听器引用以便卸载时移除，避免组件销毁后泄漏）
  const onVisibilityChange = () => {
    if (document.hidden && selectedDealerId.value && scannedItems.value.length > 0) {
      debouncedAutoSave();
    }
  };

  onUnmounted(() => {
    stopAutoSave();
    document.removeEventListener('visibilitychange', onVisibilityChange);
  });

  onBeforeUnmount(() => {
    if (AUTO_SAVE_ENABLED && selectedDealerId.value && scannedItems.value.length > 0) {
      // 直接执行保存而非防抖——防抖会在 onUnmounted 中被 stopAutoSave 取消
      performAutoSave();
    }
  });

  onMounted(() => {
    document.addEventListener('visibilitychange', onVisibilityChange);
  });

  // ============ 暴露 ============

  return {
    isEditingDraft,
    currentDraftId,
    autoSaveTimer,
    autoSaveInterval,
    lastAutoSaveTime,
    isAutoSaving,
    isSubmitting,
    saveEpoch,
    saveDebounceTimer,
    debouncedAutoSave,
    waitForSaveComplete,
    startAutoSave,
    stopAutoSave,
    performAutoSave,
    manualSave,
    resetForm,
    deleteDraft,
    saveDraft,
  };
}
