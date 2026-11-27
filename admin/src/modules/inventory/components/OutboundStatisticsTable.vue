<template>
	<div class="section-card stats-section">
		<div class="section-header">
			<div class="section-title">
				<el-icon class="section-icon"><data-line /></el-icon>
				<span>货物统计</span>
			</div>
			<div class="section-summary">
				<el-tag type="primary" size="small">
					{{ statistics.totalProducts }} 件
				</el-tag>
			</div>
		</div>
		<div class="section-content">
			<div class="stats-table-container">
				<template v-if="statistics.products.length > 0">
					<el-table :data="statistics.products" size="small" stripe height="100%" class="stats-table">
						<el-table-column prop="catNumber" label="货号" width="120" show-overflow-tooltip>
							<template #default="{ row }">
								<span class="cat-number">{{ row.catNumber || '-' }}</span>
							</template>
						</el-table-column>
						<el-table-column prop="productName" label="名称" min-width="80" show-overflow-tooltip>
							<template #default="{ row }">
								<span class="product-name">
									{{ row.productName || '-' }}{{ row.source === 'miduo' ? ' [米多]' : '' }}
								</span>
							</template>
						</el-table-column>
						<el-table-column prop="packedBoxCount" label="整箱" width="45" align="center">
							<template #default="{ row }">
								<el-tag type="success" size="small" effect="light">{{ row.packedBoxCount ?? 0 }}</el-tag>
							</template>
						</el-table-column>
						<el-table-column prop="unpackedProductCount" label="散件" width="45" align="center">
							<template #default="{ row }">
								<el-tag type="info" size="small" effect="light">{{ row.unpackedProductCount ?? 0 }}</el-tag>
							</template>
						</el-table-column>
						<el-table-column prop="totalProductCount" label="总计" width="45" align="center">
							<template #default="{ row }">
								<el-tag type="warning" size="small" effect="light">{{ row.totalProductCount ?? 0 }}</el-tag>
							</template>
						</el-table-column>
					</el-table>
				</template>
				<el-empty v-else description="暂无数据" :image-size="40" class="stats-empty">
					<template #image>
						<el-icon size="40"><data-line /></el-icon>
					</template>
				</el-empty>
			</div>
		</div>
	</div>
</template>

<script lang="ts" setup>
import { DataLine } from '@element-plus/icons-vue';

interface Props {
  statistics: {
    products: any[];
    totalBoxes: number;
    totalProducts: number;
    brandCount: number;
  };
}

defineProps<Props>();
</script>

<style scoped>
.section-card {
	background: #ffffff;
	border: 1px solid #e5e7eb;
	border-radius: 12px;
	box-shadow: 0 2px 8px rgba(0, 0, 0, 0.04);
	/* 撑满所在列并建立纵向 flex 链，把高度传给表格容器 */
	height: 100%;
	display: flex;
	flex-direction: column;
	min-height: 0;
}

.section-header {
	display: flex;
	align-items: center;
	justify-content: space-between;
	padding: 10px 16px;
	border-bottom: 1px solid #f1f5f9;
	background: linear-gradient(135deg, #f8fafc 0%, #f1f5f9 100%);
	border-radius: 12px 12px 0 0;
}

.section-title {
	display: flex;
	align-items: center;
	font-size: 16px;
	font-weight: 600;
	color: #1f2937;
}

.section-icon {
	margin-right: 8px;
	font-size: 18px;
	color: #6366f1;
}

.section-content {
	padding: 8px 12px;
	flex: 1;
	min-height: 0;
	display: flex;
	flex-direction: column;
	overflow: hidden;
}

.stats-table-container {
	flex: 1;
	min-height: 0;
}

.stats-table {
	width: 100%;
}

.stats-empty {
	padding: 20px 0;
}

.section-summary {
	display: flex;
	align-items: center;
}

.cat-number {
	font-weight: 500;
	color: #6366f1;
}
</style>
