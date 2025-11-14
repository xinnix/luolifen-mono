<template>
    <div class="sold-records-container">

        <!-- 筛选区域 -->
        <div class="filter-section">
            <el-form :inline="true" :model="filterForm" class="filter-form">
                <el-form-item label="品牌">
                    <el-select v-model="filterForm.brandId" placeholder="请选择品牌" clearable filterable
                        style="width: 200px">
                        <el-option v-for="brand in brandOptions" :key="brand.id" :label="brand.name"
                            :value="brand.id" />
                    </el-select>
                </el-form-item>

                <el-form-item label="经销商">
                    <el-select v-model="filterForm.soldDealerId" placeholder="请选择经销商" clearable filterable
                        style="width: 200px">
                        <el-option v-for="dealer in dealerOptions" :key="dealer.id" :label="dealer.name"
                            :value="dealer.id" />
                    </el-select>
                </el-form-item>

                <el-form-item label="产品">
                    <el-select v-model="filterForm.productId" placeholder="请选择产品" clearable filterable remote
                        :remote-method="searchProducts" :loading="productSearchLoading" style="width: 250px">
                        <el-option v-for="product in productOptions" :key="product.id"
                            :label="`${product.name} (${product.catNumber || '无货号'})`" :value="product.id" />
                    </el-select>
                </el-form-item>

                <el-form-item label="售出时间">
                    <el-date-picker v-model="filterForm.dateRange" type="daterange" range-separator="至"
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
                            <div class="stat-label">总销售数量</div>
                            <div class="stat-value">{{ totalStatistics.totalSalesCount || 0 }}</div>
                        </div>
                    </div>
                </el-col>
                <el-col :span="6">
                    <div class="stat-card">
                        <div class="stat-icon value">
                            <el-icon>
                                <money />
                            </el-icon>
                        </div>
                        <div class="stat-content">
                            <div class="stat-label">总销售价值</div>
                            <div class="stat-value">¥{{ formatMoney(totalStatistics.totalSalesValue) }}</div>
                        </div>
                    </div>
                </el-col>
                <el-col :span="6">
                    <div class="stat-card">
                        <div class="stat-icon dealer">
                            <el-icon>
                                <user />
                            </el-icon>
                        </div>
                        <div class="stat-content">
                            <div class="stat-label">经销商数量</div>
                            <div class="stat-value">{{ totalStatistics.dealerCount || 0 }}</div>
                        </div>
                    </div>
                </el-col>
                <el-col :span="6">
                    <div class="stat-card">
                        <div class="stat-icon product">
                            <el-icon>
                                <box />
                            </el-icon>
                        </div>
                        <div class="stat-content">
                            <div class="stat-label">产品类型数</div>
                            <div class="stat-value">{{ totalStatistics.productCount || 0 }}</div>
                        </div>
                    </div>
                </el-col>
            </el-row>
        </div>

        <!-- 数据表格 -->
        <div class="table-section">
            <el-table :data="tableData" v-loading="loading" stripe border max-height="600" class="summary-table">
                <el-table-column type="index" label="序号" width="60" align="center" />

                <el-table-column prop="soldDealerName" label="经销商" min-width="150" show-overflow-tooltip>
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
                        <span class="sales-count">{{ row.salesCount || 0 }}</span>
                    </template>
                </el-table-column>

                <el-table-column prop="unitPrice" label="单价" width="120" align="right" sortable>
                    <template #default="{ row }">
                        <span>¥{{ formatMoney(row.unitPrice) }}</span>
                    </template>
                </el-table-column>

                <el-table-column prop="totalValue" label="总价值" width="150" align="right" sortable>
                    <template #default="{ row }">
                        <span class="total-value">¥{{ formatMoney(row.totalValue) }}</span>
                    </template>
                </el-table-column>

                <el-table-column label="操作" width="100" align="center" fixed="right">
                    <template #default="{ row }">
                        <el-button type="primary" link size="small" @click="handleViewDetail(row)">
                            <el-icon>
                                <view />
                            </el-icon>
                            详情
                        </el-button>
                    </template>
                </el-table-column>
            </el-table>

            <!-- 分页 -->
            <div class="pagination-section">
                <el-pagination v-model:current-page="pagination.page" v-model:page-size="pagination.size"
                    :page-sizes="[10, 20, 50, 100]" :total="pagination.total"
                    layout="total, sizes, prev, pager, next, jumper" @size-change="handleSizeChange"
                    @current-change="handleCurrentChange" />
            </div>
        </div>
    </div>
