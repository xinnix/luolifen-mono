<template>
    <view class="outbound-page">
        <!-- 顶部导航区域 -->
        <!-- <view class="top-nav">
            <uni-icons type="back" @click="goBack" size="20" color="#333" />
            <text class="nav-title">出库发货</text>
            <view style="width: 20px;"></view>
        </view> -->

        <!-- 基本信息卡片 -->
        <view class="info-card">
            <view class="card-header" :class="selectedType === 1 ? 'return-mode' : 'normal-mode'">
                <text class="card-title">基本信息</text>
                <view v-if="selectedType === 1" class="mode-tag return-tag">
                    退货模式
                </view>
                <view v-else class="mode-tag normal-tag">
                    正常出库
                </view>
            </view>


            <view class="info-row">
                <text class="label">转运单号：</text>
                <text class="value" @click="copyTransferNo">{{ outboundOrderNumber }}</text>
                <uni-icons type="copy" size="16" color="#3b82f6" @click="copyTransferNo" />
            </view>

            <view class="info-row">
                <text class="label">出库类型：</text>
                <picker @change="handleTypeChange" :value="typeOptions.findIndex(t => t.id === selectedType)"
                    :range="typeOptions" range-key="name">
                    <view class="picker-value">
                        {{typeOptions.find(t => t.id === selectedType)?.name || '请选择出库类型'}}
                        <uni-icons type="arrowdown" size="14" color="#666" />
                    </view>
                </picker>
            </view>

            <view class="info-row">
                <text class="label">目标经销商：</text>
                <picker @change="handleDealerChange" :value="selectedDealerIndex" :range="dealerOptions"
                    range-key="name" :disabled="dealerSearchLoading || dealerOptions.length === 0">
                    <view class="picker-value" :class="{ disabled: dealerSearchLoading || dealerOptions.length === 0 }">
                        <text v-if="dealerSearchLoading">加载中...</text>
                        <text v-else>{{ selectedDealerName || ((dealerOptions && dealerOptions.length === 0) ? '暂无可选经销商'
                            : '请选择经销商') }}</text>
                        <uni-icons v-if="!dealerSearchLoading" type="arrowdown" size="14" color="#666" />
                        <uni-icons v-else type="spinner-cycle" size="14" color="#666" />
                    </view>
                </picker>
            </view>
        </view>

        <!-- 商品明细区域 -->
        <view class="goods-section">
            <view class="section-header">
                <view class="header-left">
                    <uni-icons type="list" size="16" color="#2563EB"></uni-icons>
                    <text class="section-title">产品明细</text>
                </view>
                <view class="scan-btn" @click="goToScanPage" v-if="selectedDealerId">
                    <uni-icons type="scan" size="16" color="#fff" />
                    <text style="margin-left: 4px;">扫码出库</text>
                </view>
            </view>

            <!-- 统计信息卡片 -->
            <!-- <view class="stats-card">
                <view class="stats-header">
                    <text class="stats-title">总数统计</text>
                    <text class="stats-count">{{ stats.totalQuantity }} 件</text>
                </view>
                <view class="stats-grid">
                    <view class="stat-item">
                        <view class="stat-icon box-icon">
                            <uni-icons type="wallet" size="20" color="#10B981"></uni-icons>
                        </view>
                        <view class="stat-info">
                            <text class="stat-value">{{ stats.totalBoxes }}</text>
                            <text class="stat-label">整箱</text>
                        </view>
                    </view>
                    <view class="stat-item">
                        <view class="stat-icon loose-icon">
                            <uni-icons type="gear" size="20" color="#F59E0B"></uni-icons>
                        </view>
                        <view class="stat-info">
                            <text class="stat-value">{{ stats.totalLoose }}</text>
                            <text class="stat-label">散件</text>
                        </view>
                    </view>
                    <view class="stat-item">
                        <view class="stat-icon product-icon">
                            <uni-icons type="shop" size="20" color="#3B82F6"></uni-icons>
                        </view>
                        <view class="stat-info">
                            <text class="stat-value">{{ stats.totalProducts }}</text>
                            <text class="stat-label">品种</text>
                        </view>
                    </view>
                    <view class="stat-item">
                        <view class="stat-icon total-icon">
                            <uni-icons type="star" size="20" color="#8B5CF6"></uni-icons>
                        </view>
                        <view class="stat-info">
                            <text class="stat-value">{{ stats.totalQuantity }}</text>
                            <text class="stat-label">总计</text>
                        </view>
                    </view>
                </view>
            </view> -->

            <!-- 商品明细表格 -->
            <view class="goods-table-container" v-if="scannedGoods.length > 0">
                <view class="table-card">
                    <view class="table-header">
                        <text class="col col-code">货号</text>
                        <text class="col col-name">名称</text>
                        <text class="col col-box">整箱</text>
                        <text class="col col-loose">散件</text>
                        <text class="col col-total">总计</text>
                    </view>
                    <view class="table-body">
                        <view v-for="(item, index) in groupedGoods" :key="index" class="table-row"
                            :class="{ 'even': index % 2 === 1 }">
                            <text class="col col-code">{{ item.productCode || '-' }}</text>
                            <text class="col col-name" :title="item.name">{{ item.name || '未知商品' }}</text>
                            <text class="col col-box box-count">{{ item.boxCount || 0 }}</text>
                            <text class="col col-loose loose-count">{{ item.looseCount || 0 }}</text>
                            <text class="col col-total total-count">{{ item.totalCount || 0 }}</text>
                        </view>
                    </view>
                    <view class="table-footer">
                        <view class="footer-left">
                            <text class="footer-text">总计：{{ stats.totalQuantity }} 件</text>
                        </view>
                        <view class="footer-right">
                            <view class="clear-btn" @click="clearAllGoods">
                                <uni-icons type="trash" size="14" color="#fff" />
                                <text style="margin-left: 4px;">清空</text>
                            </view>
                            <view class="view-detail-btn" @click="showDetailModal">
                                <uni-icons type="eye" size="14" color="#fff" />
                                <text style="margin-left: 4px;">查看明细</text>
                            </view>
                        </view>
                    </view>
                </view>
            </view>

            <!-- 空状态 -->
            <view v-else class="empty-state">
                <view class="empty-icon">
                    <uni-icons type="scan" size="48" color="#d1d5db" />
                </view>
                <text class="empty-text">暂无扫码商品</text>
                <text class="empty-tip">点击上方"扫码出库"开始扫码添加商品</text>
            </view>
        </view>

        <!-- 商品详情弹窗 -->
        <view v-if="showDetail" class="detail-modal" @click="closeDetailModal">
            <view class="modal-content" @click.stop>
                <view class="modal-header">
                    <text class="modal-title">商品详情</text>
                    <uni-icons type="close" size="20" color="#666" @click="closeDetailModal" />
                </view>
                <view class="modal-body">
                    <view v-for="(item, index) in scannedGoods" :key="index" class="detail-item">
                        <view class="item-header" @click="item.expanded = !item.expanded">
                            <view class="item-info">
                                <text class="item-name">{{ item.productName || '未知商品' }}</text>
                                <text class="item-type">{{ item.type === 'box' ? '整箱' : '散件' }}</text>
                            </view>
                            <view class="item-actions">
                                <text class="item-count">{{ item.type === 'box' ? (item.productCodes?.length || 0) : 1
                                    }}件</text>
                                <uni-icons v-if="item.type === 'box' && item.productCodes?.length > 0"
                                    :type="item.expanded ? 'arrowup' : 'arrowdown'" size="16" color="#666" />
                            </view>
                        </view>
                        <!-- 箱码内部产品展开 -->
                        <view v-if="item.expanded && item.productCodes?.length > 0" class="inner-codes">
                            <view v-for="(code, codeIndex) in item.productCodes" :key="codeIndex"
                                class="inner-code-item">
                                <text class="code-text">{{ code }}</text>
                            </view>
                        </view>
                    </view>
                </view>
            </view>
        </view>

        <!-- 底部确认按钮 -->
        <view class="bottom-actions">
            <view class="confirm-btn" :class="{ 'disabled': !canConfirm }" @click="confirmOutbound">
                <uni-icons type="checkmarkempty" size="20" color="#fff" />
                <text style="margin-left: 8px;">确认发货 ({{ stats.totalQuantity }}件)</text>
            </view>
        </view>

        <!-- 扫码结果提示 -->
        <view v-if="scanResult.show" class="scan-result" :class="scanResult.type">
            <uni-icons :type="scanResult.type === 'success' ? 'checkmarkempty' : 'closempty'" size="16" color="#fff" />
            <text style="margin-left: 8px;">{{ scanResult.message }}</text>
        </view>
    </view>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onActivated } from 'vue'
