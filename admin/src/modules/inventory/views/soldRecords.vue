<template>
    <div class="sold-records-container">

        <!-- 筛选区域 -->
        <div class="filter-section">
            <el-form :inline="true" :model="filterForm" class="filter-form">
                <el-form-item v-if="brandOptions.length > 1" label="品牌">
                    <el-select
v-model="filterForm.brandId" placeholder="请选择品牌" clearable filterable
                        style="width: 200px">
                        <el-option
v-for="brand in brandOptions" :key="brand.id" :label="brand.name"
                            :value="brand.id" />
                    </el-select>
                </el-form-item>

                <el-form-item label="门店">
                    <el-select
v-model="filterForm.soldDealerId" placeholder="请选择门店" clearable remote filterable
                        :remote-method="searchStores" :loading="storeLoading" style="width: 220px">
                        <el-option
v-for="store in storeOptions" :key="store.id" :label="store.name" :value="store.id" />
                    </el-select>
                </el-form-item>

                <el-form-item label="产品">
                    <el-select
v-model="filterForm.productId" placeholder="请选择产品" clearable filterable remote
                        :remote-method="searchProducts" :loading="productSearchLoading" style="width: 250px">
                        <el-option
v-for="product in productOptions" :key="product.id"
                            :label="`${product.name} (${product.catNumber || '无货号'})`" :value="product.id" />
                    </el-select>
                </el-form-item>

                <el-form-item label="售出时间">
                    <el-date-picker
