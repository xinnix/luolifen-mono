<template>
  <el-dialog
    v-model="visible"
    title="异常处理"
    width="880px"
    :close-on-click-modal="false"
    destroy-on-close
  >
    <!-- ===== 异常详情 ===== -->
    <el-descriptions :column="1" border v-if="exceptionData">
      <el-descriptions-item label="流转单号">
        {{ exceptionData.transferOrderNumber }}
      </el-descriptions-item>
      <el-descriptions-item label="收货方式">
        {{ receiptModeText }}
      </el-descriptions-item>
      <el-descriptions-item label="上报人">
        {{ exceptionData.reporterName }}
      </el-descriptions-item>
      <el-descriptions-item label="上报时间">
        {{ formatDateTime(exceptionData.reportTime) }}
      </el-descriptions-item>
      <el-descriptions-item label="实际接收数量">
        {{ exceptionData.receivedCount ?? '—' }} 个
      </el-descriptions-item>
      <el-descriptions-item label="异常描述" v-if="exceptionData.description">
        {{ exceptionData.description }}
      </el-descriptions-item>
      <el-descriptions-item label="缺失（未扫到）的码">
        共 {{ missingCount }} 个
        <div v-if="missingCodes.length" class="code-list">
          <el-tag
            v-for="code in missingCodes"
            :key="code"
            size="small"
            class="code-tag"
          >
            {{ code }}
          </el-tag>
        </div>
        <div v-else class="empty-text">无</div>
      </el-descriptions-item>
      <el-descriptions-item label="多出（多扫到）的码">
        共 {{ extraCount }} 个
        <div v-if="extraCodes.length" class="code-list">
          <el-tag
            v-for="code in extraCodes"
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
      <el-descriptions-item label="连箱挂起的整箱" v-if="extraBoxes.length">
        <div class="code-list">
          <el-tag
            v-for="box in extraBoxes"
            :key="box"
            size="small"
            type="warning"
            class="code-tag"
          >
            {{ box }}
          </el-tag>
        </div>
        <div class="box-tip">整箱与箱内码一起挂起；所属码全部处理后箱自动恢复，任一码判给收货方将自动拆箱。</div>
      </el-descriptions-item>

      <!-- 逐码解决记录 -->
      <el-descriptions-item label="逐码处理记录" v-if="resolutionList.length">
        <el-table :data="resolutionList" border stripe size="small" max-height="220">
          <el-table-column label="码值" prop="code" min-width="120" show-overflow-tooltip />
          <el-table-column label="类型" width="70" align="center">
            <template #default="{ row }">
              <el-tag :type="row.type === 'missing' ? 'warning' : 'danger'" size="small">
                {{ row.type === 'missing' ? '缺货' : '多出' }}
              </el-tag>
            </template>
          </el-table-column>
          <el-table-column label="处理方式" min-width="150">
            <template #default="{ row }">
              {{ actionText(row.action, row.type) }}
            </template>
          </el-table-column>
          <el-table-column label="处理人" prop="resolvedBy" width="90" />
          <el-table-column label="处理时间" width="150">
            <template #default="{ row }">
              {{ formatDateTime(row.resolvedAt) }}
            </template>
          </el-table-column>
        </el-table>
      </el-descriptions-item>

      <el-descriptions-item label="异常状态" v-if="resolved">
        <el-tag type="success">已解决</el-tag>
      </el-descriptions-item>
      <el-descriptions-item label="解决备注" v-if="resolved">
        {{ exceptionData.resolveRecord?.resolveRemark || '无' }}
      </el-descriptions-item>
    </el-descriptions>

    <!-- ===== 待处理：逐码解决 ===== -->
    <template v-if="isPending">
      <el-divider content-position="left">待处理清单</el-divider>

      <!-- 连箱挂起的整箱提示 -->
      <el-alert
        v-if="pendingBoxes.length > 0"
        type="warning"
        show-icon
        :closable="false"
        style="margin-bottom: 16px"
      >
        <template #title>
          以下整箱连码挂起：{{ pendingBoxesText }}
          <div class="box-tip-sub">
            所属码全部处理后箱自动恢复（不拆箱）；任一码判给收货方将自动拆箱。
          </div>
        </template>
      </el-alert>

      <el-alert
        v-if="!loading && pending.length === 0"
        title="该转运单已无待处理的产品码"
        type="success"
        show-icon
        :closable="false"
        style="margin-bottom: 16px"
      />

      <template v-if="pending.length > 0">
        <!-- 逐码处理清单 -->
        <el-table :data="pending" border stripe size="small" max-height="360">
          <el-table-column type="index" label="#" width="40" align="center" />
          <el-table-column label="码值" prop="codeValue" min-width="120" show-overflow-tooltip />
          <el-table-column label="类型" width="70" align="center">
            <template #default="{ row }">
              <el-tag :type="row.exceptionType === 'missing' ? 'warning' : 'danger'" size="small">
                {{ row.exceptionType === 'missing' ? '缺货' : '多出' }}
              </el-tag>
            </template>
          </el-table-column>
          <el-table-column label="所属箱" width="130" show-overflow-tooltip>
            <template #default="{ row }">
              <el-tag v-if="codeBoxMap[row.codeValue]" size="small" type="danger">
                {{ codeBoxMap[row.codeValue] }}
              </el-tag>
              <span v-else class="empty-text">—</span>
            </template>
          </el-table-column>
          <el-table-column label="产品" prop="productName" min-width="120" show-overflow-tooltip />
          <el-table-column label="当前位置" prop="currentDealerName" min-width="110" show-overflow-tooltip />
          <el-table-column label="处理方式" min-width="180">
            <template #default="{ row }">
              <el-select
                v-model="resolutions[row.codeValue]"
                placeholder="请选择处理方式"
                clearable
                size="small"
              >
                <template v-if="row.exceptionType === 'missing'">
                  <el-option label="退回发货方" value="back_to_source" />
                  <el-option label="追认到货（收货方）" value="received_at_destination" />
                  <el-option label="确认丢失写销" value="write_off" />
                </template>
                <template v-else>
                  <el-option label="收货方追认接收" value="receive_at_destination" />
                  <el-option label="退回原持有人" value="return_to_owner" />
                </template>
              </el-select>
            </template>
          </el-table-column>
        </el-table>

        <el-form label-width="80px" style="margin-top: 16px">
          <el-form-item label="解决备注">
            <el-input
              v-model="form.remark"
              type="textarea"
              :rows="2"
              placeholder="请输入解决备注(选填)"
              maxlength="500"
              show-word-limit
            />
          </el-form-item>
        </el-form>
      </template>
    </template>

    <template #footer>
      <template v-if="pending.length > 0">
        <el-button @click="handleCancel">取消</el-button>
        <el-button
          type="primary"
          @click="handleSubmit"
          :loading="submitting"
          :disabled="!allResolved"
        >
          确认解决
        </el-button>
      </template>
      <el-button v-else @click="handleClose">关闭</el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue';
