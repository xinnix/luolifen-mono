<template>
	<div class="dealer-alert-panel">
		<div class="card">
			<div class="card__header">
				<span class="label">库存预警</span>
				<cl-svg name="warning" class="icon" />
			</div>

			<div class="card__container">
				<div class="alert-summary">
					<div class="summary-item critical">
						<div class="summary-number">
							<cl-number :value="data.criticalCount" class="num" />
						</div>
						<div class="summary-label">紧急预警</div>
						<div class="summary-desc">库存为0</div>
					</div>
					<div class="summary-item warning">
						<div class="summary-number">
							<cl-number :value="data.warningCount" class="num" />
						</div>
						<div class="summary-label">库存预警</div>
						<div class="summary-desc">低于安全库存</div>
					</div>
					<div class="summary-item overstock">
						<div class="summary-number">
							<cl-number :value="data.overstockCount" class="num" />
						</div>
						<div class="summary-label">库存积压</div>
						<div class="summary-desc">超过预警上限</div>
					</div>
				</div>

				<div class="alert-list" v-if="data.alertList.length > 0">
					<div class="list-header">
						<span>最新预警</span>
						<el-button type="text" size="small" @click="viewAllAlerts">查看全部</el-button>
					</div>
					<div class="alert-items">
						<div 
							class="alert-item" 
							v-for="item in data.alertList.slice(0, 5)" 
							:key="item.id"
							:class="item.level"
						>
							<div class="alert-icon">
								<el-icon v-if="item.level === 'critical'">
									<warning-filled />
								</el-icon>
								<el-icon v-else-if="item.level === 'warning'">
									<warning />
								</el-icon>
								<el-icon v-else>
									<info-filled />
								</el-icon>
							</div>
							<div class="alert-content">
								<div class="alert-title">{{ item.productName }}</div>
								<div class="alert-message">{{ item.message }}</div>
								<div class="alert-time">{{ item.time }}</div>
							</div>
							<div class="alert-action">
								<el-button 
									type="primary" 
									size="small" 
									@click="handleAlert(item)"
									:class="item.level"
								>
									处理
								</el-button>
							</div>
						</div>
					</div>
				</div>

				<div class="no-alert" v-else>
					<el-empty description="暂无预警信息" />
				</div>
			</div>

			<div class="card__footer">
				<span class="mr-2">最近检查时间</span>
				<span>{{ data.lastCheckTime }}</span>
				<el-button type="text" size="small" @click="refreshAlerts" class="ml-2">
					<el-icon><refresh /></el-icon>
					刷新
				</el-button>
			</div>
		</div>
	</div>
</template>

<script lang="ts" setup>
import { WarningFilled, Warning, InfoFilled, Refresh } from '@element-plus/icons-vue';
import { onMounted, ref } from 'vue';
import dayjs from 'dayjs';
import { ElMessage } from 'element-plus';

const data = ref({
	criticalCount: 0,
	warningCount: 0,
	overstockCount: 0,
	lastCheckTime: '',
	alertList: [] as any[]
});

const mockAlerts = [
	{
		id: 1,
		productName: '营林若出水芙蓉霜 50ml',
		message: '库存已清零，请及时补货',
		level: 'critical',
		time: '2分钟前',
		currentStock: 0,
		safeStock: 100
	},
	{
		id: 2,
		productName: '营林若精华液 30ml',
		message: '库存不足，剩余23件',
		level: 'warning',
		time: '5分钟前',
		currentStock: 23,
		safeStock: 50
	},
	{
		id: 3,
		productName: '营林若防晒霜 50ml',
		message: '库存不足，剩余8件',
		level: 'warning',
		time: '10分钟前',
		currentStock: 8,
		safeStock: 30
	},
	{
		id: 4,
		productName: '营林若修护面膜',
		message: '库存积压，剩余3200件',
		level: 'overstock',
		time: '15分钟前',
		currentStock: 3200,
		safeStock: 200
	},
	{
		id: 5,
		productName: '营林若控油洁面',
		message: '库存已清零，请及时补货',
		level: 'critical',
		time: '20分钟前',
		currentStock: 0,
		safeStock: 80
	}
];

function handleAlert(item: any) {
	ElMessage.success(`正在处理 ${item.productName} 的预警`);
	// 这里可以跳转到具体的处理页面
}

function viewAllAlerts() {
	ElMessage.info('跳转到预警管理页面');
	// 这里可以跳转到预警列表页面
}

