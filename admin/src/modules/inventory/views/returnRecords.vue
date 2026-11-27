<template>
    <div class="return-records-container">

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
v-model="filterForm.dealerId" placeholder="退货处理门店" clearable remote filterable
                        :remote-method="searchStores" :loading="storeLoading" style="width: 220px">
                        <el-option
v-for="store in storeOptions" :key="store.id" :label="store.name" :value="store.id" />
                    </el-select>
                </el-form-item>

                <el-form-item label="省份">
                    <el-select
v-model="filterForm.province" placeholder="退货门店省份" clearable filterable
                        style="width: 160px">
                        <el-option
v-for="item in provinceOptions" :key="item.province" :label="item.province"
                            :value="item.province" />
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

                <el-form-item label="退货时间">
                    <el-date-picker
v-model="filterForm.dateRange" type="daterange" range-separator="至"
                        start-placeholder="开始日期" end-placeholder="结束日期" style="width: 280px"
                        value-format="YYYY-MM-DD" />
                </el-form-item>

                <el-form-item label="质量问题">
                    <el-select
v-model="filterForm.isQualityIssue" placeholder="全部" clearable style="width: 120px">
                        <el-option label="是" :value="1" />
                        <el-option label="否" :value="0" />
                    </el-select>
                </el-form-item>

                <el-form-item label="状态">
                    <el-select
v-model="filterForm.status" placeholder="全部" clearable style="width: 120px">
                        <el-option label="正常" :value="0" />
                        <el-option label="已撤销" :value="1" />
                    </el-select>
                </el-form-item>

                <el-form-item label="">
                    <el-input
v-model="keyword" placeholder="码值 / 退货单号 / 产品 / 购买人 / 门店" clearable
                        style="width: 260px" @keyup.enter="handleSearch" />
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
                    <el-button @click="handleExport">
                        <el-icon>
                            <download />
                        </el-icon>
                        导出
                    </el-button>
                </el-form-item>
            </el-form>
        </div>

        <!-- 数据表格:表格区占满剩余高度,表格内部滚动,分页固定可见 -->
        <div class="table-section">
            <div class="records-table-wrap">
                <el-table :data="tableData" v-loading="loading" stripe border height="100%" class="records-table">
                <el-table-column
type="index" label="序号" width="60" align="center"
                    :index="indexOffset" />

                <el-table-column prop="returnOrderNumber" label="退货单号" min-width="150" show-overflow-tooltip>
                    <template #default="{ row }">
                        <span>{{ row.returnOrderNumber || '-' }}</span>
                    </template>
                </el-table-column>

                <el-table-column prop="codeValue" label="码值" min-width="140" show-overflow-tooltip />

                <el-table-column prop="brandName" label="品牌" width="100" show-overflow-tooltip>
                    <template #default="{ row }">
                        <el-tag size="small">
                            {{ row.brandName || '-' }}
                        </el-tag>
                    </template>
                </el-table-column>

                <el-table-column prop="productName" label="产品名称" min-width="160" show-overflow-tooltip>
                    <template #default="{ row }">
                        <div class="product-cell">
                            <el-icon class="cell-icon">
                                <box />
                            </el-icon>
                            <span>{{ row.productName || '-' }}</span>
                        </div>
                    </template>
                </el-table-column>

                <el-table-column prop="catNumber" label="货号" width="110" show-overflow-tooltip>
                    <template #default="{ row }">
                        <span>{{ row.catNumber || '-' }}</span>
                    </template>
                </el-table-column>

                <el-table-column prop="dealerName" label="退货门店" min-width="130" show-overflow-tooltip>
                    <template #default="{ row }">
                        <div class="dealer-cell">
                            <el-icon class="cell-icon">
                                <user />
                            </el-icon>
                            <span>{{ row.dealerName || '-' }}</span>
                        </div>
                    </template>
                </el-table-column>

                <el-table-column prop="province" label="省份" width="110" show-overflow-tooltip>
                    <template #default="{ row }">
                        <span>{{ row.province || '-' }}</span>
                    </template>
                </el-table-column>

                <el-table-column prop="buyerName" label="购买人" min-width="90" show-overflow-tooltip>
                    <template #default="{ row }">
                        {{ row.buyerName || '-' }}
                    </template>
                </el-table-column>

                <el-table-column prop="recommenderName" label="推荐人" min-width="90" show-overflow-tooltip>
                    <template #default="{ row }">
                        {{ row.recommenderName || '-' }}
                    </template>
                </el-table-column>

                <el-table-column label="原售出时间" width="115" align="center">
                    <template #default="{ row }">
                        {{ formatDateTime(row.soldTime) }}
                    </template>
                </el-table-column>

                <el-table-column label="退货时间" width="115" align="center" sortable prop="createTime">
                    <template #default="{ row }">
                        {{ formatDateTime(row.createTime) }}
                    </template>
                </el-table-column>

                <el-table-column label="质量问题" width="90" align="center">
                    <template #default="{ row }">
                        <el-tag :type="row.isQualityIssue === 1 ? 'warning' : 'info'" size="small">
                            {{ row.isQualityIssue === 1 ? '是' : '否' }}
                        </el-tag>
                    </template>
                </el-table-column>

                <el-table-column label="回收积分" min-width="130" align="right">
                    <template #default="{ row }">
                        <template v-if="row.isPointsReclaimed">
                            <span class="reclaim-total">{{ row.reclaimedPointsTotal }}</span>
                            <span
