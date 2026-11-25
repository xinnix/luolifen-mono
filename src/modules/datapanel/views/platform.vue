<template>
    <el-scrollbar>
        <div
            class="platform-dashboard"
            v-loading="loading"
            element-loading-text="数据加载中，首次查询较慢请稍候…"
        >
            <!-- 错误提示 -->
            <div v-if="loadingError" class="error-message">
                <el-alert :title="loadingError" type="error" show-icon :closable="false">
                    <template #default>
                        <el-button type="primary" size="small" @click="loadAllData">重新加载</el-button>
                    </template>
                </el-alert>
            </div>

            <!-- 筛选器 -->
            <div class="filter-container">
                <el-card class="filter-card" shadow="never" :body-style="{ padding: 0 }">
                    <div class="filter-inner">
                        <div class="filter-item">
                            <el-icon class="filter-item-icon"><collection /></el-icon>
                            <span class="filter-item-label">品牌</span>
                            <el-select
v-model="selectedBrand" placeholder="选择品牌" size="default"
                                :disabled="loading" style="width: 160px;">
                                <el-option v-for="b in brandList" :key="b.value" :label="b.label" :value="b.value" />
                            </el-select>
                        </div>
                    </div>
                </el-card>
            </div>

            <!-- 生产数据 + 经销商概览 -->
            <el-row :gutter="16" class="section-row">
                <el-col :xl="8" :lg="12" :md="24" :xs="24">
                    <el-card class="dash-card" shadow="never">
                        <template #header>
                            <div class="card-header">
                                <span class="card-title">生产概览</span>
                            </div>
                        </template>
                        <div class="production-grid">
                            <div class="prod-block">
                                <div class="prod-block-icon prod-block-icon--primary">
                                    <el-icon :size="22"><box /></el-icon>
                                </div>
                                <div class="prod-block-body">
                                    <div class="prod-block-label">累计生产数量</div>
                                    <div class="prod-block-value">{{ productionStats?.totalProductsCount?.toLocaleString() || '0' }}</div>
                                </div>
                            </div>
                            <div class="prod-block">
                                <div class="prod-block-icon prod-block-icon--success">
                                    <el-icon :size="22"><coin /></el-icon>
                                </div>
                                <div class="prod-block-body">
                                    <div class="prod-block-label">生产总值</div>
                                    <div class="prod-block-value">{{ formatCurrency(productionStats?.totalProductsValue || 0) }}</div>
                                </div>
                            </div>
                            <div class="prod-block">
                                <div class="prod-block-icon prod-block-icon--warning">
                                    <el-icon :size="22"><price-tag /></el-icon>
                                </div>
                                <div class="prod-block-body">
                                    <div class="prod-block-label">平均单价</div>
                                    <div class="prod-block-value">{{ formatCurrency(productionStats?.avgProductValue || 0) }}</div>
                                </div>
                            </div>
                            <div class="prod-block">
                                <div class="prod-block-icon prod-block-icon--info">
                                    <el-icon :size="22"><trend-chart /></el-icon>
                                </div>
                                <div class="prod-block-body">
                                    <div class="prod-block-label">本月生产数量</div>
                                    <div class="prod-block-value">
                                        {{ productionStats?.curMonthProductionCount?.toLocaleString() }}
                                        <span class="prod-trend" :class="productionStats.monthlyProductsCountGrowth > 0 ? 'up' : 'down'">
                                            {{ productionStats.monthlyProductsCountGrowth > 0 ? '↑' : '↓' }}
                                            {{ Math.abs(productionStats.monthlyProductsCountGrowth).toFixed(1) }}%
                                        </span>
                                    </div>
                                </div>
                            </div>
                            <div class="prod-block prod-block--full">
                                <div class="prod-block-icon prod-block-icon--danger">
                                    <el-icon :size="22"><money /></el-icon>
                                </div>
                                <div class="prod-block-body">
                                    <div class="prod-block-label">本月生产总值</div>
                                    <div class="prod-block-value">
                                        {{ formatCurrency(productionStats.curMonthProductionValue) }}
                                        <span class="prod-trend" :class="productionStats.monthlyProductsValueGrowth > 0 ? 'up' : 'down'">
                                            {{ productionStats.monthlyProductsValueGrowth > 0 ? '↑' : '↓' }}
                                            {{ Math.abs(productionStats.monthlyProductsValueGrowth).toFixed(1) }}%
                                        </span>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </el-card>
                </el-col>
                <el-col :xl="8" :lg="12" :md="24" :xs="24">
                    <el-card class="dash-card" shadow="never">
                        <template #header>
                            <div class="card-header">
                                <span class="card-title">产品比例</span>
                            </div>
                        </template>
                        <div class="chart-wrapper">
                            <v-chart :option="categoryPieOption" autoresize style="height: 340px; width: 100%;" />
                        </div>
                    </el-card>
                </el-col>
                <el-col :xl="8" :lg="12" :md="24" :xs="24">
                    <el-card class="dash-card dealer-overview-card" shadow="never">
                        <template #header>
                            <div class="card-header">
                                <span class="card-title">经销商数据概览</span>
                            </div>
                        </template>
                        <div class="dealer-grid">
                            <div class="dealer-stat-block dealer-stat-block--area">
                                <div class="dealer-stat-icon">
                                    <el-icon :size="28"><office-building /></el-icon>
                                </div>
                                <div class="dealer-stat-label">经销商</div>
                                <div class="dealer-stat-value">{{ dealerStats.areaDealerCount }}</div>
                            </div>
                            <div class="dealer-stat-block dealer-stat-block--shop">
                                <div class="dealer-stat-icon">
                                    <el-icon :size="28"><shop /></el-icon>
                                </div>
                                <div class="dealer-stat-label">门店</div>
                                <div class="dealer-stat-value">{{ dealerStats.shopDealerCount }}</div>
                            </div>
                            <div v-if="dealerStats.areaDealerCount > 0" class="dealer-ratio">
                                <el-icon><connection /></el-icon>
                                经销商均辐射
                                <strong>{{ (dealerStats.shopDealerCount / dealerStats.areaDealerCount).toFixed(1) }}</strong>
                                门店
                            </div>
                        </div>
                    </el-card>
                </el-col>
            </el-row>

            <!-- 月度生产趋势 + 预警统计 -->
            <el-row :gutter="16" class="section-row">
                <el-col :xl="12" :lg="12" :md="24" :xs="24">
                    <el-card class="dash-card" shadow="never">
                        <template #header>
                            <div class="card-header">
                                <span class="card-title">月度生产趋势（近12月）</span>
                                <div class="card-extra" v-if="monthlyData.length > 1">
                                    <el-tag size="small" :type="mom.countUp ? 'success' : 'danger'" effect="plain" round>
                                        数量 {{ mom.countPct }}
                                    </el-tag>
                                    <el-tag size="small" :type="mom.valueUp ? 'success' : 'danger'" effect="plain" round>
                                        产值 {{ mom.valuePct }}
                                    </el-tag>
                                </div>
                            </div>
                        </template>
                        <div class="chart-wrapper">
                            <v-chart :option="monthlyOption" autoresize style="height: 340px; width: 100%;" />
                        </div>
                    </el-card>
                </el-col>
                <el-col :xl="12" :lg="12" :md="24" :xs="24">
                    <warning-stats :warningStats="warningStats" />
                </el-col>
            </el-row>

            <!-- 经销商排行 & 门店排行 & 生产排行 -->
            <el-row :gutter="16" class="section-row">
                <el-col :xl="8" :lg="8" :md="24" :xs="24">
                    <el-card class="dash-card dash-chart-card" shadow="never">
                        <template #header>
                            <div class="card-header">
                                <span class="card-title">生产数量排行（Top10）</span>
                            </div>
                        </template>
                        <div class="chart-wrapper" v-if="productionStats.productRanking.length">
                            <v-chart :option="productBarOption" autoresize style="height: 340px; width: 100%;" />
                        </div>
                        <div v-else class="chart-empty">暂无数据</div>
                    </el-card>
                </el-col>
                <el-col :xl="8" :lg="8" :md="24" :xs="24">
                    <el-card class="dash-card dash-chart-card" shadow="never">
                        <template #header>
                            <div class="card-header">
                                <span class="card-title">经销商累计进货排行</span>
                                <el-segmented v-model="dealerRankSort" :options="rankSortOptions" size="small" />
                            </div>
                        </template>
                        <div class="chart-wrapper" v-if="dealerAccStoreRanking.length">
                            <v-chart :option="dealerBarOption" autoresize style="height: 340px; width: 100%;" />
                        </div>
                        <div v-else class="chart-empty">暂无数据</div>
                    </el-card>
                </el-col>
                <el-col :xl="8" :lg="8" :md="24" :xs="24">
                    <el-card class="dash-card dash-chart-card" shadow="never">
                        <template #header>
                            <div class="card-header">
                                <span class="card-title">门店售卖排行</span>
                                <el-segmented v-model="storeRankSort" :options="rankSortOptions" size="small" />
                            </div>
                        </template>
                        <div class="chart-wrapper" v-if="storeSalesRanking.length">
                            <v-chart :option="storeBarOption" autoresize style="height: 340px; width: 100%;" />
                        </div>
                        <div v-else class="chart-empty">暂无数据</div>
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
import {
    ArrowUp, ArrowDown, Collection,
    OfficeBuilding, Shop, Box, Coin,
    PriceTag, TrendCharts, Money, Connection,
} from '@element-plus/icons-vue'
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

