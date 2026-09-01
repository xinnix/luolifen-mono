<template>
  <el-dialog
    v-model="visible"
    title="退货记录"
    width="1000px"
    :close-on-click-modal="false"
    destroy-on-close
  >
    <div class="filter-row">
      <el-input
        v-model="keyword"
        placeholder="搜索码值 / 产品 / 购买人 / 门店"
        clearable
        style="width: 260px"
        @keyup.enter="handleSearch"
      />
      <el-button type="primary" @click="handleSearch">
        <el-icon><search /></el-icon>
        查询
      </el-button>
    </div>

    <div class="table-section">
      <el-table :data="tableData" v-loading="loading" border stripe max-height="480" size="small">
        <el-table-column type="index" label="序号" width="55" align="center" />
        <el-table-column prop="returnOrderNumber" label="退货单号" min-width="130" show-overflow-tooltip />
        <el-table-column prop="codeValue" label="码值" min-width="130" show-overflow-tooltip />
        <el-table-column prop="productName" label="产品名称" min-width="120" show-overflow-tooltip />
        <el-table-column prop="catNumber" label="货号" width="100" show-overflow-tooltip />
        <el-table-column prop="soldDealerName" label="原售出门店" min-width="110" show-overflow-tooltip />
        <el-table-column prop="buyerName" label="购买人" min-width="80" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.buyerName || '-' }}
          </template>
        </el-table-column>
        <el-table-column prop="recommenderName" label="推荐人" min-width="80" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.recommenderName || '-' }}
          </template>
        </el-table-column>
        <el-table-column label="原售出时间" width="115" align="center">
          <template #default="{ row }">
            {{ formatDateTime(row.soldTime) }}
          </template>
        </el-table-column>
        <el-table-column label="退货时间" width="115" align="center">
          <template #default="{ row }">
            {{ formatDateTime(row.createTime) }}
          </template>
        </el-table-column>
        <el-table-column label="质量问题" width="80" align="center">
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
              <span class="reclaim-split">（购{{ row.reclaimedPurchasePoints ?? 0 }} / 销{{ row.reclaimedSalePoints ?? 0 }}）</span>
            </template>
            <span v-else class="reclaim-none">—</span>
          </template>
        </el-table-column>
        <el-table-column prop="operatorName" label="操作人" min-width="80" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.operatorName || '-' }}
          </template>
        </el-table-column>
        <el-table-column prop="remark" label="备注" min-width="100" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.remark || '-' }}
          </template>
        </el-table-column>
      </el-table>

      <div class="pagination-section">
        <el-pagination
          v-model:current-page="pagination.page"
          v-model:page-size="pagination.size"
          :page-sizes="[10, 20, 50, 100]"
          :total="pagination.total"
          layout="total, sizes, prev, pager, next, jumper"
          @size-change="loadData"
          @current-change="loadData"
        />
      </div>
    </div>
  </el-dialog>
</template>

<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue';
import { ElMessage } from 'element-plus';
import { Search } from '@element-plus/icons-vue';
import { useCool } from '/@/cool';

const props = defineProps<{
  visible: boolean;
  brandId?: any;
  soldDealerId?: any;
  productId?: any;
  startTime?: string;
  endTime?: string;
}>();

const emit = defineEmits(['update:visible']);

const { service } = useCool();

const visible = computed({
  get: () => props.visible,
  set: (val) => emit('update:visible', val)
});

const keyword = ref('');

const tableData = ref<any[]>([]);
const loading = ref(false);
const pagination = reactive({
  page: 1,
  size: 20,
  total: 0
});

watch(
  () => props.visible,
  (val) => {
    if (val) {
      pagination.page = 1;
      loadData();
    }
  }
);

const handleSearch = () => {
  pagination.page = 1;
  loadData();
};

const loadData = async () => {
  loading.value = true;
  try {
    const params: any = {
      page: pagination.page,
      size: pagination.size
    };
    if (props.brandId) params.brandId = props.brandId;
    if (props.soldDealerId) params.soldDealerId = props.soldDealerId;
    if (props.productId) params.productId = props.productId;
    if (props.startTime && props.endTime) {
      params.startTime = props.startTime;
      params.endTime = props.endTime;
    }
    if (keyword.value) {
      params.keyword = keyword.value;
    }

    const res: any = await service.request({
      url: '/admin/inventory/soldRecords/returnPage',
      method: 'POST',
      data: params
    });

    if (res && res.list) {
      tableData.value = res.list;
      pagination.total = res.pagination?.total || 0;
    }
  } catch (error) {
    console.error('加载退货记录失败:', error);
    ElMessage.error('加载失败');
  } finally {
    loading.value = false;
  }
};

function formatDateTime(dateStr: string) {
  if (!dateStr) return '-';
  return new Date(dateStr).toLocaleString('zh-CN');
}
</script>

<style lang="scss" scoped>
.filter-row {
  margin-bottom: 12px;
  display: flex;
  gap: 10px;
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

.pagination-section {
  margin-top: 16px;
  display: flex;
  justify-content: flex-end;
}
</style>