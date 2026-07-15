/**
 * useBinding
 * 产品快速绑定逻辑——自包含域，有独立的状态和 API 调用
 */
import { ref, watch, type Ref } from 'vue';
import { ElMessage, ElMessageBox } from 'element-plus';

export function useBinding(
  service: any,
  scannedItems: Ref<any[]>,
  scanMode: Ref<string>,
  selectedDealerId: Ref<number | undefined>,
  dealerOptions: Ref<any[]>,
  parseBrandIds: (brandIds: any) => number[],
  checkBrandMatch: (brandId: number) => boolean,
  checkUserBrandMatch: (brandId: number) => boolean,
  brandsData: Ref<{ id: number; name: string }[]>,
  selectedDealerName: Ref<string | null>,
  scanInput: Ref<string>,
  lastScannedItem: Ref<any>,
  generateCheckDigit: (code: string) => string,
  isNetworkError: (err: any) => boolean,
  playSuccessSound: () => void,
  playErrorSound: () => void,
) {
  const selectedProductForBinding = ref<number | undefined>(undefined);
  const currentBindingProduct = ref<any>(null);
  const productOptions = ref<any[]>([]);
  const productSearchLoading = ref(false);

  // 搜索产品
  const searchProducts = async (keyword: string) => {
    if (!keyword || keyword.length < 2) {
      productOptions.value = [];
      return;
    }

    if (scanMode.value === 'bind' && !selectedDealerId.value) {
      ElMessage.warning('请先选择目标代理商');
      productOptions.value = [];
      return;
    }

    productSearchLoading.value = true;
    try {
      let brandIds: number[] = [];
      if (selectedDealerId.value) {
        const selectedDealer = dealerOptions.value.find((d: any) => d.id === selectedDealerId.value);
        if (selectedDealer && selectedDealer.brandIds) {
          brandIds = parseBrandIds(selectedDealer.brandIds);
        }
      }

      const searchParams: any = { keyword, limit: 50 };
      if (scanMode.value === 'bind' && brandIds.length > 0) {
        searchParams.brandIds = brandIds;
      }

      const result = await service.itemcode.code.searchProducts(searchParams);
      productOptions.value = result || [];
    } catch (error) {
      console.error('搜索产品失败:', error);
      productOptions.value = [];
    } finally {
      productSearchLoading.value = false;
    }
  };

  // 处理产品选择
  const handleProductSelect = async (productId: number) => {
    if (productId) {
      const product = productOptions.value.find((p: any) => p.id === productId);
      if (product) {
        if (product.brandId && !checkUserBrandMatch(product.brandId)) {
          const brandName = brandsData.value.find((brand: any) => brand.id === product.brandId)?.name || '未知品牌';
          const confirmResult = await ElMessageBox.confirm(
            `警告：该产品品牌超出您的出货品牌范围！\n\n产品品牌：${brandName}\n\n该产品品牌不在您的可出货品牌列表中，是否确认选择？`,
            '品牌超出范围',
            {
              confirmButtonText: '确认选择',
              cancelButtonText: '取消选择',
              type: 'warning',
              distinguishCancelAndClose: true,
            }
          ).catch((action: any) => {
            if (action === 'cancel') return false;
          });

          if (confirmResult === false) {
            selectedProductForBinding.value = undefined;
            currentBindingProduct.value = null;
            return;
          }
        }

        currentBindingProduct.value = product;
        console.log('选择产品:', product);
      }
    } else {
      currentBindingProduct.value = null;
    }
  };

  // 快速绑定扫码处理
  async function handleBindScan(code: string) {
    if (!currentBindingProduct.value) {
      ElMessage.warning('请先选择要绑定的产品');
      scanInput.value = '';
      return;
    }

    if (scannedItems.value.some((item: any) => item.code === code)) {
      ElMessage.warning(`码 ${code} 已扫描`);
      playErrorSound();
      scanInput.value = '';
      return;
    }

    const productCodePattern = /^[A-Z][0-9A-Z]{7}$/;
    const miduoCodePattern = /^[0-9]{8}$/;

    let source = 'normal';
    let isValidFormat = false;

    if (productCodePattern.test(code)) {
      const codeWithoutCheck = code.slice(0, -1);
      const providedCheck = code.slice(-1);
      const calculatedCheck = generateCheckDigit(codeWithoutCheck);
      if (providedCheck !== calculatedCheck) {
        ElMessage.warning(`产品码 ${code} 校验失败，请检查输入是否正确`);
        playErrorSound();
        scanInput.value = '';
        return;
      }
      isValidFormat = true;
    } else if (miduoCodePattern.test(code)) {
      source = 'miduo';
      isValidFormat = true;
    }

    if (!isValidFormat) {
      ElMessage.warning('快速绑定模式只支持产品码和米多码');
      playErrorSound();
      scanInput.value = '';
      return;
    }

    if (currentBindingProduct.value.brandId && !checkBrandMatch(currentBindingProduct.value.brandId)) {
      const brandName = brandsData.value.find((brand: any) => brand.id === currentBindingProduct.value.brandId)?.name || '未知品牌';
      const dealerName = selectedDealerName.value || '目标经销商';

      playErrorSound();
      ElMessageBox.alert(
        `出货品牌不符合代理商！\n\n产品品牌：${brandName}\n目标代理商：${dealerName}\n\n该产品品牌不在代理商 ${dealerName} 的代理品牌列表中，无法绑定。`,
        '品牌不匹配',
        { confirmButtonText: '确定', type: 'warning', confirmButtonClass: 'el-button--warning' }
      );
      scanInput.value = '';
      return;
    }

    const tempItem: any = {
      code,
      source,
      type: 'product',
      productName: currentBindingProduct.value.name,
      productId: currentBindingProduct.value.id,
      catNumber: currentBindingProduct.value.catNumber,
      brandId: currentBindingProduct.value.brandId,
      status: 'binding',
      productCodes: null,
      isExpanded: false,
      loadError: false,
      errorMessage: '',
      isNewBinding: true,
    };

    scannedItems.value.push(tempItem);
    lastScannedItem.value = { ...tempItem, action: 'bind' };
    ElMessage.success(`正在绑定码 ${code} 到产品 ${currentBindingProduct.value.name}...`);
    scanInput.value = '';

    try {
      await performBinding(code, currentBindingProduct.value, scannedItems.value.length - 1);
    } catch (error) {
      console.error('绑定失败:', error);
    }
  }

  // 执行绑定操作
  async function performBinding(code: string, product: any, itemIndex: number) {
    try {
      const result = await service.itemcode.code.bindWithStock({
        code,
        productId: product.id,
        productName: product.name,
        catNumber: product.catNumber,
        brandId: product.brandId,
        brandName: product.brandName,
        source: scannedItems.value[itemIndex]?.source,
        dealerId: selectedDealerId.value,
      });

      if (scannedItems.value[itemIndex]) {
        scannedItems.value[itemIndex].status = 'normal';
        scannedItems.value[itemIndex].loadError = false;
      }

      ElMessage.success(`码 ${code} 绑定成功并已增加库存`);
      playSuccessSound();
    } catch (error: any) {
      console.error('绑定操作失败:', error);

      if (isNetworkError(error)) {
        if (scannedItems.value[itemIndex]) {
          scannedItems.value[itemIndex].status = 'error';
          scannedItems.value[itemIndex].loadError = true;
          scannedItems.value[itemIndex].errorMessage = error.message || '绑定失败';
        }
        ElMessage.error(`绑定码 ${code} 失败: ${error.message || '网络错误，请稍后重试'}`);
      } else {
        ElMessage.error(`码 ${code} 绑定失败: ${error.message || '未知错误'}`);
        scannedItems.value.splice(itemIndex, 1);
      }
      playErrorSound();
    }
  }

  // 撤销绑定操作
  async function undoBinding(code: string, itemIndex: number) {
    try {
      await service.itemcode.code.unbindWithStock({ code, reason: '用户撤销绑定操作' });
      scannedItems.value.splice(itemIndex, 1);
      ElMessage.success(`码 ${code} 绑定已撤销并已减少库存`);
      playSuccessSound();
    } catch (error: any) {
      console.error('撤销绑定失败:', error);
      ElMessage.error(`撤销绑定码 ${code} 失败: ${error.message || '请稍后重试'}`);
      playErrorSound();
    }
  }

  // 监听经销商选择变化，清空产品选择
  watch(selectedDealerId, () => {
    if (scanMode.value === 'bind') {
      selectedProductForBinding.value = undefined;
      currentBindingProduct.value = null;
      productOptions.value = [];
    }
  });

  return {
    selectedProductForBinding,
    currentBindingProduct,
    productOptions,
    productSearchLoading,
    searchProducts,
    handleProductSelect,
    handleBindScan,
    performBinding,
    undoBinding,
  };
}