import { useUserStore } from '/@/cool/store/user';
import { service } from '/@/cool/service';
import { onShow } from '@dcloudio/uni-app';
const user = useUserStore()

// 页面状态
const showDetail = ref(false)

// 扫码结果提示
const scanResult = ref({
    show: false,
    type: 'success' as 'success' | 'error',
    message: ''
})

// 出库单号
const outboundOrderNumber = ref('')

// 扫码数据缓存key
const getCacheKey = () => `outbound_scan_data_${outboundOrderNumber.value}`

// 保存扫码数据到缓存
function saveScanDataToCache() {
    if (scannedGoods.value.length > 0 && outboundOrderNumber.value) {
        const cacheData = {
            scannedGoods: scannedGoods.value,
            timestamp: Date.now(),
            orderNumber: outboundOrderNumber.value
        }

        try {
            uni.setStorageSync(getCacheKey(), JSON.stringify(cacheData))
            console.log('扫码数据已保存到缓存:', cacheData)
        } catch (error) {
            console.error('保存扫码数据到缓存失败:', error)
        }
    }
}

// 从缓存恢复扫码数据
function restoreScanDataFromCache() {
    if (!outboundOrderNumber.value) return

    try {
        const cacheDataStr = uni.getStorageSync(getCacheKey())
        if (cacheDataStr) {
            const cacheData = JSON.parse(cacheDataStr)

            // 检查数据是否过期（24小时）
            const isExpired = Date.now() - cacheData.timestamp > 24 * 60 * 60 * 1000

            if (!isExpired && cacheData.scannedGoods && cacheData.scannedGoods.length > 0) {
                scannedGoods.value = cacheData.scannedGoods
                console.log('从缓存恢复扫码数据:', cacheData)

                showScanResult('success', `恢复了 ${cacheData.scannedGoods.length} 件商品数据`)
            } else if (isExpired) {
                // 数据过期，清除缓存
                clearScanDataCache()
            }
        }
    } catch (error) {
        console.error('从缓存恢复扫码数据失败:', error)
    }
}

// 清除扫码数据缓存
function clearScanDataCache() {
    if (!outboundOrderNumber.value) return

    try {
        uni.removeStorageSync(getCacheKey())
        console.log('扫码数据缓存已清除')
    } catch (error) {
        console.error('清除扫码数据缓存失败:', error)
    }
}

