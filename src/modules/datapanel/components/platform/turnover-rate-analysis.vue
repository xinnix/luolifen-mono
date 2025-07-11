<template>
    <div class="platform-card">
        <div class="platform-card__header">
            <h3 class="title">动销率分析</h3>
            <div class="extra">
                <el-tag :type="getOverallRateType()" size="small">
                    总体动销率: {{ overallRate }}%
                </el-tag>
            </div>
        </div>
        <div class="platform-card__content">
            <div class="rate-overview">
                <div class="rate-circle">
                    <div class="circle-progress" :style="{ background: getCircleGradient() }">
                        <span class="rate-text">{{ overallRate }}%</span>
                    </div>
                </div>
                <div class="rate-details">
                    <div class="detail-item">
                        <span class="label">高动销产品</span>
                        <span class="value success">{{ rateStats.highTurnover }}</span>
                    </div>
                    <div class="detail-item">
                        <span class="label">中动销产品</span>
                        <span class="value warning">{{ rateStats.mediumTurnover }}</span>
                    </div>
                    <div class="detail-item">
                        <span class="label">低动销产品</span>
                        <span class="value danger">{{ rateStats.lowTurnover }}</span>
                    </div>
                    <div class="detail-item">
                        <span class="label">滞销产品</span>
                        <span class="value info">{{ rateStats.noTurnover }}</span>
                    </div>
                </div>
            </div>
            
            <div class="brand-rates">
                <h4 class="section-title">品牌动销率排行</h4>
                <div class="brand-list">
                    <div 
                        v-for="(brand, index) in brandRates" 
                        :key="brand.name"
                        class="brand-item"
                    >
                        <div class="brand-info">
                            <div class="rank">{{ index + 1 }}</div>
                            <div class="brand-name">{{ brand.name }}</div>
                        </div>
                        <div class="brand-rate">
                            <div class="rate-bar">
                                <div 
                                    class="rate-fill" 
                                    :style="{ 
                                        width: `${brand.rate}%`,
                                        backgroundColor: getRateColor(brand.rate)
                                    }"
                                ></div>
                            </div>
                            <span class="rate-value">{{ brand.rate }}%</span>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    </div>
</template>

<script lang="ts" setup>
import { ref, onMounted, computed } from 'vue';
import { useCool } from '/@/cool';

const { service } = useCool();

interface RateStats {
    highTurnover: number;
    mediumTurnover: number;
    lowTurnover: number;
    noTurnover: number;
}

interface BrandRate {
    name: string;
    rate: number;
    trend: number;
}

const rateStats = ref<RateStats>({
    highTurnover: 0,
    mediumTurnover: 0,
    lowTurnover: 0,
    noTurnover: 0
});

const brandRates = ref<BrandRate[]>([]);

const overallRate = computed(() => {
    const total = rateStats.value.highTurnover + rateStats.value.mediumTurnover + 
                  rateStats.value.lowTurnover + rateStats.value.noTurnover;
    if (total === 0) return 0;
    
    // 加权计算动销率
    const weighted = (rateStats.value.highTurnover * 0.9 + 
                     rateStats.value.mediumTurnover * 0.6 + 
                     rateStats.value.lowTurnover * 0.3) / total * 100;
    return Math.round(weighted);
});

const getRateColor = (rate: number): string => {
    if (rate >= 80) return '#67c23a';
    if (rate >= 60) return '#e6a23c';
    if (rate >= 40) return '#f56c6c';
    return '#909399';
};

const getOverallRateType = () => {
    const rate = overallRate.value;
    if (rate >= 80) return 'success';
    if (rate >= 60) return 'warning';
    if (rate >= 40) return 'danger';
    return 'info';
};

const getCircleGradient = () => {
    const rate = overallRate.value;
    const color = getRateColor(rate);
    return `conic-gradient(${color} 0deg, ${color} ${rate * 3.6}deg, #f0f0f0 ${rate * 3.6}deg, #f0f0f0 360deg)`;
};