const brandList = ref<{ label: string; value: number }[]>([])
const selectedBrand = ref<number | string>('')

const getFilterParams = () => {
    const p: Record<string, any> = {}
    if (selectedBrand.value && typeof selectedBrand.value === 'number') {
        p.brandId = selectedBrand.value
    }
    return p
}

const loadBrandList = async () => {
    try {
        const brands = await service.datapanel.platformDashboard.brandList()
        brandList.value = (brands || []).map(b => ({ label: b.label, value: b.value }))
        if (brandList.value.length > 0 && !selectedBrand.value) {
            selectedBrand.value = brandList.value[0].value
        }
    } catch (err) {
        console.error('加载品牌列表失败:', err)
    }
}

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

const dealerStats = ref({
    totalDealerCount: 0,
    areaDealerCount: 0,
    shopDealerCount: 0,
    activeDealerCount: 0,
    activeShopDealerCount: 0,
})

const dealerAccStoreRanking = ref<any[]>([])
const storeSalesRanking = ref<any[]>([])

// 排行图排序口径：按数量 / 按金额。接口返回全量榜单（每条都带两种指标），切换纯前端就地排序
type RankSortType = 'quantity' | 'value'
const rankSortOptions = [
    { label: '按数量', value: 'quantity' },
    { label: '按金额', value: 'value' },
]
const dealerRankSort = ref<RankSortType>('quantity')
const storeRankSort = ref<RankSortType>('quantity')