v-model="filterForm.dateRange" type="daterange" range-separator="至"
                        start-placeholder="开始日期" end-placeholder="结束日期" style="width: 280px"
                        value-format="YYYY-MM-DD" />
                </el-form-item>


                <el-form-item>
                    <el-button type="primary" @click="handleSearch">
                        <el-icon>
                            <search />
                        </el-icon>
                        查询
                    </el-button>
                    <el-button @click="handleReset">
                        <el-icon>
                            <refresh />
                        </el-icon>
                        重置
                    </el-button>
                    <el-button @click="handleOpenReturnRecords">
                        <el-icon>
                            <refresh-left />
                        </el-icon>
                        退货记录
                    </el-button>
                    <el-button @click="handleExport">
                        <el-icon>
                            <download />
                        </el-icon>
                        导出
                    </el-button>
                </el-form-item>
            </el-form>
        </div>

        <!-- 统计卡片 -->
        <div class="stats-cards">
            <el-row :gutter="16">
                <el-col :span="6">
                    <div class="stat-card">
                        <div class="stat-icon total">
                            <el-icon>
                                <shopping-cart />
                            </el-icon>
                        </div>
                        <div class="stat-content">
                            <div class="stat-item">
                                <span class="stat-label">总销售数量</span>
                                <span class="stat-value">{{ totalStatistics.totalSalesCount || 0 }}</span>
                            </div>
                            <div class="stat-item">
                                <span class="stat-label">总销售价值</span>
                                <span class="stat-value">¥{{ formatMoney(totalStatistics.totalSalesValue) }}</span>
                            </div>
                        </div>
                    </div>
                </el-col>
                <el-col :span="6">
                    <div class="stat-card">
                        <div class="stat-icon net">
                            <el-icon>
                                <data-line />
                            </el-icon>
                        </div>
                        <div class="stat-content">
                            <div class="stat-item">
                                <span class="stat-label">净销售数量</span>
                                <span class="stat-value">{{ totalStatistics.netSalesCount || 0 }}</span>
                            </div>
                            <div class="stat-item">
                                <span class="stat-label">净销售价值</span>
                                <span class="stat-value">¥{{ formatMoney(totalStatistics.netSalesValue) }}</span>
                            </div>
                        </div>
                    </div>
                </el-col>
                <el-col :span="6">
                    <div class="stat-card">
                        <div class="stat-icon return">
                            <el-icon>
                                <refresh-left />
                            </el-icon>
                        </div>
                        <div class="stat-content">
                            <div class="stat-item">
                                <span class="stat-label">退货数量</span>
                                <span class="stat-value">{{ totalStatistics.returnCount || 0 }}</span>
                            </div>
                            <div class="stat-item">
                                <span class="stat-label">退货金额</span>
                                <span class="stat-value">¥{{ formatMoney(totalStatistics.returnValue) }}</span>
                            </div>
                        </div>
                    </div>
                </el-col>
                <el-col :span="6">
                    <div class="stat-card">
                        <div class="stat-icon scope">
                            <el-icon>
                                <box />
                            </el-icon>
                        </div>
                        <div class="stat-content">
                            <div class="stat-item">
                                <span class="stat-label">门店数量</span>
                                <span class="stat-value">{{ totalStatistics.dealerCount || 0 }}</span>
                            </div>
                            <div class="stat-item">
                                <span class="stat-label">产品类型数</span>
                                <span class="stat-value">{{ totalStatistics.productCount || 0 }}</span>
                            </div>
                        </div>
                    </div>
                </el-col>
            </el-row>
        </div>

        <!-- 数据表格:表格区占满剩余高度,表格内部滚动,分页固定可见 -->
        <div class="table-section">
            <div class="summary-table-wrap">
                <el-table :data="tableData" v-loading="loading" stripe border height="100%" class="summary-table">
                <el-table-column type="index" label="序号" width="60" align="center" />

                <el-table-column prop="soldDealerName" label="门店" min-width="150" show-overflow-tooltip>
                    <template #default="{ row }">
                        <div class="dealer-cell">
                            <el-icon class="cell-icon">
                                <user />
                            </el-icon>
                            <span>{{ row.soldDealerName || '-' }}</span>
                        </div>
                    </template>
                </el-table-column>

                <el-table-column prop="brandName" label="品牌" width="120" show-overflow-tooltip>
                    <template #default="{ row }">
                        <el-tag size="small">
                            {{ row.brandName || '-' }}
                        </el-tag>
                    </template>
                </el-table-column>

                <el-table-column prop="productName" label="产品名称" min-width="180" show-overflow-tooltip>
                    <template #default="{ row }">
                        <div class="product-cell">
                            <el-icon class="cell-icon">
                                <box />
                            </el-icon>
                            <span>{{ row.productName || '-' }}</span>
                        </div>
                    </template>
                </el-table-column>

                <el-table-column prop="catNumber" label="货号" width="140" show-overflow-tooltip>
                    <template #default="{ row }">
                        <span>{{ row.catNumber || '-' }}</span>
                    </template>
                </el-table-column>

                <el-table-column prop="salesCount" label="销售数量" width="110" align="center" sortable>
                    <template #default="{ row }">
                        <el-link type="primary" :underline="false" class="count-link" @click="handleOpenLedger(row)">
                            {{ row.salesCount || 0 }}
                        </el-link>
                    </template>
                </el-table-column>

                <el-table-column prop="returnCount" label="退货数量" width="90" align="center" sortable>
                    <template #default="{ row }">
                        <el-link
                            v-if="row.returnCount > 0"
                            type="danger"
                            :underline="false"
                            class="count-link"
                            @click="handleOpenReturnRecords(row)"
                        >
                            {{ row.returnCount }}
                        </el-link>
                        <span v-else class="muted-count">{{ row.returnCount || 0 }}</span>
                    </template>
                </el-table-column>

                <el-table-column prop="netSalesCount" label="净销售数量" width="100" align="center" sortable>
                    <template #default="{ row }">
                        <span class="net-count">{{ row.netSalesCount || 0 }}</span>
                    </template>
                </el-table-column>

                <el-table-column prop="unitPrice" label="单价" width="120" align="right" sortable>
                    <template #default="{ row }">
                        <span>¥{{ formatMoney(row.unitPrice) }}</span>
                    </template>
                </el-table-column>

                <el-table-column prop="totalValue" label="销售总价值" width="130" align="right" sortable>
                    <template #default="{ row }">
                        <span class="total-value">¥{{ formatMoney(row.totalValue) }}</span>
                    </template>
                </el-table-column>

                <el-table-column prop="returnValue" label="退货金额" width="120" align="right" sortable>
                    <template #default="{ row }">
                        <span class="return-value">¥{{ formatMoney(row.returnValue) }}</span>
                    </template>
                </el-table-column>

                <el-table-column prop="netTotalValue" label="净销售价值" width="130" align="right" sortable>
                    <template #default="{ row }">
                        <span class="net-value">¥{{ formatMoney(row.netTotalValue) }}</span>
                    </template>
                </el-table-column>


                </el-table>
            </div>

            <!-- 分页 -->
            <div class="pagination-section">
                <el-pagination