// 出库类型选择
const selectedType = ref(0) // 0: 正常出库, 1: 退货，默认为正常出库
const typeOptions = [
    { id: 0, name: '正常出库' },
    { id: 1, name: '退货' }
]

// 目标经销商选择
const selectedDealerId = ref<number>()
const selectedDealerIndex = ref(-1)
const selectedDealerName = ref('')
const dealerOptions = ref<any[]>([])
const dealerSearchLoading = ref(false)

// 当前用户经销商信息
const currentDealer = ref<any>(null)

// 初始化用户经销商信息
function initCurrentDealer() {
    if (user.info) {
        currentDealer.value = {
            id: user.info.dealerId,
            name: user.info.dealerName,
            parentId: user.info.dealerParentId
        }
    }
}

// 扫码商品列表
const scannedGoods = ref<any[]>([])

// 统计信息 - 按照新格式计算
const stats = computed(() => {
    if (!scannedGoods.value || scannedGoods.value.length === 0) {
        return {
            totalBoxes: 0,
            totalLoose: 0,
            totalProducts: 0,
            totalQuantity: 0
        }
    }

    let totalBoxes = 0
    let totalLoose = 0
    let totalQuantity = 0
    const productIds = new Set()

    scannedGoods.value.forEach(item => {
        if (!item) return

        if (item.type === 'box') {
            totalBoxes++
            // 箱码的商品数量 = 箱内产品码数量
            const boxQuantity = item.productCodes?.length || 0
            totalQuantity += boxQuantity

            // 收集产品ID
            if (item.productId) {
                productIds.add(item.productId)
            }
        } else if (item.type === 'product') {
            totalLoose++
            totalQuantity += 1 // 单个产品码数量为1

            // 收集产品ID
            if (item.productId) {
                productIds.add(item.productId)
            }
        }
    })

    return {
        totalBoxes,
        totalLoose,
        totalProducts: productIds.size,
        totalQuantity
    }
})

// 分组商品数据（用于表格展示）- 按照新格式计算
const groupedGoods = computed(() => {
    if (!scannedGoods.value || scannedGoods.value.length === 0) {
        return []
    }

    const groups: Record<string, any> = {}

    scannedGoods.value.forEach((item: any) => {
        if (!item || !item.productId) return

        const key = item.productId
        if (!groups[key]) {
            groups[key] = {
                productCode: item.productId,
                name: item.productName || '未知商品',
                boxCount: 0,
                looseCount: 0,
                totalCount: 0
            }
        }

        if (item.type === 'box') {
            groups[key].boxCount += 1
            // 箱码的总数量 = 箱内产品码数量
            groups[key].totalCount += (item.productCodes?.length || 0)
        } else if (item.type === 'product') {
            groups[key].looseCount += 1
            // 单个产品码数量为1
            groups[key].totalCount += 1
        }
    })

    return Object.values(groups)
})

// 是否可以确认发货
const canConfirm = computed(() => {
    return selectedDealerId.value && scannedGoods.value.length > 0
})

// 跳转到扫码页面
function goToScanPage() {
    if (!selectedDealerId.value) {
        showScanResult('error', '请先选择目标经销商')
        return
    }

    // 保存当前扫码数据到缓存
    saveScanDataToCache()

    // 将当前已扫描的商品数据转换为扫码页面需要的格式
    // 由于现在使用统一格式，直接传递原始数据，只需要确保必要字段存在
    const existingScannedItems = scannedGoods.value.map(item => ({
        ...item,
        isExpanded: false // 确保扫码页面中箱码默认不展开
    }))

    // 构建基础URL参数
    const baseParams = [
        `orderNumber=${encodeURIComponent(outboundOrderNumber.value)}`,
        `dealerName=${encodeURIComponent(selectedDealerName.value)}`,
        `dealerId=${selectedDealerId.value}`,
        `outboundType=${selectedType.value}`
    ]

    let url = `/pages/transfer/scan?${baseParams.join('&')}`

    // 如果有已扫描的数据，尝试添加到URL中
    if (existingScannedItems.length > 0) {
        const existingDataParam = `existingData=${encodeURIComponent(JSON.stringify(existingScannedItems))}`
        const fullUrl = `${url}&${existingDataParam}`

        // 检查URL长度，微信小程序URL限制约为2048字符
        if (fullUrl.length < 2000) {
            url = fullUrl
            console.log('通过URL传递已有数据')
        } else {
            console.log('URL过长，已有数据将通过缓存机制传递')
            // URL过长时，依赖扫码页面从缓存恢复数据
        }
    }

    console.log('跳转到扫码页面，URL长度:', url.length)
    console.log('传递的已有数据数量:', existingScannedItems.length)

    uni.navigateTo({
        url: url
    })
}

// 显示详情弹窗
function showDetailModal() {
    showDetail.value = true
}

// 关闭详情弹窗
function closeDetailModal() {
    showDetail.value = false
}

// 处理出库类型选择变化
async function handleTypeChange(e: any) {
    const index = e.detail.value
    selectedType.value = typeOptions[index]?.id || 0

    // 根据类型加载对应的经销商列表
    await loadDealerOptions()
}

// 处理目标经销商选择变化
function handleDealerChange(e: any) {
    const index = e.detail.value
    selectedDealerIndex.value = index
    selectedDealerId.value = dealerOptions.value[index]?.id
    selectedDealerName.value = dealerOptions.value[index]?.name || ''

    console.log('经销商选择变化:', {
        index,
        dealerId: selectedDealerId.value,
        dealerName: selectedDealerName.value
    })
}