function formatCurrency(val: number) {
    const money = val / 100
    return new Intl.NumberFormat('zh-CN', {
        style: 'currency',
        currency: 'CNY',
        maximumFractionDigits: 0,
    }).format(money)
}

// 金额（分）的坐标轴/条形标签缩写：转元后按「万」缩写
function formatCurrencyAbbrev(val: number) {
    const yuan = val / 100
    return yuan >= 10000
        ? '¥' + (yuan / 10000).toFixed(1) + '万'
        : '¥' + Math.round(yuan).toLocaleString()
}

const productBarOption = computed(() => {
    const total = productionStats.value.productRanking.reduce((sum, p) => sum + p?.count, 0)
    const sorted = [...productionStats.value.productRanking].sort((a, b) => b.count - a.count)
    const names = sorted.map(p => p.name)
    const data = sorted.map(p => ({ value: p.count, percent: total ? Math.round((p.count / total) * 100) : 0 }))
    const maxVal = Math.max(...data.map(d => d.value), 1)
    return {
        grid: { left: 120, right: 40, top: 16, bottom: 16 },
        tooltip: {
            trigger: 'axis',
            axisPointer: { type: 'shadow' },
            formatter: (params: any) => {
                const p = Array.isArray(params) ? params[0] : params
                return `${p.name}<br/>数量：${p.value.toLocaleString()}<br/>占比：${p.data?.percent ?? 0}%`
            }
        },
        xAxis: { type: 'value', splitLine: { lineStyle: { type: 'dashed', color: '#eee' } } },
        yAxis: { type: 'category', data: names, inverse: true, axisLine: { show: false }, axisTick: { show: false } },
        series: [
            {
                type: 'bar',
                data,
                barWidth: 16,
                label: {
                    show: true,
                    position: 'right',
                    formatter: (p: any) => `${p.value.toLocaleString()} (${p.data.percent}%)`
                },
                itemStyle: {
                    color: (p: any) => {
                        const colors = ['#5b8ff9', '#5ad8a6', '#f6bd16', '#f66b6b', '#7266e8', '#a0d7e4', '#ff9845', '#fd9ad5', '#b1e77a', '#a0a7e6']
                        return colors[p.dataIndex % colors.length]
                    },
                    borderRadius: [0, 4, 4, 0],
                }
            }
        ]
    }
})

