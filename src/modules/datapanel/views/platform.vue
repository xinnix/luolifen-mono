<template>
    <el-scrollbar>
        <div class="platform-dashboard">
            <!-- 加载状态和错误提示 -->
            <div v-if="loading" class="loading-overlay">
                <el-loading-directive :loading="true" element-loading-text="数据加载中..." />
            </div>

            <div v-if="loadingError" class="error-message">
                <el-alert :title="loadingError" type="error" show-icon :closable="false">
                    <template #default>
                        <el-button type="primary" size="small" @click="loadAllData">重新加载</el-button>
                    </template>
                </el-alert>
            </div>

            <!-- 操作工具栏 -->
            <!-- <div class="toolbar-container">
                <el-card class="toolbar-card">
                    <div class="toolbar-content">
                        <div class="toolbar-section">
                            <div class="toolbar-label">
                                <el-icon>
                                    <calendar />
                                </el-icon>
                                <span>数据管理</span>
                            </div>
                            <div class="toolbar-actions">
                                <el-date-picker v-model="reportDate" type="date" placeholder="选择报告日期"
                                    format="YYYY-MM-DD" value-format="YYYY-MM-DD" size="default"
                                    :disabled="generateLoading" style="margin-right: 12px;" />
                                <el-button type="primary" :loading="generateLoading" @click="generateMonthlyReport"
                                    :disabled="!reportDate">
                                    <el-icon>
                                        <calendar />
                                    </el-icon>
                                    生成月报
                                </el-button>
                            </div>
                        </div>
                    </div>
                </el-card>
            </div> -->

            <!-- 筛选器 -->
            <!-- <div class="filter-container">
                <el-card class="filter-card">
                    
                    <div class="filter-row">
                        <div class="filter-content">
                            
                            <div class="filter-section time-filter-section">
                                <div class="filter-label">
                                    <el-icon>
                                        <calendar />
                                    </el-icon>
                                    <span>时间筛选</span>
                                </div>
                                <el-date-picker v-model="dateRange" type="daterange" range-separator="至"
                                    start-placeholder="开始日期" end-placeholder="结束日期" format="YYYY-MM-DD"
                                    value-format="YYYY-MM-DD" @change="onDateRangeChange" class="date-range-picker"
                                    size="default" :disabled="loading" />
                            </div>

                          
                            <div class="filter-section brand-filter-section">
                                <div class="filter-label">
                                    <el-icon>
                                        <collection />
                                    </el-icon>
                                    <span>品牌筛选</span>
                                </div>

                                <el-select v-model="selectedBrand" placeholder="请选择品牌" size="default"
                                    @change="onBrandChange" class="brand-selector" :disabled="loading">
                                    <el-option v-for="brand in brandList" :key="brand.value" :label="brand.label"
                                        :value="brand.value" />
                                </el-select>
                            </div>
                        </div>
                    </div>
                </el-card>
            </div> -->

            <!-- 预警展示：预警统计 + 库存预警列表 -->

            <!-- 生产数据：指标 + 分类比例 + 生产排行 -->
            <el-row :gutter="16" class="metrics-row">
                <el-col :xl="8" :lg="12" :md="24" :xs="24">
                    <el-card class="platform-card metric-card">
                        <div class="platform-card__header">
                            <h3 class="title">生产概览</h3>
                            <div class="extra">
                                <!-- <el-tag type="info">模拟数据</el-tag> -->
                            </div>
                        </div>
                        <div class="platform-card__content">
                            <div class="stat-item">
                                <div class="label">累计生产数量</div>
                                <div class="value">{{ productionStats?.totalProductsCount?.toLocaleString() || '0' }}
                                </div>
                            </div>
                            <div class="stat-item">
                                <div class="label">生产总值（元）</div>
                                <div class="value">{{ formatCurrency(productionStats?.totalProductsValue || 0) }}</div>
                            </div>
                            <div class="stat-item">
                                <div class="label">平均单价（元）</div>
                                <div class="value">{{ formatCurrency(productionStats?.avgProductValue || 0) }}</div>
                            </div>
                            <div class="stat-item">
                                <div class="label">本月生产数量</div>
                                <div class="value">
                                    <span
class="trend"
                                        :class="productionStats.monthlyProductsCountGrowth > 0 ? 'up' : 'down'">
                                        <span
class="triangle-arrow"
                                            :class="productionStats.monthlyProductsCountGrowth > 0 ? 'up' : 'down'">
                                            {{ productionStats.monthlyProductsCountGrowth > 0 ? '▲' : '▼' }}
                                        </span>
                                        {{ productionStats.monthlyProductsCountGrowth.toFixed(2) }}%
                                    </span>
                                    {{ productionStats?.curMonthProductionCount.toLocaleString() }}
                                </div>
                            </div>
                            <div class="stat-item">
                                <div class="label">本月生产总值（元）</div>
                                <div class="value">
                                    <span
class="trend"
                                        :class="productionStats.monthlyProductsValueGrowth > 0 ? 'up' : 'down'">
                                        <span