// 加载经销商选项
async function loadDealerOptions() {
    if (!currentDealer.value) return

    dealerSearchLoading.value = true
    dealerOptions.value = []
    selectedDealerId.value = undefined
    selectedDealerIndex.value = -1
    selectedDealerName.value = ''

    try {
        let res: any[] = []

        if (selectedType.value === 0) {
            // 正常出库：获取下级经销商
            res = await service.dealer.dealer.list({
                parentId: currentDealer.value?.id
            })
        } else if (selectedType.value === 1) {
            // 退货：获取上级经销商
            if (currentDealer.value?.parentId) {
                // 退货时获取上级经销商，需要查询上级的信息
                const parentInfo = await service.dealer.dealer.info({
                    id: currentDealer.value.parentId
                })
                // 将单个经销商信息转换为数组格式
                res = parentInfo ? [parentInfo] : []
            }
        }

        dealerOptions.value = res.map((d: any) => ({ id: d.id, name: d.name }))

        // 自动选择第一个经销商
        if (dealerOptions.value.length > 0) {
            selectedDealerId.value = dealerOptions.value[0].id
            selectedDealerIndex.value = 0
            selectedDealerName.value = dealerOptions.value[0].name
        }

    } catch (error) {
        console.error('获取经销商列表失败:', error)
        uni.showToast({
            title: '获取经销商列表失败',
            icon: 'error'
        })
    } finally {
        dealerSearchLoading.value = false
    }
}

// 生成出库单号
function generateOutboundOrderNumber(): string {
    const timestamp = Date.now();
    const random = Math.floor(Math.random() * 1000);

    return `TR${timestamp}${random}`;
}

// 处理从扫码页面返回的数据
function handleScanResult(scanData: any[]) {
    if (scanData && scanData.length > 0) {
        // 将扫码数据转换为商品数据格式
        const processedData = scanData.map(item => ({
            ...getGoodsInfo(item.code),
            code: item.code,
            isNewScanned: false,
            expanded: false
        })).filter(item => item.name) // 过滤无效数据

        scannedGoods.value = processedData

        if (processedData.length > 0) {
            showScanResult('success', `成功导入 ${processedData.length} 件商品`)
        }
    }
}

// 接收扫码页面返回的数据
function onScanReturn(scannedItems: any[], statistics: any) {
    console.log('接收到扫码数据:', scannedItems, statistics)

    if (scannedItems && scannedItems.length > 0) {
        // 按照新格式直接保存扫码原始数据，不进行格式转换
        // 保持扫码页面的原始数据格式，便于数据的完整性和一致性
        scannedGoods.value = scannedItems.map(item => ({
            ...item,
            expanded: false,
            isNewScanned: false
        }))

        // 保存到缓存
        saveScanDataToCache()

        if (scannedItems.length > 0) {
            showScanResult('success', `成功导入 ${statistics.totalCount} 件商品`)
        }
    }
}

// 模拟获取商品信息
function getGoodsInfo(code: string) {
    // 这里应该调用实际的API获取商品信息
    const isBox = code.startsWith('X')
    const mockProducts = [
        '高端护肤品A', '奢华护肤品B', '专业护肤品C',
        '经典护肤品D', '限量护肤品E'
    ]

    const product = mockProducts[Math.floor(Math.random() * mockProducts.length)]

    if (isBox) {
        return {
            name: product,
            type: 'box',
            quantity: 20,
            productId: code.substring(1, 8),
            innerCodes: Array.from({ length: 20 }, (_, i) => `${code}_${i + 1}`)
        }
    } else {
        return {
            name: product,
            type: 'loose',
            quantity: 1,
            productId: code.substring(0, 5)
        }
    }
}

// 显示扫码结果
function showScanResult(type: 'success' | 'error', message: string) {
    scanResult.value = { show: true, type, message }
    setTimeout(() => {
        scanResult.value.show = false
    }, 2000)
}

// 复制出库单号
function copyTransferNo() {
    uni.setClipboardData({
        data: outboundOrderNumber.value,
        success() {
            showScanResult('success', '出库单号已复制')
        }
    })
}

// 拨打电话
function makeCall(phone: string) {
    uni.makePhoneCall({
        phoneNumber: phone
    })
}

// 确认出库
function confirmOutbound() {
    if (!canConfirm.value) {
        showScanResult('error', '无法执行出库操作')
        return
    }

    console.log('确认发货时的经销商信息:', {
        selectedDealerId: selectedDealerId.value,
        selectedDealerName: selectedDealerName.value,
        selectedDealerIndex: selectedDealerIndex.value
    })

    uni.showModal({
        title: '确认发货',
        content: `确认发货 ${stats.value.totalQuantity} 件商品到 ${selectedDealerName.value}？`,
        success: (res) => {
            if (res.confirm) {
                executeOutbound()
            }
        }
    })
}