v-model:current-page="pagination.page" v-model:page-size="pagination.size"
                    :page-sizes="[10, 20, 50, 100]" :total="pagination.total"
                    layout="total, sizes, prev, pager, next, jumper" @size-change="handleSizeChange"
                    @current-change="handleCurrentChange" />
            </div>
        </div>

        <!-- 销售流水下钻 -->
        <sales-ledger-dialog
            v-model:visible="ledgerVisible"
            :brand-id="filterForm.brandId"
            :sold-dealer-id="ledgerFilter.soldDealerId"
            :product-id="ledgerFilter.productId"
            :sold-dealer-name="ledgerFilter.soldDealerName"
            :product-name="ledgerFilter.productName"
            :start-time="filterForm.dateRange?.[0]"
            :end-time="filterForm.dateRange?.[1]"
        />

        <!-- 退货明细 -->
        <return-records-dialog
            v-model:visible="returnVisible"
            :brand-id="filterForm.brandId"
            :sold-dealer-id="returnFilter.soldDealerId"
            :product-id="returnFilter.productId"
            :start-time="filterForm.dateRange?.[0]"
            :end-time="filterForm.dateRange?.[1]"
        />
    </div>
</template>

<script lang="ts" setup>
defineOptions({
    // 与菜单路由 /inventory/soldRecords 的 keep-alive 匹配串一致
    name: 'inventory-soldRecords',
});

import { ref, reactive, onMounted, computed, inject, watch } from 'vue';
import { ElMessage } from 'element-plus';
import {
    Search,
    Refresh,
    DataLine,
    ShoppingCart,
    User,
    Box,
    Download,
    RefreshLeft,
} from '@element-plus/icons-vue';
import * as XLSX from 'xlsx';
import { useCool } from '/@/cool';
import { useUserStore } from '../../base/store/user';
import SalesLedgerDialog from '../components/SalesLedgerDialog.vue';
import ReturnRecordsDialog from '../components/ReturnRecordsDialog.vue';

const { service } = useCool();
const user = useUserStore();

// 筛选表单
const filterForm = reactive({
    brandId: undefined,
    soldDealerId: undefined,
    productId: undefined,
    dateRange: [],
    keyword: ''
});

// 表格数据
const tableData = ref<any[]>([]);
const loading = ref(false);

// 分页
const pagination = reactive({
    page: 1,
    size: 20,
    total: 0
});

// 品牌选项
const brandOptions = ref<any[]>([]);
// 门店选项（当前品牌下，动态加载 + 远程搜索）
const storeOptions = ref<any[]>([]);
const storeLoading = ref(false);
// 产品选项
const productOptions = ref<any[]>([]);
const productSearchLoading = ref(false);

// 总体统计
const totalStatistics = computed(() => {
    if (!tableData.value || tableData.value.length === 0) {
        return {
            totalSalesCount: 0,
            totalSalesValue: 0,
            netSalesCount: 0,
            netSalesValue: 0,
            returnCount: 0,
            returnValue: 0,
            dealerCount: 0,
            productCount: 0
        };
    }

    const dealerSet = new Set();
    const productSet = new Set();
    let totalCount = 0;
    let totalValue = 0;
    let netCount = 0;
    let netValue = 0;
    let retCount = 0;
    let retValue = 0;

    tableData.value.forEach(item => {
        if (item.soldDealerId) {
            dealerSet.add(item.soldDealerId);
        }
        if (item.productId) {
            productSet.add(item.productId);
        }
        totalCount += Number(item.salesCount || 0);
        totalValue += Number(item.totalValue || 0);
        netCount += Number(item.netSalesCount || 0);
        netValue += Number(item.netTotalValue || 0);
        retCount += Number(item.returnCount || 0);
        retValue += Number(item.returnValue || 0);
    });

    return {
        totalSalesCount: totalCount,
        totalSalesValue: totalValue,
        netSalesCount: netCount,
        netSalesValue: netValue,
        returnCount: retCount,
        returnValue: retValue,
        dealerCount: dealerSet.size,
        productCount: productSet.size
    };
});

