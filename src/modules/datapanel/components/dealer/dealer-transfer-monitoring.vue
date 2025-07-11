<template>
    <div class="platform-card">
        <div class="platform-card__header">
            <h3 class="title">转运监控</h3>
            <div class="extra">
                <el-button size="small" @click="refreshData">
                    <el-icon><Refresh /></el-icon>
                </el-button>
            </div>
        </div>
        <div class="platform-card__content">
            <div class="transfer-timeline">
                <div 
                    v-for="transfer in transferList" 
                    :key="transfer.id"
                    class="timeline-item"
                    :class="[`status-${transfer.status}`]"
                >
                    <div class="timeline-dot">
                        <el-icon v-if="transfer.status === 'pending'"><Clock /></el-icon>
                        <el-icon v-else-if="transfer.status === 'transit'"><Van /></el-icon>
                        <el-icon v-else-if="transfer.status === 'arrived'"><Check /></el-icon>
                        <el-icon v-else><Warning /></el-icon>
                    </div>
                    <div class="timeline-content">
                        <div class="transfer-header">
                            <div class="transfer-title">{{ transfer.title }}</div>
                            <div class="transfer-time">{{ transfer.time }}</div>
                        </div>
                        <div class="transfer-details">
                            <div class="detail-item">
                                <span class="detail-label">订单号:</span>
                                <span class="detail-value">{{ transfer.orderNo }}</span>
                            </div>
                            <div class="detail-item">
                                <span class="detail-label">目的地:</span>
                                <span class="detail-value">{{ transfer.destination }}</span>
                            </div>
                            <div class="detail-item">
                                <span class="detail-label">货物:</span>
                                <span class="detail-value">{{ transfer.goods }}</span>
                            </div>
                        </div>
                        <div class="transfer-progress" v-if="transfer.status === 'transit'">
                            <div class="progress-bar">
                                <div 
                                    class="progress-fill" 
                                    :style="{ width: `${transfer.progress}%` }"
                                ></div>
                            </div>
                            <span class="progress-text">{{ transfer.progress }}%</span>
                        </div>
                        <div class="transfer-actions">
                            <el-button 
                                v-if="transfer.status === 'pending'"
                                size="small" 
                                type="primary"
                                @click="startTransfer(transfer)"
                            >
                                发货
                            </el-button>
                            <el-button 
                                v-if="transfer.status === 'transit'"
                                size="small" 
                                @click="trackTransfer(transfer)"
                            >
                                跟踪
                            </el-button>
                            <el-button 
                                v-if="transfer.status === 'arrived'"
                                size="small" 
                                type="success"
                                @click="confirmReceived(transfer)"
                            >
                                确认收货
                            </el-button>
                            <el-button 
                                v-if="transfer.status === 'delayed'"
                                size="small" 
                                type="warning"
                                @click="handleDelay(transfer)"
                            >
                                处理延迟
                            </el-button>
                        </div>
                    </div>
                </div>
            </div>
            
            <!-- 转运统计 -->
            <div class="transfer-stats">
                <div class="stats-grid">
                    <div class="stat-item">
                        <div class="stat-value">{{ stats.onTime }}</div>
                        <div class="stat-label">准时率</div>
                    </div>
                    <div class="stat-item">
                        <div class="stat-value">{{ stats.avgTime }}天</div>
                        <div class="stat-label">平均时长</div>
                    </div>
                    <div class="stat-item">
                        <div class="stat-value">{{ stats.cost }}元</div>
                        <div class="stat-label">平均成本</div>
                    </div>
                </div>
            </div>
        </div>
    </div>
</template>

<script lang="ts" setup>
import { ref, onMounted } from 'vue';
import { Refresh, Clock, Van, Check, Warning } from '@element-plus/icons-vue';
import { ElMessage } from 'element-plus';
import { useCool } from '/@/cool';
import { useUserStore } from '../../../base/store/user';

interface Transfer {
    id: string;
    title: string;
    orderNo: string;
    destination: string;
    goods: string;
    time: string;
    status: 'pending' | 'transit' | 'arrived' | 'delayed';
    progress?: number;
}

interface TransferStats {
    onTime: string;
    avgTime: number;
    cost: number;
}

const { service } = useCool();
const userStore = useUserStore();

const transferList = ref<Transfer[]>([]);
const stats = ref<TransferStats>({
    onTime: '0%',
    avgTime: 0,
    cost: 0
});

const loadData = async () => {
    try {
        const dealerId = userStore.info?.dealerId || 1;
        const res = await service.datapanel.dealerDashboard.transferMonitoring({ dealerId });
        
        transferList.value = res.map(item => ({
            id: item.id.toString(),
            title: `${item.productName}配送`,
            orderNo: item.orderNo,
            destination: item.destination,
            goods: `${item.productName} × ${item.quantity}`,
            time: item.actualDeparture || item.estimatedArrival,
            status: item.status === 'in_transit' ? 'transit' : 
                   item.status === 'delivered' ? 'arrived' : 
                   item.status === 'pending' ? 'pending' : 'delayed',
            progress: item.progress
        }));
        
        // 计算统计数据
        const onTimeCount = transferList.value.filter(t => t.status === 'arrived').length;
        const totalCount = transferList.value.length;
        
        stats.value = {
            onTime: totalCount > 0 ? `${Math.round((onTimeCount / totalCount) * 100)}%` : '0%',
            avgTime: 2.5, // 假设平均时间
            cost: 150 // 假设平均成本
        };
        
    } catch (error) {
        console.error('加载转运监控数据失败:', error);
        // 发生错误时使用默认数据
        transferList.value = [];
        stats.value = { onTime: '0%', avgTime: 0, cost: 0 };
    }
};