// 执行出库
async function executeOutbound() {
    try {
        uni.showLoading({ title: '发货中...' })

        // 准备出库数据，使用统一的扫码数据格式
        const outboundData = {
            transferOrderNumber: outboundOrderNumber.value,  // 转运单号
            toDealerId: selectedDealerId.value,             // 目标经销商ID
            toDealerName: selectedDealerName.value,         // 目标经销商名称
            scannedItems: scannedGoods.value,               // 扫码原始数据，保持格式统一
            // 扫码数据格式说明：
            // 产品码格式：{ code, type: 'product', productId, productName }
            // 箱码格式：{ code, type: 'box', status, packlogId, productId, productName, productCodes: [] }
        };

        console.log('发送出库数据:', outboundData)

        await service.inventory.transfer.outBound(outboundData);

        // 发货成功后立即清空扫码数据和缓存
        scannedGoods.value = []
        clearScanDataCache()

        uni.hideLoading()

        // 显示发货成功提示
        uni.showModal({
            title: '发货成功',
            content: `已成功发货 ${stats.value.totalQuantity} 件商品到 ${selectedDealerName.value}`,
            showCancel: false,
            confirmText: '确定',
            success: () => {
                // 用户确认后返回上一页
                uni.navigateBack()
            }
        })

    } catch (error) {
        uni.hideLoading()
        showScanResult('error', '发货失败，请重试')
    }
}

// 返回
function goBack(force = false) {
    // 如果强制返回或没有扫码数据，直接返回
    if (force || scannedGoods.value.length === 0) {
        uni.navigateBack()
        return
    }

    // 如果有扫码数据，询问是否保存
    uni.showModal({
        title: '提示',
        content: '当前有未发货的商品，确定要返回吗？返回后数据将被保存。',
        success: (res) => {
            if (res.confirm) {
                // 用户确认返回，保存数据到缓存
                saveScanDataToCache()
                uni.navigateBack()
            }
        }
    })
}

// 初始化数据
async function initData() {
    try {
        // 生成出库单号
        outboundOrderNumber.value = generateOutboundOrderNumber()

        // 默认设置为正常出库模式
        selectedType.value = 0

        // 初始化经销商相关数据
        selectedDealerId.value = undefined
        selectedDealerIndex.value = -1
        selectedDealerName.value = ''
        dealerOptions.value = []
        dealerSearchLoading.value = false

        // 初始化用户经销商信息
        initCurrentDealer()

        // 如果获取到用户信息，则加载经销商选项
        if (currentDealer.value) {
            await loadDealerOptions()
        }

        // 恢复缓存的扫码数据
        restoreScanDataFromCache()
    } catch (error) {
        console.error('初始化数据失败:', error)
        throw error
    }
}

// 页面显示时处理扫码返回的数据
onMounted(async () => {
    try {
        await initData()
    } catch (error) {
        console.error('初始化失败:', error)
        uni.showToast({
            title: '初始化失败',
            icon: 'error'
        })
    }
})

// 监听页面显示（用于处理从扫码页面返回的数据）
onShow(() => {
    console.log('页面激活，检查扫码数据...')

    // 获取从扫码页面返回的数据
    const pages = getCurrentPages()
    const currentPage = pages[pages.length - 1] as any

    console.log('当前页面数据:', currentPage)

    if (currentPage.data && currentPage.data.scanResult) {
        console.log('发现页面数据中的扫码结果:', currentPage.data.scanResult)
        handleScanResult(currentPage.data.scanResult)
        // 清除数据避免重复处理
        currentPage.data.scanResult = null
    }

    // 检查是否有直接设置的数据
    const currentVm = currentPage.$vm || currentPage
    if (currentVm && currentVm.scannedItems && currentVm.scannedItems.length > 0) {
        console.log('发现直接设置的扫码数据:', currentVm.scannedItems)
        // 如果有直接设置的扫码数据，处理它
        onScanReturn(currentVm.scannedItems, currentVm.statistics)
        // 清除数据避免重复处理
        currentVm.scannedItems = []
        currentVm.statistics = null
    }
})

// 清空所有商品
function clearAllGoods() {
    if (scannedGoods.value.length === 0) {
        uni.showToast({
            title: '没有可清空的商品',
            icon: 'none'
        })
        return
    }

    uni.showModal({
        title: '确认清空',
        content: `确定要清空所有 ${scannedGoods.value.length} 件商品吗？此操作不可恢复。`,
        success: (res) => {
            if (res.confirm) {
                scannedGoods.value = []
                // 清除缓存
                clearScanDataCache()
                showScanResult('success', '已清空所有商品')
            }
        }
    })
}
</script>

<style lang="scss" scoped>
.outbound-page {
    min-height: 100vh;
    background: #F8FAFC;
    padding-bottom: 140rpx;
    padding-top: 24rpx;
}

.top-nav {
    position: sticky;
    top: 0;
    z-index: 100;
    background: #fff;
    padding: 20px;
    display: flex;
    justify-content: space-between;
    align-items: center;
    border-bottom: 1px solid #e5e7eb;

    .nav-title {
        font-size: 18px;
        font-weight: 600;
        color: #333;
    }
}