class="triangle-arrow"
                                            :class="productionStats.monthlyProductsValueGrowth > 0 ? 'up' : 'down'">
                                            {{ productionStats.monthlyProductsValueGrowth > 0 ? '▲' : '▼' }}
                                        </span>
                                        {{ productionStats.monthlyProductsValueGrowth.toFixed(2) }}%
                                    </span>
                                    {{ formatCurrency(productionStats.curMonthProductionValue) }}
                                </div>
                            </div>
                        </div>
                    </el-card>
                </el-col>
                <el-col :xl="8" :lg="12" :md="24" :xs="24">
                    <el-card class="platform-card chart-card">
                        <div class="platform-card__header">
                            <h3 class="title">品牌比例</h3>
                        </div>
                        <div class="platform-card__content">
                            <v-chart :option="categoryPieOption" autoresize style="height: 320px; width: 100%;" />
                        </div>
                    </el-card>
                </el-col>
                <el-col :xl="8" :lg="24" :md="24" :xs="24">
                    <el-card class="platform-card chart-card">
                        <div class="platform-card__header">
                            <h3 class="title">生产数量排行（Top10）</h3>
                        </div>
                        <div class="platform-card__content">
                            <v-chart :option="productBarOption" autoresize style="height: 320px; width: 100%;" />
                        </div>
                    </el-card>
                </el-col>
            </el-row>

            <!-- 月度生产趋势（近12月） + 预警统计与实时预警 -->
            <el-row :gutter="16" class="charts-row">
                <el-col :xl="16" :lg="16" :md="24" :xs="24">
                    <el-card class="platform-card chart-card">
                        <div class="platform-card__header">
                            <h3 class="title">月度生产趋势（近12月）</h3>
                            <!-- <div class="extra">
                                <el-tag type="success">环比：{{ mom.countPct }} / {{ mom.valuePct }}</el-tag>
                            </div> -->
                        </div>
                        <div class="platform-card__content">
                            <v-chart :option="monthlyOption" autoresize style="height: 320px; width: 100%;" />
                        </div>
                    </el-card>
                </el-col>
                <el-col :xl="8" :lg="8" :md="24" :xs="24">
                    <warning-stats :warningStats="warningStats" />
                </el-col>
            </el-row>

            <!-- 经销商数据概览 & 经销商累计进货数量排行 & 门店售卖排行 -->
            <el-row :gutter="16" class="analysis-row">
                <!-- 经销商数据概览 -->
                <el-col :xl="8" :lg="8" :md="24" :xs="24">
                    <el-card class="platform-card metric-card">
                        <div class="platform-card__header">
                            <h3 class="title">经销商数据概览</h3>
                            <div class="extra">
                                <!-- <el-tag type="info">实时统计</el-tag> -->
                            </div>
                        </div>
                        <div class="platform-card__content">
                            <div class="stat-item">
                                <div class="label">经销商总数</div>
                                <div class="value">{{ dealerStats.totalDealerCount }}</div>
                            </div>
                            <div class="stat-item">
                                <div class="label">二级经销商数</div>
                                <div class="value">{{ dealerStats.areaDealerCount }}</div>
                            </div>
                            <div class="stat-item">
                                <div class="label">门店数</div>
                                <div class="value">{{ dealerStats.shopDealerCount }}</div>
                            </div>
                            <div class="stat-item">
                                <div class="label">活跃经销商数</div>
                                <div class="value">{{ dealerStats.activeDealerCount }}</div>
                            </div>
                            <!-- <div class="stat-item">
                                <div class="label">活跃门店数</div>
                                <div class="value">{{ dealerStats.activeShopDealerCount }}</div>
                            </div> -->
                        </div>
                    </el-card>
                </el-col>

                <!-- 二级经销商累计进货与库存产值 -->
                <el-col :xl="8" :lg="8" :md="24" :xs="24">
                    <el-card class="platform-card table-card">
                        <div class="platform-card__header">
                            <h3 class="title">经销商累计进货数与价值</h3>
                        </div>
                        <div class="platform-card__content">
                            <el-table :data="dealerAccStoreRanking" size="small" height="360" stripe>
                                <el-table-column type="index" label="#" width="56" />
                                <el-table-column prop="dealer" label="经销商" min-width="120" />
                                <el-table-column prop="purchaseQty" label="累计进货数量" width="120" />
                                <el-table-column prop="inventoryValue" label="累计库存产值（元）" width="160">
                                    <template #default="{ row }">
                                        {{ formatCurrency(row.inventoryValue) }}
                                    </template>
                                </el-table-column>
                            </el-table>
                        </div>
                    </el-card>
                </el-col>

                <!-- 门店售卖数量与产值排行 -->
                <el-col :xl="8" :lg="8" :md="24" :xs="24">
                    <el-card class="platform-card table-card">
                        <div class="platform-card__header">
                            <h3 class="title">门店售卖数量与产值排行</h3>
                        </div>
                        <div class="platform-card__content">
                            <el-table :data="storeSalesRanking" size="small" height="360" stripe>
                                <el-table-column type="index" label="#" width="56" />
                                <el-table-column prop="store" label="门店" min-width="120" />
                                <el-table-column prop="salesQty" label="售卖数量" width="120" />
                                <el-table-column prop="salesValue" label="售卖产值（元）" width="140">
                                    <template #default="{ row }">
                                        {{ formatCurrency(row.salesValue) }}
                                    </template>
                                </el-table-column>
                            </el-table>
                        </div>
                    </el-card>
                </el-col>
            </el-row>

        </div>
    </el-scrollbar>

</template>

