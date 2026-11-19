<template>
	<div class="section-card scan-list-section">
		<div class="section-header">
			<div class="section-title">
				<el-icon class="section-icon"><box /></el-icon>
				<span>已扫描</span>
			</div>
			<div class="section-summary">
				<div class="list-stats">
					<el-tag type="primary" size="small">总计 {{ scannedItems.length }} 项</el-tag>
					<div v-if="scannedItems.length > 0" class="scan-stats-inline">
						<el-tag type="success" size="small">箱码 {{ scanStatistics.boxCount }}</el-tag>
						<el-tag type="info" size="small">产品码 {{ scanStatistics.productCount }}</el-tag>
					</div>
				</div>
				<el-button v-if="scannedItems.length > 0" type="danger" size="small" link @click="onClearAll" class="clear-btn">
					<el-icon><delete /></el-icon>清空
				</el-button>
			</div>
		</div>
		<div class="section-content">
			<div v-if="hasMultipleBrands" class="multi-brand-alert">
				<el-alert type="warning" :closable="false" show-icon effect="dark">
					<template #title>
						<div class="multi-brand-title">
							<el-icon><warning /></el-icon>
							<span>注意：已扫描列表包含多个品牌的产品</span>
						</div>
					</template>
				</el-alert>
			</div>
			<div class="scan-list">
				<template v-if="scannedItems.length > 0">
					<div v-for="(item, displayIndex) in [...scannedItems].reverse()" :key="item.code" class="scan-item">
						<!-- 箱码项 -->
						<div v-if="item.type === 'box'" class="box-item">
							<div class="box-header" @click="onToggleBoxExpansion(scannedItems.length - 1 - displayIndex)">
								<div class="box-info">
									<el-icon class="expand-icon" :class="{ expanded: item.isExpanded }"><arrow-right /></el-icon>
									<el-tag :type="item.status === 1 ? 'success' : 'warning'" size="small">
										{{ item.status === 1 ? '整包' : '拆包' }}
									</el-tag>
									<span class="code-text">{{ item.code }}</span>
									<span class="product-text">
										({{ item.productName || '未知产品' }}{{ item.source === 'miduo' ? ' [米多]' : '' }})
									</span>
									<span class="count-text">{{ item.productCodes?.length || 0 }}件</span>
									<el-icon v-if="item.status === 'loading'" class="is-spinning status-icon"><loading /></el-icon>
									<el-icon v-if="item.loadError" class="error-icon" :title="item.errorMessage"><close /></el-icon>
								</div>
								<div class="box-actions">
									<el-button
v-if="item.loadError" type="warning" size="small"
										@click.stop="onItemRetry(item, scannedItems.length - 1 - displayIndex)"
										:title="'仅适用于网络问题：' + (item.errorMessage || '')">
										<el-icon><refresh /></el-icon>{{ item.isNewBinding ? '重新绑定' : '重试' }}
									</el-button>
									<el-button
type="danger" size="small" link
										@click.stop="onRemoveItem(scannedItems.length - 1 - displayIndex)">
										<el-icon><delete /></el-icon>移除
									</el-button>
								</div>
							</div>
							<!-- 箱内产品码展开区域 -->
							<div v-if="item.isExpanded && item.productCodes?.length > 0" class="box-products">
								<div class="products-header">箱内产品码列表：</div>
								<div class="products-grid">
									<div v-for="(code, pIndex) in item.productCodes" :key="code" class="product-code-chip">
										<span class="code">{{ code }}</span>
										<el-button
type="danger" size="small" link
											@click="onRemoveProductFromBox(scannedItems.length - 1 - displayIndex, pIndex)">
											<el-icon><close /></el-icon>
										</el-button>
									</div>
								</div>
							</div>
						</div>
						<!-- 单个产品码项 -->
						<div v-else class="product-item">
							<div class="product-info">
								<el-tag :type="item.isNewBinding ? 'warning' : 'info'" size="small">
									{{ item.isNewBinding ? '绑定' : '散件' }}
								</el-tag>
								<span class="code-text">{{ item.code }}</span>
								<span class="product-text">({{ item.productName || '未知产品' }})</span>
								<el-icon v-if="item.status === 'loading' || item.status === 'binding'" class="is-spinning status-icon"><loading /></el-icon>
								<el-icon v-if="item.loadError" class="error-icon" :title="item.errorMessage"><close /></el-icon>
							</div>
							<div class="product-actions">
								<el-button
v-if="item.loadError" type="warning" size="small"
									@click="onItemRetry(item, scannedItems.length - 1 - displayIndex)"
									:title="'仅适用于网络问题：' + (item.errorMessage || '')">
									<el-icon><refresh /></el-icon>{{ item.isNewBinding ? '重新绑定' : '重试' }}
								</el-button>
								<el-button
type="danger" size="small" link
									@click="onItemDelete(item, scannedItems.length - 1 - displayIndex)">
									<el-icon><delete /></el-icon>{{ item.isNewBinding ? '解绑' : '删除' }}
								</el-button>
							</div>
						</div>
					</div>
				</template>
				<el-empty v-else :description="emptyDescription" :image-size="60" class="scan-empty">
					<template #image>
						<el-icon size="60"><box /></el-icon>
					</template>
				</el-empty>
			</div>
		</div>
	</div>