import { ElMessage } from 'element-plus';
import { useCool } from '/@/cool';

const props = defineProps<{
  visible: boolean;
  transferData: any;
}>();

const emit = defineEmits(['update:visible', 'success']);

const { service } = useCool();

const visible = computed({
  get: () => props.visible,
  set: (val) => emit('update:visible', val)
});

// ===== 详情（方案A：清单在 receiptMeta 快照；报告/解决记录在 exceptionMeta） =====
// exceptionData 兼容旧/迁移数据（exceptionMeta 携带清单字段时直接可读）
const exceptionData = computed(() => {
  const t = props.transferData || {};
  return { ...(t.exceptionMeta || {}), receiptMeta: t.receiptMeta, exceptionStatus: t.exceptionStatus };
});

const receiptModeText = computed(() => {
  const mode = props.transferData?.receiptMode || exceptionData.value?.receiptMode;
  if (mode === 'scan') return '扫码核验';
  if (mode === 'auto') return '系统自动确认';
  if (mode === 'manual-confirm') return '整单人工确认';
  return '—';
});

const missingCodes = computed(() => {
  const d = exceptionData.value || {};
  return d.receiptMeta?.missingCodes || d.missingCodes || d.underScannedCodes || [];
});
const extraCodes = computed(() => {
  const d = exceptionData.value || {};
  return d.receiptMeta?.extraCodes || d.extraCodes || [];
});
const extraBoxes = computed(() => {
  const d = exceptionData.value || {};
  return d.receiptMeta?.extraBoxes || d.extraBoxes || [];
});
const missingCount = computed(() => {
  const d = exceptionData.value || {};
  return d.missingCount ?? d.underScannedCount ?? missingCodes.value.length;
});
const extraCount = computed(() => {
  const d = exceptionData.value || {};
  return d.extraCount ?? d.extraCodesCount ?? extraCodes.value.length;
});