const loadData = async () => {
    try {
        const res = await service.datapanel.platformDashboard.turnoverRateAnalysis();
        
        // 模拟按照动销率统计数据的分级
        const total = res.brandRanking.length;
        rateStats.value = {
            highTurnover: Math.floor(total * 0.4),
            mediumTurnover: Math.floor(total * 0.3),
            lowTurnover: Math.floor(total * 0.2),
            noTurnover: Math.floor(total * 0.1)
        };
        
        brandRates.value = res.brandRanking.map((item: any) => ({
            name: item.brandName,
            rate: Math.round(item.turnoverRate),
            trend: item.trend
        }));
    } catch (error) {
        console.error('加载动销率分析数据失败:', error);
        // 发生错误时使用默认数据
        rateStats.value = {
            highTurnover: 0,
            mediumTurnover: 0,
            lowTurnover: 0,
            noTurnover: 0
        };
        
        brandRates.value = [];
    }
};

onMounted(() => {
    loadData();
});
</script>

<style lang="scss" scoped>
.rate-overview {
    display: flex;
    align-items: center;
    gap: 24px;
    margin-bottom: 24px;
    
    .rate-circle {
        flex-shrink: 0;
        
        .circle-progress {
            width: 100px;
            height: 100px;
            border-radius: 50%;
            display: flex;
            align-items: center;
            justify-content: center;
            position: relative;
            
            .rate-text {
                font-size: 18px;
                font-weight: 700;
                color: var(--el-text-color-primary);
                background: var(--el-bg-color);
                width: 70px;
                height: 70px;
                border-radius: 50%;
                display: flex;
                align-items: center;
                justify-content: center;
            }
        }
    }
    
    .rate-details {
        flex: 1;
        
        .detail-item {
            display: flex;
            align-items: center;
            justify-content: space-between;
            margin-bottom: 8px;
            
            &:last-child {
                margin-bottom: 0;
            }
            
            .label {
                font-size: 13px;
                color: var(--el-text-color-regular);
            }
            
            .value {
                font-size: 16px;
                font-weight: 600;
                
                &.success {
                    color: var(--el-color-success);
                }
                
                &.warning {
                    color: var(--el-color-warning);
                }
                
                &.danger {
                    color: var(--el-color-danger);
                }
                
                &.info {
                    color: var(--el-color-info);
                }
            }
        }
    }
}

.brand-rates {
    .section-title {
        font-size: 14px;
        font-weight: 600;
        color: var(--el-text-color-primary);
        margin: 0 0 16px 0;
    }
    
    .brand-list {
        .brand-item {
            display: flex;
            align-items: center;
            justify-content: space-between;
            margin-bottom: 12px;
            
            &:last-child {
                margin-bottom: 0;
            }
            
            .brand-info {
                display: flex;
                align-items: center;
                gap: 12px;
                
                .rank {
                    width: 24px;
                    height: 24px;
                    border-radius: 50%;
                    background: var(--el-color-primary);
                    color: white;
                    font-size: 12px;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    font-weight: 600;
                }
                
                .brand-name {
                    font-size: 13px;
                    color: var(--el-text-color-primary);
                }
            }
            
            .brand-rate {
                display: flex;
                align-items: center;
                gap: 8px;
                
                .rate-bar {
                    width: 80px;
                    height: 6px;
                    background: var(--el-fill-color-light);
                    border-radius: 3px;
                    overflow: hidden;
                    
                    .rate-fill {
                        height: 100%;
                        border-radius: 3px;
                        transition: width 0.3s ease;
                    }
                }
                
                .rate-value {
                    font-size: 12px;
                    color: var(--el-text-color-regular);
                    min-width: 35px;
                }
            }
        }
    }
}

@media (max-width: 768px) {
    .rate-overview {
        flex-direction: column;
        gap: 16px;
        
        .rate-circle {
            .circle-progress {
                width: 80px;
                height: 80px;
                
                .rate-text {
                    width: 56px;
                    height: 56px;
                    font-size: 16px;
                }
            }
        }
    }
    
    .brand-rates {
        .brand-list {
            .brand-item {
                .brand-rate {
                    .rate-bar {
                        width: 60px;
                    }
                }
            }
        }
    }
}
</style>