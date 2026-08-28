<template>
    <el-scrollbar>
        <div class="point-shop-dashboard" v-loading="loading">
            <!-- 错误提示 -->
            <div v-if="loadingError" class="error-message">
                <el-alert :title="loadingError" type="error" show-icon :closable="false">
                    <template #default>
                        <el-button type="primary" size="small" @click="loadAllData">重新加载</el-button>
                    </template>
                </el-alert>
            </div>

            <!-- 筛选栏 -->
            <div class="filter-bar">
                <!-- 仅一个可管理品牌时隐藏品牌筛选，避免用户感知多品牌（数据已固定该品牌） -->
                <div v-if="brandOptions.length > 1" class="filter-item">
                    <span class="filter-label">品牌</span>
                    <el-select
v-model="brandId" placeholder="全部品牌" style="width: 160px" :disabled="loading"
                        @change="onFilterChange">
                        <el-option label="全部品牌" :value="0" />
                        <el-option v-for="b in brandOptions" :key="b.value" :label="b.label" :value="b.value" />
                    </el-select>
                </div>
                <div class="filter-item">
                    <el-radio-group v-model="quickRange" size="default" @change="onQuickChange">
                        <el-radio-button :label="7">近7天</el-radio-button>
                        <el-radio-button :label="30">近30天</el-radio-button>
                        <el-radio-button :label="90">近90天</el-radio-button>
                    </el-radio-group>
                </div>
                <div class="filter-item">
                    <el-date-picker
v-model="dateRange" type="daterange" range-separator="至"
                        start-placeholder="开始日期" end-placeholder="结束日期" format="YYYY-MM-DD"
                        value-format="YYYY-MM-DD" size="default" :disabled="loading"
                        :shortcuts="dateShortcuts" @change="onDateChange" />
                </div>
            </div>

            <!-- 4 个核心指标卡 -->
            <el-row :gutter="16" class="metrics-row">
                <el-col v-for="m in metricCards" :key="m.key" :xl="6" :lg="6" :md="12" :xs="24">
                    <el-card class="platform-card metric-card-v">
                        <div class="metric-label">{{ m.label }}</div>
                        <div class="metric-value">
                            {{ (m.data?.value ?? 0).toLocaleString() }}
                            <span class="metric-unit">{{ m.unit }}</span>
                        </div>
                        <div class="metric-trend" :class="trendClass(m.data?.pct)">
                            <span v-if="(m.data?.pct ?? 0) > 0">▲</span>
                            <span v-else-if="(m.data?.pct ?? 0) < 0">▼</span>
                            <span v-else>—</span>
                            <template v-if="(m.data?.pct ?? 0) !== 0">{{ Math.abs(m.data?.pct ?? 0) }}%</template>
                            <template v-else>持平</template>
                            <span class="metric-trend__hint">环比上期</span>
                        </div>
                    </el-card>
                </el-col>
            </el-row>

            <!-- 兑换趋势 + 订单状态分布 -->
            <el-row :gutter="16" class="charts-row">
                <el-col :xl="16" :lg="16" :md="24" :xs="24">
                    <el-card class="platform-card chart-card">
                        <div class="platform-card__header">
                            <h3 class="title">兑换趋势</h3>
                            <div class="extra"><el-tag size="small" type="info">每日</el-tag></div>
                        </div>
                        <div class="platform-card__content">
                            <v-chart :option="trendOption" autoresize style="height: 320px; width: 100%;" />
                        </div>
                    </el-card>
                </el-col>
                <el-col :xl="8" :lg="8" :md="24" :xs="24">
                    <el-card class="platform-card chart-card">
                        <div class="platform-card__header">
                            <h3 class="title">订单状态分布</h3>
                        </div>
                        <div class="platform-card__content">
                            <v-chart :option="statusOption" autoresize style="height: 320px; width: 100%;" />
                        </div>
                    </el-card>
                </el-col>
            </el-row>

            <!-- 品牌对比（仅"全部品牌"时） -->
            <el-row v-if="brandId === 0" :gutter="16" class="brand-row">
                <el-col :span="24">
                    <el-card class="platform-card table-card">
                        <div class="platform-card__header">
                            <h3 class="title">各品牌兑换对比</h3>
                        </div>
                        <div class="platform-card__content">
                            <el-table :data="brandCompare" size="small" stripe>
                                <el-table-column type="index" label="#" width="56" />
                                <el-table-column prop="brandName" label="品牌" min-width="140" />
                                <el-table-column label="兑换订单数" min-width="120">
                                    <template #default="{ row }">
                                        {{ row.orderCount.toLocaleString() }}
                                        <span class="pct-tag">({{ row.orderPct }}%)</span>
                                    </template>
                                </el-table-column>
                                <el-table-column prop="userCount" label="兑换用户数" min-width="120">
                                    <template #default="{ row }">
                                        {{ row.userCount.toLocaleString() }}
                                    </template>
                                </el-table-column>
                                <el-table-column label="消耗积分" min-width="140">
                                    <template #default="{ row }">
                                        {{ row.totalPoints.toLocaleString() }}
                                        <span class="pct-tag">({{ row.pointsPct }}%)</span>
                                    </template>
                                </el-table-column>
                            </el-table>
                        </div>
                    </el-card>
                </el-col>
            </el-row>

            <!-- 热门兑换商品 Top10 -->
            <el-row :gutter="16" class="table-row">
                <el-col :span="24">
                    <el-card class="platform-card table-card">
                        <div class="platform-card__header">
                            <h3 class="title">热门兑换商品 Top10</h3>
                            <div class="extra">
                                <el-tag size="small" type="info">按兑换次数</el-tag>
                            </div>
                        </div>
                        <div class="platform-card__content">
                            <el-table :data="hotGoods" size="small" stripe>
                                <el-table-column type="index" label="#" width="56" />
                                <el-table-column label="商品" min-width="260">
                                    <template #default="{ row }">
                                        <div class="goods-cell">
                                            <el-image