const startTransfer = (transfer: Transfer) => {
    ElMessage.success(`已启动 ${transfer.orderNo} 的配送`);
};

const trackTransfer = (transfer: Transfer) => {
    ElMessage.info(`正在跟踪 ${transfer.orderNo}...`);
};

const confirmReceived = (transfer: Transfer) => {
    ElMessage.success(`${transfer.orderNo} 收货确认成功`);
};

const handleDelay = (transfer: Transfer) => {
    ElMessage.warning(`正在处理 ${transfer.orderNo} 的延迟问题`);
};

const refreshData = () => {
    loadData();
};

onMounted(() => {
    loadData();
});
</script>

<style lang="scss" scoped>
@import './_card-styles.scss';
.transfer-timeline {
    max-height: 350px;
    overflow-y: auto;
    margin-bottom: 20px;
    
    .timeline-item {
        display: flex;
        margin-bottom: 20px;
        
        &:last-child {
            margin-bottom: 0;
        }
        
        .timeline-dot {
            width: 32px;
            height: 32px;
            border-radius: 50%;
            display: flex;
            align-items: center;
            justify-content: center;
            margin-right: 16px;
            margin-top: 4px;
            flex-shrink: 0;
            
            .el-icon {
                font-size: 16px;
                color: white;
            }
        }
        
        &.status-pending .timeline-dot {
            background: var(--el-color-info);
        }
        
        &.status-transit .timeline-dot {
            background: var(--el-color-warning);
        }
        
        &.status-arrived .timeline-dot {
            background: var(--el-color-success);
        }
        
        &.status-delayed .timeline-dot {
            background: var(--el-color-danger);
        }
        
        .timeline-content {
            flex: 1;
            background: var(--el-fill-color-extra-light);
            padding: 16px;
            border-radius: 8px;
            
            .transfer-header {
                display: flex;
                justify-content: space-between;
                align-items: center;
                margin-bottom: 12px;
                
                .transfer-title {
                    font-size: 14px;
                    font-weight: 600;
                    color: var(--el-text-color-primary);
                }
                
                .transfer-time {
                    font-size: 12px;
                    color: var(--el-text-color-secondary);
                }
            }
            
            .transfer-details {
                margin-bottom: 12px;
                
                .detail-item {
                    display: flex;
                    margin-bottom: 4px;
                    
                    &:last-child {
                        margin-bottom: 0;
                    }
                    
                    .detail-label {
                        font-size: 12px;
                        color: var(--el-text-color-regular);
                        width: 60px;
                        flex-shrink: 0;
                    }
                    
                    .detail-value {
                        font-size: 12px;
                        color: var(--el-text-color-primary);
                        flex: 1;
                    }
                }
            }
            
            .transfer-progress {
                display: flex;
                align-items: center;
                gap: 8px;
                margin-bottom: 12px;
                
                .progress-bar {
                    flex: 1;
                    height: 6px;
                    background: var(--el-fill-color-light);
                    border-radius: 3px;
                    overflow: hidden;
                    
                    .progress-fill {
                        height: 100%;
                        background: var(--el-color-warning);
                        border-radius: 3px;
                        transition: width 0.3s ease;
                    }
                }
                
                .progress-text {
                    font-size: 11px;
                    color: var(--el-text-color-regular);
                    min-width: 30px;
                }
            }
            
            .transfer-actions {
                display: flex;
                gap: 8px;
            }
        }
    }
}

.transfer-stats {
    padding-top: 16px;
    border-top: 1px solid var(--el-border-color-extra-light);
    
    .stats-grid {
        display: grid;
        grid-template-columns: repeat(3, 1fr);
        gap: 16px;
        
        .stat-item {
            text-align: center;
            
            .stat-value {
                font-size: 18px;
                font-weight: 600;
                color: var(--el-text-color-primary);
                margin-bottom: 4px;
            }
            
            .stat-label {
                font-size: 12px;
                color: var(--el-text-color-regular);
            }
        }
    }
}

@media (max-width: 768px) {
    .transfer-timeline {
        .timeline-item {
            .timeline-dot {
                width: 28px;
                height: 28px;
                margin-right: 12px;
                
                .el-icon {
                    font-size: 14px;
                }
            }
            
            .timeline-content {
                padding: 12px;
                
                .transfer-actions {
                    flex-wrap: wrap;
                    gap: 6px;
                }
            }
        }
    }
    
    .transfer-stats {
        .stats-grid {
            grid-template-columns: 1fr;
            gap: 12px;
        }
    }
}
</style>