function refreshAlerts() {
	ElMessage.success('预警信息已刷新');
	loadData();
}

function loadData() {
	// 模拟数据加载
	data.value = {
		criticalCount: mockAlerts.filter(item => item.level === 'critical').length,
		warningCount: mockAlerts.filter(item => item.level === 'warning').length,
		overstockCount: mockAlerts.filter(item => item.level === 'overstock').length,
		lastCheckTime: dayjs().format('MM-DD HH:mm'),
		alertList: mockAlerts
	};
}

// 刷新数据方法供外部调用
function refresh() {
	loadData();
}

onMounted(() => {
	loadData();
});

defineExpose({
	refresh
});
</script>

<style lang="scss" scoped>
.dealer-alert-panel {
	.alert-summary {
		display: flex;
		justify-content: space-between;
		margin-bottom: 20px;
		padding-bottom: 20px;
		border-bottom: 1px solid var(--el-border-color-light);
	}

	.summary-item {
		text-align: center;
		flex: 1;
		padding: 15px 10px;
		border-radius: 8px;
		margin: 0 5px;

		.summary-number {
			.num {
				font-size: 32px;
				font-weight: bold;
				line-height: 1;
			}
		}

		.summary-label {
			font-size: 14px;
			font-weight: 500;
			margin: 8px 0 4px 0;
		}

		.summary-desc {
			font-size: 12px;
			color: var(--el-text-color-secondary);
		}

		&.critical {
			background: var(--el-color-danger-light-9);
			border: 1px solid var(--el-color-danger-light-7);
			
			.num {
				color: var(--el-color-danger);
			}
			.summary-label {
				color: var(--el-color-danger);
			}
		}

		&.warning {
			background: var(--el-color-warning-light-9);
			border: 1px solid var(--el-color-warning-light-7);
			
			.num {
				color: var(--el-color-warning);
			}
			.summary-label {
				color: var(--el-color-warning);
			}
		}

		&.overstock {
			background: var(--el-color-info-light-9);
			border: 1px solid var(--el-color-info-light-7);
			
			.num {
				color: var(--el-color-info);
			}
			.summary-label {
				color: var(--el-color-info);
			}
		}
	}

	.alert-list {
		.list-header {
			display: flex;
			justify-content: space-between;
			align-items: center;
			margin-bottom: 15px;
			font-weight: 500;
		}

		.alert-items {
			max-height: 300px;
			overflow-y: auto;
		}
	}

	.alert-item {
		display: flex;
		align-items: center;
		padding: 12px;
		margin-bottom: 8px;
		border-radius: 8px;
		border-left: 4px solid transparent;
		background: var(--el-fill-color-lighter);
		transition: all 0.3s ease;

		&:hover {
			background: var(--el-fill-color-light);
		}

		&.critical {
			border-left-color: var(--el-color-danger);
			
			.alert-icon {
				color: var(--el-color-danger);
			}
		}

		&.warning {
			border-left-color: var(--el-color-warning);
			
			.alert-icon {
				color: var(--el-color-warning);
			}
		}

		&.overstock {
			border-left-color: var(--el-color-info);
			
			.alert-icon {
				color: var(--el-color-info);
			}
		}
	}

	.alert-icon {
		width: 40px;
		height: 40px;
		border-radius: 50%;
		display: flex;
		align-items: center;
		justify-content: center;
		margin-right: 12px;
		background: var(--el-fill-color);

		.el-icon {
			font-size: 20px;
		}
	}

	.alert-content {
		flex: 1;
		margin-right: 12px;

		.alert-title {
			font-size: 14px;
			font-weight: 500;
			color: var(--el-text-color-primary);
			margin-bottom: 4px;
		}

		.alert-message {
			font-size: 13px;
			color: var(--el-text-color-regular);
			margin-bottom: 2px;
		}

		.alert-time {
			font-size: 12px;
			color: var(--el-text-color-secondary);
		}
	}

	.alert-action {
		.el-button {
			&.critical {
				background: var(--el-color-danger);
				border-color: var(--el-color-danger);
			}

			&.warning {
				background: var(--el-color-warning);
				border-color: var(--el-color-warning);
			}

			&.overstock {
				background: var(--el-color-info);
				border-color: var(--el-color-info);
			}
		}
	}

	.no-alert {
		padding: 40px 0;
		text-align: center;
	}
}
</style> 