const monthlyData = ref<any[]>([])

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
        return { countUp: true, valueUp: true, countPct: '+0.0%', valuePct: '+0.0%' }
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
    grid: { left: 44, right: 52, top: 24, bottom: 28 },
    tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'cross' },
        backgroundColor: 'rgba(255,255,255,0.95)',
        borderWidth: 0,
        borderRadius: 8,
        padding: [10, 14],
        shadowBlur: 8,
        shadowColor: 'rgba(0,0,0,0.08)',
    },
    legend: {
        data: ['生产数量', '生产产值'],
        bottom: 0,
        icon: 'circle',
        itemWidth: 8,
        itemHeight: 8,
    },
    xAxis: {
        type: 'category',
        data: months.value,
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: { color: '#999' },
    },
    yAxis: [
        {
            type: 'value',
            name: '数量',
            splitLine: { lineStyle: { type: 'dashed', color: '#f0f0f0' } },
            axisLabel: { color: '#999' },
        },
        {
            type: 'value',
            name: '产值（万元）',
            splitLine: { show: false },
            axisLabel: { color: '#999' },
        },
    ],
    series: [
        {
            name: '生产数量',
            type: 'line',
            smooth: true,
            symbol: 'circle',
            symbolSize: 6,
            lineStyle: { width: 3, color: '#5b8ff9' },
            areaStyle: { color: { type: 'linear', x: 0, y: 0, x2: 0, y2: 1, colorStops: [{ offset: 0, color: 'rgba(91,143,249,0.2)' }, { offset: 1, color: 'rgba(91,143,249,0.02)' }] } },
            data: monthlyData.value.map(m => m.count),
        },
        {
            name: '生产产值',
            type: 'line',
            smooth: true,
            symbol: 'circle',
            symbolSize: 6,
            lineStyle: { width: 3, color: '#5ad8a6' },
            areaStyle: { color: { type: 'linear', x: 0, y: 0, x2: 0, y2: 1, colorStops: [{ offset: 0, color: 'rgba(90,216,166,0.2)' }, { offset: 1, color: 'rgba(90,216,166,0.02)' }] } },
            yAxisIndex: 1,
            data: monthlyData.value.map(m => Math.round(m.value / 10_000)),
        },
    ],
}))

const categoryPieOption = computed(() => {
    const raw = productionStats.value.brandDistribution || []
    const sorted = [...raw].sort((a, b) => (b.percent || 0) - (a.percent || 0))
    let chartData: { name: string; value: number }[]
    if (sorted.length > 5) {
        const top5 = sorted.slice(0, 5)
        const other = sorted.slice(5)
        const otherPercent = other.reduce((s, c) => s + (c.percent || 0), 0)
        chartData = [
            ...top5.map(c => ({ name: c.name, value: c.percent })),
            { name: '其他', value: otherPercent },
        ]
    } else {
        chartData = sorted.map(c => ({ name: c.name, value: c.percent }))
    }
    return {
        tooltip: { trigger: 'item', formatter: '{b}: {d}%' },
        legend: { bottom: 0, icon: 'circle', itemWidth: 8, itemHeight: 8 },
        series: [
            {
                type: 'pie',
                radius: ['45%', '70%'],
                center: ['50%', '45%'],
                itemStyle: { borderColor: '#fff', borderWidth: 2, borderRadius: 4 },
                label: { formatter: '{b}: {d}%' },
                labelLine: { length: 8, length2: 12 },
                data: chartData,
                color: ['#5b8ff9', '#5ad8a6', '#f6bd16', '#f66b6b', '#7266e8', '#d0d0d0'],
            },
        ],
    }
})

