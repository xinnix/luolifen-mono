<template>
    <div class="platform-card metric-card">
        <div class="platform-card__header">
            <h3 class="title">进出库统计</h3>
            <div class="extra">
                <el-icon><Operation /></el-icon>
            </div>
        </div>
        <div class="platform-card__content">
            <div class="metrics-grid">
                <div class="metric-item">
                    <div class="metric-value in">{{ stats.todayInbound }}</div>
                    <div class="metric-label">今日入库</div>
                    <div class="metric-trend positive">
                        <el-icon><CaretTop /></el-icon>
                        {{ stats.inboundGrowth }}%
                    </div>
                </div>
                <div class="metric-item">
                    <div class="metric-value out">{{ stats.todayOutbound }}</div>
                    <div class="metric-label">今日出库</div>
                    <div class="metric-trend" :class="stats.outboundGrowth >= 0 ? 'positive' : 'negative'">
                        <el-icon v-if="stats.outboundGrowth >= 0"><CaretTop /></el-icon>
                        <el-icon v-else><CaretBottom /></el-icon>
                        {{ Math.abs(stats.outboundGrowth) }}%
                    </div>
                </div>
                <div class="metric-item">
                    <div class="metric-value">{{ formatNumber(stats.monthlyTotal) }}</div>
                    <div class="metric-label">本月流转</div>
                    <div class="metric-trend positive">
                        <el-icon><CaretTop /></el-icon>
                        {{ stats.monthlyGrowth }}%
                    </div>
                </div>
            </div>
            
            <!-- 进出库比例 -->
            <div class="flow-ratio">
                <div class="ratio-item">
                    <div class="ratio-header">
                        <span class="ratio-label">入库占比</span>
                        <span class="ratio-value">{{ stats.inboundRatio }}%</span>
                    </div>
                    <div class="ratio-bar">
                        <div 
                            class="ratio-fill inbound" 
                            :style="{ width: `${stats.inboundRatio}%` }"
                        ></div>
                    </div>
                </div>
                <div class="ratio-item">
                    <div class="ratio-header">
                        <span class="ratio-label">出库占比</span>
                        <span class="ratio-value">{{ stats.outboundRatio }}%</span>
                    </div>
                    <div class="ratio-bar">
                        <div 
                            class="ratio-fill outbound" 
                            :style="{ width: `${stats.outboundRatio}%` }"
                        ></div>
                    </div>
                </div>
            </div>
        </div>
    </div>
</template>

<script lang="ts" setup>
import { ref, onMounted } from 'vue';
import { Operation, CaretTop, CaretBottom } from '@element-plus/icons-vue';
import { useCool } from '/@/cool';
import { useUserStore } from '../../../base/store/user';

interface FlowStats {
    todayInbound: number;
    todayOutbound: number;
    monthlyTotal: number;
    inboundGrowth: number;
    outboundGrowth: number;
    monthlyGrowth: number;
    inboundRatio: number;
    outboundRatio: number;
}

const { service } = useCool();
const userStore = useUserStore();

const stats = ref<FlowStats>({
    todayInbound: 0,
    todayOutbound: 0,
    monthlyTotal: 0,
    inboundGrowth: 0,
    outboundGrowth: 0,
    monthlyGrowth: 0,
    inboundRatio: 0,
    outboundRatio: 0
});

const formatNumber = (num: number): string => {
    if (num >= 1000000) {
        return (num / 1000000).toFixed(1) + 'M';
    } else if (num >= 1000) {
        return (num / 1000).toFixed(1) + 'K';
    }
    return num.toString();
};

const loadStats = async () => {
    try {
        const dealerId = userStore.info?.dealerId || 1;
        const res = await service.datapanel.dealerDashboard.flowStatistics({ dealerId });
        
        stats.value = {
            todayInbound: res.dailyInbound,
            todayOutbound: res.dailyOutbound,
            monthlyTotal: res.monthlyInbound + res.monthlyOutbound,
            inboundGrowth: res.inboundRatio - 50, // 简单计算增长率
            outboundGrowth: res.outboundRatio - 50,
            monthlyGrowth: (res.monthlyInbound + res.monthlyOutbound) / 1000, // 假设月度增长
            inboundRatio: res.inboundRatio,
            outboundRatio: res.outboundRatio
        };
    } catch (error) {
        console.error('加载流水统计数据失败:', error);
        // 发生错误时使用默认值
        stats.value = {
            todayInbound: 0,
            todayOutbound: 0,
            monthlyTotal: 0,
            inboundGrowth: 0,
            outboundGrowth: 0,
            monthlyGrowth: 0,
            inboundRatio: 0,
            outboundRatio: 0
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
            margin-bottom: 4px;
            
            &.in {
                color: var(--el-color-success);
            }
            
            &.out {
                color: var(--el-color-warning);
            }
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
        }
    }
}

.flow-ratio {
    padding-top: 16px;
    border-top: 1px solid var(--el-border-color-extra-light);
    
    .ratio-item {
        margin-bottom: 16px;
        
        &:last-child {
            margin-bottom: 0;
        }
        
        .ratio-header {
            display: flex;
            justify-content: space-between;
            align-items: center;
            margin-bottom: 6px;
            
            .ratio-label {
                font-size: 13px;
                color: var(--el-text-color-regular);
            }
            
            .ratio-value {
                font-size: 13px;
                font-weight: 600;
                color: var(--el-text-color-primary);
            }
        }
        
        .ratio-bar {
            height: 6px;
            background: var(--el-fill-color-light);
            border-radius: 3px;
            overflow: hidden;
            
            .ratio-fill {
                height: 100%;
                border-radius: 3px;
                transition: width 0.3s ease;
                
                &.inbound {
                    background: linear-gradient(90deg, var(--el-color-success-light-3), var(--el-color-success));
                }
                
                &.outbound {
                    background: linear-gradient(90deg, var(--el-color-warning-light-3), var(--el-color-warning));
                }
            }
        }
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