<script lang="ts" setup>
import { ref, computed, watch, onMounted } from 'vue'
import { ElMessage } from 'element-plus'
import WarningStats from '../components/platform/warning-stats.vue'
import WarningLatestList from '../components/platform/warning-latest-list.vue'
import VChart from 'vue-echarts'
import { use } from 'echarts/core'
import { CanvasRenderer } from 'echarts/renderers'
import { LineChart, PieChart, BarChart } from 'echarts/charts'
import { GridComponent, TooltipComponent, LegendComponent } from 'echarts/components'
import { ArrowUp, ArrowDown, Collection, Calendar } from '@element-plus/icons-vue'
import { service } from '/@/cool'
use([CanvasRenderer, LineChart, PieChart, BarChart, GridComponent, TooltipComponent, LegendComponent])

defineOptions({ name: 'platform-dashboard' })
interface WarningStats {
    crossAreaWarnings: number;
    lowStockWarnings: number;
    slowMovingWarnings: number;
    crossAreaWarningChange: number;
    lowStockWarningChange: number;
    slowMovingWarningChange: number;
    warningList: [];
}

const warningStats = ref<WarningStats>({
    crossAreaWarnings: 0,
    lowStockWarnings: 0,
    slowMovingWarnings: 0,
    crossAreaWarningChange: 0,
    lowStockWarningChange: 0,
    slowMovingWarningChange: 0,
    warningList: []
})
// 品牌数据管理
const brandList = ref([
    { label: '全部品牌', value: '' },
    { label: '螺蛳粉', value: 'luosifen' },
    { label: '酸辣粉', value: 'suanlafen' },
    { label: '米线', value: 'mixian' },
    { label: '方便面', value: 'fangbianmian' },
    { label: '其他', value: 'other' }
])

const selectedBrand = ref<string>('')

// 时间筛选数据管理
const dateRange = ref<string[]>([])

const getBrandLabel = (value: string) => {
    const brand = brandList.value.find(b => b.value === value)
    return brand ? brand.label : '全部品牌'
}

// 格式化日期范围显示
const formatDateRange = (range: string[]) => {
    if (!range || range.length !== 2 || !range[0] || !range[1]) return '全部时间'
    return `${range[0]} 至 ${range[1]}`
}

// 品牌切换处理
const onBrandChange = () => {
    console.log('品牌切换:', selectedBrand.value, getBrandLabel(selectedBrand.value))
    // 重新加载所有数据
    loadAllData()
}

// 时间范围切换处理
const onDateRangeChange = (value: string[] | null) => {
    console.log('时间范围切换:', value)
    dateRange.value = value || []
    // 重新加载所有数据
    loadAllData()
}

// 定义数据类型接口
interface BrandDistribution {
    name: string;
    percent: number;
}

interface ProductRanking {
    name: string;
    count: number;
}

interface ProductionStats {
    totalProductsCount: number;
    totalProductsValue: number;
    avgProductValue: number;
    curMonthProductionCount: number;
    curMonthProductionValue: number;
    monthlyProductsCountGrowth: number;
    monthlyProductsValueGrowth: number;
    brandDistribution: BrandDistribution[];
    productRanking: ProductRanking[];
}

// 模拟：生产数据概览
const productionStats = ref<ProductionStats>({
    totalProductsCount: 0,
    totalProductsValue: 0,
    avgProductValue: 0,
    curMonthProductionCount: 0,
    curMonthProductionValue: 0,
    monthlyProductsCountGrowth: 0,
    monthlyProductsValueGrowth: 0,
    brandDistribution: [],
    productRanking: [],
})

// 模拟：分类比例（百分比）
const categoryDistribution = ref([
    { name: '腕表', percent: 32 },
    { name: '配饰', percent: 24 },
    { name: '鞋履', percent: 18 },
    { name: '服饰', percent: 14 },
    { name: '其他', percent: 12 },
])

// 模拟：生产数量 Top10
const topProducedProducts = ref([
    { name: '雅致系列腕表 A1', category: '腕表', count: 8230, value: 12_500_000 },
    { name: '经典皮带 B2', category: '配饰', count: 7120, value: 4_260_000 },
    { name: '运动跑鞋 C3', category: '鞋履', count: 6950, value: 6_480_000 },
    { name: '商务衬衫 D4', category: '服饰', count: 5880, value: 3_350_000 },
    { name: '真皮钱包 E5', category: '配饰', count: 5630, value: 2_970_000 },
    { name: '时尚腕表 F6', category: '腕表', count: 5410, value: 8_210_000 },
    { name: '休闲板鞋 G7', category: '鞋履', count: 5170, value: 4_080_000 },
    { name: '休闲外套 H8', category: '服饰', count: 4930, value: 3_640_000 },
    { name: '金属项链 I9', category: '配饰', count: 4820, value: 2_310_000 },
    { name: '复古腕表 J10', category: '腕表', count: 4610, value: 7_540_000 },
])

// 模拟：经销商数据统计
const dealerStats = ref({
    totalDealerCount: 156,        // 经销商总数
    areaDealerCount: 89,     // 二级经销商数
    shopDealerCount: 1_248,       // 门店数
    activeDealerCount: 142,       // 活跃经销商数
    activeShopDealerCount: 1186,      // 活跃门店数
})