class="reclaim-split">（购{{ row.reclaimedPurchasePoints ?? 0 }} /
                                销{{ row.reclaimedSalePoints ?? 0 }}）</span>
                        </template>
                        <span v-else class="reclaim-none">—</span>
                    </template>
                </el-table-column>

                <el-table-column label="状态" width="90" align="center">
                    <template #default="{ row }">
                        <el-tag :type="row.status === 1 ? 'danger' : 'success'" size="small">
                            {{ row.status === 1 ? '已撤销' : '正常' }}
                        </el-tag>
                    </template>
                </el-table-column>

                <el-table-column prop="operatorName" label="操作人" min-width="90" show-overflow-tooltip>
                    <template #default="{ row }">
                        {{ row.operatorName || '-' }}
                    </template>
                </el-table-column>

                <el-table-column prop="remark" label="备注" min-width="110" show-overflow-tooltip>
                    <template #default="{ row }">
                        {{ row.remark || '-' }}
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
    </div>
</template>

<script lang="ts" setup>
defineOptions({
    // 与菜单路由 /inventory/returnRecords 的 keep-alive 匹配串一致
    name: 'inventory-returnRecords',
});

import { ref, reactive, onMounted, watch } from 'vue';
import { ElMessage } from 'element-plus';
import { Search, Refresh, User, Box, Download } from '@element-plus/icons-vue';
import * as XLSX from 'xlsx';
import { useCool } from '/@/cool';
import { useUserStore } from '../../base/store/user';

const { service } = useCool();
const user = useUserStore();

// 筛选表单
const filterForm = reactive({
    brandId: undefined,
    dealerId: undefined,
    province: '',
    productId: undefined,
    dateRange: [],
    isQualityIssue: undefined,
    status: undefined
});

// 关键字（cool 标准 page 用 keyWord 参数模糊匹配 keyWordLikeFields）
const keyword = ref('');

// 表格数据
const tableData = ref<any[]>([]);
const loading = ref(false);

// 分页
const pagination = reactive({
    page: 1,
    size: 20,
    total: 0
});

// 序号跨页连续
const indexOffset = (index: number) => (pagination.page - 1) * pagination.size + index + 1;

