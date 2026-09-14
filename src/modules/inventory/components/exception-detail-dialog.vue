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
      <el-descriptions-item label="缺失箱码" v-if="missingBoxItems.length">
        <div class="code-list">
          <el-tag
            v-for="box in missingBoxItems"
            :key="box.boxCode"
            size="small"
            type="warning"
            class="code-tag"
          >
            {{ box.boxCode }}（含 {{ box.members.length }} 个产品码）
          </el-tag>
        </div>
        <div class="box-tip">整箱未被扫描：箱按原子单位挂起，解决时整箱一键处理，箱内码全部处理后箱自动复原。</div>
      </el-descriptions-item>
      <el-descriptions-item label="缺失产品码">
        共 {{ missingSingleCodes.length }} 个
        <div v-if="missingSingleCodes.length" class="code-list">
          <el-tag
            v-for="code in missingSingleCodes"
            :key="code"
            size="small"
            type="warning"
            class="code-tag"
          >
            {{ code }}
          </el-tag>
        </div>
        <div v-else class="empty-text">无</div>
      </el-descriptions-item>
      <el-descriptions-item label="多出箱码" v-if="extraBoxItems.length">
        <div class="code-list">
          <el-tag
            v-for="box in extraBoxItems"
            :key="box.boxCode"
            size="small"
            type="danger"
            class="code-tag"
          >
            {{ box.boxCode }}<template v-if="box.members.length">（含 {{ box.members.length }} 个产品码）</template>
          </el-tag>
        </div>
        <div class="box-tip">整箱与箱内码一起挂起；所属码全部处理后箱自动恢复，任一码判给收货方将自动拆箱。</div>
      </el-descriptions-item>
      <el-descriptions-item label="多出产品码">
        共 {{ extraSingleCodes.length }} 个
        <div v-if="extraSingleCodes.length" class="code-list">
          <el-tag
            v-for="code in extraSingleCodes"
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

      <!-- 箱码处理记录：按「箱 + 处理方式」聚合，整箱一键处理即一行 -->
      <el-descriptions-item label="箱码处理记录" v-if="boxResolutionRows.length">
        <el-table :data="boxResolutionRows" border stripe size="small" max-height="220">
          <el-table-column label="箱码" prop="boxCode" min-width="130" show-overflow-tooltip />
          <el-table-column label="类型" width="90" align="center">
            <template #default="{ row }">
              <el-tag :type="row.kind === 'missing' ? 'warning' : 'danger'" size="small">
                {{ row.kind === 'missing' ? '缺失箱码' : '多出箱码' }}
              </el-tag>
            </template>
          </el-table-column>
          <el-table-column label="处理方式" min-width="150">
            <template #default="{ row }">
              {{ actionText(row.action, row.type) }}
            </template>
          </el-table-column>
          <el-table-column label="处理码数" width="90" align="center">
            <template #default="{ row }">{{ row.count }} 个</template>
          </el-table-column>
          <el-table-column label="处理人" prop="resolvedBy" width="90" />
          <el-table-column label="处理时间" width="150">
            <template #default="{ row }">
              {{ formatDateTime(row.resolvedAt) }}
            </template>
          </el-table-column>
        </el-table>
      </el-descriptions-item>

      <!-- 产品码处理记录：不属于任何箱的散件码 -->
      <el-descriptions-item label="产品码处理记录" v-if="singleResolutionRows.length">
        <el-table :data="singleResolutionRows" border stripe size="small" max-height="220">
          <el-table-column label="码值" prop="code" min-width="120" show-overflow-tooltip />
          <el-table-column label="类型" width="100" align="center">
            <template #default="{ row }">
              <el-tag :type="row.type === 'missing' ? 'warning' : 'danger'" size="small">
                {{ row.type === 'missing' ? '缺失产品码' : '多出产品码' }}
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

      <!-- 箱码待处理：整箱按一个单位处理，选一次即填充箱内全部待处理码 -->
      <template v-if="pendingBoxRows.length > 0">
        <div class="pending-group-title">
          箱码（{{ pendingBoxRows.length }}）
          <span class="group-tip">整箱按一个单位处理，选择后自动填充箱内全部待处理码</span>
        </div>
        <el-table :data="pendingBoxRows" border stripe size="small" max-height="240">
          <el-table-column type="index" label="#" width="40" align="center" />
          <el-table-column label="箱码" prop="boxCode" min-width="140" show-overflow-tooltip />
          <el-table-column label="类型" width="90" align="center">
            <template #default="{ row }">
              <el-tag :type="row.kind === 'missing' ? 'warning' : 'danger'" size="small">
                {{ row.kind === 'missing' ? '缺失箱码' : '多出箱码' }}
              </el-tag>
            </template>
          </el-table-column>
          <el-table-column label="剩余码数" width="90" align="center">
            <template #default="{ row }">
              {{ row.remainingCount }} / {{ row.totalCount }}
            </template>
          </el-table-column>
          <el-table-column label="产品" prop="productName" min-width="110" show-overflow-tooltip />
          <el-table-column label="处理方式" min-width="200">
            <template #default="{ row }">
              <el-select
                v-model="boxActions[row.boxCode]"
                placeholder="请选择整箱处理方式"
                clearable
                size="small"
                @change="(val: string) => applyBoxAction(row, val)"
              >
                <template v-if="row.kind === 'missing'">
                  <el-option label="整箱退回发货方" value="back_to_source" />
                  <el-option
                    label="整箱追认到货（收货方）"
                    value="received_at_destination"
                  />
                  <el-option label="整箱确认丢失写销" value="write_off" />
                </template>
                <template v-else>
                  <el-option
                    label="收货方接收（自动拆箱）"
                    value="receive_at_destination"
                  />
                  <el-option label="退回原持有人" value="return_to_owner" />
                </template>
              </el-select>
            </template>
          </el-table-column>
        </el-table>
      </template>

      <!-- 产品码待处理：箱内码归箱处理，不重复出现在此处 -->
      <template v-if="pendingSingleRows.length > 0">
        <div class="pending-group-title">产品码（{{ pendingSingleRows.length }}）</div>
        <el-table :data="pendingSingleRows" border stripe size="small" max-height="360">
          <el-table-column type="index" label="#" width="40" align="center" />
          <el-table-column label="码值" prop="codeValue" min-width="120" show-overflow-tooltip />
          <el-table-column label="类型" width="100" align="center">
            <template #default="{ row }">
              <el-tag :type="row.exceptionType === 'missing' ? 'warning' : 'danger'" size="small">
                {{ row.exceptionType === 'missing' ? '缺失产品码' : '多出产品码' }}
              </el-tag>
            </template>
          </el-table-column>
          <el-table-column label="产品" prop="productName" min-width="110" show-overflow-tooltip />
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
      </template>

      <el-alert
        v-if="!loading && pendingBoxRows.length === 0 && pendingSingleRows.length === 0"
        title="该转运单已无待处理的码"
        type="success"
        show-icon
        :closable="false"
        style="margin-bottom: 16px"
      />

      <el-form
        v-if="pendingBoxRows.length > 0 || pendingSingleRows.length > 0"
        label-width="80px"
        style="margin-top: 16px"
      >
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

    <template #footer>
      <template v-if="pending.length > 0">
        <el-button @click="handleCancel">取消</el-button>
        <el-button
          type="primary"
          @click="handleSubmit"
          :loading="submitting"
          :disabled="!hasAnyResolved"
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
// 缺失整箱快照（箱→箱内码）：整箱未扫码时由后端落盘，老数据为空
const missingBoxList = computed<Record<string, string[]>>(() => {
  const d = exceptionData.value || {};
  return d.receiptMeta?.missingBoxMap || d.missingBoxMap || {};
});
// 多出连箱挂起快照（箱→挂起内码）：多出箱码 / 多出产品码的归属依据
const extraBoxList = computed<Record<string, string[]>>(() => {
  const d = exceptionData.value || {};
  return d.receiptMeta?.extraBoxMap || d.extraBoxMap || {};
});