// 经销商累计进货排行条形图
const dealerBarOption = computed(() => {
    const byValue = dealerRankSort.value === 'value'
    const data = [...dealerAccStoreRanking.value]
        .sort((a, b) => (byValue ? b.inventoryValue - a.inventoryValue : b.purchaseQty - a.purchaseQty))
        .slice(0, 10)
    const names = data.map(d => d.dealer)
    const values = data.map(d => (byValue ? d.inventoryValue : d.purchaseQty))
    const fmt = (v: number) => (byValue ? formatCurrencyAbbrev(v) : v >= 10000 ? (v / 10000).toFixed(1) + '万' : v.toLocaleString())
    return {
        grid: { left: 120, right: 60, top: 16, bottom: 16 },
        tooltip: {
            trigger: 'axis',
            axisPointer: { type: 'shadow' },
            formatter: (params: any) => {
                const p = Array.isArray(params) ? params[0] : params
                const row = data[p.dataIndex]
                return `${row.dealer}<br/>进货数量：${row.purchaseQty.toLocaleString()}<br/>库存产值：${formatCurrency(row.inventoryValue)}`
            }
        },
        xAxis: { type: 'value', splitLine: { lineStyle: { type: 'dashed', color: '#f0f0f0' } }, axisLabel: { formatter: fmt } },
        yAxis: { type: 'category', data: names, inverse: true, axisLine: { show: false }, axisTick: { show: false }, axisLabel: { fontSize: 11, width: 80, overflow: 'truncate' } },
        series: [{
            type: 'bar',
            data: values,
            barWidth: 16,
            label: { show: true, position: 'right', formatter: (p: any) => fmt(p.value), fontSize: 11 },
            itemStyle: { color: '#5b8ff9', borderRadius: [0, 4, 4, 0] },
        }],
    }
})

// 门店售卖排行条形图
const storeBarOption = computed(() => {
    const byValue = storeRankSort.value === 'value'
    const data = [...storeSalesRanking.value]
        .sort((a, b) => (byValue ? b.salesValue - a.salesValue : b.salesQty - a.salesQty))
        .slice(0, 10)
    const names = data.map(d => d.store)
    const values = data.map(d => (byValue ? d.salesValue : d.salesQty))
    const fmt = (v: number) => (byValue ? formatCurrencyAbbrev(v) : v >= 10000 ? (v / 10000).toFixed(1) + '万' : v.toLocaleString())
    return {
        grid: { left: 120, right: 60, top: 16, bottom: 16 },
        tooltip: {
            trigger: 'axis',
            axisPointer: { type: 'shadow' },
            formatter: (params: any) => {
                const p = Array.isArray(params) ? params[0] : params
                const row = data[p.dataIndex]
                return `${row.store}<br/>售卖数量：${row.salesQty.toLocaleString()}<br/>售卖产值：${formatCurrency(row.salesValue)}`
            }
        },
        xAxis: { type: 'value', splitLine: { lineStyle: { type: 'dashed', color: '#f0f0f0' } }, axisLabel: { formatter: fmt } },
        yAxis: { type: 'category', data: names, inverse: true, axisLine: { show: false }, axisTick: { show: false }, axisLabel: { fontSize: 11, width: 80, overflow: 'truncate' } },
        series: [{
            type: 'bar',
            data: values,
            barWidth: 16,
            label: { show: true, position: 'right', formatter: (p: any) => fmt(p.value), fontSize: 11 },
            itemStyle: { color: '#5ad8a6', borderRadius: [0, 4, 4, 0] },
        }],
    }
})

const loading = ref(false)
const loadingError = ref<string | null>(null)
const reportDate = ref<string>('')
const generateLoading = ref(false)

const generateMonthlyReport = async () => {
    if (!reportDate.value) {
        ElMessage.warning('请选择报告日期')
        return
    }
    generateLoading.value = true
    try {
        await service.datapanel.platformDashboard.generateMonthlyReport({ reportDate: reportDate.value })
        ElMessage.success('月报生成成功')
        await loadAllData()
    } catch (error) {
        console.error('生成月报失败:', error)
        ElMessage.error('生成月报失败，请重试')
    } finally {
        generateLoading.value = false
    }
}

// 加载轮次：快速切换品牌时丢弃过期轮次的响应，防止旧品牌数据覆盖新品牌面板
let loadRound = 0