// 品牌选项
const brandOptions = ref<any[]>([]);
// 省份选项（退货门店省份，随品牌联动）
const provinceOptions = ref<any[]>([]);
// 门店选项（当前品牌下，动态加载 + 远程搜索）
const storeOptions = ref<any[]>([]);
const storeLoading = ref(false);
// 产品选项
const productOptions = ref<any[]>([]);
const productSearchLoading = ref(false);

// 加载退货记录列表
const loadData = async () => {
    loading.value = true;
    try {
        const params: any = {
            page: pagination.page,
            size: pagination.size
        };

        if (filterForm.brandId) {
            params.brandId = filterForm.brandId;
        }
        if (filterForm.dealerId) {
            params.dealerId = filterForm.dealerId;
        }
        if (filterForm.province) {
            params.province = filterForm.province;
        }
        if (filterForm.productId) {
            params.productId = filterForm.productId;
        }
        if (filterForm.dateRange && filterForm.dateRange.length === 2) {
            params.startTime = filterForm.dateRange[0];
            params.endTime = filterForm.dateRange[1];
        }
        // 0 是合法筛选值（否/正常），仅未选择时不下发
        if (filterForm.isQualityIssue !== undefined && filterForm.isQualityIssue !== null && filterForm.isQualityIssue !== '') {
            params.isQualityIssue = filterForm.isQualityIssue;
        }
        if (filterForm.status !== undefined && filterForm.status !== null && filterForm.status !== '') {
            params.status = filterForm.status;
        }
        if (keyword.value) {
            params.keyWord = keyword.value;
        }

        const res: any = await service.inventory.returnRecords.page(params);

        if (res) {
            tableData.value = res.list || [];
            pagination.total = res.pagination?.total || 0;
        }
    } catch (error) {
        console.error('加载退货记录失败:', error);
        ElMessage.error('加载数据失败');
    } finally {
        loading.value = false;
    }
};