// 模拟：二级经销商累计进货与库存产值排行
const dealerAccStoreRanking = ref([
    { dealer: '星海贸易', purchaseQty: 18230, inventoryValue: 15_420_000 },
    { dealer: '远洋商贸', purchaseQty: 16780, inventoryValue: 13_860_000 },
    { dealer: '恒昌经销', purchaseQty: 15410, inventoryValue: 12_730_000 },
    { dealer: '华鹏供应链', purchaseQty: 14890, inventoryValue: 12_110_000 },
    { dealer: '大华商贸', purchaseQty: 13950, inventoryValue: 10_980_000 },
    { dealer: '金瑞渠道', purchaseQty: 13220, inventoryValue: 10_360_000 },
    { dealer: '拓远贸易', purchaseQty: 12430, inventoryValue: 9_740_000 },
    { dealer: '浩瀚经销', purchaseQty: 11650, inventoryValue: 9_120_000 },
    { dealer: '瑞丰商贸', purchaseQty: 10980, inventoryValue: 8_570_000 },
    { dealer: '诚达供应', purchaseQty: 10320, inventoryValue: 8_090_000 },
])

// 模拟：门店售卖数量与产值排行
const storeSalesRanking = ref([
    { store: '上海-淮海中路旗舰店', salesQty: 8230, salesValue: 9_860_000 },
    { store: '北京-三里屯店', salesQty: 7920, salesValue: 9_120_000 },
    { store: '深圳-万象城店', salesQty: 7510, salesValue: 8_740_000 },
    { store: '广州-天河城店', salesQty: 7060, salesValue: 8_210_000 },
    { store: '杭州-湖滨银泰店', salesQty: 6680, salesValue: 7_930_000 },
    { store: '成都-远洋太古里店', salesQty: 6420, salesValue: 7_510_000 },
    { store: '南京-德基广场店', salesQty: 6150, salesValue: 7_080_000 },
    { store: '西安-赛格国际店', salesQty: 5870, salesValue: 6_760_000 },
    { store: '苏州-中心商场店', salesQty: 5630, salesValue: 6_430_000 },
    { store: '重庆-解放碑店', salesQty: 5410, salesValue: 6_180_000 },
])

function formatCurrency(val: number) {
    const money = val / 100
    return new Intl.NumberFormat('zh-CN', {
        style: 'currency',
        currency: 'CNY',
        maximumFractionDigits: 0,
    }).format(money)
}

// Top10 生产数量条形图（展示占比）
const productBarOption = computed(() => {
    const total = productionStats.value.productRanking.reduce((sum, p) => sum + p?.count, 0)
    // 按数量降序，横向条形图显示占比
    const sorted = [...productionStats.value.productRanking].sort((a, b) => b.count - a.count)
    const names = sorted.map(p => p.name)
    const data = sorted.map(p => ({ value: p.count, percent: total ? Math.round((p.count / total) * 100) : 0 }))
    return {
        grid: { left: 120, right: 40, top: 20, bottom: 20 },
        tooltip: {
            trigger: 'axis',
            axisPointer: { type: 'shadow' },
            formatter: (params: any) => {
                const p = Array.isArray(params) ? params[0] : params
                const percent = p.data?.percent ?? 0
                return `${p.name}<br/>数量：${p.value.toLocaleString()}<br/>占比：${percent}%`
            }
        },
        xAxis: { type: 'value' },
        yAxis: { type: 'category', data: names, inverse: true },
        series: [
            {
                type: 'bar',
                data,
                barWidth: 18,
                label: {
                    show: true,
                    position: 'right',
                    formatter: (p: any) => `${p.value.toLocaleString()} (${p.data.percent}%)`
                },
                itemStyle: {
                    color: '#409EFF'
                }
            }
        ]
    }
})

// 模拟：近12个月生产数据（数量与产值）
const monthlyData = ref([
    { month: '2024-11', count: 9800, value: 7_850_000 },
    { month: '2024-12', count: 10_200, value: 8_120_000 },
    { month: '2025-01', count: 9_450, value: 7_680_000 },
    { month: '2025-02', count: 8_900, value: 7_120_000 },
    { month: '2025-03', count: 10_850, value: 8_970_000 },
    { month: '2025-04', count: 11_230, value: 9_240_000 },
    { month: '2025-05', count: 12_020, value: 9_980_000 },
    { month: '2025-06', count: 12_450, value: 10_210_000 },
    { month: '2025-07', count: 11_980, value: 9_860_000 },
    { month: '2025-08', count: 12_730, value: 10_540_000 },
    { month: '2025-09', count: 13_120, value: 10_980_000 },
    { month: '2025-10', count: 13_580, value: 11_320_000 },
])

const months = computed(() => monthlyData.value.map(m => m.month))
const currentMonth = computed(() => {
    const data = monthlyData.value
    return data.length > 0 ? data[data.length - 1] : { count: 0, value: 0, month: '' }
})
const prevMonth = computed(() => {
    const data = monthlyData.value
    return data.length > 1 ? data[data.length - 2] : { count: 0, value: 0, month: '' }
})

const mom = computed(() => {
    if (!currentMonth.value || !prevMonth.value || monthlyData.value.length < 2) {
        return {
            countUp: true,
            valueUp: true,
            countPct: '+0.0%',
            valuePct: '+0.0%',
        }
    }

    const countDelta = currentMonth.value.count - prevMonth.value.count
    const valueDelta = currentMonth.value.value - prevMonth.value.value
    const countPct = prevMonth.value.count ? (countDelta / prevMonth.value.count) * 100 : 0
    const valuePct = prevMonth.value.value ? (valueDelta / prevMonth.value.value) * 100 : 0
    return {
        countUp: countDelta >= 0,
        valueUp: valueDelta >= 0,
        countPct: `${(countPct >= 0 ? '+' : '')}${countPct.toFixed(1)}%`,
        valuePct: `${(valuePct >= 0 ? '+' : '')}${valuePct.toFixed(1)}%`,
    }
})

