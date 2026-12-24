/**
 * useScan
 * 扫码处理逻辑——格式校验、去重、API查询、撤销、清空等
 *
 * 设计：scannedItems、scanInput、lastScannedItem 等 ref 由主组件创建，
 * 通过参数传入，保持响应式连接。
 */
import { type Ref } from 'vue';
import { ElMessage, ElMessageBox } from 'element-plus';

export function useScan(
  service: any,
  scannedItems: Ref<any[]>,
  scanInput: Ref<string>,
  lastScannedItem: Ref<any>,
  scanMode: Ref<'normal' | 'undo' | 'bind'>,
  selectedDealerId: Ref<number | undefined>,
  selectedBrandId: Ref<number | undefined>,
  isHeadDealer: Ref<boolean>,
  brandsData: Ref<{ id: number; name: string }[]>,
  selectedDealerName: Ref<string | null>,
  checkBrandMatch: (brandId: number) => boolean,
  checkUserBrandMatch: (brandId: number) => boolean,
  generateCheckDigit: (code: string) => string,
  isNetworkError: (err: any) => boolean,
  playSuccessSound: () => void,
  playErrorSound: () => void,
  activeCollapseItems: Ref<string[]>,
  fromDealerId: Ref<number | undefined>,
) {
  // ============ 主扫码入口 ============

  function handleScan() {
    if (!selectedDealerId.value) {
      ElMessage.warning('请先选择目标经销商');
      return;
    }

    const code = scanInput.value.trim();
    if (!code) {
      ElMessage.warning('请输入或扫描码值');
      return;
    }

    if (scanMode.value === 'undo') {
      handleUndoScan(code);
      return;
    }

    if (scanMode.value === 'bind') {
      // 绑定模式由主组件 OutboundPanel 的 handleScan 包装函数分发到 useBinding.handleBindScan，
      // 这里作为防御性兜底，不做处理
      return;
    }

    // 检查是否已扫描过
    if (scannedItems.value.some(item => item.code === code)) {
      ElMessage.warning(`码 ${code} 已扫描`);
      playErrorSound();
      scanInput.value = '';
      return;
    }

    // 检查是否在已扫描的箱子中
    const isInBox = scannedItems.value.some(item => {
      if (item.type === 'box' && item.productCodes) {
        return item.productCodes.some(product => product === code);
      }
      return false;
    });

    if (isInBox) {
      ElMessage.warning(`码 ${code} 已在箱内`);
      playErrorSound();
      scanInput.value = '';
      return;
    }

    // 检查码格式
    const productCodePattern = /^[A-Z][0-9A-Z]{7}$/;
    const miduoCodePattern = /^[0-9]{8}$/;
    const boxCodePattern = /^X\d{6}[A-Z]{2}\d{4}$/;

    let isValidFormat = false;
    const source = 'normal';
    let codeType = '';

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
      codeType = 'product';
    } else if (boxCodePattern.test(code)) {
      const dateStr = code.substring(1, 7);
      const year = '20' + dateStr.substring(0, 2);
      const month = dateStr.substring(2, 4);
      const day = dateStr.substring(4, 6);

      const date = new Date(parseInt(year), parseInt(month) - 1, parseInt(day));
      if (
        date.toString() === 'Invalid Date' ||
        date.getFullYear() !== parseInt(year) ||
        date.getMonth() !== parseInt(month) - 1 ||
        date.getDate() !== parseInt(day)
      ) {
        ElMessage.warning(`箱码 ${code} 中的日期无效`);
        playErrorSound();
        scanInput.value = '';
        return;
      }

      isValidFormat = true;
      codeType = 'box';
    } else if (miduoCodePattern.test(code)) {
      // 米多码不再兼容出库发货，与扫到错误码同一逻辑拦截
      ElMessage.warning(`米多码 ${code} 不支持出库扫描，请扫描系统产品码或箱码`);
      playErrorSound();
      scanInput.value = '';
      return;
    }

    if (!isValidFormat) {
      ElMessage.warning(
        '无效的码格式，产品码格式为：字母(1位)+字母数字(7位)，如：A000001K，箱码格式为：X+年月日(6位)+字母(2位)+序列号(4位)，如：X241210AC0125'
      );
      playErrorSound();
      scanInput.value = '';
      return;
    }

    // 先立即添加到列表中，显示为加载状态
    const tempItem = {
      code: code,
      source: source,
      type: codeType,
      productName: '加载中...',
      productId: null,
      status: 'loading',
      productCodes: codeType === 'box' ? [] : null,
      isExpanded: false,
      loadError: false,
      errorMessage: ''
    };

    scannedItems.value.push(tempItem);

    lastScannedItem.value = {
      ...tempItem,
      action: 'add'
    };

    ElMessage.success(`码 ${code} 已添加，正在获取详细信息...`);
    scanInput.value = '';

    // 异步获取详细信息
    fetchCodeDetails(code, codeType, source, scannedItems.value.length - 1);
  }

  // ============ 异步获取码详细信息 ============

  async function fetchCodeDetails(code: string, codeType: string, source: string, itemIndex: number) {
    let isSuccess = true;
    try {
      if (codeType === 'box') {
        const packlog = await service.itemcode.packlog.getInfoByBoxCode({
          boxCode: code
        });
        if (!packlog || (packlog.source == 'normal' && !packlog.productCodes?.length)) {
          throw new Error('该箱码未关联任何产品');
        }
        if (packlog.status === 0) {
          isSuccess = false;
          throw new Error('该箱码未确认入库');
        }
        if (packlog.status === 2) {
          isSuccess = false;
          throw new Error('人工撤销该装箱，无法入库');
        }
        if (packlog.status === 3) {
          isSuccess = false;
          throw new Error('该箱装箱失败无法入库');
        }

        if (packlog.packStatus === 2) {
          isSuccess = false;
          throw new Error('该箱码已拆箱，不能整箱扫码');
        }

        if (packlog.transferStatus === 1) {
          isSuccess = false;
          throw new Error('该箱码正在流转中，无法重复出库');
        }

        // 收货异常挂起的箱无法添加（整箱被连码挂起）
        if (packlog.exceptionPending === 1) {
          isSuccess = false;
          throw new Error('该箱码处于收货异常挂起状态，无法添加');
        }

        if (packlog.currentDealerId !== fromDealerId.value) {
          isSuccess = false;
          throw new Error('该箱码不属于源经销商，无法添加');
        }

        const conflictProducts: string[] = [];
        const remainingProducts: string[] = [];

        packlog.productCodes.forEach((productCode: string) => {
          const existingIndex = scannedItems.value.findIndex(
            item => item.type === 'product' && item.code === productCode
          );

          if (existingIndex !== -1) {
            conflictProducts.push(productCode);
          } else {
            remainingProducts.push(productCode);
          }
        });

        if (conflictProducts.length > 0) {
          try {
            await ElMessageBox.confirm(
              `箱码 ${code} 中包含 ${conflictProducts.length} 个已作为散件扫描的产品码，是否将它们合并到整箱中？\n\n冲突产品码：${conflictProducts.join('、')}`,
              '确认合并',
              {
                confirmButtonText: '确认合并',
                cancelButtonText: '取消添加',
                type: 'warning',
                distinguishCancelAndClose: true
              }
            );
            conflictProducts.forEach((productCode: string) => {
              const idx = scannedItems.value.findIndex(
                item => item.type === 'product' && item.code === productCode
              );
              if (idx !== -1) {
                scannedItems.value.splice(idx, 1);
                if (idx < itemIndex) {
                  itemIndex--;
                }
              }
            });
          } catch (action) {
            if (action === 'cancel') {
              scannedItems.value.splice(itemIndex, 1);
              playErrorSound();
              isSuccess = false;
              return;
            }
          }
        }

        // 总部且已选择品牌：检查扫码的商品品牌是否与所选品牌一致（箱码）
        if (isHeadDealer.value && selectedBrandId.value && packlog.brandId && packlog.brandId !== selectedBrandId.value) {
          isSuccess = false;
          const selectedBrandName = brandsData.value.find(b => b.id === selectedBrandId.value)?.name || '所选品牌';
          const scannedBrandName = brandsData.value.find(b => b.id === packlog.brandId)?.name || packlog.brandName || '未知品牌';

          playErrorSound();
          ElMessageBox.alert(
            `该商品品牌与所选品牌不一致，无法出库！\n\n所选品牌：${selectedBrandName}\n商品品牌：${scannedBrandName}`,
            '品牌不一致',
            {
              confirmButtonText: '确定',
              type: 'warning',
              confirmButtonClass: 'el-button--warning'
            }
          );

          scannedItems.value.splice(itemIndex, 1);
          playErrorSound();
          return;
        }

        // 检查品牌是否匹配经销商代理品牌
        if (packlog.brandId && !checkBrandMatch(packlog.brandId)) {
          isSuccess = false;
          const brandName = brandsData.value.find(brand => brand.id === packlog.brandId)?.name || '未知品牌';
          const dealerName = selectedDealerName.value || '目标经销商';

          playErrorSound();
          ElMessageBox.alert(
            `出货品牌不符合代理商！\n\n商品品牌：${brandName}\n目标代理商：${dealerName}\n\n该商品品牌不在代理商 ${dealerName} 的代理品牌列表中，无法出库。`,
            '品牌不匹配',
            {
              confirmButtonText: '确定',
              type: 'warning',
              confirmButtonClass: 'el-button--warning'
            }
          );

          scannedItems.value.splice(itemIndex, 1);
          playErrorSound();
          return;
        }

        // 检查品牌是否在用户可出货品牌列表中
        if (packlog.brandId && !checkUserBrandMatch(packlog.brandId)) {
          const brandName = brandsData.value.find(brand => brand.id === packlog.brandId)?.name || '未知品牌';

          scannedItems.value.splice(itemIndex, 1);

          playErrorSound();
          try {
            await ElMessageBox.confirm(
              `警告：该商品品牌超出您的出货品牌范围！\n\n商品品牌：${brandName}\n\n该商品品牌不在您的可出货品牌列表中，是否确认添加？`,
              '品牌超出范围',
              {
                confirmButtonText: '确认添加',
                cancelButtonText: '取消',
                type: 'warning',
                distinguishCancelAndClose: true
              }
            );
            scannedItems.value.push({
              code: code,
              type: 'box',
              packlogId: packlog.id,
              status: 1, // 整箱（服务端按 BoxStatus 1=整箱/2=拆箱 严格读取，勿透传 packlog.status 原值）
              productName: packlog.productName || '未知产品',
              productId: packlog.productId,
              catNumber: packlog.catNumber,
              productCodes: packlog.productCodes,
              brandId: packlog.brandId,
              brandName: packlog.brandName,
              isExpanded: false,
              loadError: false,
              errorMessage: '',
              source: packlog.source || 'normal'
            });
            playSuccessSound();
            return;
          } catch (action) {
            if (action === 'cancel') {
              isSuccess = false;
              return;
            }
          }
        }

        scannedItems.value[itemIndex] = {
          code: code,
          type: 'box',
          packlogId: packlog.id,
          status: 1, // 整箱（服务端按 BoxStatus 1=整箱/2=拆箱 严格读取，勿透传 packlog.status 原值）
          productName: packlog.productName || '未知产品',
          productId: packlog.productId,
          catNumber: packlog.catNumber,
          productCodes: packlog.productCodes,
          brandId: packlog.brandId,
          isExpanded: false,
          loadError: false,
          errorMessage: '',
          source: packlog.source || 'normal'
        };
      } else if (codeType === 'product') {
        const codeInfo = await service.itemcode.code.getInfoByCode({ code, source });
        if (!codeInfo) {
          throw new Error('未找到该码信息');
        }
        if (codeInfo.isSold) {
          isSuccess = false;
          throw new Error('该产品码已售出，无法添加');
        }
        if (codeInfo.transferStatus === 1) {
          isSuccess = false;
          throw new Error('该产品码在流转中，无法添加');
        }
        // 收货异常挂起的码无法添加
        if (codeInfo.exceptionPending === 1) {
          isSuccess = false;
          throw new Error('该产品码处于收货异常挂起状态，无法添加');
        }
        // 发箱内码（散件）：所属整箱若挂起，同样无法添加
        if (codeInfo.relatedBoxCode) {
          const relatedPacklog = await service.itemcode.packlog.getInfoByBoxCode({
            boxCode: codeInfo.relatedBoxCode
          });
          if (relatedPacklog && relatedPacklog.exceptionPending === 1) {
            isSuccess = false;
            throw new Error(`所属箱码${codeInfo.relatedBoxCode}处于收货异常挂起状态，无法添加`);
          }
        }
        if (codeInfo.currentDealerId !== fromDealerId.value) {
          isSuccess = false;
          throw new Error('该产品码不属于源经销商，无法添加');
        }

        // 总部且已选择品牌：检查扫码的商品品牌是否与所选品牌一致（产品码）
        if (isHeadDealer.value && selectedBrandId.value && codeInfo.brandId && codeInfo.brandId !== selectedBrandId.value) {
          isSuccess = false;
          const selectedBrandName = brandsData.value.find(b => b.id === selectedBrandId.value)?.name || '所选品牌';
          const scannedBrandName = brandsData.value.find(b => b.id === codeInfo.brandId)?.name || codeInfo.brandName || '未知品牌';

          playErrorSound();
          ElMessageBox.alert(
            `该商品品牌与所选品牌不一致，无法出库！\n\n所选品牌：${selectedBrandName}\n商品品牌：${scannedBrandName}`,
            '品牌不一致',
            {
              confirmButtonText: '确定',
              type: 'warning',
              confirmButtonClass: 'el-button--warning'
            }
          );

          scannedItems.value.splice(itemIndex, 1);
          playErrorSound();
          return;
        }

        // 检查品牌是否匹配经销商代理品牌
        if (codeInfo.brandId && !checkBrandMatch(codeInfo.brandId)) {
          isSuccess = false;
          const brandName = brandsData.value.find(brand => brand.id === codeInfo.brandId)?.name || '未知品牌';
          const dealerName = selectedDealerName.value || '目标经销商';

          ElMessageBox.alert(
            `出货品牌不符合代理商！\n\n商品品牌：${brandName}\n目标代理商：${dealerName}\n\n该商品品牌不在代理商 ${dealerName} 的代理品牌列表中，无法出库。`,
            '品牌不匹配',
            {
              confirmButtonText: '确定',
              type: 'warning',
              confirmButtonClass: 'el-button--warning'
            }
          );

          scannedItems.value.splice(itemIndex, 1);
          playErrorSound();
          return;
        }

        // 检查品牌是否在用户可出货品牌列表中
        if (codeInfo.brandId && !checkUserBrandMatch(codeInfo.brandId)) {
          const brandName = brandsData.value.find(brand => brand.id === codeInfo.brandId)?.name || '未知品牌';

          scannedItems.value.splice(itemIndex, 1);

          playErrorSound();
          try {
            await ElMessageBox.confirm(
              `警告：该商品品牌超出您的出货品牌范围！\n\n商品品牌：${brandName}\n\n该商品品牌不在您的可出货品牌列表中，是否确认添加？`,
              '品牌超出范围',
              {
                confirmButtonText: '确认添加',
                cancelButtonText: '取消添加',
                type: 'warning',
                distinguishCancelAndClose: true
              }
            );
            scannedItems.value.push({
              code: code,
              type: 'product',
              productName: codeInfo.productName,
              productId: codeInfo.productId,
              catNumber: codeInfo.catNumber,
              brandId: codeInfo.brandId,
              brandName: codeInfo.brandName,
              loadError: false,
              errorMessage: '',
              source: codeInfo.source || 'normal'
            });
            playSuccessSound();
            return;
          } catch (action) {
            if (action === 'cancel') {
              isSuccess = false;
              return;
            }
          }
        }

        scannedItems.value[itemIndex] = {
          code: code,
          type: 'product',
          productName: codeInfo.productName,
          productId: codeInfo.productId,
          catNumber: codeInfo.catNumber,
          brandId: codeInfo.brandId,
          loadError: false,
          errorMessage: '',
          source: codeInfo.source || 'normal'
        };
      }

      lastScannedItem.value = {
        ...scannedItems.value[itemIndex],
        action: 'add'
      };

      console.log(`码 ${code} 详细信息获取成功`);
    } catch (error: any) {
      console.error(`获取码 ${code} 详细信息失败:`, error);
      isSuccess = false;

      if (isNetworkError(error)) {
        scannedItems.value[itemIndex] = {
          ...scannedItems.value[itemIndex],
          productName: '获取失败',
          status: 'error',
          loadError: true,
          errorMessage: error.message || '网络错误，请重试'
        };
        // 更新反馈信息显示错误状态（含 errorMessage）
        lastScannedItem.value = {
          ...scannedItems.value[itemIndex],
          action: 'add'
        };
        ElMessage.error(`获取码 ${code} 详细信息失败: ${error.message || '网络错误，请稍后重试'}`);
        playErrorSound();
      } else {
        // 在移除前捕获错误信息，反馈区域显示错误原因而非消失
        lastScannedItem.value = {
          code: code,
          type: codeType || scannedItems.value[itemIndex]?.type,
          source: source || scannedItems.value[itemIndex]?.source,
          productName: error.message || '加载失败',
          errorMessage: error.message || '未知错误',
          action: 'add'
        };
        ElMessage.error(`码 ${code} 查询失败: ${error.message || '未知错误'}`);
        scannedItems.value.splice(itemIndex, 1);
        playErrorSound();
      }
    } finally {
      if (isSuccess) {
        playSuccessSound();
      }
    }
  }

  // ============ 批量导入校验（纯校验，不修改列表） ============

  /**
   * 单个码的导入校验——不修改 scannedItems，不弹交互对话框。
   * 适用于 Excel 批量导入时先校验再统一添加。
   * 冲突自动合并（箱码与已有的散件产品码冲突时，移除散件保留箱码）。
   */
  async function validateCodeForImport(
    code: string,
    codeType: string,
    source: string,
  ): Promise<{ valid: boolean; error?: string; itemData?: any }> {
    try {
      if (codeType === 'box') {
        const packlog = await service.itemcode.packlog.getInfoByBoxCode({ boxCode: code });
        if (!packlog || (packlog.source == 'normal' && !packlog.productCodes?.length)) {
          return { valid: false, error: '该箱码未关联任何产品' };
        }
        if (packlog.status === 0) return { valid: false, error: '该箱码未确认入库' };
        if (packlog.status === 2) return { valid: false, error: '人工撤销该装箱，无法入库' };
        if (packlog.status === 3) return { valid: false, error: '该箱装箱失败无法入库' };
        if (packlog.packStatus === 2) return { valid: false, error: '该箱码已拆箱，不能整箱扫码' };
        if (packlog.transferStatus === 1) return { valid: false, error: '该箱码正在流转中，无法重复出库' };
        if (packlog.currentDealerId !== fromDealerId.value) return { valid: false, error: '该箱码不属于源经销商，无法添加' };

        // 品牌一致性检查
        if (isHeadDealer.value && selectedBrandId.value && packlog.brandId && packlog.brandId !== selectedBrandId.value) {
          return { valid: false, error: '商品品牌与所选品牌不一致' };
        }
        if (packlog.brandId && !checkBrandMatch(packlog.brandId)) {
          return { valid: false, error: '出货品牌不符合代理商代理品牌' };
        }
        if (packlog.brandId && !checkUserBrandMatch(packlog.brandId)) {
          return { valid: false, error: '商品品牌超出用户可出货品牌范围' };
        }

        // 冲突产品自动合并
        const conflictProducts: string[] = [];
        (packlog.productCodes || []).forEach((productCode: string) => {
          const existingIndex = scannedItems.value.findIndex(
            item => item.type === 'product' && item.code === productCode
          );
          if (existingIndex !== -1) {
            conflictProducts.push(productCode);
          }
        });
        // 执行合并：移除已有的散件
        conflictProducts.forEach((productCode: string) => {
          const idx = scannedItems.value.findIndex(
            item => item.type === 'product' && item.code === productCode
          );
          if (idx !== -1) {
            scannedItems.value.splice(idx, 1);
          }
        });

        return {
          valid: true,
          itemData: {
            code,
            type: 'box',
            packlogId: packlog.id,
            status: 1, // 整箱（服务端按 BoxStatus 1=整箱/2=拆箱 严格读取，勿透传 packlog.status 原值）
            productName: packlog.productName || '未知产品',
            productId: packlog.productId,
            catNumber: packlog.catNumber,
            productCodes: packlog.productCodes,
            brandId: packlog.brandId,
            brandName: packlog.brandName,
            isExpanded: false,
            loadError: false,
            errorMessage: '',
            source: packlog.source || 'normal'
          }
        };
      } else if (codeType === 'product') {
        const codeInfo = await service.itemcode.code.getInfoByCode({ code, source });
        if (!codeInfo) return { valid: false, error: '未找到该码信息' };
        if (codeInfo.isSold) return { valid: false, error: '该产品码已售出，无法添加' };
        if (codeInfo.transferStatus === 1) return { valid: false, error: '该产品码在流转中，无法添加' };
        if (codeInfo.currentDealerId !== fromDealerId.value) return { valid: false, error: '该产品码不属于源经销商，无法添加' };

        if (isHeadDealer.value && selectedBrandId.value && codeInfo.brandId && codeInfo.brandId !== selectedBrandId.value) {
          return { valid: false, error: '商品品牌与所选品牌不一致' };
        }
        if (codeInfo.brandId && !checkBrandMatch(codeInfo.brandId)) {
          return { valid: false, error: '出货品牌不符合代理商代理品牌' };
        }
        if (codeInfo.brandId && !checkUserBrandMatch(codeInfo.brandId)) {
          return { valid: false, error: '商品品牌超出用户可出货品牌范围' };
        }

        return {
          valid: true,
          itemData: {
            code,
            type: 'product',
            productName: codeInfo.productName,
            productId: codeInfo.productId,
            catNumber: codeInfo.catNumber,
            brandId: codeInfo.brandId,
            brandName: codeInfo.brandName,
            loadError: false,
            errorMessage: '',
            source: codeInfo.source || 'normal'
          }
        };
      }
      return { valid: false, error: '未知的码类型' };
    } catch (error: any) {
      if (isNetworkError(error)) {
        return { valid: false, error: `网络错误：${error.message || '请稍后重试'}` };
      }
      return { valid: false, error: error.message || '未知错误' };
    }
  }

  // ============ 导出校验结果到 CSV 文件 ============

  function downloadImportErrors(errors: { code: string; reason: string }[]) {
    const BOM = '﻿';
    const header = '问题码\t失败原因\n';
    const rows = errors.map(e => `${e.code}\t${e.reason}`).join('\n');
    const content = BOM + header + rows;
    const blob = new Blob([content], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = '导入问题码报告.csv';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  // ============ 检查 ============

  function hasIncompleteItems(): boolean {
    return scannedItems.value.some(item => {
      if (item.status === 'loading' || item.status === 'binding') {
        return true;
      }
      if (item.loadError) {
        return true;
      }
      return false;
    });
  }

  // ============ 重试 ============

  async function retryFetchCodeInfo(itemIndex: number) {
    const item = scannedItems.value[itemIndex];
    if (!item || !item.loadError) {
      return;
    }

    scannedItems.value[itemIndex] = {
      ...item,
      productName: '加载中...',
      status: 'loading',
      loadError: false,
      errorMessage: ''
    };

    await fetchCodeDetails(item.code, item.type, item.source, itemIndex);
  }

  // ============ 撤销扫码 ============

  function handleUndoScan(code: string) {
    if (scannedItems.value.length === 0) {
      ElMessage.warning('没有可撤销的扫码记录');
      scanInput.value = '';
      return;
    }

    let foundIndex = -1;
    let foundType = '';
    let foundInBox = false;
    let boxIndex = -1;
    let productIndex = -1;

    foundIndex = scannedItems.value.findIndex(item => item.code === code);

    if (foundIndex !== -1) {
      foundType = scannedItems.value[foundIndex].type;
    } else {
      for (let i = 0; i < scannedItems.value.length; i++) {
        const item = scannedItems.value[i];
        if (item.type === 'box' && item.productCodes) {
          const pIndex = item.productCodes.findIndex((pCode: string) => pCode === code);
          if (pIndex !== -1) {
            foundInBox = true;
            boxIndex = i;
            productIndex = pIndex;
            foundType = 'product-in-box';
            break;
          }
        }
      }
    }

    if (foundIndex === -1 && !foundInBox) {
      ElMessage.warning(`未找到码 ${code}，无法撤销`);
      playErrorSound();
      scanInput.value = '';
      return;
    }

    try {
      if (foundInBox) {
        const boxItem = scannedItems.value[boxIndex];
        boxItem.productCodes.splice(productIndex, 1);

        lastScannedItem.value = {
          code: code,
          type: 'product',
          productName: boxItem.productName,
          productId: boxItem.productId,
          action: 'undo'
        };

        if (boxItem.productCodes.length === 0) {
          scannedItems.value.splice(boxIndex, 1);
          ElMessage.success(`箱码 ${boxItem.code} 已完全撤销（箱内产品码已全部移除）`);
        } else {
          boxItem.status = 2;
          ElMessage.success(
            `产品码 ${code} 已从箱码 ${boxItem.code} 中撤销，箱码已变为拆包状态`
          );
        }
      } else {
        const removedItem = scannedItems.value[foundIndex];
        scannedItems.value.splice(foundIndex, 1);

        lastScannedItem.value = {
          ...removedItem,
          action: 'undo'
        };

        if (foundType === 'box') {
          ElMessage.success(
            `箱码 ${code} 已撤销（包含 ${removedItem.productCodes?.length || 0} 个产品码）`
          );
        } else {
          ElMessage.success(`产品码 ${code} 已撤销`);
        }
      }

      if (scannedItems.value.length === 0) {
        lastScannedItem.value = null;
      }

      playSuccessSound();
    } catch (error: any) {
      console.error('撤销扫码失败:', error);
      ElMessage.error(`撤销码 ${code} 失败: ${error.message || '请稍后重试'}`);
      playErrorSound();
    } finally {
      scanInput.value = '';
    }
  }

  // ============ 单项移除 ============

  function removeItem(index: number) {
    scannedItems.value.splice(index, 1);
    if (scannedItems.value.length === 0) {
      lastScannedItem.value = null;
    }
    ElMessage.success('项目已移除');
  }

  // ============ 清空全部 ============

  function clearAllScanned() {
    ElMessageBox.confirm('确定要清空所有已扫描的商品吗？', '确认清空', {
      confirmButtonText: '确定',
      cancelButtonText: '取消',
      type: 'warning'
    })
      .then(() => {
        scannedItems.value = [];
        lastScannedItem.value = null;
        activeCollapseItems.value = [];
        ElMessage.success('已清空所有扫码项');
      })
      .catch(() => {
        // 用户取消
      });
  }

  // ============ 箱码展开/折叠 ============

  function toggleBoxExpansion(index: number) {
    const item = scannedItems.value[index];
    if (item && item.type === 'box') {
      item.isExpanded = !item.isExpanded;
    }
  }

  // ============ 从箱内移除产品码 ============

  function removeProductFromBox(boxIndex: number, productIndex: number) {
    const box = scannedItems.value[boxIndex];
    if (box && box.type === 'box' && box.productCodes) {
      box.productCodes.splice(productIndex, 1);
      box.status = 2; // 拆包
    }
  }

  // ============ 暴露 ============

  return {
    handleScan,
    fetchCodeDetails,
    validateCodeForImport,
    downloadImportErrors,
    hasIncompleteItems,
    retryFetchCodeInfo,
    handleUndoScan,
    removeItem,
    clearAllScanned,
    toggleBoxExpansion,
    removeProductFromBox,
  };
}