.info-card {
    margin: 24rpx;
    background: #FFFFFF;
    border-radius: 16rpx;
    padding: 32rpx;
    box-shadow: 0 4rpx 16rpx rgba(0, 0, 0, 0.06);
    border: 1px solid #F1F5F9;

    .card-header {
        display: flex;
        justify-content: space-between;
        align-items: center;
        margin-bottom: 24rpx;
        padding-bottom: 20rpx;
        border-bottom: 1px solid #F1F5F9;
        position: relative;

        &.normal-mode {
            background: linear-gradient(135deg, #EFF6FF 0%, #DBEAFE 100%);
            margin: -32rpx -32rpx 24rpx -32rpx;
            padding: 32rpx 32rpx 20rpx 32rpx;
            border-radius: 16rpx 16rpx 0 0;
            border-bottom: 2rpx solid #3B82F6;
        }

        &.return-mode {
            background: linear-gradient(135deg, #FEF3C7 0%, #FDE68A 100%);
            margin: -32rpx -32rpx 24rpx -32rpx;
            padding: 32rpx 32rpx 20rpx 32rpx;
            border-radius: 16rpx 16rpx 0 0;
            border-bottom: 2rpx solid #F59E0B;
        }

        .card-title {
            font-size: 32rpx;
            font-weight: 600;
            color: #1F2937;
        }

        .mode-tag {
            padding: 8rpx 16rpx;
            border-radius: 24rpx;
            font-size: 22rpx;
            font-weight: 500;

            &.normal-tag {
                background: #3B82F6;
                color: #FFFFFF;
            }

            &.return-tag {
                background: #F59E0B;
                color: #FFFFFF;
            }
        }
    }

    .info-row {
        display: flex;
        align-items: center;
        margin-bottom: 20rpx;
        font-size: 28rpx;

        .label {
            color: #6B7280;
            width: 200rpx;
            flex-shrink: 0;
            font-weight: 500;
        }

        .value {
            color: #1F2937;
            flex: 1;
            cursor: pointer;
            font-weight: 500;
        }

        .picker-value {
            flex: 1;
            color: #1F2937;
            font-weight: 500;
            display: flex;
            align-items: center;
            justify-content: space-between;
            padding: 16rpx 20rpx;
            border: 1px solid #E5E7EB;
            border-radius: 12rpx;
            background: #FFFFFF;
            cursor: pointer;
            transition: all 0.2s ease;
            min-height: 80rpx;

            &:hover {
                border-color: #3B82F6;
            }

            &.disabled {
                color: #9CA3AF;
                background: #F9FAFB;
                border-color: #E5E7EB;
                cursor: not-allowed;
            }
        }
    }
}

.goods-section {
    margin: 24rpx;
    background: #FFFFFF;
    border-radius: 16rpx;
    padding: 32rpx;
    box-shadow: 0 4rpx 16rpx rgba(0, 0, 0, 0.06);
    border: 1px solid #F1F5F9;

    .section-header {
        display: flex;
        justify-content: space-between;
        align-items: center;
        margin-bottom: 24rpx;

        .header-left {
            display: flex;
            align-items: center;
            gap: 12rpx;

            .section-title {
                font-size: 32rpx;
                font-weight: 600;
                color: #1F2937;
            }
        }

        .scan-btn {
            background: linear-gradient(135deg, #3B82F6 0%, #1D4ED8 100%);
            color: #FFFFFF;
            padding: 16rpx 24rpx;
            border-radius: 24rpx;
            font-size: 28rpx;
            font-weight: 500;
            display: flex;
            align-items: center;
            cursor: pointer;
            transition: all 0.2s ease;
            box-shadow: 0 4rpx 12rpx rgba(59, 130, 246, 0.3);

            &:active {
                transform: scale(0.95);
                box-shadow: 0 2rpx 8rpx rgba(59, 130, 246, 0.4);
            }
        }
    }

    .stats-card {
        margin-bottom: 32rpx;
        padding: 32rpx;
        background: #FAFBFC;
        border-radius: 16rpx;
        border: 1px solid #E5E7EB;
        box-shadow: 0 4rpx 16rpx rgba(0, 0, 0, 0.06);

        .stats-header {
            display: flex;
            justify-content: space-between;
            align-items: center;
            margin-bottom: 32rpx;
            padding-bottom: 24rpx;
            border-bottom: 2rpx solid #E5E7EB;

            .stats-title {
                font-size: 36rpx;
                font-weight: 600;
                color: #1F2937;
            }

            .stats-count {
                font-size: 32rpx;
                font-weight: 600;
                color: #3B82F6;
                background: #EFF6FF;
                padding: 12rpx 20rpx;
                border-radius: 16rpx;
            }
        }

        .stats-grid {
            display: grid;
            grid-template-columns: repeat(4, 1fr);
            gap: 20rpx;

            .stat-item {
                text-align: center;
                padding: 24rpx 16rpx;
                background: #FFFFFF;
                border-radius: 16rpx;
                border: 1px solid #E5E7EB;
                transition: all 0.2s ease;
                box-shadow: 0 2rpx 8rpx rgba(0, 0, 0, 0.04);

                &:hover {
                    transform: translateY(-4rpx);
                    box-shadow: 0 8rpx 24rpx rgba(0, 0, 0, 0.1);
                }

                .stat-icon {
                    margin-bottom: 12rpx;

                    &.box-icon {
                        color: #10B981;
                    }

                    &.loose-icon {
                        color: #F59E0B;
                    }

                    &.product-icon {
                        color: #3B82F6;
                    }

                    &.total-icon {
                        color: #8B5CF6;
                    }
                }

                .stat-info {
                    .stat-value {
                        display: block;
                        font-size: 48rpx;
                        font-weight: 700;
                        color: #1F2937;
                        margin-bottom: 8rpx;
                    }

                    .stat-label {
                        display: block;
                        font-size: 24rpx;
                        color: #6B7280;
                        font-weight: 500;
                    }
                }
            }
        }
    }

    .goods-table-container {
        .table-card {
            border: 1px solid #E5E7EB;
            border-radius: 16rpx;
            overflow: hidden;
            background: #FFFFFF;
            box-shadow: 0 4rpx 16rpx rgba(0, 0, 0, 0.06);
            margin-bottom: 32rpx;

            .table-header {
                display: flex;
                background: #F8FAFC;
                padding: 24rpx 0;
                border-bottom: 2rpx solid #E5E7EB;
                font-weight: 600;
                color: #1F2937;

                .col {
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    font-size: 28rpx;
                    padding: 0 20rpx;
                    text-align: center;
                }
            }

            .table-body {
                .table-row {
                    display: flex;
                    padding: 24rpx 0;
                    border-bottom: 1px solid #F3F4F6;
                    transition: background-color 0.2s ease;

                    &:hover {
                        background: #F9FAFB;
                    }

                    &.even {
                        background: #FAFBFC;

                        &:hover {
                            background: #F3F4F6;
                        }
                    }

                    &:last-child {
                        border-bottom: none;
                    }

                    .col {
                        display: flex;
                        align-items: center;
                        justify-content: center;
                        font-size: 28rpx;
                        color: #1F2937;
                        padding: 0 20rpx;
                        text-align: center;
                        overflow: hidden;
                        text-overflow: ellipsis;
                        white-space: nowrap;
                        font-weight: 500;

                        &.col-code {
                            font-family: 'Courier New', monospace;
                            font-weight: 600;
                            color: #1F2937;
                        }

                        &.col-name {
                            text-align: left;
                            justify-content: flex-start;
                            font-weight: 600;
                            color: #1F2937;
                        }

                        &.box-count {
                            color: #10B981;
                            font-weight: 700;
                            font-size: 32rpx;
                        }

                        &.loose-count {
                            color: #F59E0B;
                            font-weight: 700;
                            font-size: 32rpx;
                        }

                        &.total-count {
                            color: #3B82F6;
                            font-weight: 700;
                            font-size: 32rpx;
                        }
                    }
                }
            }

            .table-footer {
                display: flex;
                justify-content: space-between;
                align-items: center;
                padding: 32rpx;
                background: #F8FAFC;
                border-top: 2rpx solid #E5E7EB;

                .footer-left {
                    .footer-text {
                        font-size: 32rpx;
                        font-weight: 600;
                        color: #1F2937;
                    }
                }

                .footer-right {
                    display: flex;
                    gap: 20rpx;

                    .clear-btn {
                        background: #DC2626;
                        color: #FFFFFF;
                        border: none;
                        padding: 16rpx 32rpx;
                        border-radius: 12rpx;
                        font-size: 28rpx;
                        font-weight: 600;
                        display: flex;
                        align-items: center;
                        transition: all 0.2s ease;
                        box-shadow: 0 4rpx 8rpx rgba(220, 38, 38, 0.2);

                        &:active {
                            transform: translateY(2rpx);
                            background: #B91C1C;
                            box-shadow: 0 2rpx 4rpx rgba(220, 38, 38, 0.3);
                        }
                    }

                    .view-detail-btn {
                        background: #3B82F6;
                        color: #FFFFFF;
                        border: none;
                        padding: 16rpx 32rpx;
                        border-radius: 12rpx;
                        font-size: 28rpx;
                        font-weight: 600;
                        display: flex;
                        align-items: center;
                        transition: all 0.2s ease;
                        box-shadow: 0 4rpx 8rpx rgba(59, 130, 246, 0.2);

                        &:active {
                            transform: translateY(2rpx);
                            background: #1D4ED8;
                            box-shadow: 0 2rpx 4rpx rgba(59, 130, 246, 0.3);
                        }
                    }
                }
            }

            .col-code {
                width: 15%;
            }

            .col-name {
                width: 35%;
            }

            .col-box {
                width: 15%;
            }

            .col-loose {
                width: 15%;
            }

            .col-total {
                width: 20%;
            }
        }
    }

    .empty-state {
        text-align: center;
        padding: 120rpx 40rpx;
        color: #9CA3AF;
        background: #FAFBFC;
        border-radius: 16rpx;
        border: 1px solid #E5E7EB;
        box-shadow: 0 4rpx 16rpx rgba(0, 0, 0, 0.06);

        .empty-icon {
            margin-bottom: 32rpx;

            uni-icons {
                opacity: 0.6;
            }
        }

        .empty-text {
            display: block;
            font-size: 36rpx;
            font-weight: 600;
            color: #6B7280;
            margin-bottom: 16rpx;
        }

        .empty-tip {
            display: block;
            font-size: 28rpx;
            color: #9CA3AF;
            line-height: 1.5;
        }
    }
}

.bottom-actions {
    position: fixed;
    bottom: 0;
    left: 0;
    right: 0;
    background: #FFFFFF;
    padding: 24rpx 32rpx calc(24rpx + env(safe-area-inset-bottom));
    border-top: 1px solid #E5E7EB;
    z-index: 100;
    box-shadow: 0 -4rpx 16rpx rgba(0, 0, 0, 0.05);

    .confirm-btn {
        background: linear-gradient(135deg, #10B981 0%, #059669 100%);
        color: #FFFFFF;
        padding: 24rpx 32rpx;
        border-radius: 16rpx;
        font-size: 32rpx;
        font-weight: 600;
        display: flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
        transition: all 0.2s ease;
        box-shadow: 0 4rpx 16rpx rgba(16, 185, 129, 0.3);
        min-height: 96rpx;

        &:active {
            transform: scale(0.98);
            box-shadow: 0 2rpx 8rpx rgba(16, 185, 129, 0.4);
        }

        &.disabled {
            background: #D1D5DB;
            color: #9CA3AF;
            cursor: not-allowed;
            box-shadow: none;

            &:active {
                transform: none;
            }
        }
    }
}

.scan-result {
    position: fixed;
    top: 100px;
    left: 50%;
    transform: translateX(-50%);
    padding: 12px 20px;
    border-radius: 6px;
    display: flex;
    align-items: center;
    z-index: 1000;
    animation: slideDown 0.3s ease;

    &.success {
        background: #10b981;
        color: #fff;
    }

    &.error {
        background: #ef4444;
        color: #fff;
    }
}

@keyframes slideDown {
    from {
        opacity: 0;
        transform: translateX(-50%) translateY(-20px);
    }

    to {
        opacity: 1;
        transform: translateX(-50%) translateY(0);
    }
}

// 详情弹窗样式
.detail-modal {
    position: fixed;
    top: 0;
    left: 0;
    right: 0;
    bottom: 0;
    background: rgba(0, 0, 0, 0.5);
    z-index: 1000;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 40rpx;

    .modal-content {
        background: #FFFFFF;
        border-radius: 20rpx;
        width: 90%;
        max-width: 1000rpx;
        max-height: 80vh;
        overflow: hidden;
        display: flex;
        flex-direction: column;
        box-shadow: 0 8rpx 32rpx rgba(0, 0, 0, 0.15);

        .modal-header {
            display: flex;
            justify-content: space-between;
            align-items: center;
            padding: 32rpx 40rpx;
            border-bottom: 1px solid #E5E7EB;
            background: #F8FAFC;

            .modal-title {
                font-size: 36rpx;
                font-weight: 600;
                color: #1F2937;
            }
        }

        .modal-body {
            flex: 1;
            overflow-y: auto;
            padding: 32rpx 40rpx;

            .detail-item {
                border: 1px solid #E5E7EB;
                border-radius: 12rpx;
                margin-bottom: 20rpx;
                background: #FFFFFF;

                .item-header {
                    padding: 24rpx 32rpx;
                    display: flex;
                    justify-content: space-between;
                    align-items: center;
                    cursor: pointer;
                    transition: background-color 0.2s ease;

                    &:hover {
                        background: #F9FAFB;
                    }

                    .item-info {
                        flex: 1;

                        .item-name {
                            display: block;
                            font-size: 28rpx;
                            font-weight: 500;
                            color: #1F2937;
                            margin-bottom: 8rpx;
                        }

                        .item-type {
                            display: inline-block;
                            font-size: 22rpx;
                            padding: 4rpx 12rpx;
                            border-radius: 8rpx;
                            background: #F3F4F6;
                            color: #6B7280;
                            font-weight: 500;
                        }
                    }

                    .item-actions {
                        display: flex;
                        align-items: center;
                        gap: 16rpx;

                        .item-count {
                            font-size: 28rpx;
                            color: #3B82F6;
                            font-weight: 600;
                        }
                    }
                }

                .inner-codes {
                    border-top: 1px solid #E5E7EB;
                    padding: 24rpx 32rpx;
                    background: #F9FAFB;

                    .inner-code-item {
                        padding: 8rpx 0;
                        font-size: 24rpx;
                        color: #6B7280;
                        border-bottom: 1px solid #F1F3F4;

                        &:last-child {
                            border-bottom: none;
                        }

                        .code-text {
                            font-family: 'Courier New', monospace;
                            font-weight: 500;
                        }
                    }
                }
            }
        }
    }
}

@media (max-width: 750rpx) {
    .outbound-page {
        .stats-card {
            padding: 24rpx;

            .stats-header {
                margin-bottom: 24rpx;
                padding-bottom: 16rpx;

                .stats-title {
                    font-size: 32rpx;
                }

                .stats-count {
                    font-size: 28rpx;
                    padding: 8rpx 12rpx;
                }
            }

            .stats-grid {
                grid-template-columns: repeat(2, 1fr) !important;
                gap: 16rpx !important;

                .stat-item {
                    padding: 20rpx 12rpx;

                    .stat-info {
                        .stat-value {
                            font-size: 40rpx;
                        }

                        .stat-label {
                            font-size: 22rpx;
                        }
                    }
                }
            }
        }

        .goods-table-container .table-card {
            margin-bottom: 24rpx;

            .table-header,
            .table-body .table-row {
                padding: 20rpx 0;

                .col {
                    padding: 0 12rpx;
                    font-size: 24rpx;
                }

                .col-code {
                    width: 18%;
                }

                .col-name {
                    width: 32%;
                }

                .col-box {
                    width: 16%;
                }

                .col-loose {
                    width: 16%;
                }

                .col-total {
                    width: 18%;
                }
            }

            .table-body .table-row {
                .col {

                    &.box-count,
                    &.loose-count,
                    &.total-count {
                        font-size: 28rpx;
                    }
                }
            }

            .table-footer {
                flex-direction: column;
                gap: 20rpx;
                align-items: stretch;
                padding: 24rpx;

                .footer-left {
                    text-align: center;

                    .footer-text {
                        font-size: 28rpx;
                    }
                }

                .footer-right {
                    justify-content: center;
                    gap: 16rpx;

                    .clear-btn,
                    .view-detail-btn {
                        flex: 1;
                        justify-content: center;
                        padding: 12rpx 24rpx;
                        font-size: 24rpx;
                    }
                }
            }
        }

        .empty-state {
            padding: 80rpx 32rpx;

            .empty-text {
                font-size: 32rpx;
            }

            .empty-tip {
                font-size: 26rpx;
            }
        }
    }

    .detail-modal .modal-content {
        width: 95%;
        max-height: 85vh;

        .modal-header {
            padding: 24rpx 32rpx;

            .modal-title {
                font-size: 32rpx;
            }
        }

        .modal-body {
            padding: 24rpx 32rpx;
        }
    }
}
</style>