const monthlyOption = computed(() => ({
    grid: { left: 40, right: 40, top: 30, bottom: 30 },
    tooltip: { trigger: 'axis' },
    legend: { data: ['生产数量', '生产产值（万元）'] },
    xAxis: { type: 'category', data: months.value },
    yAxis: [
        { type: 'value', name: '数量', axisLabel: { formatter: (v: number) => v.toLocaleString() } },
        { type: 'value', name: '产值（万元）', axisLabel: { formatter: (v: number) => v.toLocaleString() } },
    ],
    series: [
        { name: '生产数量', type: 'line', smooth: true, data: monthlyData.value.map(m => m.count) },
        { name: '生产产值（万元）', type: 'line', smooth: true, yAxisIndex: 1, data: monthlyData.value.map(m => Math.round(m.value / 10_000)) },
    ],
}))

// 分类比例饼图（环形）
const categoryPieOption = computed(() => ({
    tooltip: { trigger: 'item' },
    legend: { top: 'bottom' },
    series: [
        {
            name: '分类比例',
            type: 'pie',
            radius: ['40%', '70%'],
            center: ['50%', '45%'],
            itemStyle: { borderColor: '#fff', borderWidth: 2 },
            label: { formatter: '{b}: {d}%' },
            data: productionStats.value.brandDistribution.map(c => ({ name: c.name, value: c.percent })),
        },
    ],
}))

// 数据加载状态管理
const loading = ref(false)
const loadingError = ref<string | null>(null)

// 生成月报相关状态
const reportDate = ref<string>('')
const generateLoading = ref(false)

// 生成月报方法
const generateMonthlyReport = async () => {
    if (!reportDate.value) {
        ElMessage.warning('请选择报告日期')
        return
    }

    generateLoading.value = true
    try {
        await service.datapanel.platformDashboard.generateMonthlyReport({
            reportDate: reportDate.value
        })
        ElMessage.success('月报生成成功')
        // 生成成功后重新加载数据
        await loadAllData()
    } catch (error) {
        console.error('生成月报失败:', error)
        ElMessage.error('生成月报失败，请重试')
    } finally {
        generateLoading.value = false
    }
}

// 筛选参数接口
interface FilterParams {
    brand: string
    dateRange: string[]
}

// 获取当前筛选参数
const getFilterParams = (): FilterParams => ({
    brand: selectedBrand.value,
    dateRange: dateRange.value
})

// 数据加载函数 - 重新设计以支持时间和品牌筛选
const loadAllData = async () => {
    const params = getFilterParams()
    console.log('根据筛选条件重新加载所有数据:', params)

    loading.value = true
    loadingError.value = null

    try {
        // 并行加载所有数据
        await Promise.all([
            loadProductionData(params),
            loadCategoryData(params),
            loadTopProductsData(params),
            loadMonthlyData(params),
            loadDealerStats(params),
            loadStoreData(params),
            loadDealerAccStoreRank(params),
            loadWarningStats(params),
        ])

        console.log('所有数据加载完成')
    } catch (error) {
        console.error('数据加载失败:', error)
        loadingError.value = '数据加载失败，请重试'
    } finally {
        loading.value = false
    }
}

const loadMonthlyData = async (params: FilterParams) => {
    // 根据品牌和时间范围加载月报数据
    const res = await service.datapanel.platformDashboard.productionTrand()
    monthlyData.value = res.map(item => ({
        month: item.month,
        count: item.bindProductsCount,
        value: item.bindProductsValue / 10000,
    }))
    console.log('加载月报数据:', monthlyData.value)
}
const loadWarningStats = async (params: FilterParams) => {
    // 根据品牌和时间范围加载预警统计数据
    const res = await service.datapanel.platformDashboard.warningStats()
    warningStats.value = res
}
const loadDealerAccStoreRank = async (params: FilterParams) => {
    // 根据品牌和时间范围加载经销商累计进货排行
    const brandMultiplier = getBrandMultiplier(params.brand)
    const timeMultiplier = getTimeMultiplier(params.dateRange)
    const res = await service.datapanel.platformDashboard.dealerAccStoreRank({
        brand: params.brand,
        dateRange: params.dateRange,
    })

    dealerAccStoreRanking.value = res.dealerRanking.map(item => ({
        ...item,
        dealer: item.dealerName,
        purchaseQty: Math.round(item.totalQuantity),
        inventoryValue: Math.round(item.totalValue),

    }))
}

const loadProductionData = async (params: FilterParams) => {
    // 根据品牌和时间范围加载生产数据
    const brandMultiplier = getBrandMultiplier(params.brand)
    const timeMultiplier = getTimeMultiplier(params.dateRange)


    productionStats.value = await service.datapanel.platformDashboard.productionStats({
        brand: params.brand,
        dateRange: params.dateRange,
    })
}