// 加载销售汇总数据
const loadSummaryData = async () => {
    loading.value = true;
    try {
        const params: any = {
            page: pagination.page,
            size: pagination.size
        };

        if (filterForm.brandId) {
            params.brandId = filterForm.brandId;
        }
        if (filterForm.soldDealerId) {
            params.soldDealerId = filterForm.soldDealerId;
        }
        if (filterForm.productId) {
            params.productId = filterForm.productId;
        }
        if (filterForm.dateRange && filterForm.dateRange.length === 2) {
            params.startTime = filterForm.dateRange[0];
            params.endTime = filterForm.dateRange[1];
        }
        if (filterForm.keyword) {
            params.keyword = filterForm.keyword;
        }

        // 调用后端API
        const res = await service.inventory.soldRecords.summary(params);

        if (res && res.list) {
            tableData.value = res.list;
            pagination.total = res.pagination?.total || 0;
        }
    } catch (error) {
        console.error('加载销售汇总数据失败:', error);
        ElMessage.error('加载数据失败');
    } finally {
        loading.value = false;
    }
};

// 加载品牌列表（仅启用品牌，且限定在当前管理员可管理品牌范围内）
const loadBrands = async () => {
    try {
        const res = await service.brand.brand.list({ status: 1 });
        // 按当前管理员可管理品牌过滤下拉选项（参考礼品管理页 goods.vue）
        // 超管 / 未配置 brandIds → 全部品牌；其余仅看本人品牌
        const userBrandIds = (user.info as any)?.brandIds;
        let opts = res || [];
        if (userBrandIds && userBrandIds.length > 0) {
            opts = opts.filter((x: any) => userBrandIds.includes(String(x.id)));
        }
        brandOptions.value = opts;
        // 默认选中第一个可管理品牌，避免首屏展示无权限品牌的数据
        if (brandOptions.value.length > 0) {
            filterForm.brandId = brandOptions.value[0].id;
        }
    } catch (error) {
        console.error('加载品牌列表失败:', error);
    }
};

// 加载当前品牌下的门店列表（动态加载，随品牌联动）
const loadStores = async () => {
    const brandId = filterForm.brandId;
    if (!brandId) {
        storeOptions.value = [];
        return;
    }
    storeLoading.value = true;
    try {
        const res = await service.dealer.dealer.list({
            brandId,
            isStore: 1
        });
        storeOptions.value = res || [];
    } catch (error) {
        console.error('加载门店列表失败:', error);
        storeOptions.value = [];
    } finally {
        storeLoading.value = false;
    }
};

// 远程搜索门店（按名称/编号，限定当前品牌）
const searchStores = async (query: string) => {
    const brandId = filterForm.brandId;
    if (!brandId) {
        storeOptions.value = [];
        return;
    }
    storeLoading.value = true;
    try {
        const params: any = {
            brandId,
            isStore: 1
        };
        if (query) {
            params.keyWord = query;
        }
        const res = await service.dealer.dealer.list(params);
        storeOptions.value = res || [];
    } catch (error) {
        console.error('搜索门店失败:', error);
        storeOptions.value = [];
    } finally {
        storeLoading.value = false;
    }
};

// 品牌变化时：清空已选门店与产品、重载门店选项，并同步刷新汇总列表与统计
watch(() => filterForm.brandId, async (brandId) => {
    filterForm.soldDealerId = undefined;
    filterForm.productId = undefined;
    storeOptions.value = [];
    productOptions.value = [];
    if (brandId) {
        await loadStores();
    }
    loadSummaryData();
});

// 搜索产品（限定当前品牌下；未选品牌时不过滤）
const searchProducts = async (query: string) => {
    if (!query) {
        productOptions.value = [];
        return;
    }

    productSearchLoading.value = true;
    try {
        const data: any = {
            page: 1,
            size: 20,
            keyWord: query
        };
        if (filterForm.brandId) {
            data.brandId = filterForm.brandId;
        }

        const res = await service.request({
            url: '/admin/product/product/page',
            method: 'POST',
            data
        });

        if (res && res.list) {
            productOptions.value = res.list;
        }
    } catch (error) {
        console.error('搜索产品失败:', error);
    } finally {
        productSearchLoading.value = false;
    }
};

// 查询
const handleSearch = () => {
    pagination.page = 1;
    loadSummaryData();
};