</template>

<script lang="ts" setup>
import {
	Box,
	Delete,
	Close,
	ArrowRight,
	Loading,
	Refresh,
	Warning,
} from '@element-plus/icons-vue';

interface ScanStats {
	boxCount: number;
	productCount: number;
	brandCount: number;
	brandNames: string[];
}

interface Props {
	scannedItems: any[];
	scanStatistics: ScanStats;
	hasMultipleBrands: boolean;
	emptyDescription?: string;
}

defineProps<Props>();

const emit = defineEmits<{
	'clear-all': [];
	'toggle-box-expansion': [index: number];
	'remove-item': [index: number];
	'item-retry': [item: any, index: number];
	'item-delete': [item: any, index: number];
	'remove-product-from-box': [boxIndex: number, productIndex: number];
}>();

function onClearAll() {
	emit('clear-all');
}

function onToggleBoxExpansion(index: number) {
	emit('toggle-box-expansion', index);
}

function onRemoveItem(index: number) {
	emit('remove-item', index);
}

function onItemRetry(item: any, index: number) {
	emit('item-retry', item, index);
}

function onItemDelete(item: any, index: number) {
	emit('item-delete', item, index);
}

function onRemoveProductFromBox(boxIndex: number, productIndex: number) {
	emit('remove-product-from-box', boxIndex, productIndex);
}
</script>

<style scoped>
.section-card {
	background: #ffffff;
	border: 1px solid #e5e7eb;
	border-radius: 12px;
	box-shadow: 0 2px 8px rgba(0, 0, 0, 0.04);
	/* 撑满所在列并建立纵向 flex 链，把高度传给列表容器 */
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

.section-summary {
	display: flex;
	align-items: center;
	gap: 8px;
}

.list-stats {
	display: flex;
	align-items: center;
	gap: 6px;
}

.scan-stats-inline {
	display: flex;
	align-items: center;
	gap: 4px;
}

.clear-btn {
	margin-left: 4px;
}

.multi-brand-alert {
	margin-bottom: 8px;
}

.multi-brand-title {
	display: flex;
	align-items: center;
	gap: 6px;
}

.scan-list {
	/* 高度跟随弹窗真实布局（flex 链），不再用 100vh 魔法数推算 */
	flex: 1;
	min-height: 0;
	overflow-y: auto;
}

.scan-item {
	border-bottom: 1px solid #f3f4f6;
	padding: 6px 0;
}

.scan-item:last-child {
	border-bottom: none;
}

.box-item .box-header {
	display: flex;
	justify-content: space-between;
	align-items: center;
	padding: 4px 0;
	cursor: pointer;
	border-radius: 6px;
	transition: background 0.2s;
}

.box-item .box-header:hover {
	background: #f9fafb;
}

.box-info {
	display: flex;
	align-items: center;
	gap: 4px;
	flex: 1;
	min-width: 0;
}

.expand-icon {
	transition: transform 0.2s;
	font-size: 14px;
	color: #9ca3af;
}

.expand-icon.expanded {
	transform: rotate(90deg);
}

.code-text {
	font-family: 'Courier New', monospace;
	font-weight: 600;
	color: #374151;
	font-size: 13px;
}

.product-text {
	color: #6b7280;
	font-size: 12px;
}

.count-text {
	color: #9ca3af;
	font-size: 12px;
	margin-left: 4px;
}

.status-icon {
	font-size: 14px;
	margin-left: 4px;
	color: #f59e0b;
}

.error-icon {
	font-size: 14px;
	margin-left: 4px;
	color: #ef4444;
}

.box-actions {
	display: flex;
	align-items: center;
	gap: 4px;
	flex-shrink: 0;
}

.box-products {
	padding: 8px 12px;
	margin: 4px 0;
	background: #f9fafb;
	border-radius: 8px;
	border: 1px solid #e5e7eb;
}

.products-header {
	font-size: 12px;
	color: #6b7280;
	margin-bottom: 6px;
	font-weight: 500;
}

.products-grid {
	display: flex;
	flex-wrap: wrap;
	gap: 4px;
}

.product-code-chip {
	display: flex;
	align-items: center;
	gap: 2px;
	padding: 2px 6px;
	background: #ffffff;
	border: 1px solid #e5e7eb;
	border-radius: 4px;
	font-size: 11px;
}

.product-code-chip .code {
	font-family: 'Courier New', monospace;
	color: #374151;
}

.product-item {
	display: flex;
	justify-content: space-between;
	align-items: center;
	padding: 4px 0;
}

.product-info {
	display: flex;
	align-items: center;
	gap: 4px;
	flex: 1;
	min-width: 0;
}

.product-actions {
	display: flex;
	align-items: center;
	gap: 4px;
	flex-shrink: 0;
}

.scan-empty {
	padding: 30px 0;
}

.is-spinning {
	animation: spin 1s linear infinite;
}

@keyframes spin {
	from { transform: rotate(0deg); }
	to { transform: rotate(360deg); }
}
</style>
