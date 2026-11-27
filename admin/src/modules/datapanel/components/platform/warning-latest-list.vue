<template>
  <div class="platform-card">
    <div class="platform-card__header">
      <h3 class="title">实时预警</h3>
      <div class="extra">
        <el-select v-model="level" size="small" placeholder="等级" style="width: 120px" @change="loadWarnings">
          <el-option label="全部" value="" />
          <el-option label="紧急" value="urgent" />
          <el-option label="重要" value="high" />
          <el-option label="一般" value="normal" />
        </el-select>
        <el-button size="small" @click="loadWarnings">
          <el-icon><refresh /></el-icon>
        </el-button>
      </div>
    </div>
    <div class="platform-card__content">
      <div class="warning-summary">
        <el-space wrap>
          <el-tag type="danger">紧急：{{ summary.urgentCount }}</el-tag>
          <el-tag type="warning">重要：{{ summary.highCount }}</el-tag>
          <el-tag type="info">一般：{{ summary.normalCount }}</el-tag>
          <el-tag>总计：{{ summary.totalCount }}</el-tag>
        </el-space>
      </div>

      <div class="warning-list">
        <div v-for="w in warnings" :key="w.id" class="warning-item" :class="`warning-${w.level}`">
          <div class="warning-icon">
            <el-icon v-if="w.level === 'urgent'"><warning-filled /></el-icon>
            <el-icon v-else-if="w.level === 'high'"><warning /></el-icon>
            <el-icon v-else><info-filled /></el-icon>
          </div>
          <div class="warning-content">
            <div class="warning-title">{{ w.title }}</div>
            <div class="warning-desc">{{ w.description }}</div>
            <div class="warning-meta">
              <el-tag size="small" :type="typeTagType(w.type)">{{ typeLabel(w.type) }}</el-tag>
              <span class="count">数量：{{ w.count }}</span>
              <span class="dealer" v-if="w.dealerName">经销商：{{ w.dealerName }}</span>
              <span class="product" v-if="w.productName">产品：{{ w.productName }}</span>
              <span class="time" v-if="w.createdAt">{{ formatTime(w.createdAt) }}</span>
              <span class="action" v-if="w.actionRequired">需处理</span>
            </div>
          </div>
        </div>
        <div v-if="!warnings.length" class="empty">暂无预警</div>
      </div>
    </div>
  </div>
</template>

<script lang="ts" setup>
import { ref, onMounted } from 'vue';
import { useCool } from '/@/cool';
import { Refresh, WarningFilled, Warning, InfoFilled } from '@element-plus/icons-vue';

const { service } = useCool();

interface WarningLatestItem {
  id: number | string;
  level: 'urgent' | 'high' | 'normal';
  type: 'low_stock' | 'slow_moving' | 'overstock' | string;
  title: string;
  description: string;
  count: number;
  actionRequired: boolean;
  dealerName?: string;
  productName?: string;
  createdAt?: string;
  priority?: number;
}

interface WarningSummary {
  urgentCount: number;
  highCount: number;
  normalCount: number;
  totalCount: number;
}

const level = ref<string>('');
const warnings = ref<WarningLatestItem[]>([]);
const summary = ref<WarningSummary>({ urgentCount: 0, highCount: 0, normalCount: 0, totalCount: 0 });

const typeLabel = (t: string) => {
  switch (t) {
    case 'low_stock':
      return '缺货';
    case 'slow_moving':
      return '滞销';
    case 'overstock':
      return '库存偏高';
    default:
      return t;
  }
};

const typeTagType = (t: string): 'success' | 'warning' | 'info' | 'primary' | 'danger' | undefined => {
  switch (t) {
    case 'low_stock':
      return 'danger';
    case 'slow_moving':
      return 'warning';
    case 'overstock':
      return 'info';
    default:
      return 'primary';
  }
};

const formatTime = (timeStr: string) => {
  if (!timeStr) return '';
  const date = new Date(timeStr);
  const now = new Date();
  const diff = now.getTime() - date.getTime();
  const minutes = Math.floor(diff / (1000 * 60));
  const hours = Math.floor(diff / (1000 * 60 * 60));
  const days = Math.floor(diff / (1000 * 60 * 60 * 24));
  
  if (minutes < 60) {
    return `${minutes}分钟前`;
  } else if (hours < 24) {
    return `${hours}小时前`;
  } else if (days < 7) {
    return `${days}天前`;
  } else {
    return date.toLocaleDateString('zh-CN', { month: 'short', day: 'numeric' });
  }
};

const loadWarnings = async () => {
  try {
    const params = level.value ? { level: level.value } : undefined;
    const res = await service.request({
      url: '/admin/datapanel/platformDashboard/frontend/warning-latest',
      method: 'GET',
      params
    });
    warnings.value = (res?.data?.warnings ?? res?.warnings) || [];
    summary.value = (res?.data?.summary ?? res?.summary) || summary.value;
  } catch (err) {
    warnings.value = [];
    summary.value = { urgentCount: 0, highCount: 0, normalCount: 0, totalCount: 0 };
    console.error('加载最新预警失败:', err);
  }
};

onMounted(loadWarnings);
</script>

<style lang="scss" scoped>
.warning-summary {
  margin-bottom: 12px;
}

.warning-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.warning-item {
  display: flex;
  gap: 10px;
  padding: 10px 12px;
  border-radius: 8px;
  border-left: 4px solid var(--el-border-color-light);
  background: var(--el-bg-color);
}

.warning-urgent { border-left-color: var(--el-color-danger); }
.warning-high { border-left-color: var(--el-color-warning); }
.warning-normal { border-left-color: var(--el-color-info); }

.warning-icon { margin-top: 2px; }
.warning-title { font-weight: 600; margin-bottom: 4px; }
.warning-desc { font-size: 12px; color: var(--el-text-color-secondary); }
.warning-meta { font-size: 12px; display: flex; align-items: center; gap: 8px; margin-top: 6px; }
.empty { color: var(--el-text-color-secondary); text-align: center; padding: 12px; }
</style>