// 重置
const handleReset = () => {
    filterForm.brandId = undefined;
    filterForm.soldDealerId = undefined;
    filterForm.productId = undefined;
    filterForm.dateRange = [];
    filterForm.keyword = '';
    pagination.page = 1;
    // 仅一个可管理品牌时选择框已隐藏，重置后固定回该品牌，避免越权看到其它品牌数据
    if (brandOptions.value.length === 1) {
        filterForm.brandId = brandOptions.value[0].id;
    }
    loadSummaryData();
};

// 分页大小改变
const handleSizeChange = (size: number) => {
    pagination.size = size;
    loadSummaryData();
};

// 当前页改变
const handleCurrentChange = (page: number) => {
    pagination.page = page;
    loadSummaryData();
};

// 导出（按当前筛选条件导出全部汇总数据，不局限于当前页）
const handleExport = async () => {
    const params: any = {
        page: 1,
        size: 100000
    };
    if (filterForm.brandId) {
        params.brandId = filterForm.brandId;
    }
    if (filterForm.soldDealerId) {
        params.soldDealerId = filterForm.soldDealerId;
    }
    if (filterForm.productId) {
        params.productId = filterForm.productId;
    }
    if (filterForm.dateRange && filterForm.dateRange.length === 2) {
        params.startTime = filterForm.dateRange[0];
        params.endTime = filterForm.dateRange[1];
    }
    if (filterForm.keyword) {
        params.keyword = filterForm.keyword;
    }

    try {
        const res = await service.inventory.soldRecords.summary(params);
        const rows = res?.list || [];
        if (!rows.length) {
            ElMessage.warning('当前筛选条件下没有可导出的数据');
            return;
        }

        const exportRows = rows.map((item: any, index: number) => ({
            '序号': index + 1,
            '门店': item.soldDealerName || '-',
            '品牌': item.brandName || '-',
            '产品名称': item.productName || '-',
            '货号': item.catNumber || '-',
            '销售数量': item.salesCount || 0,
            '退货数量': item.returnCount || 0,
            '净销售数量': item.netSalesCount || 0,
            '单价(元)': formatMoney(item.unitPrice),
            '销售总价值(元)': formatMoney(item.totalValue),
            '退货金额(元)': formatMoney(item.returnValue),
            '净销售价值(元)': formatMoney(item.netTotalValue),
        }));

        const ws = XLSX.utils.json_to_sheet(exportRows);
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, '销售汇总');

        const now = new Date();
        const dateStr = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`;
        XLSX.writeFile(wb, `销售汇总_${dateStr}.xlsx`);
        ElMessage.success(`导出成功，共 ${rows.length} 条`);
    } catch (error) {
        console.error('导出失败:', error);
        ElMessage.error('导出失败');
    }
};

// 销售流水下钻弹窗
const ledgerVisible = ref(false);
const ledgerFilter = reactive({
    soldDealerId: undefined,
    productId: undefined,
    soldDealerName: '',
    productName: ''
});

// 退货明细弹窗（顶部"退货记录"按钮 / 汇总行"退货数量"链接）
const returnVisible = ref(false);
const returnFilter = reactive({
    soldDealerId: undefined,
    productId: undefined
});

// 打开销售流水：按当前汇总行（门店+产品）下钻逐条售出记录
const handleOpenLedger = (row: any) => {
    ledgerFilter.soldDealerId = row.soldDealerId;
    ledgerFilter.productId = row.productId;
    ledgerFilter.soldDealerName = row.soldDealerName || '';
    ledgerFilter.productName = row.productName || '';
    ledgerVisible.value = true;
};

// 打开退货明细：不带参=按全局筛选；带行=按该行门店+产品预筛选
const handleOpenReturnRecords = (row?: any) => {
    if (row) {
        returnFilter.soldDealerId = row.soldDealerId;
        returnFilter.productId = row.productId;
    } else {
        returnFilter.soldDealerId = filterForm.soldDealerId;
        returnFilter.productId = filterForm.productId;
    }
    returnVisible.value = true;
};

// 查看详情
const handleViewDetail = (row: any) => {
    ElMessage.info('详情功能开发中...');
    // TODO: 实现详情查看功能
};

// 格式化金额(从分转换为元)
const formatMoney = (value: any) => {
    if (!value) return '0.00';
    // 价格存储单位为分,显示时转换为元
    return (Number(value) / 100).toFixed(2);
};

// 初始化
onMounted(async () => {
    // 先加载品牌并确定默认品牌；品牌默认选中会触发 watcher 加载门店选项与汇总数据。
    // 仅在没有任何可管理品牌（brandId 未被自动选中）时才手动加载一次。
    await loadBrands();
    if (!filterForm.brandId) {
        loadSummaryData();
    }
});
</script>

<style lang="scss" scoped>
.sold-records-container {
    // 框架 .app-views 是固定高度 + overflow:hidden 的容器,页面必须全高布局,
    // 否则内容超高会把分页裁剪出可视区
    height: 100%;
    display: flex;
    flex-direction: column;
    overflow: hidden;
    box-sizing: border-box;
    padding: 20px;
    background: #f5f7fa;
}

.page-header {
    margin-bottom: 20px;

    .header-title {
        display: flex;
        align-items: center;
        font-size: 24px;
        font-weight: bold;
        color: #303133;

        .title-icon {
            margin-right: 8px;
            font-size: 28px;
            color: #409eff;
        }
    }
}

.filter-section {
    flex-shrink: 0;
    background: white;
    padding: 20px;
    border-radius: 8px;
    margin-bottom: 20px;
    box-shadow: 0 2px 4px rgba(0, 0, 0, 0.08);

    .filter-form {
        :deep(.el-form-item) {
            margin-bottom: 10px;
        }
    }
}

.stats-cards {
    flex-shrink: 0;
    margin-bottom: 20px;

    .stat-card {
        background: white;
        border-radius: 8px;
        padding: 18px 20px;
        display: flex;
        align-items: center;
        box-shadow: 0 2px 4px rgba(0, 0, 0, 0.08);
        transition: box-shadow 0.2s ease;

        &:hover {
            box-shadow: 0 4px 8px rgba(0, 0, 0, 0.12);
        }

        .stat-icon {
            width: 52px;
            height: 52px;
            border-radius: 8px;
            display: flex;
            align-items: center;
            justify-content: center;
            margin-right: 16px;
            flex-shrink: 0;
            background: #ecf5ff;

            .el-icon {
                font-size: 24px;
                color: #409eff;
            }
        }

        // 净销售（绿）
        .stat-icon.net {
            background: #e1f3d8;

            .el-icon {
                color: #67c23a;
            }
        }

        // 退货（红）
        .stat-icon.return {
            background: #fde2e2;

            .el-icon {
                color: #f56c6c;
            }
        }

        // 门店/产品（中性）
        .stat-icon.scope {
            background: #eef0f4;

            .el-icon {
                color: #7f8794;
            }
        }

        .stat-content {
            flex: 1;
            min-width: 0;

            .stat-item {
                display: flex;
                align-items: baseline;
                justify-content: space-between;

                & + .stat-item {
                    margin-top: 8px;
                }

                .stat-label {
                    font-size: 13px;
                    color: #909399;
                    margin-right: 12px;
                    white-space: nowrap;
                }

                .stat-value {
                    font-size: 18px;
                    font-weight: 600;
                    color: #303133;
                    white-space: nowrap;
                }
            }
        }
    }
}

.table-section {
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
    background: white;
    border-radius: 8px;
    padding: 20px;
    box-shadow: 0 2px 4px rgba(0, 0, 0, 0.08);

    .summary-table-wrap {
        flex: 1;
        min-height: 0;
    }

    .summary-table {

        .dealer-cell,
        .product-cell {
            display: flex;
            align-items: center;

            .cell-icon {
                margin-right: 6px;
                color: #409eff;
            }
        }

        .count-link {
            font-weight: 500;
        }

        .muted-count {
            color: #c0c4cc;
        }

        .net-count {
            font-weight: 500;
            color: #67c23a;
        }

        .total-value {
            font-weight: 600;
            color: #303133;
        }

        .return-value {
            color: #f56c6c;
        }

        .net-value {
            font-weight: 600;
            color: #67c23a;
        }
    }

    .pagination-section {
        flex-shrink: 0;
        margin-top: 20px;
        display: flex;
        justify-content: flex-end;
    }
}
</style>
