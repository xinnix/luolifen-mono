<template>
  <el-dialog
    v-model="visible"
    title="销售流水"
    width="900px"
    :close-on-click-modal="false"
    destroy-on-close
  >
    <div class="ledger-tip" v-if="scopedTitle">当前范围：{{ scopedTitle }}</div>

    <div class="table-section">
      <el-table :data="tableData" v-loading="loading" border stripe max-height="480" size="small">
        <el-table-column type="index" label="序号" width="55" align="center" />
        <el-table-column prop="codeValue" label="码值" min-width="140" show-overflow-tooltip />
        <el-table-column prop="productName" label="产品名称" min-width="140" show-overflow-tooltip />
        <el-table-column prop="catNumber" label="货号" width="110" show-overflow-tooltip />
        <el-table-column prop="soldDealerName" label="原售出门店" min-width="120" show-overflow-tooltip />
        <el-table-column prop="buyerName" label="购买人" min-width="90" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.buyerName || '-' }}
          </template>
        </el-table-column>
        <el-table-column label="售出时间" min-width="110" align="center">
          <template #default="{ row }">
            {{ formatDateTime(row.soldTime) }}
          </template>
        </el-table-column>
        <el-table-column label="退货时间" min-width="110" align="center">
          <template #default="{ row }">
            {{ formatDateTime(row.returnedAt) }}
          </template>
        </el-table-column>
        <el-table-column label="退货状态" width="90" align="center">
          <template #default="{ row }">
            <el-tag :type="row.returnStatus === 1 ? 'danger' : 'success'" size="small">
              {{ row.returnStatus === 1 ? '已退' : '正常' }}
            </el-tag>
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
import { useCool } from '/@/cool';

const props = defineProps<{
  visible: boolean;
  brandId?: any;
  soldDealerId?: any;
  productId?: any;
  soldDealerName?: string;
  productName?: string;
  startTime?: string;
  endTime?: string;
}>();

const emit = defineEmits(['update:visible']);

const { service } = useCool();

const visible = computed({
  get: () => props.visible,
  set: (val) => emit('update:visible', val)
});

// 弹窗标题上的范围说明（下钻场景展示门店+产品）
const scopedTitle = computed(() => {
  const parts: string[] = [];
  if (props.soldDealerName) parts.push(props.soldDealerName);
  if (props.productName) parts.push(props.productName);
  return parts.join(' · ');
});

const tableData = ref<any[]>([]);
const loading = ref(false);
const pagination = reactive({
  page: 1,
  size: 20,
  total: 0
});

// 打开弹窗时加载销售流水
watch(
  () => props.visible,
  (val) => {
    if (val) {
      pagination.page = 1;
      loadData();
    }
  }
);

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

    const res: any = await service.request({
      url: '/admin/inventory/soldRecords/soldPage',
      method: 'POST',
      data: params
    });

    if (res && res.list) {
      tableData.value = res.list;
      pagination.total = res.pagination?.total || 0;
    }
  } catch (error) {
    console.error('加载销售流水失败:', error);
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
.ledger-tip {
  margin-bottom: 12px;
  font-size: 13px;
  color: #909399;
}

.pagination-section {
  margin-top: 16px;
  display: flex;
  justify-content: flex-end;
}
</style>