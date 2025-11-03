<template>
  <div class="warning-latest-content">
    <div class="warning-header">
      <h4 class="warning-title">实时预警（近10条）</h4>

    </div>

    <div class="warning-summary">
      <el-space wrap>
        <el-tag type="danger">紧急：{{ warningSummary.urgentCount }}</el-tag>
        <el-tag type="warning">重要：{{ warningSummary.highCount }}</el-tag>
        <el-tag type="info">一般：{{ warningSummary.normalCount }}</el-tag>
        <el-tag>总计：{{ warningSummary.totalCount }}</el-tag>
      </el-space>
    </div>

    <div class="warning-list">
      <div v-for="w in props?.warningList" :key="w.id" class="warning-item" :class="`warning-${w.level}`">
        <!-- <div class="warning-icon">
          <el-icon v-if="w.level === 1"><warning-filled /></el-icon>
          <el-icon v-else-if="w.level === 2">
            <warning />
          </el-icon>
          <el-icon v-else><info-filled /></el-icon>
        </div> -->
        <div class="warning-content">
          <div class="warning-main">
            <span class="warning-who">{{ w.dealerName }}</span>
            <span class="warning-what">{{ w.detail }}</span>
            <el-tag size="small" :type="w.level === 1 ? 'danger' : w.level === 2 ? 'warning' : 'info'">{{ w.typeLabel
            }}</el-tag>
          </div>
          <div class="warning-time">{{ formatTime(w.triggerTime) }}</div>
        </div>

      </div>
      <div v-if="props.warningList.length == 0" class="empty">暂无预警</div>
    </div>
  </div>
</template>

<script lang="ts" setup>
import { ref, onMounted, computed } from 'vue';

import { WarningFilled, Warning, InfoFilled, ArrowRight } from '@element-plus/icons-vue';


const props = defineProps({
  warningList: {
    type: Array<WarningLatestItem>,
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
    // 1代表紧急，2代表高风险，3代表一般
    if (w.level === 1) {
      acc.urgentCount++;
    } else if (w.level === 2) {
      acc.highCount++;
    } else if (w.level === 3) {
      acc.normalCount++;
    }
    acc.totalCount++;
    return acc;
  }, { urgentCount: 0, highCount: 0, normalCount: 0, totalCount: 0 });
});

const formatTime = (timeStr: Date) => {
  const time = new Date(timeStr);
  const now = new Date();
  const diff = now.getTime() - time.getTime();
  const minutes = Math.floor(diff / (1000 * 60));
  const hours = Math.floor(diff / (1000 * 60 * 60));
  const days = Math.floor(diff / (1000 * 60 * 60 * 24));

  if (minutes < 60) {
    return `${minutes}分钟前`;
  } else if (hours < 24) {
    return `${hours}小时前`;
  } else {
    return `${days}天前`;
  }
};



onMounted(() => {
});
</script>

<style lang="scss" scoped>
.warning-latest-content {
  .warning-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 16px;

    .warning-title {
      margin: 0;
      font-size: 16px;
      font-weight: 600;
    }

    .warning-controls {
      display: flex;
      gap: 8px;
      align-items: center;
    }
  }

  .warning-summary {
    margin-bottom: 12px; // 减少间距
    padding: 8px 12px; // 减少内边距
    background: var(--el-bg-color-page);
    border-radius: 6px;

    .el-tag {
      font-size: 12px; // 减小标签字体
    }
  }

  .warning-list {
    max-height: 240px; // 限制最大高度，约3条记录的高度
    overflow-y: auto;

    .warning-item {
      display: flex;
      align-items: center;
      padding: 8px 12px; // 减少内边距
      margin-bottom: 6px; // 减少间距
      background: white;
      border-radius: 6px;
      border-left: 4px solid var(--el-color-info);
      cursor: pointer;
      transition: all 0.2s;

      &:hover {
        background: var(--el-bg-color-page);
        transform: translateX(2px);
      }

      &.warning-urgent {
        border-left-color: var(--el-color-danger);
      }

      &.warning-high {
        border-left-color: var(--el-color-warning);
      }

      &.warning-normal {
        border-left-color: var(--el-color-info);
      }

      .warning-icon {
        margin-right: 10px; // 减少间距
        color: var(--el-color-info);

        .el-icon {
          font-size: 16px; // 减小图标尺寸
        }
      }

      .warning-content {
        flex: 1;

        .warning-main {
          display: flex;
          align-items: center;
          gap: 6px; // 减少间距
          margin-bottom: 2px; // 减少间距

          .warning-who {
            font-weight: 600;
            color: var(--el-text-color-primary);
            font-size: 13px; // 减小字体
          }

          .warning-what {
            color: var(--el-text-color-regular);
            font-size: 13px; // 减小字体
          }
        }

        .warning-time {
          font-size: 11px; // 减小字体
          color: var(--el-text-color-secondary);
        }
      }

      .warning-arrow {
        color: var(--el-text-color-placeholder);
        margin-left: 6px; // 减少间距

        .el-icon {
          font-size: 14px; // 减小箭头图标
        }
      }
    }

    .empty {
      text-align: center;
      padding: 20px; // 减少空状态的内边距
      color: var(--el-text-color-secondary);
      font-size: 13px;
    }
  }
}
</style>