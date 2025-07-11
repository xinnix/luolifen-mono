<template>
    <div class="platform-card metric-card">
        <div class="platform-card__header">
            <h3 class="title">转运状态</h3>
            <div class="extra">
                <el-badge :value="stats.pendingTransfers" type="warning">
                    <el-icon><Van /></el-icon>
                </el-badge>
            </div>
        </div>
        <div class="platform-card__content">
            <div class="metrics-grid">
                <div class="metric-item">
                    <div class="metric-value">{{ stats.inTransit }}</div>
                    <div class="metric-label">运输中</div>
                    <div class="metric-trend warning">
                        <el-icon><Loading /></el-icon>
                        {{ stats.transitTime }}小时
                    </div>
                </div>
                <div class="metric-item">
                    <div class="metric-value">{{ stats.completed }}</div>
                    <div class="metric-label">已完成</div>
                    <div class="metric-trend positive">
                        <el-icon><CaretTop /></el-icon>
                        {{ stats.completedGrowth }}%
                    </div>
                </div>
                <div class="metric-item">
                    <div class="metric-value">{{ stats.averageTime }}天</div>
                    <div class="metric-label">平均时长</div>
                    <div class="metric-trend" :class="stats.timeChange >= 0 ? 'negative' : 'positive'">
                        <el-icon v-if="stats.timeChange >= 0"><CaretTop /></el-icon>
                        <el-icon v-else><CaretBottom /></el-icon>
                        {{ Math.abs(stats.timeChange) }}%
                    </div>
                </div>
            </div>
            
            <!-- 转运状态分布 -->
            <div class="transfer-status">
                <div class="status-item">
                    <div class="status-info">
                        <div class="status-indicator pending"></div>
                        <span class="status-label">待发货</span>
                    </div>
                    <span class="status-count">{{ stats.pendingShipment }}</span>
                </div>
                <div class="status-item">
                    <div class="status-info">
                        <div class="status-indicator transit"></div>
                        <span class="status-label">运输中</span>
                    </div>
                    <span class="status-count">{{ stats.inTransit }}</span>
                </div>
                <div class="status-item">
                    <div class="status-info">
                        <div class="status-indicator arrived"></div>
                        <span class="status-label">已到达</span>
                    </div>
                    <span class="status-count">{{ stats.arrived }}</span>
                </div>
                <div class="status-item">
                    <div class="status-info">
                        <div class="status-indicator delay"></div>
                        <span class="status-label">延迟</span>
                    </div>
                    <span class="status-count">{{ stats.delayed }}</span>
                </div>
            </div>
        </div>
    </div>
</template>

<script lang="ts" setup>
import { ref, onMounted } from 'vue';
import { Van, Loading, CaretTop, CaretBottom } from '@element-plus/icons-vue';
import { useCool } from '/@/cool';
import { useUserStore } from '../../../base/store/user';

interface TransferStats {
    inTransit: number;
    completed: number;
    averageTime: number;
    transitTime: number;
    completedGrowth: number;
    timeChange: number;
    pendingTransfers: number;
    pendingShipment: number;
    arrived: number;
    delayed: number;
}

const { service } = useCool();
const userStore = useUserStore();

const stats = ref<TransferStats>({
    inTransit: 0,
    completed: 0,
    averageTime: 0,
    transitTime: 0,
    completedGrowth: 0,
    timeChange: 0,
    pendingTransfers: 0,
    pendingShipment: 0,
    arrived: 0,
    delayed: 0
});

const loadStats = async () => {
    try {
        const dealerId = userStore.info?.dealerId || 1;
        const res = await service.datapanel.dealerDashboard.transferStatus({ dealerId });
        
        stats.value = {
            inTransit: res.inTransit,
            completed: res.completed,
            averageTime: res.avgTime,
            transitTime: res.avgTime, // 使用平均时间作为运输时间
            completedGrowth: res.completed / 10, // 简单计算增长率
            timeChange: res.avgTime - 3, // 假设基准3天
            pendingTransfers: res.pending,
            pendingShipment: res.pending,
            arrived: res.arrived,
            delayed: res.delayed
        };
    } catch (error) {
        console.error('加载转运状态数据失败:', error);
        // 发生错误时使用默认值
        stats.value = {
            inTransit: 0,
            completed: 0,
            averageTime: 0,
            transitTime: 0,
            completedGrowth: 0,
            timeChange: 0,
            pendingTransfers: 0,
            pendingShipment: 0,
            arrived: 0,
            delayed: 0
        };
    }
};

onMounted(() => {
    loadStats();
});
</script>

<style lang="scss" scoped>
@import './_card-styles.scss';
.metrics-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(120px, 1fr));
    gap: 16px;
    margin-bottom: 20px;
    
    .metric-item {
        text-align: center;
        
        .metric-value {
            font-size: 24px;
            font-weight: 700;
            color: var(--el-color-info);
            margin-bottom: 4px;
        }
        
        .metric-label {
            font-size: 12px;
            color: var(--el-text-color-regular);
            margin-bottom: 6px;
        }
        
        .metric-trend {
            font-size: 11px;
            display: flex;
            align-items: center;
            justify-content: center;
            gap: 2px;
            
            &.positive {
                color: var(--el-color-success);
            }
            
            &.negative {
                color: var(--el-color-danger);
            }
            
            &.warning {
                color: var(--el-color-warning);
            }
        }
    }
}

.transfer-status {
    padding-top: 16px;
    border-top: 1px solid var(--el-border-color-extra-light);
    
    .status-item {
        display: flex;
        align-items: center;
        justify-content: space-between;
        margin-bottom: 12px;
        
        &:last-child {
            margin-bottom: 0;
        }
        
        .status-info {
            display: flex;
            align-items: center;
            
            .status-indicator {
                width: 8px;
                height: 8px;
                border-radius: 50%;
                margin-right: 8px;
                
                &.pending {
                    background: var(--el-color-info);
                }
                
                &.transit {
                    background: var(--el-color-warning);
                    animation: pulse 2s infinite;
                }
                
                &.arrived {
                    background: var(--el-color-success);
                }
                
                &.delay {
                    background: var(--el-color-danger);
                }
            }
            
            .status-label {
                font-size: 13px;
                color: var(--el-text-color-regular);
            }
        }
        
        .status-count {
            font-size: 14px;
            font-weight: 600;
            color: var(--el-text-color-primary);
        }
    }
}

@keyframes pulse {
    0% {
        transform: scale(1);
        opacity: 1;
    }
    50% {
        transform: scale(1.2);
        opacity: 0.7;
    }
    100% {
        transform: scale(1);
        opacity: 1;
    }
}

@media (max-width: 768px) {
    .metrics-grid {
        grid-template-columns: 1fr;
        gap: 12px;
        
        .metric-item {
            .metric-value {
                font-size: 20px;
            }
        }
    }
}
</style>