const loadCategoryData = async (params: FilterParams) => {
    // 根据品牌和时间范围调整分类比例
    if (params.brand === 'luosifen') {
        categoryDistribution.value = [
            { name: '经典装', percent: 45 },
            { name: '豪华装', percent: 25 },
            { name: '礼盒装', percent: 15 },
            { name: '组合装', percent: 10 },
            { name: '其他', percent: 5 },
        ]
    } else if (params.brand === 'suanlafen') {
        categoryDistribution.value = [
            { name: '麻辣味', percent: 40 },
            { name: '酸辣味', percent: 30 },
            { name: '香辣味', percent: 20 },
            { name: '微辣味', percent: 7 },
            { name: '其他', percent: 3 },
        ]
    } else if (params.brand === 'mixian') {
        categoryDistribution.value = [
            { name: '过桥米线', percent: 35 },
            { name: '鸡汤米线', percent: 28 },
            { name: '酸汤米线', percent: 22 },
            { name: '清汤米线', percent: 10 },
            { name: '其他', percent: 5 },
        ]
    } else if (params.brand === 'fangbianmian') {
        categoryDistribution.value = [
            { name: '红烧牛肉面', percent: 38 },
            { name: '香辣牛肉面', percent: 25 },
            { name: '老坛酸菜面', percent: 20 },
            { name: '海鲜面', percent: 12 },
            { name: '其他', percent: 5 },
        ]
    } else {
        categoryDistribution.value = [
            { name: '螺蛳粉', percent: 32 },
            { name: '酸辣粉', percent: 24 },
            { name: '米线', percent: 18 },
            { name: '方便面', percent: 14 },
            { name: '其他', percent: 12 },
        ]
    }
}

const loadDealerStats = async (params: FilterParams) => {
    // 根据品牌和时间范围加载经销商统计数据
    dealerStats.value = await service.datapanel.platformDashboard.dealerStats()
}

const loadTopProductsData = async (params: FilterParams) => {
    // 根据品牌和时间范围加载Top产品数据
    const brandMultiplier = getBrandMultiplier(params.brand)
    const timeMultiplier = getTimeMultiplier(params.dateRange)
    const totalMultiplier = brandMultiplier * timeMultiplier

    if (params.brand === 'luosifen') {
        topProducedProducts.value = [
            { name: '螺蛳粉经典装300g', category: '经典装', count: Math.round(12230 * totalMultiplier), value: Math.round(18_500_000 * totalMultiplier) },
            { name: '螺蛳粉豪华装500g', category: '豪华装', count: Math.round(10120 * totalMultiplier), value: Math.round(15_260_000 * totalMultiplier) },
            { name: '螺蛳粉礼盒装', category: '礼盒装', count: Math.round(8950 * totalMultiplier), value: Math.round(13_480_000 * totalMultiplier) },
            { name: '螺蛳粉组合装', category: '组合装', count: Math.round(7880 * totalMultiplier), value: Math.round(11_350_000 * totalMultiplier) },
            { name: '螺蛳粉标准装', category: '经典装', count: Math.round(7630 * totalMultiplier), value: Math.round(9_970_000 * totalMultiplier) },
            { name: '螺蛳粉爆款装', category: '豪华装', count: Math.round(6410 * totalMultiplier), value: Math.round(9_210_000 * totalMultiplier) },
            { name: '螺蛳粉家庭装', category: '组合装', count: Math.round(6170 * totalMultiplier), value: Math.round(8_080_000 * totalMultiplier) },
            { name: '螺蛳粉迷你装', category: '经典装', count: Math.round(5930 * totalMultiplier), value: Math.round(7_640_000 * totalMultiplier) },
            { name: '螺蛳粉特色装', category: '礼盒装', count: Math.round(5820 * totalMultiplier), value: Math.round(7_310_000 * totalMultiplier) },
            { name: '螺蛳粉限量装', category: '豪华装', count: Math.round(5610 * totalMultiplier), value: Math.round(8_540_000 * totalMultiplier) },
        ]
    } else if (params.brand === 'suanlafen') {
        topProducedProducts.value = [
            { name: '酸辣粉麻辣味', category: '麻辣味', count: Math.round(10230 * totalMultiplier), value: Math.round(12_500_000 * totalMultiplier) },
            { name: '酸辣粉酸辣味', category: '酸辣味', count: Math.round(9120 * totalMultiplier), value: Math.round(11_260_000 * totalMultiplier) },
            { name: '酸辣粉香辣味', category: '香辣味', count: Math.round(7950 * totalMultiplier), value: Math.round(9_480_000 * totalMultiplier) },
            { name: '酸辣粉微辣味', category: '微辣味', count: Math.round(6880 * totalMultiplier), value: Math.round(8_350_000 * totalMultiplier) },
            { name: '酸辣粉经典装', category: '麻辣味', count: Math.round(6630 * totalMultiplier), value: Math.round(7_970_000 * totalMultiplier) },
            { name: '酸辣粉豪华装', category: '酸辣味', count: Math.round(6410 * totalMultiplier), value: Math.round(7_210_000 * totalMultiplier) },
            { name: '酸辣粉家庭装', category: '香辣味', count: Math.round(6170 * totalMultiplier), value: Math.round(6_080_000 * totalMultiplier) },
            { name: '酸辣粉迷你装', category: '微辣味', count: Math.round(5930 * totalMultiplier), value: Math.round(5_640_000 * totalMultiplier) },
            { name: '酸辣粉特色装', category: '麻辣味', count: Math.round(5820 * totalMultiplier), value: Math.round(5_310_000 * totalMultiplier) },
            { name: '酸辣粉限量装', category: '酸辣味', count: Math.round(5610 * totalMultiplier), value: Math.round(4_540_000 * totalMultiplier) },
        ]
    } else {
        // 使用原始数据但应用倍数
        const baseProducts = [
            { name: '雅致系列腕表 A1', category: '腕表', count: 8230, value: 12_500_000 },
            { name: '经典皮带 B2', category: '配饰', count: 7120, value: 4_260_000 },
            { name: '运动跑鞋 C3', category: '鞋履', count: 6950, value: 6_480_000 },
            { name: '商务衬衫 D4', category: '服饰', count: 5880, value: 3_350_000 },
            { name: '真皮钱包 E5', category: '配饰', count: 5630, value: 2_970_000 },
            { name: '时尚腕表 F6', category: '腕表', count: 5410, value: 8_210_000 },
            { name: '休闲板鞋 G7', category: '鞋履', count: 5170, value: 4_080_000 },
            { name: '休闲外套 H8', category: '服饰', count: 4930, value: 3_640_000 },
            { name: '金属项链 I9', category: '配饰', count: 4820, value: 2_310_000 },
            { name: '复古腕表 J10', category: '腕表', count: 4610, value: 7_540_000 },
        ]

        topProducedProducts.value = baseProducts.map(product => ({
            ...product,
            count: Math.round(product.count * totalMultiplier),
            value: Math.round(product.value * totalMultiplier)
        }))
    }
}