// 箱码明细（详情展示用）
const missingBoxItems = computed(() =>
  Object.entries(missingBoxList.value).map(([boxCode, members]) => ({
    boxCode,
    members: members || []
  }))
);
const extraBoxItems = computed(() => {
  const map = extraBoxList.value;
  // 兼容只有 extraBoxes 数组、没有 extraBoxMap 的老数据
  const boxCodes = Array.from(new Set([...Object.keys(map), ...extraBoxes.value]));
  return boxCodes.map(boxCode => ({
    boxCode,
    members: map[boxCode] || []
  }));
});

// 箱内码集合：这些码归属箱，一律在箱码处处理，不再出现在产品码清单里
const boxMemberCodes = computed(() => {
  const set = new Set<string>();
  Object.values(missingBoxList.value).forEach(members => {
    (members || []).forEach(c => set.add(c));
  });
  Object.values(extraBoxList.value).forEach(members => {
    (members || []).forEach(c => set.add(c));
  });
  return set;
});

const missingSingleCodes = computed(() =>
  missingCodes.value.filter((c: string) => !boxMemberCodes.value.has(c))
);
const extraSingleCodes = computed(() =>
  extraCodes.value.filter((c: string) => !boxMemberCodes.value.has(c))
);

// 逐码解决记录（后端 resolutions 为「码 → 处理记录」）
const resolutionEntries = computed(() =>
  Object.entries(exceptionData.value?.resolutions || {}).map(
    ([code, v]: [string, any]) => ({ code, ...v })
  )
);

