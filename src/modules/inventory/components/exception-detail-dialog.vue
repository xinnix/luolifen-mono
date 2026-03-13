<template>
  <el-dialog
    v-model="visible"
    title="异常详情"
    width="600px"
    :close-on-click-modal="false"
  >
    <el-descriptions :column="1" border v-if="exceptionData">
      <el-descriptions-item label="流转单号">
        {{ exceptionData.transferOrderNumber }}
      </el-descriptions-item>
      <el-descriptions-item label="上报人">
        {{ exceptionData.reporterName }}
      </el-descriptions-item>
      <el-descriptions-item label="上报时间">
        {{ formatDateTime(exceptionData.reportTime) }}
      </el-descriptions-item>
      <el-descriptions-item label="异常描述" v-if="exceptionData.description">
        {{ exceptionData.description }}
      </el-descriptions-item>
      <el-descriptions-item label="未扫到的码">
        共 {{ exceptionData.underScannedCount || 0 }} 个
        <div v-if="exceptionData.underScannedCodes?.length" class="code-list">
          <el-tag
            v-for="code in exceptionData.underScannedCodes"
            :key="code"
            size="small"
            class="code-tag"
          >
            {{ code }}
          </el-tag>
        </div>
        <div v-else class="empty-text">无</div>
      </el-descriptions-item>
      <el-descriptions-item label="额外扫到的码">
        共 {{ exceptionData.extraCodesCount || 0 }} 个
        <div v-if="exceptionData.extraCodes?.length" class="code-list">
          <el-tag
            v-for="code in exceptionData.extraCodes"
            :key="code"
            size="small"
            type="danger"
            class="code-tag"
          >
            {{ code }}
          </el-tag>
        </div>
        <div v-else class="empty-text">无</div>
      </el-descriptions-item>
      <el-descriptions-item label="异常状态" v-if="exceptionData.resolveRecord">
        <el-tag type="success">已解决</el-tag>
      </el-descriptions-item>
      <el-descriptions-item label="解决人" v-if="exceptionData.resolveRecord">
        {{ exceptionData.resolveRecord.resolverName }}
      </el-descriptions-item>
      <el-descriptions-item label="解决时间" v-if="exceptionData.resolveRecord">
        {{ formatDateTime(exceptionData.resolveRecord.resolveTime) }}
      </el-descriptions-item>
      <el-descriptions-item label="解决备注" v-if="exceptionData.resolveRecord">
        {{ exceptionData.resolveRecord.resolveRemark || '无' }}
      </el-descriptions-item>
    </el-descriptions>
    <template #footer>
      <el-button @click="handleClose">关闭</el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { computed } from 'vue';

const props = defineProps<{
  visible: boolean;
  exceptionData: any;
}>();

const emit = defineEmits(['update:visible']);

const visible = computed({
  get: () => props.visible,
  set: (val) => emit('update:visible', val)
});

function formatDateTime(dateStr: string) {
  if (!dateStr) return '-';
  return new Date(dateStr).toLocaleString('zh-CN');
}

function handleClose() {
  visible.value = false;
}
</script>

<style scoped>
.code-list {
  margin-top: 8px;
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}

.code-tag {
  font-family: 'Monaco', 'Menlo', 'Ubuntu Mono', monospace;
  font-size: 12px;
}

.empty-text {
  color: #909399;
  font-size: 13px;
  margin-top: 4px;
}
</style>