</template>

<script lang="ts" setup>
import { ref, reactive, onMounted, computed, inject } from 'vue';
import { ElMessage } from 'element-plus';
import {
    Search,
    Refresh,
    DataLine,
    ShoppingCart,
    Money,
    User,
    Box,

} from '@element-plus/icons-vue';
import { useCool } from '/@/cool';

const { service } = useCool();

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
// 经销商选项
const dealerOptions = ref<any[]>([]);
// 产品选项
const productOptions = ref<any[]>([]);
const productSearchLoading = ref(false);

// 总体统计
const totalStatistics = computed(() => {
    if (!tableData.value || tableData.value.length === 0) {
        return {
            totalSalesCount: 0,
            totalSalesValue: 0,
            dealerCount: 0,
            productCount: 0
        };
    }

    const dealerSet = new Set();
    const productSet = new Set();
    let totalCount = 0;
    let totalValue = 0;

    tableData.value.forEach(item => {
        if (item.soldDealerId) {
            dealerSet.add(item.soldDealerId);
        }
        if (item.productId) {
            productSet.add(item.productId);
        }
        totalCount += Number(item.salesCount || 0);
        totalValue += Number(item.totalValue || 0);
    });

    return {
        totalSalesCount: totalCount,
        totalSalesValue: totalValue,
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

// 加载品牌列表
const loadBrands = async () => {
    try {
        const res = await service.brand.brand.list();
        if (res) {
            brandOptions.value = res;
        }
    } catch (error) {
        console.error('加载品牌列表失败:', error);
    }
};

// 加载经销商列表
const loadDealers = async () => {
    try {
        const res = await service.dealer.dealer.list();
        if (res) {
            dealerOptions.value = res;
        }
    } catch (error) {
        console.error('加载经销商列表失败:', error);
    }
};

// 搜索产品
const searchProducts = async (query: string) => {
    if (!query) {
        productOptions.value = [];
        return;
    }

    productSearchLoading.value = true;
    try {
        const res = await service.request({
            url: '/admin/product/product/page',
            method: 'POST',
            data: {
                page: 1,
                size: 20,
                keyWord: query
            }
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
onMounted(() => {
    loadBrands();
    loadDealers();
    loadSummaryData();
});
</script>

<style lang="scss" scoped>
.sold-records-container {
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
    margin-bottom: 20px;

    .stat-card {
        background: white;
        border-radius: 8px;
        padding: 20px;
        display: flex;
        align-items: center;
        box-shadow: 0 2px 4px rgba(0, 0, 0, 0.08);
        transition: all 0.3s ease;

        &:hover {
            transform: translateY(-2px);
            box-shadow: 0 4px 8px rgba(0, 0, 0, 0.12);
        }

        .stat-icon {
            width: 60px;
            height: 60px;
            border-radius: 8px;
            display: flex;
            align-items: center;
            justify-content: center;
            margin-right: 16px;
            background: #ecf5ff;

            .el-icon {
                font-size: 28px;
                color: #409eff;
            }
        }

        .stat-content {
            flex: 1;

            .stat-label {
                font-size: 14px;
                color: #909399;
                margin-bottom: 8px;
            }

            .stat-value {
                font-size: 24px;
                font-weight: bold;
                color: #303133;
            }
        }
    }
}

.table-section {
    background: white;
    border-radius: 8px;
    padding: 20px;
    box-shadow: 0 2px 4px rgba(0, 0, 0, 0.08);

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

        .sales-count {
            font-weight: 500;
            color: #303133;
        }

        .total-value {
            font-weight: 600;
            color: #303133;
        }
    }

    .pagination-section {
        margin-top: 20px;
        display: flex;
        justify-content: flex-end;
    }
}
</style>