// 加载品牌列表（仅启用品牌，且限定在当前管理员可管理品牌范围内）
const loadBrands = async () => {
    try {
        const res = await service.brand.brand.list({ status: 1 });
        // 按当前管理员可管理品牌过滤下拉选项（同 soldRecords 页）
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

// 加载省份筛选项（与列表口径同源，随品牌联动；EPS 未及时生成时走裸调）
const loadProvinceOptions = async () => {
    try {
        const params: any = {};
        if (filterForm.brandId) {
            params.brandId = filterForm.brandId;
        }
        const res = await service.request({
            url: '/admin/inventory/returnRecords/provinceOptions',
            method: 'POST',
            data: params
        });
        provinceOptions.value = res || [];
    } catch (error) {
        console.error('加载省份选项失败:', error);
        provinceOptions.value = [];
    }
};

// 品牌变化时：清空已选门店、重载门店选项，并刷新列表；省份选项随品牌联动刷新
watch(() => filterForm.brandId, async (brandId) => {
    filterForm.dealerId = undefined;
    storeOptions.value = [];
    if (brandId) {
        await loadStores();
    }
    pagination.page = 1;
    loadData();
    loadProvinceOptions();
});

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
    loadData();
};

// 重置
const handleReset = () => {
    filterForm.brandId = undefined;
    filterForm.dealerId = undefined;
    filterForm.province = '';
    filterForm.productId = undefined;
    filterForm.dateRange = [];
    filterForm.isQualityIssue = undefined;
    filterForm.status = undefined;
    keyword.value = '';
    pagination.page = 1;
    // 仅一个可管理品牌时选择框已隐藏，重置后固定回该品牌，避免越权看到其它品牌数据
    if (brandOptions.value.length === 1) {
        filterForm.brandId = brandOptions.value[0].id;
    }
    loadData();
};

// 分页大小改变
const handleSizeChange = (size: number) => {
    pagination.size = size;
    loadData();
};

// 导出（按当前筛选条件导出全部记录，不局限于当前页）
const handleExport = async () => {
    const params: any = {
        page: 1,
        size: 100000
    };

    if (filterForm.brandId) {
        params.brandId = filterForm.brandId;
    }
    if (filterForm.dealerId) {
        params.dealerId = filterForm.dealerId;
    }
    if (filterForm.province) {
        params.province = filterForm.province;
    }
    if (filterForm.productId) {
        params.productId = filterForm.productId;
    }
    if (filterForm.dateRange && filterForm.dateRange.length === 2) {
        params.startTime = filterForm.dateRange[0];
        params.endTime = filterForm.dateRange[1];
    }
    if (filterForm.isQualityIssue !== undefined && filterForm.isQualityIssue !== null && filterForm.isQualityIssue !== '') {
        params.isQualityIssue = filterForm.isQualityIssue;
    }
    if (filterForm.status !== undefined && filterForm.status !== null && filterForm.status !== '') {
        params.status = filterForm.status;
    }
    if (keyword.value) {
        params.keyWord = keyword.value;
    }

    try {
        const res: any = await service.inventory.returnRecords.page(params);
        const rows = res?.list || [];
        if (!rows.length) {
            ElMessage.warning('当前筛选条件下没有可导出的数据');
            return;
        }

        const exportRows = rows.map((item: any, index: number) => ({
            '序号': index + 1,
            '退货单号': item.returnOrderNumber || '-',
            '码值': item.codeValue || '-',
            '品牌': item.brandName || '-',
            '产品名称': item.productName || '-',
            '货号': item.catNumber || '-',
            '退货门店': item.dealerName || '-',
            '省份': item.province || '-',
            '购买人': item.buyerName || '-',
            '推荐人': item.recommenderName || '-',
            '原售出时间': formatDateTime(item.soldTime),
            '退货时间': formatDateTime(item.createTime),
            '质量问题': item.isQualityIssue === 1 ? '是' : '否',
            '回收积分': item.isPointsReclaimed ? `${item.reclaimedPointsTotal}（购${item.reclaimedPurchasePoints ?? 0}/销${item.reclaimedSalePoints ?? 0}）` : '—',
            '状态': item.status === 1 ? '已撤销' : '正常',
            '操作人': item.operatorName || '-',
            '备注': item.remark || '-'
        }));

        const ws = XLSX.utils.json_to_sheet(exportRows);
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, '退货记录');

        const now = new Date();
        const dateStr = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`;
        XLSX.writeFile(wb, `退货记录_${dateStr}.xlsx`);
        ElMessage.success(`导出成功，共 ${rows.length} 条`);
    } catch (error) {
        console.error('导出失败:', error);
        ElMessage.error('导出失败');
    }
};

// 当前页改变
const handleCurrentChange = (page: number) => {
    pagination.page = page;
    loadData();
};

// 格式化时间
const formatDateTime = (dateStr: string) => {
    if (!dateStr) return '-';
    return new Date(dateStr).toLocaleString('zh-CN');
};

// 初始化
onMounted(async () => {
    // 先加载品牌并确定默认品牌；品牌默认选中会触发 watcher 加载门店选项与列表数据。
    // 仅在没有任何可管理品牌（brandId 未被自动选中）时才手动加载一次。
    await loadBrands();
    if (!filterForm.brandId) {
        loadData();
        loadProvinceOptions();
    }
});
</script>

<style lang="scss" scoped>
.return-records-container {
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

.table-section {
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
    background: white;
    border-radius: 8px;
    padding: 20px;
    box-shadow: 0 2px 4px rgba(0, 0, 0, 0.08);

    .records-table-wrap {
        flex: 1;
        min-height: 0;
    }

    .records-table {

        .dealer-cell,
        .product-cell {
            display: flex;
            align-items: center;

            .cell-icon {
                margin-right: 6px;
                color: #409eff;
            }
        }

        .reclaim-none {
            color: #c0c4cc;
        }

        .reclaim-total {
            font-weight: 600;
            color: #303133;
        }

        .reclaim-split {
            margin-left: 2px;
            font-size: 12px;
            color: #909399;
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
