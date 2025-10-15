<template>
  <div class="warning-latest-content">
    <div class="warning-header">
      <h4 class="warning-title">实时预警</h4>
      <div class="warning-controls">
        <el-select v-model="level" size="small" placeholder="等级" style="width: 120px" @change="loadWarnings">
          <el-option label="全部" value="" />
          <el-option label="紧急" value="urgent" />
          <el-option label="重要" value="high" />
          <el-option label="一般" value="normal" />
        </el-select>
        <el-button size="small" @click="loadWarnings">
          <el-icon>
            <refresh />
          </el-icon>
        </el-button>
      </div>
    </div>

    <div class="warning-summary">
      <el-space wrap>
        <el-tag type="danger">紧急：{{ summary.urgentCount }}</el-tag>
        <el-tag type="warning">重要：{{ summary.highCount }}</el-tag>
        <el-tag type="info">一般：{{ summary.normalCount }}</el-tag>
        <el-tag>总计：{{ summary.totalCount }}</el-tag>
      </el-space>
    </div>

    <div class="warning-list">
      <div 
        v-for="w in warnings" 
        :key="w.id" 
        class="warning-item" 
        :class="`warning-${w.level}`"
        @click="goToWarningManagement(w)"
      >
        <div class="warning-icon">
          <el-icon v-if="w.level === 'urgent'"><warning-filled /></el-icon>
          <el-icon v-else-if="w.level === 'high'"><warning /></el-icon>
          <el-icon v-else><info-filled /></el-icon>
        </div>
        <div class="warning-content">
          <div class="warning-main">
            <span class="warning-who">{{ w.who }}</span>
            <span class="warning-what">{{ w.what }}</span>
            <el-tag size="small" :type="typeTagType(w.type)">{{ typeLabel(w.type) }}</el-tag>
          </div>
          <div class="warning-time">{{ formatTime(w.createdAt) }}</div>
        </div>
        <div class="warning-arrow">
          <el-icon><arrow-right /></el-icon>
        </div>
      </div>
      <div v-if="!warnings.length" class="empty">暂无预警</div>
    </div>
  </div>
</template>

<script lang="ts" setup>
import { ref, onMounted } from 'vue';
import { useCool } from '/@/cool';
import { useRouter } from 'vue-router';
import { Refresh, WarningFilled, Warning, InfoFilled, ArrowRight } from '@element-plus/icons-vue';

const { service } = useCool();
const router = useRouter();

interface WarningLatestItem {
  id: number | string;
  level: 'urgent' | 'high' | 'normal';
  type: 'low_stock' | 'slow_moving' | 'overstock' | 'out_of_stock' | 'demand_surge' | 'expiry_warning' | 'system_alert' | string;
  who: string;  // 谁（经销商、区域等）
  what: string; // 发生什么预警
  createdAt: string; // 什么时间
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
    case 'low_stock': return '缺货';
    case 'out_of_stock': return '断货';
    case 'slow_moving': return '滞销';
    case 'overstock': return '库存偏高';
    case 'demand_surge': return '需求激增';
    case 'expiry_warning': return '临期';
    case 'system_alert': return '系统异常';
    default: return '其他';
  }
};

const typeTagType = (t: string) => {
  switch (t) {
    case 'low_stock':
    case 'out_of_stock':
    case 'system_alert':
      return 'danger';
    case 'slow_moving':
    case 'demand_surge':
    case 'expiry_warning':
      return 'warning';
    case 'overstock':
      return 'info';
    default:
      return 'primary';
  }
};

const formatTime = (timeStr: string) => {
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

const goToWarningManagement = (warning: WarningLatestItem) => {
  // 跳转到预警管理页面，可以传递预警ID作为参数
  router.push({
    path: '/warning/management',
    query: { id: warning.id, type: warning.type }
  });
};

const loadWarnings = async () => {
  console.log('加载预警数据，等级筛选:', level.value);

  // 模拟预警数据 - 只显示3条
  const mockWarnings: WarningLatestItem[] = [
    {
      id: 1,
      level: 'urgent',
      type: 'low_stock',
      who: '华东区域',
      what: '螺蛳粉经典装库存不足',
      createdAt: new Date(Date.now() - 5 * 60 * 1000).toISOString()
    },
    {
      id: 2,
      level: 'high',
      type: 'slow_moving',
      who: '上海旗舰店',
      what: '酸辣粉滞销预警',
      createdAt: new Date(Date.now() - 15 * 60 * 1000).toISOString()
    },
    {
      id: 3,
      level: 'normal',
      type: 'system_alert',
      who: '杭州智能仓储',
      what: '系统连接异常',
      createdAt: new Date(Date.now() - 30 * 60 * 1000).toISOString()
    }
  ];

  const mockSummary: WarningSummary = {
    urgentCount: 1,
    highCount: 1,
    normalCount: 1,
    totalCount: 3
  };

  // 根据等级过滤
  const filteredWarnings = level.value
    ? mockWarnings.filter(w => w.level === level.value)
    : mockWarnings;

  warnings.value = filteredWarnings;
  summary.value = mockSummary;

  console.log('预警详情数据已加载:', { warnings: warnings.value.length, summary: summary.value });
};

onMounted(() => {
  loadWarnings();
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