const loadAllData = async () => {
    const round = ++loadRound
    console.log('根据筛选条件重新加载所有数据:', getFilterParams())
    loading.value = true
    loadingError.value = null
    const results = await Promise.allSettled([
        loadProductionData(round),
        loadMonthlyData(round),
        loadDealerStats(round),
        loadStoreData(round),
        loadDealerAccStoreRank(round),
        loadWarningStats(round),
    ])
    // 期间用户又触发了新一轮加载，本轮结果（含错误提示）全部丢弃
    if (round !== loadRound) return
    const failed = results.filter(r => r.status === 'rejected')
    if (failed.length > 0) {
        console.error(
            '数据加载失败:',
            failed.map(r => (r as PromiseRejectedResult).reason)
        )
        loadingError.value =
            failed.length === results.length
                ? '数据加载失败，请重试'
                : '部分数据加载失败，请重试'
    }
    loading.value = false
}

const loadMonthlyData = async (round: number) => {
    const res = await service.datapanel.platformDashboard.productionTrand(getFilterParams())
    if (round !== loadRound) return
    monthlyData.value = (res || []).map(item => ({
        month: item.month,
        count: item.bindProductsCount,
        value: item.bindProductsValue / 10000,
    }))
}

const loadWarningStats = async (round: number) => {
    const res = await service.datapanel.platformDashboard.warningStats(getFilterParams())
    if (round !== loadRound) return
    warningStats.value = res
}

const loadDealerAccStoreRank = async (round: number) => {
    const res = await service.datapanel.platformDashboard.dealerAccStoreRank(getFilterParams())
    if (round !== loadRound) return
    dealerAccStoreRanking.value = (res?.dealerRanking || []).map(item => ({
        ...item,
        dealer: item.dealerName,
        purchaseQty: Math.round(item.totalQuantity),
        inventoryValue: Math.round(item.totalValue),
    }))
}

const loadProductionData = async (round: number) => {
    const res = await service.datapanel.platformDashboard.productionStats(getFilterParams())
    if (round !== loadRound) return
    productionStats.value = res
}

const loadDealerStats = async (round: number) => {
    const res = await service.datapanel.platformDashboard.dealerStats(getFilterParams())
    if (round !== loadRound) return
    dealerStats.value = res
}

const loadStoreData = async (round: number) => {
    const res = await service.datapanel.platformDashboard.storeSaleRank(getFilterParams())
    if (round !== loadRound) return
    storeSalesRanking.value = (res?.storeRanking || []).map(store => ({
        ...store,
        store: store.dealerName,
        salesQty: Math.round(store.totalQuantity),
        salesValue: Math.round(store.totalValue),
    }))
}

watch(selectedBrand, () => {
    loadAllData()
}, { deep: true })

onMounted(async () => {
    await loadBrandList()
    if (!selectedBrand.value || typeof selectedBrand.value !== 'number') {
        loadAllData()
    }
})
</script>

