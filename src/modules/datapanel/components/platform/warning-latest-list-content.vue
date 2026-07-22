<template>
  <div class="warning-latest-content">
    <div class="warning-header">
      <h4 class="warning-title">实时预警（近10条）</h4>
    </div>

    <div class="warning-summary" v-if="props.warningList.length > 0">
      <el-space wrap>
        <el-tag :type="warningSummary.urgentCount > 0 ? 'danger' : 'info'" size="small" effect="plain">
          <el-icon style="margin-right: 2px;"><warning-filled /></el-icon>
          紧急 {{ warningSummary.urgentCount }}
        </el-tag>
        <el-tag :type="warningSummary.highCount > 0 ? 'warning' : 'info'" size="small" effect="plain">
          <el-icon style="margin-right: 2px;"><warning /></el-icon>
          重要 {{ warningSummary.highCount }}
        </el-tag>
        <el-tag type="info" size="small" effect="plain">
          <el-icon style="margin-right: 2px;"><info-filled /></el-icon>
          一般 {{ warningSummary.normalCount }}
        </el-tag>
      </el-space>
    </div>

    <div class="warning-list">
      <div v-for="w in props?.warningList" :key="w.id" class="warning-item" :class="`level-${w.level}`">
        <div class="warning-item-indicator"></div>
        <div class="warning-item-body">
          <div class="warning-item-row-1">
            <span class="warning-dealer">{{ w.dealerName }}</span>
            <el-tag
              size="small"
              :type="levelTagType(w.level)"
              class="warning-level-tag"
            >{{ w.levelLabel }}</el-tag>
            <el-tag
              size="small"
              effect="plain"
              :type="warningTypeTagType(w.warningType)"
              class="warning-type-tag"
            >{{ w.typeLabel }}</el-tag>
          </div>
          <div class="warning-item-row-2">
            <span class="warning-detail">{{ w.detail || '无详情' }}</span>
          </div>
          <div class="warning-item-row-3">
            <span class="warning-time">
              <el-icon :size="12"><clock /></el-icon>
              {{ formatTime(w.triggerTime) }}
            </span>
          </div>
        </div>
      </div>
      <div v-if="props.warningList.length == 0" class="empty">
        <el-empty description="暂无预警" :image-size="80" />
      </div>
    </div>
  </div>
</template>

<script lang="ts" setup>
import { computed } from 'vue';
import { WarningFilled, Warning, InfoFilled, Clock } from '@element-plus/icons-vue';

const props = defineProps({
  warningList: {
    type: Array as () => WarningLatestItem[],
    default: () => [],
  },
});

interface WarningLatestItem {
  dealerId: number;
  dealerName: string;
  detail: string;
  id: number;
  level: number;
  levelLabel: string;
  status: number;
  triggerTime: Date;
  typeLabel: string;
  warningType: string;
}

interface WarningSummary {
  urgentCount: number;
  highCount: number;
  normalCount: number;
  totalCount: number;
}

const warningSummary = computed(() => {
  return props.warningList.reduce((acc, w) => {
    if (w.level === 1) acc.urgentCount++;
    else if (w.level === 2) acc.highCount++;
    else if (w.level === 3) acc.normalCount++;
    acc.totalCount++;
    return acc;
  }, { urgentCount: 0, highCount: 0, normalCount: 0, totalCount: 0 });
});

const levelTagType = (level: number) => {
  if (level === 1) return 'danger';
  if (level === 2) return 'warning';
  return 'info';
};

const warningTypeTagType = (type: string) => {
  if (type === 'STOCK_LOW') return 'danger';
  if (type === 'CROSS_AREA') return 'warning';
  if (type === 'SLOW_MOVING') return 'info';
  return '';
};

const formatTime = (timeStr: Date) => {
  const time = new Date(timeStr);
  const now = new Date();
  const diff = now.getTime() - time.getTime();
  const minutes = Math.floor(diff / (1000 * 60));
  const hours = Math.floor(diff / (1000 * 60 * 60));
  const days = Math.floor(diff / (1000 * 60 * 60 * 24));

  if (minutes < 1) return '刚刚';
  if (minutes < 60) return `${minutes}分钟前`;
  if (hours < 24) return `${hours}小时前`;
  if (days < 7) return `${days}天前`;
  return new Date(timeStr).toLocaleDateString('zh-CN');
};
</script>

<style lang="scss" scoped>
.warning-latest-content {
  .warning-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 12px;

    .warning-title {
      margin: 0;
      font-size: 14px;
      font-weight: 600;
    }
  }

  .warning-summary {
    margin-bottom: 12px;
    padding: 10px 12px;
    background: var(--el-bg-color-page);
    border-radius: 8px;

    .el-tag {
      .el-icon {
        vertical-align: -2px;
      }
    }
  }

  .warning-list {
    max-height: 300px;
    overflow-y: auto;

    .warning-item {
      display: flex;
      gap: 10px;
      padding: 10px 12px;
      margin-bottom: 6px;
      background: var(--el-fill-color-lighter);
      border-radius: 8px;
      position: relative;
      transition: all 0.2s ease;

      &:hover {
        background: var(--el-fill-color-light);
      }

      .warning-item-indicator {
        width: 4px;
        border-radius: 2px;
        flex-shrink: 0;
        background: var(--el-color-info);
      }

      &.level-1 .warning-item-indicator {
        background: var(--el-color-danger);
      }

      &.level-2 .warning-item-indicator {
        background: var(--el-color-warning);
      }

      &.level-3 .warning-item-indicator {
        background: var(--el-color-info);
      }

      .warning-item-body {
        flex: 1;
        min-width: 0;
      }

      .warning-item-row-1 {
        display: flex;
        align-items: center;
        gap: 6px;
        margin-bottom: 4px;

        .warning-dealer {
          font-weight: 600;
          font-size: 14px;
          color: var(--el-text-color-primary);
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }

        .warning-level-tag {
          flex-shrink: 0;
        }

        .warning-type-tag {
          flex-shrink: 0;
        }
      }

      .warning-item-row-2 {
        margin-bottom: 4px;

        .warning-detail {
          font-size: 13px;
          color: var(--el-text-color-regular);
          display: -webkit-box;
          -webkit-line-clamp: 1;
          -webkit-box-orient: vertical;
          overflow: hidden;
        }
      }

      .warning-item-row-3 {
        .warning-time {
          font-size: 12px;
          color: var(--el-text-color-secondary);
          display: inline-flex;
          align-items: center;
          gap: 4px;
        }
      }
    }

    .empty {
      padding: 16px 0;
    }
  }
}
</style>