:src="row.goodsImage" fit="cover"
                                                style="width: 40px; height: 40px; border-radius: 6px"
                                                :preview-src-list="row.goodsImage ? [row.goodsImage] : []"
                                                preview-teleported hide-on-click-once>
                                                <template #error>
                                                    <div class="goods-img-fallback">无图</div>
                                                </template>
                                            </el-image>
                                            <span class="goods-name">{{ row.goodsName }}</span>
                                        </div>
                                    </template>
                                </el-table-column>
                                <el-table-column label="兑换次数" width="110">
                                    <template #default="{ row }">
                                        {{ row.exchangeCount.toLocaleString() }}
                                    </template>
                                </el-table-column>
                                <el-table-column label="兑换件数" width="110">
                                    <template #default="{ row }">
                                        {{ row.goodsQty.toLocaleString() }}
                                    </template>
                                </el-table-column>
                                <el-table-column label="消耗积分" width="130">
                                    <template #default="{ row }">
                                        {{ row.totalPoints.toLocaleString() }}
                                    </template>
                                </el-table-column>
                                <el-table-column label="剩余库存" width="110">
                                    <template #default="{ row }">
                                        <span v-if="row.currentStock === null" class="stock-na">--</span>
                                        <span
v-else
                                            :class="{ 'stock-low': row.currentStock < 10 }">
                                            {{ row.currentStock.toLocaleString() }}
                                        </span>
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
import { ref, computed, watch, onMounted } from 'vue';
import VChart from 'vue-echarts';
import { use } from 'echarts/core';
import { CanvasRenderer } from 'echarts/renderers';
import { LineChart, PieChart, BarChart } from 'echarts/charts';
import {
    GridComponent,
    TooltipComponent,
    LegendComponent,
} from 'echarts/components';
import { service } from '/@/cool';
import { useUserStore } from '../../base/store/user';

const user = useUserStore();

use([
    CanvasRenderer,
    LineChart,
    PieChart,
    BarChart,
    GridComponent,
    TooltipComponent,
    LegendComponent,
]);

defineOptions({ name: 'point-shop-dashboard' });

// ===== 筛选状态 =====
const brandId = ref<number>(0); // 0 = 全部品牌；onMounted 默认选中第一个具体品牌
const quickRange = ref<number>(30);
const brandList = ref<any[]>([]);

/**
 * 按当前管理员可管理品牌过滤下拉选项（参考礼品管理页 goods.vue）
 * 超管 / 未配置 brandIds → 全部品牌；其余仅看本人品牌
 */
function buildBrandOptions() {
    const userBrandIds = (user.info as any)?.brandIds;
    let opts = brandList.value.map((x: any) => ({
        label: x.name,
        value: x.id,
    }));
    if (userBrandIds && userBrandIds.length > 0) {
        opts = opts.filter((x: any) =>
            userBrandIds.includes(String(x.value))
        );
    }
    return opts;
}