// 箱码处理记录：按「箱 + 处理方式」聚合。整箱一键处理时同箱同方式 → 合并成一行；
// 分批用不同方式处理过同一箱时，按方式各出一行，不丢信息
const boxResolutionRows = computed<any[]>(() => {
  const byCode = new Map(resolutionEntries.value.map(r => [r.code, r]));
  const rows: any[] = [];
  const collect = (boxCode: string, kind: string, members: string[]) => {
    const groups = new Map<string, any>();
    for (const code of members) {
      const r: any = byCode.get(code);
      if (!r) continue;
      const g = groups.get(r.action);
      if (g) {
        g.count += 1;
        // 以最晚一次处理作为该行的处理人与时间
        if (String(r.resolvedAt || '') > String(g.resolvedAt || '')) {
          g.resolvedAt = r.resolvedAt;
          g.resolvedBy = r.resolvedBy;
        }
      } else {
        groups.set(r.action, {
          action: r.action,
          type: r.type,
          count: 1,
          resolvedBy: r.resolvedBy,
          resolvedAt: r.resolvedAt
        });
      }
    }
    for (const g of groups.values()) rows.push({ boxCode, kind, ...g });
  };
  Object.entries(missingBoxList.value).forEach(([box, members]) =>
    collect(box, 'missing', members || [])
  );
  Object.entries(extraBoxList.value).forEach(([box, members]) =>
    collect(box, 'extra', members || [])
  );
  return rows;
});

// 产品码处理记录：不属于任何挂起箱的散件码
const singleResolutionRows = computed(() =>
  resolutionEntries.value.filter(r => !boxMemberCodes.value.has(r.code))
);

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
// 多出连箱挂起的整箱（后端 packlog 行，带 remainingCount）
const pendingBoxes = ref<any[]>([]);
// 缺失整箱（箱→箱内码快照现算出的待处理箱，带 remainingCount）
const pendingMissingBoxes = ref<any[]>([]);
const resolutions = reactive<Record<string, string>>({});
// 整箱一键处理的选择（箱码 → 处理方式）
const boxActions = reactive<Record<string, string>>({});

const form = reactive({
  remark: ''
});

// 箱码待处理（缺失箱 + 多出箱合并成一张表，用类型标签区分）
const pendingBoxRows = computed(() => [
  ...pendingMissingBoxes.value.map((b: any) => ({ ...b, kind: 'missing' })),
  ...pendingBoxes.value.map((b: any) => ({ ...b, kind: 'extra' }))
]);

// 产品码待处理：箱内码归箱处理，此处只留散件码，避免与箱码表重复
const pendingSingleRows = computed(() =>
  pending.value.filter((row: any) => !boxMemberCodes.value.has(row.codeValue))
);

// 至少选择一行即可提交：后端逐码校验且支持分批处理，
// 整箱一键处理只填一个箱时无需把整表填满
const hasAnyResolved = computed(() => {
  return pending.value.some((row: any) => !!resolutions[row.codeValue]);
});

// 箱内码 → 处理方式：整箱一键处理时按箱快照填充（快照为准，不从 relatedBoxCode 反推）
function applyBoxAction(row: any, action: string) {
  const members: string[] = row?.members || [];
  if (!members.length) return;
  const memberSet = new Set(members);
  for (const item of pending.value) {
    if (!memberSet.has(item.codeValue)) continue;
    if (action) {
      resolutions[item.codeValue] = action;
    } else {
      delete resolutions[item.codeValue];
    }
  }
}

// 打开弹窗时加载挂起码（仅待处理）
watch(
  () => props.visible,
  async (val) => {
    if (!val || !isPending.value) return;
    const transferId = props.transferData?.id;
    if (!transferId) return;
    loading.value = true;
    Object.keys(resolutions).forEach((k) => delete resolutions[k]);
    Object.keys(boxActions).forEach((k) => delete boxActions[k]);
    try {
      const res: any = await service.inventory.transfer.exceptionPendingCodes({
        transferId,
      });
      pending.value = res?.pending || [];
      pendingBoxes.value = res?.pendingBoxes || [];
      pendingMissingBoxes.value = res?.pendingMissingBoxes || [];
    } catch (error: any) {
      ElMessage.error(error.message || '加载挂起码失败');
      pending.value = [];
      pendingBoxes.value = [];
      pendingMissingBoxes.value = [];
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
  pendingMissingBoxes.value = [];
  Object.keys(resolutions).forEach((k) => delete resolutions[k]);
  Object.keys(boxActions).forEach((k) => delete boxActions[k]);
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

/* 待处理分组标题（箱码 / 产品码两张表之间区隔） */
.pending-group-title {
  font-size: 13px;
  font-weight: 600;
  color: #303133;
  margin: 4px 0 10px;
  display: flex;
  align-items: baseline;
  gap: 10px;
}

.pending-group-title:not(:first-child) {
  margin-top: 18px;
}

.group-tip {
  font-size: 12px;
  font-weight: 400;
  color: #909399;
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