const resolutionList = computed(() => {
  const resolutions = exceptionData.value?.resolutions || {};
  return Object.entries(resolutions).map(([code, v]: [string, any]) => ({
    code,
    type: v.type,
    action: v.action,
    resolvedBy: v.resolvedBy,
    resolvedAt: v.resolvedAt,
  }));
});

const resolved = computed(() => {
  const d = exceptionData.value || {};
  // 以行的异常状态为准（部分批次 resolveRecord 也会写，不能据此判已解决）；
  // 老数据无 exceptionStatus 时才回退"存在解决记录"
  if (d.exceptionStatus != null) return d.exceptionStatus === 2;
  return !!d.resolveRecord;
});

function actionText(action: string, type: string) {
  if (type === 'missing') {
    if (action === 'back_to_source') return '退回发货方';
    if (action === 'received_at_destination') return '追认到货（收货方）';
    if (action === 'write_off') return '确认丢失写销';
  } else {
    if (action === 'receive_at_destination') return '收货方追认接收';
    if (action === 'return_to_owner') return '退回原持有人';
  }
  return action;
}

function formatDateTime(dateStr: string) {
  if (!dateStr) return '-';
  return new Date(dateStr).toLocaleString('zh-CN');
}

// ===== 待处理解决 =====
const isPending = computed(() => {
  return props.transferData?.exceptionStatus === 1;
});

const submitting = ref(false);
const loading = ref(false);
const pending = ref<any[]>([]);
const pendingBoxes = ref<any[]>([]);
const codeBoxMap = ref<Record<string, string>>({});
const resolutions = reactive<Record<string, string>>({});

const form = reactive({
  remark: ''
});

const allResolved = computed(() => {
  return pending.value.length > 0 && pending.value.every((row: any) => !!resolutions[row.codeValue]);
});

const pendingBoxesText = computed(() => {
  return pendingBoxes.value
    .map((b: any) => `${b.boxCode}${b.remainingCount ? `（剩余${b.remainingCount}个码）` : ''}`)
    .join('、');
});

// 打开弹窗时加载挂起产品码（仅待处理）
watch(
  () => props.visible,
  async (val) => {
    if (!val || !isPending.value) return;
    const transferId = props.transferData?.id;
    if (!transferId) return;
    loading.value = true;
    Object.keys(resolutions).forEach((k) => delete resolutions[k]);
    try {
      const res: any = await service.inventory.transfer.exceptionPendingCodes({
        transferId,
      });
      pending.value = res?.pending || [];
      pendingBoxes.value = res?.pendingBoxes || [];
      // 读挂起快照反查"码 → 所属箱"（不从 relatedBoxCode 推断）
      const map: Record<string, string> = {};
      const extraBoxMap: Record<string, string[]> = res?.extraBoxMap || {};
      for (const [box, codes] of Object.entries(extraBoxMap)) {
        for (const c of codes || []) map[c] = box;
      }
      codeBoxMap.value = map;
    } catch (error: any) {
      ElMessage.error(error.message || '加载挂起产品码失败');
      pending.value = [];
      pendingBoxes.value = [];
    } finally {
      loading.value = false;
    }
  }
);

async function handleSubmit() {
  try {
    submitting.value = true;
    const missingResolutions: any[] = [];
    const extraResolutions: any[] = [];
    for (const row of pending.value) {
      const action = resolutions[row.codeValue];
      if (!action) continue;
      if (row.exceptionType === 'missing') {
        missingResolutions.push({ code: row.codeValue, action });
      } else {
        extraResolutions.push({ code: row.codeValue, action });
      }
    }

    await service.inventory.transfer.resolveException({
      transferId: props.transferData?.id,
      resolveRemark: form.remark,
      missingResolutions,
      extraResolutions,
    });

    ElMessage.success('异常已解决');
    emit('success');
    resetAndClose();
  } catch (error: any) {
    ElMessage.error(error.message || '操作失败');
  } finally {
    submitting.value = false;
  }
}

function handleCancel() {
  resetAndClose();
}

function handleClose() {
  resetAndClose();
}

function resetAndClose() {
  visible.value = false;
  form.remark = '';
  pending.value = [];
  pendingBoxes.value = [];
  codeBoxMap.value = {};
  Object.keys(resolutions).forEach((k) => delete resolutions[k]);
}
</script>

<style scoped>
.code-list {
  margin-top: 8px;
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}

.box-tip {
  font-size: 12px;
  color: #999;
  margin-top: 6px;
  line-height: 1.5;
}

.box-tip-sub {
  font-size: 12px;
  opacity: 0.85;
  margin-top: 4px;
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

:deep(.el-textarea__inner) {
  font-family: inherit;
}
</style>