<style lang="scss">
.platform-dashboard {
    padding: 20px;
    background-color: var(--el-bg-color-page);
    min-height: 100vh;
    position: relative;

    .error-message {
        margin-bottom: 20px;
        .el-alert { border-radius: 10px; }
    }

    .section-row {
        margin-bottom: 16px;
        // 列换行时，为折行的卡片行提供纵向间距，避免与上方卡片紧贴
        row-gap: 16px;
    }

    // ====== Card system ======
    .dash-card {
        background: var(--el-bg-color);
        border-radius: 14px;
        border: 1px solid var(--el-border-color-extra-light);
        box-shadow: 0 1px 4px rgba(0, 0, 0, 0.04);
        transition: box-shadow 0.25s ease;
        height: 100%;

        &:hover {
            box-shadow: 0 4px 16px rgba(0, 0, 0, 0.08);
        }

        .el-card__header {
            padding: 18px 24px 0;
            border-bottom: none;
        }

        .card-header {
            display: flex;
            align-items: center;
            justify-content: space-between;
            padding-bottom: 14px;
            border-bottom: 1px solid var(--el-border-color-extra-light);

            .card-title {
                font-size: 15px;
                font-weight: 600;
                color: var(--el-text-color-primary);
            }

            .card-extra {
                display: flex;
                gap: 6px;
            }
        }

        .chart-wrapper {
            padding: 8px 4px 4px;
        }
    }

    .chart-empty {
        display: flex;
        align-items: center;
        justify-content: center;
        height: 340px;
        color: var(--el-text-color-secondary);
        font-size: 14px;
    }

    // ====== Production grid ======
    .production-grid {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 12px;
        padding: 4px 0;

        .prod-block {
            display: flex;
            align-items: center;
            gap: 14px;
            padding: 14px 16px;
            border-radius: 12px;
            background: var(--el-fill-color-lighter);
            transition: background 0.2s;

            &:hover { background: var(--el-fill-color-light); }

            &--full { grid-column: 1 / -1; }

            .prod-block-icon {
                width: 44px;
                height: 44px;
                border-radius: 12px;
                display: flex;
                align-items: center;
                justify-content: center;
                flex-shrink: 0;

                &--primary { background: #eef4ff; color: var(--el-color-primary); }
                &--success { background: #edfaf2; color: var(--el-color-success); }
                &--warning { background: #fef7e8; color: var(--el-color-warning); }
                &--info { background: #f0f2f5; color: var(--el-color-info); }
                &--danger { background: #fef0f0; color: var(--el-color-danger); }
            }

            .prod-block-body {
                flex: 1;
                min-width: 0;
            }

            .prod-block-label {
                font-size: 12px;
                color: var(--el-text-color-secondary);
                margin-bottom: 2px;
            }

            .prod-block-value {
                font-size: 20px;
                font-weight: 700;
                color: var(--el-text-color-primary);
                display: flex;
                align-items: center;
                gap: 8px;
                flex-wrap: wrap;
            }

            .prod-trend {
                font-size: 12px;
                font-weight: 600;
                white-space: nowrap;

                &.up { color: var(--el-color-success); }
                &.down { color: var(--el-color-danger); }
            }
        }
    }

    // ====== Dealer overview ======
    .dealer-overview-card {
        .dealer-grid {
            display: flex;
            flex-direction: column;
            gap: 12px;
            padding: 4px 0;

            .dealer-stat-block {
                display: flex;
                align-items: center;
                gap: 16px;
                padding: 20px;
                border-radius: 12px;
                transition: transform 0.2s;

                &:hover { transform: translateY(-2px); }

                .dealer-stat-icon {
                    width: 52px;
                    height: 52px;
                    border-radius: 50%;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    flex-shrink: 0;
                }

                .dealer-stat-label {
                    font-size: 14px;
                    font-weight: 500;
                    color: var(--el-text-color-secondary);
                }

                .dealer-stat-value {
                    margin-left: auto;
                    font-size: 28px;
                    font-weight: 700;
                    line-height: 1.2;
                }

                &--area {
                    background: linear-gradient(135deg, #eef4ff 0%, #e0eaff 100%);
                    .dealer-stat-icon { background: var(--el-color-primary); color: #fff; }
                    .dealer-stat-value { color: var(--el-color-primary); }
                }

                &--shop {
                    background: linear-gradient(135deg, #f0fdf4 0%, #dcfce7 100%);
                    .dealer-stat-icon { background: var(--el-color-success); color: #fff; }
                    .dealer-stat-value { color: var(--el-color-success); }
                }
            }

            .dealer-ratio {
                display: flex;
                align-items: center;
                justify-content: center;
                gap: 6px;
                padding: 12px;
                background: var(--el-fill-color-light);
                border-radius: 10px;
                font-size: 13px;
                color: var(--el-text-color-secondary);

                strong {
                    font-size: 18px;
                    color: var(--el-color-warning);
                }

                .el-icon { color: var(--el-color-primary); }
            }
        }
    }

    // ====== Filter bar ======
    .filter-container {
        margin-bottom: 20px;

        .filter-card {
            background: var(--el-bg-color);
            border: 1px solid var(--el-border-color-light);
            border-radius: 12px;
            box-shadow: 0 1px 4px rgba(0, 0, 0, 0.04);
        }

        .filter-inner {
            display: flex;
            align-items: center;
            padding: 14px 24px;
            gap: 0;
        }

        .filter-item {
            display: flex;
            align-items: center;
            gap: 10px;

            .filter-item-icon {
                font-size: 16px;
                color: var(--el-color-primary);
            }

            .filter-item-label {
                font-size: 14px;
                font-weight: 500;
                color: var(--el-text-color-regular);
                white-space: nowrap;
            }
        }
    }

    // ====== Responsive ======
    @media (max-width: 768px) {
        padding: 12px;

        .filter-inner {
            flex-direction: column;
            align-items: stretch;
            gap: 12px;

            .filter-item {
                flex-wrap: wrap;
            }
        }

        .production-grid {
            grid-template-columns: 1fr;
        }
    }

    @media (max-width: 480px) {
        padding: 8px;

        .filter-item {
            .el-date-picker { width: 100%; }
        }
    }
}
</style>