const loadStoreData = async (params: FilterParams) => {
    // 根据品牌和时间范围调整门店数据
    const brandMultiplier = getBrandMultiplier(params.brand)
    const timeMultiplier = getTimeMultiplier(params.dateRange)
    const totalMultiplier = brandMultiplier * timeMultiplier

    const baseData = [
        { store: '上海-淮海中路旗舰店', salesQty: 8230, salesValue: 9_860_000 },
        { store: '北京-三里屯店', salesQty: 7920, salesValue: 9_120_000 },
        { store: '深圳-万象城店', salesQty: 7510, salesValue: 8_740_000 },
        { store: '广州-天河城店', salesQty: 7060, salesValue: 8_210_000 },
        { store: '杭州-湖滨银泰店', salesQty: 6680, salesValue: 7_930_000 },
        { store: '成都-远洋太古里店', salesQty: 6420, salesValue: 7_510_000 },
        { store: '南京-德基广场店', salesQty: 6150, salesValue: 7_080_000 },
        { store: '西安-赛格国际店', salesQty: 5870, salesValue: 6_760_000 },
        { store: '苏州-中心商场店', salesQty: 5630, salesValue: 6_430_000 },
        { store: '重庆-解放碑店', salesQty: 5410, salesValue: 6_180_000 },
    ]

    const res = await service.datapanel.platformDashboard.storeSaleRank()
    storeSalesRanking.value = res.storeRanking.map(store => ({
        ...store,
        store: store.dealerName,
        salesQty: Math.round(store.totalQuantity),
        salesValue: Math.round(store.totalValue)
    }))
}

const getBrandMultiplier = (brand: string) => {
    // 根据不同品牌返回不同的数据倍数
    switch (brand) {
        case 'luosifen': return 1.2
        case 'suanlafen': return 0.8
        case 'mixian': return 0.6
        case 'fangbianmian': return 1.5
        case 'other': return 0.4
        default: return 1.0 // 全部品牌
    }
}

const getTimeMultiplier = (dateRange: string[]) => {
    // 根据时间范围返回数据倍数
    if (!dateRange || dateRange.length !== 2 || !dateRange[0] || !dateRange[1]) {
        return 1.0 // 全部时间
    }

    const startDate = new Date(dateRange[0])
    const endDate = new Date(dateRange[1])
    const daysDiff = Math.ceil((endDate.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24))

    // 根据时间跨度调整倍数
    if (daysDiff <= 7) return 0.2      // 一周内
    if (daysDiff <= 30) return 0.5     // 一个月内
    if (daysDiff <= 90) return 0.8     // 三个月内
    if (daysDiff <= 180) return 0.9    // 半年内
    return 1.0 // 半年以上或全部时间
}

// 监听筛选条件变化，自动重新加载数据
watch([selectedBrand, dateRange], () => {
    loadAllData()
}, { deep: true })

// 初始化数据
onMounted(() => {
    loadAllData()
})
</script>