const buildRange = (days: number): [string, string] => {
    const pad = (n: number) => String(n).padStart(2, '0');
    const fmt = (d: Date) =>
        `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    const end = new Date();
    const start = new Date();
    start.setDate(start.getDate() - (days - 1));
    return [fmt(start), fmt(end)];
};
const dateRange = ref<any>(buildRange(30));

const dateShortcuts = [
    {
        text: '近7天',
        value: () => buildRange(7),
    },
    {
        text: '近30天',
        value: () => buildRange(30),
    },
    {
        text: '近90天',
        value: () => buildRange(90),
    },
];

const onQuickChange = (val: any) => {
    const n = Number(val);
    if (n > 0) {
        dateRange.value = buildRange(n);
        loadAllData();
    }
};
const onDateChange = (val: any) => {
    quickRange.value = 0; // 自定义日期，取消快选高亮（无 label=0 的按钮）
    dateRange.value = val;
    loadAllData();
};
const onFilterChange = () => loadAllData();

// ===== 数据状态 =====
interface Metric {
    value: number;
    prev: number;
    pct: number;
}
interface OverviewData {
    metrics: {
        orderCount: Metric;
        userCount: Metric;
        totalPoints: Metric;
        goodsCount: Metric;
    };
    statusDist: { status: number; label: string; count: number }[];
}
interface TrendData {
    dates: string[];
    orderCount: number[];
    points: number[];
}
interface HotGoodsItem {
    goodsId: number;
    goodsName: string;
    goodsImage: string;
    exchangeCount: number;
    goodsQty: number;
    totalPoints: number;
    currentStock: number | null;
}
interface BrandCompareItem {
    brandId: number;
    brandName: string;
    orderCount: number;
    userCount: number;
    totalPoints: number;
    orderPct: number;
    pointsPct: number;
}

const loading = ref(false);
const loadingError = ref<string | null>(null);
const overview = ref<OverviewData | null>(null);
const trend = ref<TrendData>({ dates: [], orderCount: [], points: [] });
const hotGoods = ref<HotGoodsItem[]>([]);
const brandCompare = ref<BrandCompareItem[]>([]);

const brandOptions = computed(() => buildBrandOptions());

const metricCards = computed(() => [
    { key: 'orderCount', label: '兑换订单数', unit: '单', data: overview.value?.metrics.orderCount },
    { key: 'userCount', label: '兑换用户数', unit: '人', data: overview.value?.metrics.userCount },
    { key: 'totalPoints', label: '消耗积分', unit: '分', data: overview.value?.metrics.totalPoints },
    { key: 'goodsCount', label: '兑换商品件数', unit: '件', data: overview.value?.metrics.goodsCount },
]);

const trendClass = (pct?: number) => {
    const p = pct ?? 0;
    if (p > 0) return 'up';
    if (p < 0) return 'down';
    return 'flat';
};

// ===== 图表配置 =====
const trendOption = computed(() => ({
    tooltip: { trigger: 'axis' },
    legend: { data: ['兑换订单数', '消耗积分'] },
    grid: { left: 48, right: 56, top: 40, bottom: 32 },
    xAxis: {
        type: 'category',
        data: trend.value.dates,
        axisLabel: {
            formatter: (v: string) => v.slice(5), // MM-DD
        },
    },
    yAxis: [
        { type: 'value', name: '订单数' },
        { type: 'value', name: '积分' },
    ],
    series: [
        {
            name: '兑换订单数',
            type: 'line',
            smooth: true,
            data: trend.value.orderCount,
        },
        {
            name: '消耗积分',
            type: 'bar',
            yAxisIndex: 1,
            data: trend.value.points,
            itemStyle: { opacity: 0.45 },
        },
    ],
}));

const statusOption = computed(() => {
    const data = (overview.value?.statusDist || [])
        .filter(s => s.count > 0)
        .map(s => ({ name: s.label, value: s.count }));
    return {
        tooltip: { trigger: 'item', formatter: '{b}: {c} ({d}%)' },
        legend: { bottom: 0, type: 'scroll' },
        series: [
            {
                type: 'pie',
                radius: ['45%', '70%'],
                center: ['50%', '45%'],
                avoidLabelOverlap: true,
                label: { show: false },
                emphasis: {
                    label: { show: true, fontWeight: 'bold' },
                },
                data,
            },
        ],
    };
});

// ===== 数据加载 =====
const loadAllData = async () => {
    loading.value = true;
    loadingError.value = null;
    try {
        const [startDate, endDate] = dateRange.value || [];
        const params = {
            brandId: brandId.value,
            startDate,
            endDate,
        };
        const tasks = [
            service.datapanel.pointShopDashboard
                .overview(params)
                .then((r: OverviewData) => {
                    overview.value = r;
                }),
            service.datapanel.pointShopDashboard
                .trend(params)
                .then((r: TrendData) => {
                    trend.value = r;
                }),
            service.datapanel.pointShopDashboard
                .hotGoods({ ...params, limit: 10 })
                .then((r: { list: HotGoodsItem[] }) => {
                    hotGoods.value = r.list || [];
                }),
        ];
        if (brandId.value === 0) {
            tasks.push(
                service.datapanel.pointShopDashboard
                    .brandCompare(params)
                    .then((r: { list: BrandCompareItem[] }) => {
                        brandCompare.value = r.list || [];
                    })
            );
        } else {
            brandCompare.value = [];
        }
        await Promise.all(tasks);
    } catch (e) {
        console.error('积分商城看板数据加载失败:', e);
        loadingError.value = '数据加载失败，请重试';
    } finally {
        loading.value = false;
    }
};

onMounted(async () => {
    try {
        brandList.value = await service.brand.brand.list({ status: 1 });
    } catch (e) {
        console.error('品牌列表加载失败:', e);
    }
    // 默认选中第一个具体品牌（参考礼品管理页）
    // 切换会触发 watch(brandId) 完成首次加载；无可管理品牌时保持 0 并手动加载
    const opts = buildBrandOptions();
    if (opts.length > 0) {
        brandId.value = opts[0].value;
    } else {
        await loadAllData();
    }
});

// 品牌切换由 @change 触发；dateRange 变化由 onDateChange/onQuickChange 触发
watch(brandId, () => loadAllData());
</script>

<style lang="scss">
@import '../components/dealer/_card-styles.scss';

.point-shop-dashboard {
    padding: 20px;
    background-color: var(--el-bg-color-page);
    min-height: 100vh;

    .error-message {
        margin-bottom: 20px;

        .el-alert {
            border-radius: 8px;
        }
    }

    .filter-bar {
        background: var(--el-bg-color);
        border-radius: 12px;
        border: 1px solid var(--el-border-color-extra-light);
        box-shadow: 0 2px 8px rgba(0, 0, 0, 0.06);
        padding: 16px 20px;
        margin-bottom: 20px;
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 20px;

        .filter-item {
            display: flex;
            align-items: center;
            gap: 8px;
        }

        .filter-label {
            font-size: 14px;
            color: var(--el-text-color-regular);
        }
    }

    .metrics-row {
        margin-bottom: 20px;
    }

    .charts-row,
    .brand-row,
    .table-row {
        margin-bottom: 20px;
    }

    // 垂直指标卡
    .metric-card-v {
        .el-card__body {
            padding: 20px 24px;
            display: flex;
            flex-direction: column;
            gap: 8px;
        }

        .metric-label {
            font-size: 14px;
            color: var(--el-text-color-regular);
        }

        .metric-value {
            font-size: 28px;
            font-weight: 600;
            color: var(--el-color-primary);
            line-height: 1.2;

            .metric-unit {
                font-size: 14px;
                font-weight: 400;
                color: var(--el-text-color-secondary);
                margin-left: 4px;
            }
        }

        .metric-trend {
            font-size: 13px;
            display: inline-flex;
            align-items: center;
            gap: 4px;
            font-weight: 500;

            &__hint {
                font-size: 12px;
                color: var(--el-text-color-placeholder);
                font-weight: 400;
                margin-left: 4px;
            }

            &.up {
                color: var(--el-color-success);
            }

            &.down {
                color: var(--el-color-danger);
            }

            &.flat {
                color: var(--el-text-color-secondary);
            }
        }
    }

    .goods-cell {
        display: flex;
        align-items: center;
        gap: 10px;

        .goods-name {
            color: var(--el-text-color-primary);
        }
    }

    .goods-img-fallback {
        width: 40px;
        height: 40px;
        border-radius: 6px;
        background: var(--el-fill-color-light);
        color: var(--el-text-color-placeholder);
        font-size: 12px;
        display: flex;
        align-items: center;
        justify-content: center;
    }

    .pct-tag {
        color: var(--el-text-color-secondary);
        font-size: 12px;
        margin-left: 2px;
    }

    .stock-low {
        color: var(--el-color-danger);
        font-weight: 500;
    }

    .stock-na {
        color: var(--el-text-color-placeholder);
    }
}
</style>