<style lang="scss">
.platform-dashboard {
    padding: 20px;
    background-color: var(--el-bg-color-page);
    min-height: 100vh;
    position: relative;

    // 加载状态覆盖层
    .loading-overlay {
        position: fixed;
        top: 0;
        left: 0;
        right: 0;
        bottom: 0;
        background: rgba(255, 255, 255, 0.8);
        z-index: 9999;
        display: flex;
        align-items: center;
        justify-content: center;
    }

    // 错误提示样式
    .error-message {
        margin-bottom: 20px;

        .el-alert {
            border-radius: 8px;
        }
    }

    /* 移除库存预警分行，预警信息与趋势并排显示 */

    .metrics-row {
        margin-bottom: 20px;
    }

    .charts-row {
        margin-bottom: 20px;
    }

    .analysis-row {
        margin-bottom: 20px;
    }

    // 通用卡片样式
    .platform-card {
        background: var(--el-bg-color);
        border-radius: 12px;
        border: 1px solid var(--el-border-color-extra-light);
        box-shadow: 0 2px 8px rgba(0, 0, 0, 0.06);
        transition: all 0.3s ease;
        height: 100%;

        &:hover {
            box-shadow: 0 4px 16px rgba(0, 0, 0, 0.12);
            transform: translateY(-2px);
        }

        &__header {
            padding: 20px 24px 16px;
            border-bottom: 1px solid var(--el-border-color-extra-light);
            display: flex;
            align-items: center;
            justify-content: space-between;

            .title {
                font-size: 16px;
                font-weight: 600;
                color: var(--el-text-color-primary);
                margin: 0;
            }

            .extra {
                display: flex;
                align-items: center;
                gap: 8px;
            }
        }

        &__content {
            padding: 20px 24px;

            .stat-item {
                display: flex;
                align-items: center;
                justify-content: space-between;
                margin-bottom: 16px;

                &:last-child {
                    margin-bottom: 0;
                }

                .label {
                    font-size: 14px;
                    color: var(--el-text-color-regular);
                }

                .value {
                    font-size: 20px;
                    font-weight: 600;
                    color: var(--el-text-color-primary);
                    display: inline-flex;
                    align-items: center;
                }

                .trend {
                    font-size: 12px;
                    margin-right: 8px;
                    display: inline-flex;
                    align-items: center;
                    gap: 4px;
                    font-weight: 500;
                }

                .trend.up {
                    color: var(--el-color-success);
                }

                .trend.down {
                    color: var(--el-color-danger);
                }

                .triangle-arrow {
                    font-size: 10px;
                    font-weight: bold;
                }

                .triangle-arrow.up {
                    color: var(--el-color-success);
                }

                .triangle-arrow.down {
                    color: var(--el-color-danger);
                }
            }
        }
    }

    // 指标卡片特殊样式
    .metric-card {
        .platform-card__content {
            .value {
                font-size: 24px;
                color: var(--el-color-primary);
            }
        }
    }

    // 表格卡片样式
    .table-card {
        .platform-card__content {
            padding: 0;
        }
    }

    // 筛选器样式
    .filter-container {
        margin-bottom: 20px;

        .filter-card {
            background: white;
            border: 1px solid var(--el-border-color-light);
            border-radius: 8px;
            box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1);
            transition: all 0.3s ease;
            overflow: hidden;

            &:hover {
                box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
            }

            .el-card__body {
                padding: 0;
            }
        }

        // 筛选行样式
        .filter-row {
            display: flex;
            flex-direction: row;
            justify-content: flex-end;

            .filter-content {
                display: flex;
                align-items: center;

                padding: 20px 24px;
                gap: 32px;

                // 筛选部分样式
                .filter-section {
                    display: flex;
                    align-items: center;
                    flex-direction: row;
                    justify-content: flex-start;
                    gap: 16px;

                    .filter-label {
                        display: flex;
                        align-items: center;
                        gap: 8px;
                        color: var(--el-text-color-primary);
                        font-size: 15px;
                        font-weight: 600;
                        white-space: nowrap;

                        .el-icon {
                            font-size: 16px;
                            color: var(--el-color-primary);
                        }
                    }

                    .filter-info {
                        .brand-tag {
                            border-radius: 6px;
                            padding: 4px 12px;
                            font-weight: 500;
                            font-size: 13px;
                            transition: all 0.3s ease;

                            &:hover {
                                transform: scale(1.05);
                            }
                        }
                    }

                    .date-range-picker {
                        width: 280px;

                        .el-input__wrapper {
                            border-radius: 6px;
                            transition: all 0.3s ease;

                            &:hover {
                                box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1);
                            }
                        }
                    }

                    .brand-selector {
                        width: 200px;

                        .el-input__wrapper {
                            border-radius: 6px;
                            transition: all 0.3s ease;

                            &:hover {
                                box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1);
                            }
                        }
                    }
                }

                // 时间筛选部分
                .time-filter-section {
                    flex: 0 0 auto;
                }

                // 品牌筛选部分
                .brand-filter-section {
                    flex: 1;
                    justify-content: flex-end;
                }
            }
        }

        // 响应式调整
        @media (max-width: 768px) {
            .filter-row .filter-content {
                flex-direction: column;
                gap: 16px;
                padding: 20px;

                .filter-section {
                    width: 100%;
                    justify-content: center;

                    .filter-label {
                        justify-content: center;
                    }

                    .date-range-picker,
                    .brand-selector {
                        width: 100%;
                        max-width: 300px;
                    }
                }
            }
        }

        @media (max-width: 480px) {
            .filter-row .filter-content {
                padding: 16px;
                gap: 12px;

                .filter-section {
                    .filter-label {
                        font-size: 14px;

                        .el-icon {
                            font-size: 16px;
                        }
                    }

                    .date-range-picker,
                    .brand-selector {
                        width: 100%;
                    }
                }
            }
        }
    }

    // 响应式调整
    @media (max-width: 768px) {
        padding: 12px;

        .metrics-row,
        .charts-row,
        .analysis-row {
            margin-bottom: 16px;
        }

        .platform-card {
            &__header {
                padding: 16px 20px 12px;
            }

            &__content {
                padding: 16px 20px;
            }
        }
    }
}
</style>
