<template>
	<!-- 出库弹窗 -->
	<el-dialog
v-model="visible" width="95%" :close-on-click-modal="false"
		:before-close="handleDialogClose" class="outbound-dialog" :lock-scroll="true" destroy-on-close top="1vh" :show-close="false">
			<template #header="{ close }">
				<div class="custom-dialog-header">
					<span class="dialog-header-title">{{ isEditingDraft ? '编辑暂存出库' : '出库操作' }}</span>
					<div class="dialog-header-actions">
						<el-button text size="small" class="header-minimize-btn" @click="handleMinimize" :disabled="!selectedDealerId || scannedItems.length === 0">
							<el-icon><minus /></el-icon>
						</el-button>
						<el-button text size="small" class="header-close-btn" @click="close">
							<el-icon><close /></el-icon>
						</el-button>
					</div>
				</div>
			</template>
		<div class="outbound-container">
			<!-- 区域1：转运信息 -->
			<div class="section-card transfer-info-section" :class="{ collapsed: isTransferInfoCollapsed }">
				<div class="section-header">
					<div class="section-title">
						<el-icon class="section-icon">
							<document />
						</el-icon>
						<span>转运信息</span>
					</div>
					<div class="section-status">
						<!-- 自动保存状态 -->
						<div v-if="selectedDealerId && scannedItems.length > 0" class="auto-save-status">
							<el-icon v-if="isAutoSaving" class="is-spinning" style="color: #f59e0b">
								<loading />
							</el-icon>
							<el-icon v-else style="color: #10b981">
								<check />
							</el-icon>
							<span class="save-text">已自动保存</span>
						</div>
						<!-- 模式标签 -->
						<el-tag
:type="selectedType === 1
							? 'danger'
							: selectedType === 2
								? 'primary'
								: 'success'
							" size="small" class="mode-tag">
							{{
								selectedType === 1
									? '退货模式'
									: selectedType === 2
										? '调拨模式'
										: '普通模式'
							}}
						</el-tag>
						<!-- 折叠按钮 -->
						<el-button
@click="toggleTransferInfoCollapse" size="small" type="info" text
							class="collapse-btn">
							<el-icon>
								<arrow-up v-if="!isTransferInfoCollapsed" />
								<arrow-down v-else />
							</el-icon>
							{{ isTransferInfoCollapsed ? '展开' : '收起' }}
						</el-button>
					</div>
				</div>
				<div v-show="!isTransferInfoCollapsed" class="section-content">
					<el-form :model="formData" label-width="85px" class="transfer-form">
						<el-row :gutter="10">
							<el-col :span="isHeadDealer ? 6 : 8">
								<el-form-item label="转运单号" required>
									<el-input v-model="outboundOrderNumber" readonly class="readonly-input">
										<template #prefix>
											<el-icon>
												<tickets />
											</el-icon>
										</template>
									</el-input>
								</el-form-item>
							</el-col>
							<el-col :span="isHeadDealer ? 6 : 8">
								<el-form-item label="出库类型" required>
									<el-select
v-model="selectedType" placeholder="请选择出库类型" style="width: 100%"
										@change="handleTypeSelectChange">
										<el-option
v-for="type in typeOptions" :key="type.id" :label="type.name"
											:value="type.id" />
									</el-select>
								</el-form-item>
							</el-col>
							<!-- 总部：品牌筛选 -->
							<el-col v-if="isHeadDealer" :span="6">
								<el-form-item label="品牌筛选" required>
									<el-select v-model="selectedBrandId" placeholder="请选择品牌（必选）" filterable style="width: 100%" @change="handleBrandFilterChange">
										<el-option v-for="brand in userBrandOptions" :key="brand.id" :label="brand.name" :value="brand.id" />
									</el-select>
								</el-form-item>
							</el-col>
							<el-col :span="isHeadDealer ? 6 : 8">
								<el-form-item label="目标经销商" required>
									<el-tree-select
v-if="isHeadDealer && selectedType === 0" v-model="selectedDealerId"
										:key="'dealer-tree-' + (selectedBrandId || 'none')"
										lazy :load="loadDealerTreeLazy" node-key="id"
										:props="{ isLeaf: 'isLeaf', label: 'label' }" :cache-data="dealerTreeCacheData"
										filterable check-strictly clearable highlight-current
										:placeholder="selectedBrandId ? '搜索或展开选择下级经销商（地区/门店）' : '请先选择品牌'"
										style="width: 100%"
										:loading="dealerSearchLoading" :disabled="!selectedBrandId" @change="handleDealerSelectChange" />
									<el-select
v-else v-model="selectedDealerId" :placeholder="selectedType === 0
										? (isHeadDealer ? '请先选择品牌' : '请选择下级经销商')
										: selectedType === 1
											? '请选择上级经销商'
											: '请选择同级经销商'
									" clearable filterable style="width: 100%"
									:disabled="isHeadDealer && !selectedBrandId"
									@change="handleDealerSelectChange" :loading="dealerSearchLoading">
										<template #prefix>
											<el-icon>
												<user />
											</el-icon>
										</template>
										<el-option
v-for="dealer in dealerOptions" :key="dealer.id" :label="dealer.name"
											:value="dealer.id" />
									</el-select>
									<!-- 显示选中经销商的代理品牌 -->
									<div
v-if="selectedDealerId" class="dealer-brands-display"
										v-show="selectedDealerBrands.length > 0 || brandsLoading">
										<div class="brands-label">
											<el-icon>
												<collection />
											</el-icon>
											<span>代理品牌：</span>
										</div>
										<div class="brands-content">
											<!-- 加载状态 -->
											<div v-if="brandsLoading" class="brands-loading">
												<el-icon class="is-spinning">
													<loading />
												</el-icon>
												<span>加载中...</span>
											</div>
											<!-- 品牌标签 -->
											<template v-else-if="selectedDealerBrands.length > 0">
												<el-tag
v-for="brand in selectedDealerBrands" :key="brand"
													type="success" size="small" effect="light" class="brand-tag">
													{{ brand }}
												</el-tag>
											</template>
											<!-- 无品牌数据 -->
											<el-tag v-else type="info" size="small" effect="light">
												暂无品牌信息
											</el-tag>
										</div>
									</div>
								</el-form-item>
							</el-col>
						</el-row>
					</el-form>
				</div>
			</div>

			<!-- 区域2：三列布局（扫码操作 | 商品列表 | 货物统计） -->
			<div class="main-content-section">
				<el-row :gutter="10">
					<!-- 左侧：扫码操作区域 -->
					<el-col :span="8">
						<div class="section-card scan-operation-section">
							<div class="section-header">
								<div class="section-title">
									<el-icon class="section-icon">
										<camera />
									</el-icon>
									<span>扫码操作</span>
								</div>
								<div class="section-toolbar">
									<!-- 扫码模式切换 -->
									<div class="mode-switcher">
										<el-radio-group v-model="scanMode" size="small">
											<el-radio-button label="normal">
												<el-icon>
													<plus />
												</el-icon>
												录入
											</el-radio-button>
											<el-radio-button label="undo">
												<el-icon>
													<minus />
												</el-icon>
												撤销
											</el-radio-button>
											<el-radio-button label="bind" v-if="isHeadDealer">
												<el-icon>
													<connection />
												</el-icon>
												绑定
											</el-radio-button>
										</el-radio-group>
									</div>
								</div>
							</div>
							<div class="section-content">
								<!-- 快速绑定产品选择区域 -->
								<div v-if="scanMode === 'bind'" class="bind-product-area">
									<div class="bind-header">
										<el-icon>
											<box />
										</el-icon>
										<span>产品绑定</span>
										<div v-if="bindingStatistics.totalNewBinding > 0" class="bind-stats">
											<el-tag type="success" size="small">
												{{ bindingStatistics.successfullyReserved }}
											</el-tag>
										</div>
									</div>
									<div class="bind-content">
										<el-select
v-model="selectedProductForBinding" filterable remote
											:remote-method="searchProducts" placeholder="搜索产品名称或货号进行绑定" clearable
											style="width: 100%" @change="handleProductSelect"
											:loading="productSearchLoading" size="small">
											<el-option
v-for="product in productOptions" :key="product.id"
												:label="`${product.name} (${product.catNumber})`" :value="product.id">
												<div class="product-option">
													<span class="product-name">{{
														product.name
													}}</span>
													<span class="product-code">{{
														product.catNumber
													}}</span>
													<span class="product-brand" v-if="product.brandName">
														[{{ product.brandName }}]
													</span>
												</div>
											</el-option>
										</el-select>
									</div>
								</div>

								<!-- 扫码输入区域 -->
								<div class="scan-input-area">
									<el-input
v-model="scanInput" :placeholder="getScanPlaceholder()" clearable
										size="large" @keyup.enter="handleScan" :disabled="getScanButtonDisabled()"
										class="scan-input">
										<template #prepend>
											<el-icon>
												<camera />
											</el-icon>
										</template>
									</el-input>
									<div class="action-buttons">
										<el-button
:type="getScanButtonType()" size="default" @click="handleScan"
											:disabled="getScanButtonDisabled()" class="scan-btn">
											<el-icon>
												<plus v-if="scanMode === 'normal'" />
												<minus v-else-if="scanMode === 'undo'" />
												<connection v-else />
											</el-icon>
											{{ getScanButtonText() }}
										</el-button>
										<el-upload
:show-file-list="false" accept=".xlsx,.xls"
											:before-upload="beforeImportExcel" v-if="scanMode === 'normal'">
											<el-button size="default" class="import-btn">
												<el-icon>
													<tickets />
												</el-icon>
												导入
											</el-button>
										</el-upload>
									</div>
								</div>

								<!-- 扫码反馈信息 -->
								<div v-if="lastScannedItem" class="scan-feedback">
									<div
class="feedback-content" :class="{
										'feedback-undo': lastScannedItem.action === 'undo',
										'feedback-success': lastScannedItem.action !== 'undo'
									}">
										<el-icon class="feedback-icon">
											<minus v-if="lastScannedItem.action === 'undo'" />
											<check v-else />
										</el-icon>
										<span class="feedback-text">
											{{ getFeedbackText(lastScannedItem) }}
										</span>
									</div>
								</div>

								<!-- 操作提示 -->
								<div class="operation-tips">
									<el-alert
:title="getOperationTip()" type="info" :show-icon="false"
										:closable="false" size="small" />
								</div>

								<!-- 当前账户可服务品牌列表 -->
								<div class="user-brands-section">
									<div class="brands-header">
										<el-icon>
											<collection />
										</el-icon>
										<span>当前用户可出货品牌</span>
									</div>
									<div class="brands-content">
										<!-- 加载状态 -->
										<div v-if="brandsLoading" class="brands-loading">
											<el-icon class="is-spinning">
												<loading />
											</el-icon>
											<span>加载中...</span>
										</div>
										<!-- 品牌标签 -->
										<template v-else-if="userServiceableBrands.length > 0">
											<el-tag
v-for="brand in userServiceableBrands" :key="brand.id"
												type="primary" size="small" effect="light" class="brand-tag">
												{{ brand.name }}
											</el-tag>
										</template>
										<!-- 无品牌数据 -->
										<el-tag v-else type="info" size="small" effect="light">
											暂无品牌信息
										</el-tag>
									</div>
								</div>
							</div>
						</div>
					</el-col>

					<!-- 中间：已扫描商品列表 -->
					<el-col :span="8">
						<div class="section-card scan-list-section">
							<div class="section-header">
								<div class="section-title">
									<el-icon class="section-icon">
										<box />
									</el-icon>
									<span>已扫描</span>
								</div>
								<div class="section-summary">
									<div class="list-stats">
										<el-tag type="primary" size="small">
											总计 {{ scannedItems.length }} 项
										</el-tag>
										<div v-if="scannedItems.length > 0" class="scan-stats-inline">
											<el-tag type="success" size="small">箱码 {{ scanStatistics.boxCount
											}}</el-tag>
											<el-tag type="info" size="small">产品码 {{ scanStatistics.productCount
											}}</el-tag>
										</div>
									</div>
									<el-button
v-if="scannedItems.length > 0" type="danger" size="small" link
										@click="clearAllScanned" class="clear-btn">
										<el-icon>
											<delete />
										</el-icon>
										清空
									</el-button>
								</div>
							</div>
							<div class="section-content">
								<!-- 多品牌提示 -->
								<div v-if="hasMultipleBrands" class="multi-brand-alert">
									<el-alert type="warning" :closable="false" show-icon effect="dark">
										<template #title>
											<div class="multi-brand-title">
												<el-icon>
													<warning />
												</el-icon>
												<span>注意：已扫描列表包含多个品牌的产品</span>
											</div>
										</template>
									</el-alert>
								</div>
								<div class="scan-list" ref="scanListRef">
									<template v-if="scannedItems.length > 0">
										<div
v-for="(item, index) in [...scannedItems].reverse()" :key="item.code"
											class="scan-item">
											<!-- 箱码项 -->
											<div v-if="item.type === 'box'" class="box-item">
												<div
class="box-header" @click="
													toggleBoxExpansion(
														scannedItems.length - 1 - index
													)
													">
													<div class="box-info">
														<el-icon
class="expand-icon" :class="{
															expanded: item.isExpanded
														}">
															<arrow-right />
														</el-icon>
														<el-tag
:type="item.status === 1
															? 'success'
															: 'warning'
															" size="small">
															{{
																item.status === 1 ? '整包' : '拆包'
															}}
														</el-tag>
														<span class="code-text">{{
															item.code
														}}</span>
														<span class="product-text">
															({{ item.productName || '未知产品'
															}}{{
																item.source === 'miduo'
																	? ' [米多]'
																	: ''
															}})
														</span>
														<span class="count-text">{{
															item.productCodes?.length || 0
														}}件</span>
														<!-- 状态指示器 -->
														<el-icon
v-if="item.status === 'loading'"
															class="is-spinning status-icon">
															<loading />
														</el-icon>
														<el-icon
v-if="item.loadError" class="error-icon"
															:title="item.errorMessage">
															<close />
														</el-icon>
													</div>
													<div class="box-actions">
														<el-button
v-if="item.loadError" type="warning" size="small"
															@click.stop="
																handleItemRetry(
																	item,
																	scannedItems.length - 1 - index
																)
																" :title="'仅适用于网络问题：' + (item.errorMessage || '')">
															<el-icon>
																<refresh />
															</el-icon>
															{{
																item.isNewBinding
																	? '重新绑定'
																	: '重试'
															}}
														</el-button>
														<el-button
type="danger" size="small" link @click.stop="
															removeItem(
																scannedItems.length - 1 - index
															)
															">
															<el-icon>
																<delete />
															</el-icon>
															移除
														</el-button>
													</div>
												</div>
												<!-- 箱内产品码展开区域 -->
												<div
v-if="
													item.isExpanded &&
													item.productCodes?.length > 0
												" class="box-products">
													<div class="products-header">
														箱内产品码列表：
													</div>
													<div class="products-grid">
														<div
v-for="(
																code, pIndex
															) in item.productCodes" :key="code" class="product-code-chip">
															<span class="code">{{ code }}</span>
															<el-button
type="danger" size="small" link @click="
																removeProductFromBox(
																	scannedItems.length -
																	1 -
																	index,
																	pIndex
																)
																">
																<el-icon>
																	<close />
																</el-icon>
															</el-button>
														</div>
													</div>
												</div>
											</div>
											<!-- 单个产品码项 -->
											<div v-else class="product-item">
												<div class="product-info">
													<el-tag
:type="item.isNewBinding ? 'warning' : 'info'
														" size="small">
														{{ item.isNewBinding ? '绑定' : '散件' }}
													</el-tag>
													<span class="code-text">{{ item.code }}</span>
													<span class="product-text">
														({{ item.productName || '未知产品' }})
													</span>
													<!-- <el-tag
														v-if="item.isNewBinding && item.catNumber"
														type="success"
														size="small"
													>
														{{ item.catNumber }}
													</el-tag> -->
													<!-- 状态指示器 -->
													<el-icon
v-if="item.status === 'loading'"
														class="is-spinning status-icon">
														<loading />
													</el-icon>
													<el-icon
v-if="item.status === 'binding'"
														class="is-spinning status-icon">
														<loading />
													</el-icon>
													<el-icon
v-if="item.loadError" class="error-icon"
														:title="item.errorMessage">
														<close />
													</el-icon>
												</div>
												<div class="product-actions">
													<el-button
v-if="item.loadError" type="warning" size="small" @click="
														handleItemRetry(
															item,
															scannedItems.length - 1 - index
														)
														" :title="'仅适用于网络问题：' + (item.errorMessage || '')">
														<el-icon>
															<refresh />
														</el-icon>
														{{
															item.isNewBinding ? '重新绑定' : '重试'
														}}
													</el-button>
													<el-button
type="danger" size="small" link @click="
														handleItemDelete(
															item,
															scannedItems.length - 1 - index
														)
														">
														<el-icon>
															<delete />
														</el-icon>
														{{ item.isNewBinding ? '解绑' : '删除' }}
													</el-button>
												</div>
											</div>
										</div>
									</template>
									<el-empty
v-else :description="getEmptyDescription()" :image-size="60"
										class="scan-empty">
										<template #image>
											<el-icon size="60">
												<box />
											</el-icon>
										</template>
									</el-empty>
								</div>
							</div>
						</div>
					</el-col>

					<!-- 右侧：货物统计 -->
					<el-col :span="8">
						<div class="section-card stats-section">
							<div class="section-header">
								<div class="section-title">
									<el-icon class="section-icon">
										<data-line />
									</el-icon>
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
										<el-table
:data="statistics.products" size="small" stripe height="100%"
											class="stats-table">
											<el-table-column
prop="catNumber" label="货号" width="120"
												show-overflow-tooltip>
												<template #default="{ row }">
													<span class="cat-number">{{
														row.catNumber || '-'
													}}</span>
												</template>
											</el-table-column>
											<el-table-column
prop="productName" label="名称" min-width="80"
												show-overflow-tooltip>
												<template #default="{ row }">
													<span class="product-name">
														{{ row.productName || '-'
														}}{{
															row.source === 'miduo' ? ' [米多]' : ''
														}}
													</span>
												</template>
											</el-table-column>
											<el-table-column prop="packedBoxCount" label="整箱" width="45" align="center">
												<template #default="{ row }">
													<el-tag type="success" size="small" effect="light">
														{{ row.packedBoxCount ?? 0 }}
													</el-tag>
												</template>
											</el-table-column>
											<el-table-column
prop="unpackedProductCount" label="散件" width="45"
												align="center">
												<template #default="{ row }">
													<el-tag type="info" size="small" effect="light">
														{{ row.unpackedProductCount ?? 0 }}
													</el-tag>
												</template>
											</el-table-column>
											<el-table-column
prop="totalProductCount" label="总计" width="45"
												align="center">
												<template #default="{ row }">
													<el-tag type="warning" size="small" effect="light">
														{{ row.totalProductCount ?? 0 }}
													</el-tag>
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
					</el-col>
				</el-row>
			</div>
		</div>

		<template #footer>
			<div class="dialog-footer">
				<el-button @click="handleDialogClose" size="large">关闭</el-button>
				<el-button
type="warning" @click="manualSave" :disabled="!selectedDealerId || scannedItems.length === 0"
					size="large">
					<el-icon>
						<check />
					</el-icon>
					保存
				</el-button>
				<el-button
type="primary" @click="confirmOutbound"
					:disabled="!selectedDealerId || scannedItems.length === 0" size="large">
					确认出库
				</el-button>
			</div>
		</template>
	</el-dialog>
</template>

<script lang="ts" setup>
import { computed, ref, reactive, onMounted, onUnmounted, onBeforeUnmount, watch } from 'vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import {
	Search as SearchIcon,
	Plus,
	Minus,
	Delete,
	Close,
	Box,
	DataLine,
	Camera,
	ArrowRight,
	ArrowUp,
	ArrowDown,
	QuestionFilled,
	Document,
	Tickets,
	User,
	Loading,
	Check,
	Refresh,
	Download,
	Connection,
	Link,
	Collection
} from '@element-plus/icons-vue';
import * as XLSX from 'xlsx';
import Crud from '../../demo/views/test/crud.vue';
import { playSuccessSound, playErrorSound, initAudioEffects } from '/@/utils/audioEffects';

// 定义props
interface Props {
	visible: boolean;
	userInfo: any;
	currentDealer: any;
	service: any;
}

const props = withDefaults(defineProps<Props>(), {
	visible: false
});

// 定义emits
const emit = defineEmits<{
	'update:visible': [value: boolean];
	success: [void];
	refresh: [void];
	minimize: [info: { draftId: number; transferOrderNumber: string; toDealerName: string; itemCount: number; brandName: string }];
}>();

// 计算属性：弹窗显示状态
const visible = computed({
	get: () => props.visible,
	set: value => emit('update:visible', value)
});

// 出库相关状态
const scanInput = ref('');
const scannedItems = ref<any[]>([]);
const activeCollapseItems = ref<string[]>([]);
const selectedDealerId = ref<number | undefined>(undefined);
const dealerSearchLoading = ref(false);
const dealerOptions = ref<{ id: number; name: string; parentId?: number; brandIds?: number[] | string }[]>([]);
const outboundOrderNumber = ref<string>('');
const scanMode = ref<'normal' | 'undo' | 'bind'>('normal');

// 品牌数据
const brandsData = ref<{ id: number; name: string }[]>([]);
const brandsLoading = ref(false);

// 品牌筛选状态（总部可选，按品牌筛选经销商）
const selectedBrandId = ref<number | undefined>(undefined);

// 快速绑定相关状态
const selectedProductForBinding = ref<number | undefined>(undefined);
const currentBindingProduct = ref<any>(null);
const productOptions = ref<any[]>([]);
const productSearchLoading = ref(false);

// 最近扫码项
const lastScannedItem = ref<any>(null);

// 暂存相关状态
const isEditingDraft = ref(false);
const currentDraftId = ref<number | null>(null);

// 自动保存相关状态
const autoSaveTimer = ref<number | null>(null);
const autoSaveInterval = ref(5000);
const lastAutoSaveTime = ref<Date | null>(null);
const isAutoSaving = ref(false);
let saveEpoch = 0; // 经销商切换时递增，用于废弃进行中的自动保存结果

// 类型选择相关
const selectedType = ref<number>(0);

// 转运信息面板折叠状态
const isTransferInfoCollapsed = ref<boolean>(false);

const isHeadDealer = computed(() => {
	// 按经销商身份判断总部，不判断用户名：总部有多个不同角色的管理员账号
	return props.userInfo?.dealerId == 1 || props.userInfo?.dealer?.level === 0;
});

const typeOptions = computed(() => {
	if (isHeadDealer.value) {
		return [{ id: 0, name: '普通' }];
	} else {
		return [
			{ id: 0, name: '普通' },
			{ id: 1, name: '退货' },
			{ id: 2, name: '调拨' }
		];
	}
});

const dealerInfoCache = ref(new Map<number, { name: string; brandIds?: (number | string)[] | string; parentId?: number; level?: number }>());

// el-tree-select 通过 cacheData 将未加载的树节点注册到内部 ElSelect 的选项池，
// 这样暂存恢复时，即使树节点未加载也能正确显示经销商名称
const dealerTreeCacheData = ref<any[]>([]);

// 懒加载经销商树：按 parentId 逐级加载
async function loadDealerTreeLazy(node: any, resolve: (data: any[]) => void) {
	try {
		const parentId = node.level === 0 ? props.userInfo?.dealerId : node.data.id;
		const params: any = { parentId, status: 1 };
		// 总部出库时按品牌筛选（后端 FIND_IN_SET 精确过滤）
		if (selectedBrandId.value) {
			params.brandId = selectedBrandId.value;
		}
		const res = await props.service.dealer.dealer.list(params);
		const children = (res || []).map((d: any) => ({
			id: d.id,
			label: d.name,
			value: d.id,
			brandIds: d.brandIds,
			parentId: d.parentId,
			level: d.level,
			isLeaf: d.level >= 2 || d.isStore === 1,
		}));
		// 缓存已加载的经销商信息
		children.forEach(c => {
			dealerInfoCache.value.set(c.id, { name: c.label, brandIds: c.brandIds, parentId: c.parentId, level: c.level });
		});
		// 同步写入 dealerTreeCacheData，使 ElSelect 能正确显示名称
		children.forEach(c => {
			if (!dealerTreeCacheData.value.some(d => d.id === c.id)) {
				dealerTreeCacheData.value.push(c);
			}
		});
		resolve(children);
	} catch (error) {
		console.error('加载经销商树子节点失败:', error);
		resolve([]);
	}
}

const selectedDealerName = computed(() => {
	if (selectedDealerId.value == null) return null;
	// 先查 dealerOptions（直接加载的一级地区列表）
	const fromOptions = dealerOptions.value.find(d => d.id === selectedDealerId.value);
	if (fromOptions) return fromOptions.name;
	// 再查懒加载缓存（展开加载的地区/门店）
	const fromCache = dealerInfoCache.value.get(selectedDealerId.value);
	return fromCache?.name || null;
});

// 统一解析 brandIds（逗号分隔字符串 / 字符串数组 / 数字数组）为数字数组
// 后端 dealer.brandIds 是 simple-array，TypeORM 返回字符串数组（如 ["1","2"]），
// 必须parseInt，否则与 number 类型的品牌id做 === 比较永远不等。
function parseBrandIds(brandIds: (number | string)[] | string | undefined | null): number[] {
	if (!brandIds) return [];
	if (typeof brandIds === 'string') {
		return brandIds
			.split(',')
			.map(id => parseInt(id.trim()))
			.filter(id => !isNaN(id));
	}
	if (Array.isArray(brandIds)) {
		return brandIds
			.map(id => {
				if (typeof id === 'string') return parseInt(id.trim());
				if (typeof id === 'number') return id;
				return NaN;
			})
			.filter(id => !isNaN(id));
	}
	return [];
}

const selectedDealerBrands = computed(() => {
	if (selectedDealerId.value == null) return [];

	let brandIdsRaw: (number | string)[] | string | undefined;
	// 先查 dealerOptions（直接加载的一级地区列表）
	const fromOptions = dealerOptions.value.find(d => d.id === selectedDealerId.value);
	if (fromOptions) {
		brandIdsRaw = fromOptions.brandIds;
	} else {
		// 再查懒加载缓存（展开加载的地区/门店）
		const fromCache = dealerInfoCache.value.get(selectedDealerId.value);
		brandIdsRaw = fromCache?.brandIds;
	}

	if (!brandIdsRaw) return [];

	const brandIdArray = parseBrandIds(brandIdsRaw);

	// 根据 brandIds 匹配品牌名称
	const matchedBrands = brandIdArray
		.map(brandId => brandsData.value.find(brand => brand.id === brandId)?.name)
		.filter(name => name) as string[];

	return matchedBrands;
});

// 当前用户可服务的品牌列表
const userServiceableBrands = computed(() => {
	if (!props.userInfo?.brandIds || brandsData.value.length === 0) {
		return [];
	}

	const userBrandIds = parseBrandIds(props.userInfo.brandIds);

	// 根据用户品牌ID匹配品牌信息
	return userBrandIds
		.map(brandId => brandsData.value.find(brand => brand.id === brandId))
		.filter(brand => brand) as { id: number; name: string }[];
});

// 品牌筛选下拉框选项：当前管理员可管理的品牌列表
const userBrandOptions = computed(() => {
	if (!props.userInfo?.brandIds || brandsData.value.length === 0) return [];
	const userBrandIds = parseBrandIds(props.userInfo.brandIds);
	return userBrandIds
		.map(brandId => brandsData.value.find(brand => brand.id === brandId))
		.filter(brand => brand) as { id: number; name: string }[];
});

// 检查商品品牌是否在代理商代理的品牌列表中
function checkBrandMatch(productBrandId: number): boolean {
	if (!selectedDealerId.value) {
		return false;
	}

	let selectedDealer = dealerOptions.value.find(d => d.id === selectedDealerId.value);
	if (!selectedDealer) {
		const cached = dealerInfoCache.value.get(selectedDealerId.value);
		if (cached) selectedDealer = cached;
	}
	if (!selectedDealer || !selectedDealer.brandIds) {
		return false;
	}

	const brandIdArray = parseBrandIds(selectedDealer.brandIds);

	return brandIdArray.includes(productBrandId);
}

// 检查商品品牌是否在用户可出货品牌列表中
function checkUserBrandMatch(productBrandId: number): boolean {
	if (!props.userInfo?.brandIds || !productBrandId) {
		return false;
	}

	const userBrandIds = parseBrandIds(props.userInfo.brandIds);

	return userBrandIds.includes(productBrandId);
}

// 过滤经销商列表，只保留代理品牌与用户品牌有交集的经销商
function filterDealersByBrand(dealers: any[]): any[] {
	if (!dealers || dealers.length === 0) {
		return dealers;
	}

	// 如果用户没有品牌信息，返回空数组（不允许出库到任何经销商）
	const userBrandIds = parseBrandIds(props.userInfo?.brandIds);
	if (userBrandIds.length === 0) {
		console.warn('用户没有品牌信息，无法筛选经销商');
		return [];
	}

	// 过滤经销商
	const filteredDealers = dealers.filter(dealer => {
		const dealerBrandIds = parseBrandIds(dealer.brandIds);
		if (dealerBrandIds.length === 0) return false;

		if (selectedBrandId.value) {
			// 如果选择了特定品牌，只保留代理该品牌的经销商
			return dealerBrandIds.includes(selectedBrandId.value);
		} else {
			// 否则保留代理品牌与用户品牌有任意交集的经销商
			return dealerBrandIds.some(brandId => userBrandIds.includes(brandId));
		}
	});

	const filterDesc = selectedBrandId.value ? `品牌[${selectedBrandId.value}]` : '品牌交集';
	console.log(`${filterDesc}过滤结果: 原始经销商数量 ${dealers.length}, 过滤后数量 ${filteredDealers.length}`);
	return filteredDealers;
}

// 扫码统计信息
const scanStatistics = computed(() => {
	const boxCount = scannedItems.value.filter(item => item.type === 'box').length;
	const productCount = scannedItems.value.filter(item => item.type === 'product').length;

	// 统计不同品牌
	const brandIds = new Set<number>();
	const brandNames = new Set<string>();

	scannedItems.value.forEach(item => {
		if (item.brandId) {
			brandIds.add(item.brandId);
		}
		if (item.brandName) {
			brandNames.add(item.brandName);
		}
	});

	return {
		boxCount,
		productCount,
		brandCount: brandIds.size,
		brandNames: Array.from(brandNames)
	};
});

// 检查是否包含多个品牌
const hasMultipleBrands = computed(() => {
	return scanStatistics.value.brandCount > 1;
});

// 绑定统计信息
const bindingStatistics = computed(() => {
	const newBindingItems = scannedItems.value.filter(item => item.isNewBinding);
	const reservedItems = newBindingItems.filter(item => item.status === 'normal');

	return {
		totalNewBinding: newBindingItems.length,
		successfullyReserved: reservedItems.length,
		pendingReserve: newBindingItems.filter(item => item.status === 'binding').length,
		failedReserve: newBindingItems.filter(item => item.loadError).length
	};
});

// 产品统计
const statistics = computed(() => {
	const productStats: Record<
		string,
		{
			productName: string;
			catNumber: string;
			packedBoxCount: number;
			unpackedProductCount: number;
			totalProductCount: number;
			brandId?: number;
			brandName?: string;
		}
	> = {};

	scannedItems.value.forEach(item => {
		if (item.type === 'box') {
			const productId = item.productId?.toString() || 'unknown';
			const productName =
				(item.productName || '未知产品') + (item.source === 'miduo' ? ' [米多]' : '');
			const catNumber = item.catNumber || '未知货号';

			if (!productStats[productId]) {
				productStats[productId] = {
					productName,
					catNumber,
					packedBoxCount: 0,
					unpackedProductCount: 0,
					totalProductCount: 0,
					brandId: item.brandId,
					brandName: item.brandName
				};
			}

			if (item.status === 1) {
				productStats[productId].packedBoxCount += 1;
				const boxProductCount = item.productCodes?.length || 0;
				productStats[productId].totalProductCount += boxProductCount;
			} else if (item.status === 2) {
				productStats[productId].unpackedProductCount += item.productCodes?.length || 0;
				productStats[productId].totalProductCount += item.productCodes?.length || 0;
			}
		} else if (item.type === 'product') {
			const productId = item.productId?.toString() || 'unknown';
			const productName =
				(item.productName || '未知产品') + (item.source === 'miduo' ? ' [米多]' : '');
			const catNumber = item.catNumber || '未知货号';

			if (!productStats[productId]) {
				productStats[productId] = {
					productName,
					catNumber,
					packedBoxCount: 0,
					unpackedProductCount: 0,
					totalProductCount: 0,
					brandId: item.brandId,
					brandName: item.brandName
				};
			}

			productStats[productId].unpackedProductCount += 1;
			productStats[productId].totalProductCount += 1;
		}
	});

	const products = Object.entries(productStats).map(([productId, stats]) => ({
		productId,
		...stats
	}));

	return {
		products,
		totalBoxes: scannedItems.value.filter(item => item.type === 'box').length,
		totalProducts: products.reduce((sum, p) => sum + p.totalProductCount, 0),
		brandCount: new Set(products.filter(p => p.brandId).map(p => p.brandId)).size
	};
});

// 生成转运单号
function generateOutboundOrderNumber(): string {
	const timestamp = Date.now();
	const random = Math.floor(Math.random() * 1000);
	return `TR${timestamp}${random}`;
}

// 生成校验码
function generateCheckDigit(code: string): string {
	const weights = [3, 5, 7, 9, 11, 13, 17];
	let sum = 0;

	for (let i = 0; i < code.length; i++) {
		let charValue = 0;
		const char = code.charAt(i);
		if (/[0-9]/.test(char)) {
			charValue = parseInt(char);
		} else if (/[A-Z]/.test(char)) {
			charValue = char.charCodeAt(0) - 55;
		}
		sum += charValue * weights[i % weights.length];
	}

	const checkValue = sum % 36;
	return checkValue < 10 ? checkValue.toString() : String.fromCharCode(checkValue + 55);
}

// 获取品牌数据
async function fetchBrandsData() {
	if (brandsData.value.length > 0) {
		return; // 已经获取过了，避免重复请求
	}

	brandsLoading.value = true;
	try {
		const res = await props.service.brand.brand.list();
		brandsData.value = res.map((brand: any) => ({
			id: brand.id,
			name: brand.name
		}));
		console.log('品牌数据获取成功:', brandsData.value);
	} catch (error) {
		console.error('获取品牌数据失败:', error);
		ElMessage.error('获取品牌数据失败');
	} finally {
		brandsLoading.value = false;
	}
}

// 处理出库类型选择变化
async function handleTypeSelectChange(typeId: number) {
	selectedDealerId.value = undefined;
	dealerOptions.value = [];

	// 确保品牌数据已获取
	await fetchBrandsData();

	if (typeId === 0) {
		// 总部出库必须选择品牌：默认选择第一个可用品牌
		if (isHeadDealer.value && !selectedBrandId.value) {
			if (userBrandOptions.value.length > 0) {
				selectedBrandId.value = userBrandOptions.value[0].id;
			} else {
				dealerOptions.value = [];
				dealerSearchLoading.value = false;
				return;
			}
		}
		dealerSearchLoading.value = true;
		try {
				const listParams: any = { parentId: props.userInfo?.dealerId, status: 1 };
				if (isHeadDealer.value) {
					// 总部：传品牌ID给后端精确过滤（FIND_IN_SET）
					listParams.brandId = selectedBrandId.value;
				}
				const res = await props.service.dealer.dealer.list(listParams);
				// 总部由后端处理品牌过滤，非总部保持客户端品牌交集过滤
				const resultList = isHeadDealer.value ? (res || []) : filterDealersByBrand(res);
				dealerOptions.value = resultList.map((d: any) => ({
					id: d.id,
					name: d.name,
					parentId: d.parentId,
					brandIds: d.brandIds || []
				}));
			// 缓存已加载的一级经销商信息（供懒加载树和品牌显示使用）
			dealerOptions.value.forEach(d => {
				dealerInfoCache.value.set(d.id, { name: d.name, brandIds: d.brandIds, parentId: d.parentId });
				dealerTreeCacheData.value.push({ id: d.id, label: d.name, value: d.id });
			});
			// 总部树形选择不预选（避免误选地区）；非总部保持默认选第一个
			selectedDealerId.value = isHeadDealer.value ? undefined : dealerOptions.value[0]?.id;
		} catch (error) {
			console.error('搜索经销商失败:', error);
			dealerOptions.value = [];
			ElMessage.error('搜索经销商失败');
		} finally {
			dealerSearchLoading.value = false;
		}
	} else if (typeId === 1) {
		try {
			const res = await props.service.dealer.dealer.list({
				id: props.currentDealer?.parentId,
					status: 1
			});
			// 应用品牌过滤
			const filteredRes = filterDealersByBrand(res);
			selectedDealerId.value = filteredRes[0]?.id;
			dealerOptions.value = filteredRes.map((d: any) => ({
				id: d.id,
				name: d.name,
				brandIds: d.brandIds || []
			}));
		} catch (error) {
			console.error('搜索经销商失败:', error);
			dealerOptions.value = [];
			ElMessage.error('搜索上级经销商失败');
		} finally {
			dealerSearchLoading.value = false;
		}
	} else if (typeId === 2) {
		dealerSearchLoading.value = true;
		try {
			const parentId = props.currentDealer?.parentId;
			if (!parentId) throw new Error('未获取到当前经销商的上级');
			const res = await props.service.dealer.dealer.list({ parentId, status: 1 });
			const filtered = res.filter((d: any) => d.id !== props.userInfo?.dealerId);
			// 应用品牌过滤
			const filteredRes = filterDealersByBrand(filtered);
			selectedDealerId.value = filteredRes[0]?.id;
			dealerOptions.value = filteredRes.map((d: any) => ({
				id: d.id,
				name: d.name,
				brandIds: d.brandIds || []
			}));
		} catch (error) {
			console.error('搜索同级经销商失败:', error);
			dealerOptions.value = [];
			ElMessage.error('搜索同级经销商失败');
		} finally {
			dealerSearchLoading.value = false;
		}
	}
}

// 处理品牌筛选变化（总部使用）
async function handleBrandFilterChange(brandId: number | undefined) {
	selectedBrandId.value = brandId;
	// 清空当前扫描和经销商选择
	scannedItems.value = [];
	activeCollapseItems.value = [];
	selectedDealerId.value = undefined;
	dealerOptions.value = [];
	dealerInfoCache.value = new Map();
	dealerTreeCacheData.value = [];
	if (selectedType.value !== undefined) {
		await handleTypeSelectChange(selectedType.value);
	}
}

// 处理经销商选择变化
function handleDealerSelectChange(selectedId: number | undefined) {
	// 停止自动保存并清理旧草稿
	stopAutoSave();
	saveEpoch++;

	if (currentDraftId.value) {
		deleteDraft(); // 异步删除旧草稿（不 await，避免阻塞界面）
		currentDraftId.value = null;
		isEditingDraft.value = false;
	}

	if (selectedId) {
		console.log('selectedId', selectedId);
		scannedItems.value = [];
		activeCollapseItems.value = [];
	} else {
		scannedItems.value = [];
		activeCollapseItems.value = [];
	}

	// 重新启动自动保存，等待新经销商的数据
	startAutoSave();
}

// 搜索产品
const searchProducts = async (keyword: string) => {
	if (!keyword || keyword.length < 2) {
		productOptions.value = [];
		return;
	}

	// 在绑定模式下，需要先选择目标代理商
	if (scanMode.value === 'bind' && !selectedDealerId.value) {
		ElMessage.warning('请先选择目标代理商');
		productOptions.value = [];
		return;
	}

	productSearchLoading.value = true;
	try {
		// 获取目标代理商的品牌列表
		let brandIds: number[] = [];
		if (selectedDealerId.value) {
			const selectedDealer = dealerOptions.value.find(d => d.id === selectedDealerId.value);
			if (selectedDealer && selectedDealer.brandIds) {
				brandIds = parseBrandIds(selectedDealer.brandIds);
			}
		}

		const searchParams: any = {
			keyword: keyword,
			limit: 50
		};

		// 在绑定模式下，只搜索目标代理商代理品牌下的产品
		if (scanMode.value === 'bind' && brandIds.length > 0) {
			searchParams.brandIds = brandIds;
		}

		const result = await props.service.itemcode.code.searchProducts(searchParams);
		productOptions.value = result || [];
	} catch (error) {
		console.error('搜索产品失败:', error);
		productOptions.value = [];
	} finally {
		productSearchLoading.value = false;
	}
};

// 处理产品选择
const handleProductSelect = async (productId: number) => {
	if (productId) {
		const product = productOptions.value.find(p => p.id === productId);
		if (product) {
			// 检查产品品牌是否在用户可出货品牌列表中
			if (product.brandId && !checkUserBrandMatch(product.brandId)) {
				const brandName = brandsData.value.find(brand => brand.id === product.brandId)?.name || '未知品牌';

				// 提示用户但不阻止选择
				const confirmResult = await ElMessageBox.confirm(
					`警告：该产品品牌超出您的出货品牌范围！\n\n产品品牌：${brandName}\n\n该产品品牌不在您的可出货品牌列表中，是否确认选择？`,
					'品牌超出范围',
					{
						confirmButtonText: '确认选择',
						cancelButtonText: '取消选择',
						type: 'warning',
						distinguishCancelAndClose: true
					}
				).catch((action) => {
					if (action === 'cancel') {
						// 用户选择取消
						return false;
					}
				});

				if (confirmResult === false) {
					// 用户取消选择，清空选择
					selectedProductForBinding.value = undefined;
					currentBindingProduct.value = null;
					return;
				}
			}

			currentBindingProduct.value = product;
			console.log('选择产品:', product);
		}
	} else {
		currentBindingProduct.value = null;
	}
};

// 监听经销商选择变化，清空产品选择
watch(selectedDealerId, (newDealerId) => {
	if (scanMode.value === 'bind') {
		selectedProductForBinding.value = undefined;
		currentBindingProduct.value = null;
		productOptions.value = [];
	}
});

// 扫码处理
function handleScan() {
	if (!selectedDealerId.value) {
		ElMessage.warning('请先选择目标经销商');
		return;
	}

	const code = scanInput.value.trim();
	if (!code) {
		ElMessage.warning('请输入或扫描码值');
		return;
	}

	if (scanMode.value === 'undo') {
		handleUndoScan(code);
		return;
	}

	if (scanMode.value === 'bind') {
		handleBindScan(code);
		return;
	}

	// 检查是否已扫描过
	if (scannedItems.value.some(item => item.code === code)) {
		ElMessage.warning(`码 ${code} 已扫描`);
		playErrorSound();
		scanInput.value = '';
		return;
	}

	// 检查是否在已扫描的箱子中
	const isInBox = scannedItems.value.some(item => {
		if (item.type === 'box' && item.productCodes) {
			return item.productCodes.some(product => product === code);
		}
		return false;
	});

	if (isInBox) {
		ElMessage.warning(`码 ${code} 已在箱内`);
		playErrorSound();
		scanInput.value = '';
		return;
	}

	// 检查码格式
	const productCodePattern = /^[A-Z][0-9A-Z]{7}$/;
	const miduoCodePattern = /^[0-9]{8}$/;
	const boxCodePattern = /^X\d{6}[A-Z]{2}\d{4}$/;

	let isValidFormat = false;
	let source = 'normal';
	let codeType = '';

	if (productCodePattern.test(code)) {
		const codeWithoutCheck = code.slice(0, -1);
		const providedCheck = code.slice(-1);
		const calculatedCheck = generateCheckDigit(codeWithoutCheck);

		if (providedCheck !== calculatedCheck) {
			ElMessage.warning(`产品码 ${code} 校验失败，请检查输入是否正确`);
			playErrorSound();
			scanInput.value = '';
			return;
		}

		isValidFormat = true;
		codeType = 'product';
	} else if (boxCodePattern.test(code)) {
		const dateStr = code.substring(1, 7);
		const year = '20' + dateStr.substring(0, 2);
		const month = dateStr.substring(2, 4);
		const day = dateStr.substring(4, 6);

		const date = new Date(parseInt(year), parseInt(month) - 1, parseInt(day));
		if (
			date.toString() === 'Invalid Date' ||
			date.getFullYear() !== parseInt(year) ||
			date.getMonth() !== parseInt(month) - 1 ||
			date.getDate() !== parseInt(day)
		) {
			ElMessage.warning(`箱码 ${code} 中的日期无效`);
			playErrorSound();
			scanInput.value = '';
			return;
		}

		isValidFormat = true;
		codeType = 'box';
	} else if (miduoCodePattern.test(code)) {
		isValidFormat = true;
		source = 'miduo';
		codeType = 'product';
	}

	if (!isValidFormat) {
		ElMessage.warning(
			'无效的码格式，产品码格式为：字母(1位)+字母数字(7位)，如：A000001K，箱码格式为：X+年月日(6位)+字母(2位)+序列号(4位)，如：X241210AC0125'
		);
		playErrorSound();
		scanInput.value = '';
		return;
	}

	// 先立即添加到列表中，显示为加载状态
	const tempItem = {
		code: code,
		source: source,
		type: codeType,
		productName: '加载中...',
		productId: null,
		status: 'loading',
		productCodes: codeType === 'box' ? [] : null,
		isExpanded: false,
		loadError: false,
		errorMessage: ''
	};

	scannedItems.value.push(tempItem);

	lastScannedItem.value = {
		...tempItem,
		action: 'add'
	};

	ElMessage.success(`码 ${code} 已添加，正在获取详细信息...`);
	// 先不播放提示音，等待详细信息获取后再决定播放哪种提示音
	scanInput.value = '';

	// 异步获取详细信息
	fetchCodeDetails(code, codeType, source, scannedItems.value.length - 1);
}

// 异步获取码详细信息
async function fetchCodeDetails(code: string, codeType: string, source: string, itemIndex: number) {
	let isSuccess = true; // 标记是否成功添加到列表
	try {
		if (codeType === 'box') {
			const packlog = await props.service.itemcode.packlog.getInfoByBoxCode({
				boxCode: code
			});
			if (!packlog || (packlog.source == 'normal' && !packlog.productCodes?.length)) {
				throw new Error('该箱码未关联任何产品');
			}
			if (packlog.status === 0) {
				isSuccess = false;
				throw new Error('该箱码未确认入库');
			}
			if (packlog.status === 2) {
				isSuccess = false;
				throw new Error('人工撤销该装箱，无法入库');
			}
			if (packlog.status === 3) {
				isSuccess = false;
				throw new Error('该箱装箱失败无法入库');
			}

			// 优先检查拆箱状态，因为这是更具体的状态
			if (packlog.packStatus === 2) {
				isSuccess = false;
				throw new Error('该箱码已拆箱，不能整箱扫码');
			}

			if (packlog.transferStatus === 1) {
				isSuccess = false;
				throw new Error('该箱码正在流转中，无法重复出库');
			}

			if (packlog.currentDealerId !== props.userInfo?.dealerId) {
				isSuccess = false;
				throw new Error('该箱码不在本经销商，无法添加');
			}

			const conflictProducts: string[] = [];
			const remainingProducts: string[] = [];

			packlog.productCodes.forEach((productCode: string) => {
				const existingIndex = scannedItems.value.findIndex(
					item => item.type === 'product' && item.code === productCode
				);

				if (existingIndex !== -1) {
					conflictProducts.push(productCode);
				} else {
					remainingProducts.push(productCode);
				}
			});

			if (conflictProducts.length > 0) {
				// 弹窗由用户确认是否合并
				try {
					await ElMessageBox.confirm(
						`箱码 ${code} 中包含 ${conflictProducts.length} 个已作为散件扫描的产品码，是否将它们合并到整箱中？\n\n冲突产品码：${conflictProducts.join('、')}`,
						'确认合并',
						{
							confirmButtonText: '确认合并',
							cancelButtonText: '取消添加',
							type: 'warning',
							distinguishCancelAndClose: true
						}
					);
					// 用户确认合并：移除已作为散件扫描的产品码
					conflictProducts.forEach((productCode: string) => {
						const idx = scannedItems.value.findIndex(
							item => item.type === 'product' && item.code === productCode
						);
						if (idx !== -1) {
							scannedItems.value.splice(idx, 1);
							if (idx < itemIndex) {
								itemIndex--;
							}
						}
					});
				} catch (action) {
					if (action === 'cancel') {
						// 用户取消合并：移除箱码，不进入列表
						scannedItems.value.splice(itemIndex, 1);
						playErrorSound();
						isSuccess = false;
						return;
					}
				}
			}

			// 总部且已选择品牌：检查扫码的商品品牌是否与所选品牌一致（箱码）
			if (isHeadDealer.value && selectedBrandId.value && packlog.brandId && packlog.brandId !== selectedBrandId.value) {
				isSuccess = false;
				const selectedBrandName = brandsData.value.find(b => b.id === selectedBrandId.value)?.name || '所选品牌';
				const scannedBrandName = brandsData.value.find(b => b.id === packlog.brandId)?.name || packlog.brandName || '未知品牌';

				playErrorSound();
				ElMessageBox.alert(
					`该商品品牌与所选品牌不一致，无法出库！\n\n所选品牌：${selectedBrandName}\n商品品牌：${scannedBrandName}`,
					'品牌不一致',
					{
						confirmButtonText: '确定',
						type: 'warning',
						confirmButtonClass: 'el-button--warning'
					}
				);

				// 移除已添加的项目
				scannedItems.value.splice(itemIndex, 1);
				playErrorSound();
				return;
			}

			// 检查品牌是否匹配经销商代理品牌
			if (packlog.brandId && !checkBrandMatch(packlog.brandId)) {
				isSuccess = false;
				const brandName = brandsData.value.find(brand => brand.id === packlog.brandId)?.name || '未知品牌';
				const dealerName = selectedDealerName.value || '目标经销商';

				playErrorSound();
				ElMessageBox.alert(
					`出货品牌不符合代理商！\n\n商品品牌：${brandName}\n目标代理商：${dealerName}\n\n该商品品牌不在代理商 ${dealerName} 的代理品牌列表中，无法出库。`,
					'品牌不匹配',
					{
						confirmButtonText: '确定',
						type: 'warning',
						confirmButtonClass: 'el-button--warning'
					}
				);

				// 移除已添加的项目
				scannedItems.value.splice(itemIndex, 1);
				playErrorSound();
				return;
			}

			// 检查品牌是否在用户可出货品牌列表中
			if (packlog.brandId && !checkUserBrandMatch(packlog.brandId)) {
				const brandName = brandsData.value.find(brand => brand.id === packlog.brandId)?.name || '未知品牌';

				// 先移除临时添加的项目
				scannedItems.value.splice(itemIndex, 1);

				// 提示用户确认是否添加
				playErrorSound();
				try {
					await ElMessageBox.confirm(
						`警告：该商品品牌超出您的出货品牌范围！\n\n商品品牌：${brandName}\n\n该商品品牌不在您的可出货品牌列表中，是否确认添加？`,
						'品牌超出范围',
						{
							confirmButtonText: '确认添加',
							cancelButtonText: '取消',
							type: 'warning',
							distinguishCancelAndClose: true
						}
					);
					// 用户确认添加，重新添加到列表
					scannedItems.value.push({
						code: code,
						type: 'box',
						packlogId: packlog.id,
						status: packlog.status,
						productName: packlog.productName || '未知产品',
						productId: packlog.productId,
						catNumber: packlog.catNumber,
						productCodes: packlog.productCodes,
						brandId: packlog.brandId,
						brandName: packlog.brandName,
						isExpanded: false,
						loadError: false,
						errorMessage: '',
						source: packlog.source || 'normal'
					});
					playSuccessSound();
					return; // 直接返回，不执行后续的正常添加逻辑
				} catch (action) {
					if (action === 'cancel') {
						// 用户选择取消添加
						isSuccess = false;
						return;
					}
				}
			}

			scannedItems.value[itemIndex] = {
				code: code,
				type: 'box',
				packlogId: packlog.id,
				status: packlog.status,
				productName: packlog.productName || '未知产品',
				productId: packlog.productId,
				catNumber: packlog.catNumber,
				productCodes: packlog.productCodes,
				brandId: packlog.brandId,
				isExpanded: false,
				loadError: false,
				errorMessage: '',
				source: packlog.source || 'normal'
			};
		} else if (codeType === 'product') {
			const codeInfo = await props.service.itemcode.code.getInfoByCode({ code, source });
			if (!codeInfo) {
				throw new Error('未找到该码信息');
			}
			if (codeInfo.isSold) {
				isSuccess = false;
				throw new Error('该产品码已售出，无法添加');
			}
			if (codeInfo.transferStatus === 1) {
				isSuccess = false;
				throw new Error('该产品码在流转中，无法添加');
			}
			// if (codeInfo.currentDealerId !== props.userInfo?.dealerId) {
			// 	isSuccess = false;
			// 	throw new Error('该产品码不在本经销商，无法添加');
			// }

			// 总部且已选择品牌：检查扫码的商品品牌是否与所选品牌一致（产品码）
			if (isHeadDealer.value && selectedBrandId.value && codeInfo.brandId && codeInfo.brandId !== selectedBrandId.value) {
				isSuccess = false;
				const selectedBrandName = brandsData.value.find(b => b.id === selectedBrandId.value)?.name || '所选品牌';
				const scannedBrandName = brandsData.value.find(b => b.id === codeInfo.brandId)?.name || codeInfo.brandName || '未知品牌';

				playErrorSound();
				ElMessageBox.alert(
					`该商品品牌与所选品牌不一致，无法出库！\n\n所选品牌：${selectedBrandName}\n商品品牌：${scannedBrandName}`,
					'品牌不一致',
					{
						confirmButtonText: '确定',
						type: 'warning',
						confirmButtonClass: 'el-button--warning'
					}
				);

				// 移除已添加的项目
				scannedItems.value.splice(itemIndex, 1);
				playErrorSound();
				return;
			}

			// 检查品牌是否匹配经销商代理品牌
			if (codeInfo.brandId && !checkBrandMatch(codeInfo.brandId)) {
				isSuccess = false;
				const brandName = brandsData.value.find(brand => brand.id === codeInfo.brandId)?.name || '未知品牌';
				const dealerName = selectedDealerName.value || '目标经销商';

				ElMessageBox.alert(
					`出货品牌不符合代理商！\n\n商品品牌：${brandName}\n目标代理商：${dealerName}\n\n该商品品牌不在代理商 ${dealerName} 的代理品牌列表中，无法出库。`,
					'品牌不匹配',
					{
						confirmButtonText: '确定',
						type: 'warning',
						confirmButtonClass: 'el-button--warning'
					}
				);

				// 移除已添加的项目
				scannedItems.value.splice(itemIndex, 1);
				playErrorSound();
				return;
			}

			// 检查品牌是否在用户可出货品牌列表中
			if (codeInfo.brandId && !checkUserBrandMatch(codeInfo.brandId)) {
				const brandName = brandsData.value.find(brand => brand.id === codeInfo.brandId)?.name || '未知品牌';

				// 先移除临时添加的项目
				scannedItems.value.splice(itemIndex, 1);

				// 提示用户确认是否添加
				playErrorSound();
				try {
					await ElMessageBox.confirm(
						`警告：该商品品牌超出您的出货品牌范围！\n\n商品品牌：${brandName}\n\n该商品品牌不在您的可出货品牌列表中，是否确认添加？`,
						'品牌超出范围',
						{
							confirmButtonText: '确认添加',
							cancelButtonText: '取消添加',
							type: 'warning',
							distinguishCancelAndClose: true
						}
					);
					// 用户确认添加，重新添加到列表
					scannedItems.value.push({
						code: code,
						type: 'product',
						productName: codeInfo.productName,
						productId: codeInfo.productId,
						catNumber: codeInfo.catNumber,
						brandId: codeInfo.brandId,
						brandName: codeInfo.brandName,
						loadError: false,
						errorMessage: '',
						source: codeInfo.source || 'normal'
					});
					playSuccessSound();
					return; // 直接返回，不执行后续的正常添加逻辑
				} catch (action) {
					if (action === 'cancel') {
						// 用户选择取消添加

						isSuccess = false;
						return;
					}
				}
			}

			scannedItems.value[itemIndex] = {
				code: code,
				type: 'product',
				productName: codeInfo.productName,
				productId: codeInfo.productId,
				catNumber: codeInfo.catNumber,
				brandId: codeInfo.brandId,
				loadError: false,
				errorMessage: '',
				source: codeInfo.source || 'normal'
			};
		}

		lastScannedItem.value = {
			...scannedItems.value[itemIndex],
			action: 'add'
		};

		console.log(`码 ${code} 详细信息获取成功`);
	} catch (error: any) {
		console.error(`获取码 ${code} 详细信息失败:`, error);
		isSuccess = false;

		// 检查是否为网络错误
		if (isNetworkError(error)) {
			// 网络错误，允许重试
			scannedItems.value[itemIndex] = {
				...scannedItems.value[itemIndex],
				productName: '获取失败',
				loadError: true,
				errorMessage: error.message || '网络错误，请重试'
			};
			ElMessage.error(`获取码 ${code} 详细信息失败: ${error.message || '网络错误，请稍后重试'}`);
			playErrorSound();
		} else {
			// 其他业务错误，从列表中移除
			ElMessage.error(`码 ${code} 查询失败: ${error.message || '未知错误'}`);
			scannedItems.value.splice(itemIndex, 1);
			playErrorSound();
		}
	} finally {
		// 如果成功添加到列表且没有弹出提示框，播放成功提示音
		if (isSuccess) {
			playSuccessSound();
		}
	}
}

// 检查是否有未完全获取或绑定信息的码
function hasIncompleteItems(): boolean {
	return scannedItems.value.some(item => {
		// 检查是否有加载中的项目
		if (item.status === 'loading' || item.status === 'binding') {
			return true;
		}
		// 检查是否有加载错误的项目
		if (item.loadError) {
			return true;
		}
		return false;
	});
}

// 检查错误是否为网络错误
function isNetworkError(error: any): boolean {
	if (!error) return false;

	const errorMessage = error.message || error.toString() || '';
	const networkErrorKeywords = [
		'网络错误',
		'network error',
		'timeout',
		'connection',
		'fetch',
		'request failed',
		'服务器连接失败',
		'连接超时',
		'请求超时'
	];

	return networkErrorKeywords.some(keyword =>
		errorMessage.toLowerCase().includes(keyword.toLowerCase())
	);
}

// 重试获取码信息
async function retryFetchCodeInfo(itemIndex: number) {
	const item = scannedItems.value[itemIndex];
	if (!item || !item.loadError) {
		return;
	}

	scannedItems.value[itemIndex] = {
		...item,
		productName: '加载中...',
		loadError: false,
		errorMessage: ''
	};

	await fetchCodeDetails(item.code, item.type, item.source, itemIndex);
}

// 撤销扫码处理
function handleUndoScan(code: string) {
	if (scannedItems.value.length === 0) {
		ElMessage.warning('没有可撤销的扫码记录');
		scanInput.value = '';
		return;
	}

	let foundIndex = -1;
	let foundType = '';
	let foundInBox = false;
	let boxIndex = -1;
	let productIndex = -1;

	foundIndex = scannedItems.value.findIndex(item => item.code === code);

	if (foundIndex !== -1) {
		foundType = scannedItems.value[foundIndex].type;
	} else {
		for (let i = 0; i < scannedItems.value.length; i++) {
			const item = scannedItems.value[i];
			if (item.type === 'box' && item.productCodes) {
				const pIndex = item.productCodes.findIndex((pCode: string) => pCode === code);
				if (pIndex !== -1) {
					foundInBox = true;
					boxIndex = i;
					productIndex = pIndex;
					foundType = 'product-in-box';
					break;
				}
			}
		}
	}

	if (foundIndex === -1 && !foundInBox) {
		ElMessage.warning(`未找到码 ${code}，无法撤销`);
		playErrorSound();
		scanInput.value = '';
		return;
	}

	try {
		if (foundInBox) {
			const boxItem = scannedItems.value[boxIndex];
			boxItem.productCodes.splice(productIndex, 1);

			lastScannedItem.value = {
				code: code,
				type: 'product',
				productName: boxItem.productName,
				productId: boxItem.productId,
				action: 'undo'
			};

			if (boxItem.productCodes.length === 0) {
				scannedItems.value.splice(boxIndex, 1);
				ElMessage.success(`箱码 ${boxItem.code} 已完全撤销（箱内产品码已全部移除）`);
			} else {
				boxItem.status = 2;
				ElMessage.success(
					`产品码 ${code} 已从箱码 ${boxItem.code} 中撤销，箱码已变为拆包状态`
				);
			}
		} else {
			const removedItem = scannedItems.value[foundIndex];
			scannedItems.value.splice(foundIndex, 1);

			lastScannedItem.value = {
				...removedItem,
				action: 'undo'
			};

			if (foundType === 'box') {
				ElMessage.success(
					`箱码 ${code} 已撤销（包含 ${removedItem.productCodes?.length || 0} 个产品码）`
				);
			} else {
				ElMessage.success(`产品码 ${code} 已撤销`);
			}
		}

		if (scannedItems.value.length === 0) {
			lastScannedItem.value = null;
		}

		playSuccessSound();
	} catch (error: any) {
		console.error('撤销扫码失败:', error);
		ElMessage.error(`撤销码 ${code} 失败: ${error.message || '请稍后重试'}`);
		playErrorSound();
	} finally {
		scanInput.value = '';
	}
}

// 快速绑定扫码处理
async function handleBindScan(code: string) {
	if (!currentBindingProduct.value) {
		ElMessage.warning('请先选择要绑定的产品');
		scanInput.value = '';
		return;
	}

	if (scannedItems.value.some(item => item.code === code)) {
		ElMessage.warning(`码 ${code} 已扫描`);
		playErrorSound();
		scanInput.value = '';
		return;
	}

	const productCodePattern = /^[A-Z][0-9A-Z]{7}$/;
	const miduoCodePattern = /^[0-9]{8}$/;

	let source = 'normal';
	let isValidFormat = false;

	if (productCodePattern.test(code)) {
		const codeWithoutCheck = code.slice(0, -1);
		const providedCheck = code.slice(-1);
		const calculatedCheck = generateCheckDigit(codeWithoutCheck);

		if (providedCheck !== calculatedCheck) {
			ElMessage.warning(`产品码 ${code} 校验失败，请检查输入是否正确`);
			playErrorSound();
			scanInput.value = '';
			return;
		}
		isValidFormat = true;
	} else if (miduoCodePattern.test(code)) {
		source = 'miduo';
		isValidFormat = true;
	}

	if (!isValidFormat) {
		ElMessage.warning('快速绑定模式只支持产品码和米多码');
		playErrorSound();
		scanInput.value = '';
		return;
	}

	// 检查产品品牌是否匹配经销商代理品牌
	if (currentBindingProduct.value.brandId && !checkBrandMatch(currentBindingProduct.value.brandId)) {
		const brandName = brandsData.value.find(brand => brand.id === currentBindingProduct.value.brandId)?.name || '未知品牌';
		const dealerName = selectedDealerName.value || '目标经销商';

		playErrorSound();
		ElMessageBox.alert(
			`出货品牌不符合代理商！\n\n产品品牌：${brandName}\n目标代理商：${dealerName}\n\n该产品品牌不在代理商 ${dealerName} 的代理品牌列表中，无法绑定。`,
			'品牌不匹配',
			{
				confirmButtonText: '确定',
				type: 'warning',
				confirmButtonClass: 'el-button--warning'
			}
		);

		scanInput.value = '';
		return;
	}



	const tempItem = {
		code: code,
		source: source,
		type: 'product',
		productName: currentBindingProduct.value.name,
		productId: currentBindingProduct.value.id,
		catNumber: currentBindingProduct.value.catNumber,
		brandId: currentBindingProduct.value.brandId,
		status: 'binding',
		productCodes: null,
		isExpanded: false,
		loadError: false,
		errorMessage: '',
		isNewBinding: true
	};

	scannedItems.value.push(tempItem);

	lastScannedItem.value = {
		...tempItem,
		action: 'bind'
	};

	ElMessage.success(`正在绑定码 ${code} 到产品 ${currentBindingProduct.value.name}...`);
	scanInput.value = '';

	try {
		await performBinding(code, currentBindingProduct.value, scannedItems.value.length - 1);
	} catch (error) {
		console.error('绑定失败:', error);
	}
}

// 执行绑定操作
async function performBinding(code: string, product: any, itemIndex: number) {
	try {
		const result = await props.service.itemcode.code.bindWithStock({
			code: code,
			productId: product.id,
			productName: product.name,
			catNumber: product.catNumber,
			brandId: product.brandId,
			brandName: product.brandName,
			source: scannedItems.value[itemIndex].source,
			dealerId: selectedDealerId.value
		});

		if (scannedItems.value[itemIndex]) {
			scannedItems.value[itemIndex].status = 'normal';
			scannedItems.value[itemIndex].loadError = false;
		}

		ElMessage.success(`码 ${code} 绑定成功并已增加库存`);
		playSuccessSound();
	} catch (error: any) {
		console.error('绑定操作失败:', error);

		// 检查是否为网络错误
		if (isNetworkError(error)) {
			// 网络错误，允许重试
			if (scannedItems.value[itemIndex]) {
				scannedItems.value[itemIndex].status = 'error';
				scannedItems.value[itemIndex].loadError = true;
				scannedItems.value[itemIndex].errorMessage = error.message || '绑定失败';
			}
			ElMessage.error(`绑定码 ${code} 失败: ${error.message || '网络错误，请稍后重试'}`);
		} else {
			// 其他业务错误，从列表中移除
			ElMessage.error(`码 ${code} 绑定失败: ${error.message || '未知错误'}`);
			scannedItems.value.splice(itemIndex, 1);
		}
		playErrorSound();
	}
}

// 撤销绑定操作
async function undoBinding(code: string, itemIndex: number) {
	try {
		const result = await props.service.itemcode.code.unbindWithStock({
			code: code,
			reason: '用户撤销绑定操作'
		});

		scannedItems.value.splice(itemIndex, 1);

		ElMessage.success(`码 ${code} 绑定已撤销并已减少库存`);
		playSuccessSound();
	} catch (error: any) {
		console.error('撤销绑定失败:', error);
		ElMessage.error(`撤销绑定码 ${code} 失败: ${error.message || '请稍后重试'}`);
		playErrorSound();
	}
}

function removeItem(index: number) {
	scannedItems.value.splice(index, 1);
	if (scannedItems.value.length === 0) {
		lastScannedItem.value = null;
	}
	ElMessage.success('项目已移除');
}

// 清空全部扫码项
function clearAllScanned() {
	ElMessageBox.confirm('确定要清空所有已扫描的商品吗？', '确认清空', {
		confirmButtonText: '确定',
		cancelButtonText: '取消',
		type: 'warning'
	})
		.then(() => {
			scannedItems.value = [];
			lastScannedItem.value = null;
			activeCollapseItems.value = [];
			ElMessage.success('已清空所有扫码项');
		})
		.catch(() => {
			// 用户取消，不做任何操作
		});
}

// 切换箱码展开/折叠状态
function toggleBoxExpansion(index: number) {
	const item = scannedItems.value[index];
	if (item && item.type === 'box') {
		item.isExpanded = !item.isExpanded;
	}
}

function removeProductFromBox(boxIndex: number, productIndex: number) {
	const box = scannedItems.value[boxIndex];
	if (box && box.type === 'box' && box.productCodes) {
		box.productCodes.splice(productIndex, 1);
		box.status = 2; // 拆包
	}
}

// 确认出库
async function confirmOutbound() {
	if (!selectedDealerId.value) {
		ElMessage.warning('请先选择目标经销商');
		return;
	}

	// 懒加载模式下，树只展示有效经销商；同时检查缓存和 dealerOptions
	if (
		selectedType.value === 0 &&
		!dealerOptions.value.some(d => d.id === selectedDealerId.value) &&
		!dealerInfoCache.value.has(selectedDealerId.value)
	) {
		ElMessage.warning('普通出库只能选择下级经销商');
		return;
	}
	if (
		selectedType.value === 1 &&
		!dealerOptions.value.some(d => d.id === selectedDealerId.value)
	) {
		ElMessage.warning('退货只能选择上级经销商');
		return;
	}

	// 检查是否有未完全获取或绑定信息的码
	if (hasIncompleteItems()) {
		const failedItems = scannedItems.value.filter(item => item.loadError);
		const loadingItems = scannedItems.value.filter(item => item.status === 'loading' || item.status === 'binding');

		let message = '无法出库：';
		if (loadingItems.length > 0) {
			message += `有 ${loadingItems.length} 个项目正在处理中；`;
		}
		if (failedItems.length > 0) {
			message += `有 ${failedItems.length} 个项目获取信息失败；`;
		}
		message += '请等待处理完成或重试网络错误的项目后再出库。';

		ElMessage.warning(message);
		return;
	}

	if (scannedItems.value.length === 0) {
		ElMessage.warning('请先扫描需要出库的产品或箱码');
		return;
	}

	ElMessageBox.confirm(`请仔细核对产品信息和出库数量后点击确认`, '确认出库', {
		confirmButtonText: '确认',
		cancelButtonText: '取消',
		type: 'warning'
	})
		.then(async () => {
			// 确定品牌：总部使用选择的品牌，非总部从第一个扫描商品推断
			let outboundBrandId = selectedBrandId.value;
			let outboundBrandName = brandsData.value.find(b => b.id === outboundBrandId)?.name || '';
			if (!outboundBrandId) {
				const firstItem = scannedItems.value.find(item => item.brandId);
				if (firstItem) {
					outboundBrandId = firstItem.brandId;
					outboundBrandName = brandsData.value.find(b => b.id === firstItem.brandId)?.name || firstItem.brandName || '';
				}
			}

			const outboundData = {
				id: isEditingDraft.value ? currentDraftId.value : undefined,
				transferOrderNumber: outboundOrderNumber.value,
				toDealerId: selectedDealerId.value,
				toDealerName: selectedDealerName.value,
				scannedItems: scannedItems.value,
				type: selectedType.value,
				brandId: outboundBrandId,
				brandName: outboundBrandName
			};
			ElMessage.info('正在提交出库请求...');
			try {
				await props.service.inventory.transfer.outBound(outboundData);

				ElMessage.success('出库成功!');
				stopAutoSave();
				resetForm();
				visible.value = false;
				emit('success');
				emit('refresh');
			} catch (error: any) {
				console.error('出库失败:', error);
				ElMessage.error(`出库失败: ${error.message || '请稍后重试'}`);
			}
		})
		.catch(() => {
			ElMessage.info('已取消出库');
		});
}

// 启动自动保存
// 防抖保存函数
let saveDebounceTimer: number | null = null;

function debouncedAutoSave() {
	if (saveDebounceTimer) {
		clearTimeout(saveDebounceTimer);
	}
	saveDebounceTimer = setTimeout(() => {
		performAutoSave();
	}, 1000); // 1秒防抖
}

function startAutoSave() {
	stopAutoSave();

	autoSaveTimer.value = setInterval(async () => {
		if (selectedDealerId.value && scannedItems.value.length > 0 && !isAutoSaving.value) {
			await performAutoSave();
		}
	}, autoSaveInterval.value);

	console.log('自动保存已启动，间隔：', autoSaveInterval.value / 1000, '秒');
}

// 停止自动保存
function stopAutoSave() {
	if (autoSaveTimer.value) {
		clearInterval(autoSaveTimer.value);
		autoSaveTimer.value = null;
		console.log('自动保存已停止');
	}

	// 清理防抖定时器
	if (saveDebounceTimer) {
		clearTimeout(saveDebounceTimer);
		saveDebounceTimer = null;
	}
}

// 执行自动保存，返回 true 表示实际执行了保存，false 表示被跳过
// 手动保存时传入 force=true 可跳过 5 秒冷却限制
async function performAutoSave(force = false): Promise<boolean> {
	if (isAutoSaving.value) {
		console.log('自动保存正在进行中，跳过本次保存');
		return false;
	}

	// 检查基本条件
	if (!selectedDealerId.value || scannedItems.value.length === 0) {
		console.log('缺少必要条件，跳过自动保存');
		return false;
	}

	// 防止短时间内重复保存（距离上次保存不足5秒）
	// force=true 表示手动保存，不受此限制
	if (!force && lastAutoSaveTime.value) {
		const timeDiff = Date.now() - lastAutoSaveTime.value.getTime();
		if (timeDiff < 5000) {
			console.log('距离上次保存时间过短，跳过本次保存');
			return false;
		}
	}

	isAutoSaving.value = true;
	console.log('开始执行自动保存...');

	try {
		const validItems = scannedItems.value.filter(
			item => !item.loadError && item.status !== 'loading'
		);

		if (validItems.length === 0) {
			console.log('没有有效的商品数据，跳过自动保存');
			return false;
		}

		const draftData = {
			id: currentDraftId.value,
			transferOrderNumber: outboundOrderNumber.value,
			type: selectedType.value,
			fromDealerId: props.userInfo?.dealerId,
			fromDealerName: props.userInfo?.dealerName,
			toDealerId: selectedDealerId.value,
			toDealerName: selectedDealerName.value,
			brandId: selectedBrandId.value,
			brandName: selectedBrandId.value ? (brandsData.value.find(b => b.id === selectedBrandId.value)?.name || '') : '',
			scannedMetadata: validItems,
			status: 2
		};

		// 记录当前 epoch，等异步操作完成后检查经销商是否已切换
		const epoch = saveEpoch;

		if (isEditingDraft.value && currentDraftId.value) {
			console.log('更新暂存数据:', currentDraftId.value);
			await props.service.inventory.transfer.update(draftData);
			if (epoch !== saveEpoch) {
				console.log('经销商已切换，丢弃更新结果');
				return false;
			}
		} else {
			console.log('创建新的暂存数据');
			const result = await props.service.inventory.transfer.add(draftData);
			if (epoch !== saveEpoch) {
				console.log('经销商已切换，丢弃新建结果');
				return false;
			}
			if (result && result.id) {
				currentDraftId.value = result.id;
				isEditingDraft.value = true;
			}
		}

		lastAutoSaveTime.value = new Date();
		console.log('自动保存成功，时间：', lastAutoSaveTime.value.toLocaleTimeString());
		return true;
	} catch (error: any) {
		console.error('自动保存失败:', error);
		return false;
	} finally {
		isAutoSaving.value = false;
	}
}

// 手动保存
async function manualSave() {
	if (!selectedDealerId.value || scannedItems.value.length === 0) {
		ElMessage.warning('请先选择目标经销商并添加产品');
		return;
	}

	ElMessage.info('正在保存数据...');
	const saved = await performAutoSave(true); // force=true 跳过 5 秒冷却
	if (saved) {
		ElMessage.success('数据保存成功');
	} else {
		ElMessage.warning('没有可保存的有效数据（所有项目可能仍在加载中或加载失败）');
	}
}

// 处理弹窗关闭
function handleDialogClose() {
	stopAutoSave();

	const hasData = selectedDealerId.value && scannedItems.value.length > 0;

	if (hasData && !isEditingDraft.value) {
		ElMessageBox.confirm('当前有未保存的出库数据，是否要暂存？', '确认关闭', {
			confirmButtonText: '暂存并关闭',
			cancelButtonText: '直接关闭',
			distinguishCancelAndClose: true,
			type: 'warning'
		})
			.then(() => {
				saveDraft(true);
			})
			.catch((action: string) => {
				if (action === 'cancel') {
					resetForm();
					visible.value = false;
				}
			});
	} else {
		// 如果列表为空但存在草稿，则删除草稿
		if (scannedItems.value.length === 0 && isEditingDraft.value && currentDraftId.value) {
			deleteDraft();

		}
		resetForm();
		visible.value = false;
	}
}

	// 处理缩小按钮点击：暂存数据并关闭弹窗，通知父组件显示恢复条
	async function handleMinimize() {
		if (!selectedDealerId.value || scannedItems.value.length === 0) {
			ElMessage.warning('请先选择目标经销商并添加产品');
			return;
		}

		// 先捕获数据，因为 saveDraft 内部会 resetForm 清空
		const minimizeInfo = {
			transferOrderNumber: outboundOrderNumber.value,
			toDealerName: selectedDealerName.value || '未知经销商',
			itemCount: scannedItems.value.length,
			brandName: selectedBrandId.value ? (brandsData.value.find(b => b.id === selectedBrandId.value)?.name || '') : ''
		};
		const draftId = await saveDraft(true);
		if (draftId) {
			emit('minimize', { draftId, ...minimizeInfo });
		}

	}

	// 重置表单数据
	function resetForm() {
		scannedItems.value = [];
		scanInput.value = '';
		activeCollapseItems.value = [];
		selectedDealerId.value = undefined;
		lastScannedItem.value = null;
		outboundOrderNumber.value = '';
		scanMode.value = 'normal';

		dealerOptions.value = [];
		selectedType.value = 0;
		isEditingDraft.value = false;
		currentDraftId.value = null;
		isTransferInfoCollapsed.value = false;

		dealerInfoCache.value = new Map();
		dealerTreeCacheData.value = [];

		lastAutoSaveTime.value = null;
		isAutoSaving.value = false;
	}

	// 删除草稿
	async function deleteDraft() {
		if (!currentDraftId.value) {
			console.log('没有草稿ID，跳过删除');
			return;
		}

		try {
			await props.service.inventory.transfer.delete({ ids: [currentDraftId.value] });
			console.log('草稿删除成功:', currentDraftId.value);
			currentDraftId.value = null;
			isEditingDraft.value = false;
			emit('refresh');

		} catch (error: any) {
			console.error('删除草稿失败:', error);
		}
	}

	// 暂存功能
	async function saveDraft(autoClose = false): Promise<number | null> {
		if (!selectedDealerId.value || scannedItems.value.length === 0) {
			ElMessage.warning('请先选择目标经销商并添加产品');
			return null;
		}

		const validItems = scannedItems.value.filter(
			item => !item.loadError && item.status !== 'loading'
		);

		if (validItems.length === 0) {
			ElMessage.warning('没有有效的商品数据可以暂存');
			return null;
		}

		const draftData = {
			id: currentDraftId.value,
			transferOrderNumber: outboundOrderNumber.value,
			type: selectedType.value,
			fromDealerId: props.userInfo?.dealerId,
			fromDealerName: props.userInfo?.dealerName,
			toDealerId: selectedDealerId.value,
			toDealerName: selectedDealerName.value,
			brandId: selectedBrandId.value,
			brandName: selectedBrandId.value ? (brandsData.value.find(b => b.id === selectedBrandId.value)?.name || '') : '',
			scannedMetadata: validItems,
			status: 2
		};

		try {
			let savedId: number | null = null;
			ElMessage.info('正在保存暂存数据...');

			if (isEditingDraft.value && currentDraftId.value) {
				await props.service.inventory.transfer.update(draftData);
				savedId = currentDraftId.value;
				ElMessage.success('暂存数据更新成功');
			} else {
				const result = await props.service.inventory.transfer.add(draftData);
				savedId = result?.id || null;
				if (savedId) {
					currentDraftId.value = savedId;
				}
				ElMessage.success('数据暂存成功');
			}

			emit('refresh');

			if (autoClose) {
				stopAutoSave();
				resetForm();
				visible.value = false;
			}
			return savedId;
		} catch (error: any) {
			console.error('暂存失败:', error);
			ElMessage.error(`暂存失败: ${error.message || '请稍后重试'}`);
			return null;
		}
	}

	function beforeImportExcel(file: File) {
		const reader = new FileReader();
		reader.onload = async function (e) {
			try {
				const data = new Uint8Array(e.target?.result as ArrayBuffer);
				const workbook = XLSX.read(data, { type: 'array' });
				const sheetName = workbook.SheetNames[0];
				const worksheet = workbook.Sheets[sheetName];
				const json = XLSX.utils.sheet_to_json<any>(worksheet);
				if (!json.length) {
					ElMessage.warning('导入的文件没有数据');
					return false;
				}

				// 收集所有码值进行批量校验
				const allCodes: string[] = [];
				console.log('json', json);
				json.forEach(row => {
					if (row['码值']) {
						const code = row['码值'].toString().trim();
						if (code && !allCodes.includes(code)) {
							allCodes.push(code);
						}
					}
				});

				if (allCodes.length === 0) {
					ElMessage.warning('未找到有效的码值数据');
					return false;
				}

				// 过滤掉已经扫描过的码值
				const newCodes = allCodes.filter(code => {
					const alreadyScanned = scannedItems.value.some(item => item.code === code);
					if (alreadyScanned) { return false; }
					const inBox = scannedItems.value.some(item => {
						if (item.type === 'box' && item.productCodes) {
							return item.productCodes.includes(code);
						}
						return false;
					});
					return !inBox;
				});

				if (newCodes.length === 0) {
					ElMessage.warning('所有码值都已经扫描过了');
					return false;
				}

				ElMessage.info('正在校验码的有效性...');
				const checkResult = await props.service.itemcode.code.batchCheck({ codes: newCodes });

				if (checkResult.invalidCodes && checkResult.invalidCodes.length > 0) {
					const errorMessages = checkResult.invalidCodes
						.map(item => `${item.code}: ${item.reason}`)
						.join('\n');

					playErrorSound();
					ElMessageBox.alert(
						`以下码校验未通过，请检查后重新导入：\n${errorMessages}`,
						'导入失败',
						{ type: 'error' }
					);
					return false;
				}

				let successCount = 0;
				const skipCount = allCodes.length - newCodes.length;

				for (const code of newCodes) {
					try {
						const productCodePattern = /^[A-Z][0-9A-Z]{7}$/;
						const miduoCodePattern = /^[0-9]{8}$/;
						const boxCodePattern = /^X\d{6}[A-Z]{2}\d{4}$/;

						let isValidFormat = false;
						let source = 'normal';
						let codeType = '';

						if (productCodePattern.test(code)) {
							const codeWithoutCheck = code.slice(0, -1);
							const providedCheck = code.slice(-1);
							const calculatedCheck = generateCheckDigit(codeWithoutCheck);
							if (providedCheck === calculatedCheck) {
								isValidFormat = true;
								codeType = 'product';
							}
						} else if (boxCodePattern.test(code)) {
							const dateStr = code.substring(1, 7);
							const year = '20' + dateStr.substring(0, 2);
							const month = dateStr.substring(2, 4);
							const day = dateStr.substring(4, 6);
							const date = new Date(parseInt(year), parseInt(month) - 1, parseInt(day));
							if (date.toString() !== 'Invalid Date' && date.getFullYear() === parseInt(year) && date.getMonth() === parseInt(month) - 1 && date.getDate() === parseInt(day)) {
								isValidFormat = true;
								codeType = 'box';
							}
						} else if (miduoCodePattern.test(code)) {
							isValidFormat = true;
							source = 'miduo';
							codeType = 'product';
						}

						if (isValidFormat) {
							const tempItem = {
								code: code,
								source: source,
								type: codeType,
								productName: '加载中...',
								productId: null,
								status: 'loading',
								productCodes: codeType === 'box' ? [] : null,
								isExpanded: false,
								loadError: false,
								errorMessage: ''
							};
							scannedItems.value.push(tempItem);
							successCount++;
							fetchCodeDetails(code, codeType, source, scannedItems.value.length - 1);
						} else {
							console.warn(`跳过无效格式的码: ${code}`);
						}
					} catch (error) {
						console.error(`处理码 ${code} 时出错:`, error);
					}
				}

				if (successCount > 0) {
					lastScannedItem.value = {
						code: '批量导入',
						type: 'import',
						productName: `${successCount} 个码值`,
						action: 'add'
					};
				}

				let message = `成功导入 ${successCount} 个码值`;
				if (skipCount > 0) {
					message += `，跳过 ${skipCount} 个重复码值`;
				}
				ElMessage.success(message);

				if (successCount > 0) {
					playSuccessSound();
					debouncedAutoSave();
				}
			} catch (error) {
				console.error('导入Excel失败:', error);
				ElMessage.error('导入失败，请检查文件格式是否正确');
			}
		};

		reader.readAsArrayBuffer(file);
		return false;
	}

	// 对外暴露的方法 - 用于编辑暂存单
	async function editDraft(draftData: any) {
		isEditingDraft.value = true;
		currentDraftId.value = draftData.id;
		selectedType.value = draftData.type || 0;
		const targetDealerId = draftData.toDealerId;
		outboundOrderNumber.value = draftData.transferOrderNumber || '';

		// 恢复品牌筛选
		if (draftData.brandId != null) {
			selectedBrandId.value = draftData.brandId;
		}

		if (draftData.scannedMetadata) {
			scannedItems.value = draftData.scannedMetadata;
		} else {
			scannedItems.value = [];
		}

		await handleTypeSelectChange(selectedType.value);

		if (targetDealerId && !dealerInfoCache.value.has(targetDealerId)) {
			try {
				const info = await props.service.dealer.dealer.info({ id: targetDealerId });
				if (info) {
					dealerInfoCache.value.set(targetDealerId, {
						name: info.name,
						brandIds: info.brandIds,
						parentId: info.parentId,
						level: info.level
					});
					dealerTreeCacheData.value.push({
						id: info.id,
						label: info.name,
						value: info.id
					});
				}
			} catch (error) {
				console.error('获取经销商信息失败:', error);
			}
		}
		console.log('[editDraft] dealerTreeCacheData:', dealerTreeCacheData.value.length, 'items');
		selectedDealerId.value = targetDealerId;

		startAutoSave();
	}

	// 界面相关的计算属性和方法
	const formData = reactive({});

	// 获取扫码输入框占位符
	function getScanPlaceholder() {
		switch (scanMode.value) {
			case 'normal': return '请扫描或输入箱码/产品码';
			case 'undo': return '请扫描要撤销的箱码/产品码';
			case 'bind': return '请先选择产品，然后扫描要绑定的产品码';
			default: return '';
		}
	}

	// 获取扫码按钮类型
	function getScanButtonType() {
		switch (scanMode.value) {
			case 'normal': return 'primary';
			case 'undo': return 'danger';
			case 'bind': return 'warning';
			default: return 'primary';
		}
	}

	// 获取扫码按钮禁用状态
	function getScanButtonDisabled() {
		if (!selectedDealerId.value) return true;
		if (scanMode.value === 'undo' && scannedItems.value.length === 0) return true;
		if (scanMode.value === 'bind' && !selectedProductForBinding.value) return true;
		return false;
	}

	// 获取扫码按钮文字
	function getScanButtonText() {
		switch (scanMode.value) {
			case 'normal': return '添加';
			case 'undo': return '撤销';
			case 'bind': return '绑定';
			default: return '扫描';
		}
	}

	// 获取反馈文本
	function getFeedbackText(item: any) {
		const actionText = item.action === 'undo' ? '刚撤销：' : item.action === 'bind' ? '刚绑定：' : '刚添加：';
		const typeText = item.type === 'box' ? '箱码' : item.type == 'miduo' ? '米多产品码' : '产品码';
		const productText = `(${item.productName || '未知产品'}${item.source === 'miduo' ? ' [米多]' : ''})`;
		const countText = item.type === 'box' ? ` - ${item.productCodes?.length || 0}件` : '';
		return `${actionText}${typeText}: ${item.code} ${productText}${countText}`;
	}

	// 获取空状态描述
	function getEmptyDescription() {
		const typeText = selectedType.value === 1 ? '退货' : selectedType.value === 2 ? '调拨' : '';
		return `请选择目标经销商后开始扫码${typeText}商品`;
	}

	// 获取操作提示信息
	function getOperationTip() {
		if (!selectedDealerId.value) return '请先选择目标经销商';
		switch (scanMode.value) {
			case 'normal': return '录入模式：扫描箱码或产品码进行添加';
			case 'undo':
				if (scannedItems.value.length === 0) return '撤销模式：当前没有可撤销的项目';
				return '撤销模式：扫描要移除的箱码或产品码';
			case 'bind':
				if (!selectedProductForBinding.value) return '绑定模式：请先选择要绑定的产品';
				return `绑定模式：扫描产品码绑定到 ${currentBindingProduct.value?.name}`;
			default: return '';
		}
	}

	// 切换转运信息面板折叠状态
	function toggleTransferInfoCollapse() {
		isTransferInfoCollapsed.value = !isTransferInfoCollapsed.value;
	}

	// 处理商品项的删除/解绑操作
	async function handleItemDelete(item: any, itemIndex: number) {
		if (item.isNewBinding) {
			try {
				await ElMessageBox.confirm(
					`确定要解除产品码 "${item.code}" 与产品 "${item.productName}" 的绑定吗？`,
					'解除绑定确认',
					{
						confirmButtonText: '确定解绑',
						cancelButtonText: '取消',
						type: 'warning',
						confirmButtonClass: 'el-button--danger'
					}
				);
				await undoBinding(item.code, itemIndex);
			} catch {
				// 用户取消操作
			}
		} else {
			removeItem(itemIndex);
		}
	}

	// 处理商品项的重试操作
	async function handleItemRetry(item: any, itemIndex: number) {
		if (!item.loadError) return;

		if (item.isNewBinding) {
			if (!selectedProductForBinding.value || !currentBindingProduct.value) {
				ElMessage.warning('请先选择要绑定的产品');
				return;
			}
			item.loadError = false;
			item.errorMessage = '';
			item.status = 'binding';
			try {
				await performBinding(item.code, currentBindingProduct.value, itemIndex);
				item.status = 'normal';
				ElMessage.success(`产品码 ${item.code} 重新绑定成功`);
			} catch (error: any) {
				if (isNetworkError(error)) {
					item.loadError = true;
					item.errorMessage = error.message || '重新绑定失败';
					item.status = 'normal';
					ElMessage.error(`重新绑定失败: ${error.message}`);
				} else {
					ElMessage.error(`绑定失败: ${error.message || '未知错误'}`);
					scannedItems.value.splice(itemIndex, 1);
				}
			}
		} else {
			retryFetchCodeInfo(itemIndex);
		}
	}


	// 对外暴露的方法 - 用于新建出库
	function openNew() {
		resetForm();
		dealerSearchLoading.value = false;
		outboundOrderNumber.value = generateOutboundOrderNumber();
		visible.value = true;
		handleTypeSelectChange(0);
		startAutoSave();
	}

	// 暴露方法给父组件
	defineExpose({
		editDraft,
		openNew
	});

	// 在页面卸载时停止自动保存
	onUnmounted(() => {
		stopAutoSave();
	});

	// 在页面隐藏时执行一次保存
	onBeforeUnmount(() => {
		if (selectedDealerId.value && scannedItems.value.length > 0) {
			debouncedAutoSave();
		}
	});

	// 监听页面可见性变化，在页面隐藏时保存
	onMounted(() => {
		try {
			initAudioEffects();
		} catch (error) {
			console.log('初始化音效失败:', error);
		}

		document.addEventListener('visibilitychange', () => {
			if (document.hidden && selectedDealerId.value && scannedItems.value.length > 0) {
				debouncedAutoSave();
			}
		});
	});
	</script>

	<style scoped>
	/* ===== 全局基础样式 ===== */
	.outbound-dialog {
		--el-dialog-padding-primary: 0;
	}

	.outbound-dialog :deep(.el-dialog__body) {
		padding: 0;
	}

	/* ===== 自定义标题栏样式 ===== */
	.custom-dialog-header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 0;
		margin-right: 8px;
	}

	.dialog-header-title {
		font-size: 16px;
		font-weight: 600;
		color: #1f2937;
	}

	.dialog-header-actions {
		display: flex;
		align-items: center;
		gap: 4px;
	}

	.header-minimize-btn,
	.header-close-btn {
		font-size: 16px;
		color: #909399;
		border: none;
		padding: 4px;
		min-width: auto;
		height: auto;
	}

	.header-minimize-btn:hover {
		color: #6366f1;
		background: #f0f0ff;
	}

	.header-close-btn:hover {
		color: #f56c6c;
		background: #fef0f0;
	}

	.outbound-dialog :deep(.el-dialog__header) {
		padding: 10px 16px 0;
		margin: 0;
		border-bottom: 1px solid #e5e7eb;
	}

	.outbound-container {
		display: flex;
		flex-direction: column;
		gap: 10px;
		padding: 14px 18px;
		height: 85vh;
		max-height: 900px;
		min-height: 700px;
		overflow: hidden;
	}

	/* ===== 分区卡片通用样式 ===== */
	.section-card {
		background: #ffffff;
		border: 1px solid #e5e7eb;
		border-radius: 12px;
		box-shadow: 0 2px 8px rgba(0, 0, 0, 0.04);
		transition: all 0.3s ease;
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
	}

	/* ===== 区域1：转运信息样式 ===== */
	.transfer-info-section {
		flex-shrink: 0;
		transition: all 0.3s ease;
	}

	.transfer-info-section.collapsed {
		min-height: auto;
	}

	.collapse-btn {
		padding: 4px 8px;
		min-width: auto;
		margin-left: 8px;
	}

	.section-status {
		display: flex;
		align-items: center;
		gap: 8px;
	}

	.auto-save-status {
		display: flex;
		align-items: center;
		gap: 4px;
		padding: 4px 8px;
		background: rgba(16, 185, 129, 0.1);
		border: 1px solid rgba(16, 185, 129, 0.2);
		border-radius: 6px;
		font-size: 12px;
		color: #059669;
	}

	.save-text {
		font-weight: 500;
	}

	.mode-tag {
		font-weight: 600;
		border: none;
		padding: 4px 12px;
	}

	.transfer-form {
		margin: 0;
	}

	.readonly-input {
		background-color: #f9fafb;
	}

	.readonly-input :deep(.el-input__inner) {
		background-color: #f9fafb;
		color: #374151;
		font-weight: 500;
	}

	/* 经销商品牌显示区域 */
	.dealer-brands-display {
		display: flex;
		align-items: center;
		gap: 8px;
		padding: 8px 12px;
		background: linear-gradient(135deg, #f0f9ff 0%, #e0f2fe 100%);
		border: 1px solid #0ea5e9;
		border-radius: 6px;
		margin-top: 4px;
	}

	.brands-label {
		display: flex;
		align-items: center;
		gap: 4px;
		font-weight: 600;
		color: #0369a1;
		font-size: 14px;
		flex-shrink: 0;
	}

	.brands-content {
		display: flex;
		flex-wrap: wrap;
		gap: 4px;
		flex: 1;
	}

	.brand-tag {
		font-weight: 500;
		border: 1px solid #10b981;
		background: #ecfdf5;
		color: #059669;
	}

	.brands-loading {
		display: flex;
		align-items: center;
		gap: 4px;
		color: #6b7280;
		font-size: 14px;
	}

	/* ===== 主内容区域样式 ===== */
	.main-content-section {
		flex: 1;
		min-height: 0;
		overflow: hidden;
	}

	.main-content-section :deep(.el-row) {
		height: 100%;
	}

	.main-content-section :deep(.el-col) {
		height: 100%;
	}

	/* ===== 区域2：三列布局样式 ===== */
	.scan-operation-section {
		height: 100%;
		display: flex;
		flex-direction: column;
		min-height: 0;
	}

	.scan-operation-section .section-content {
		flex: 1;
		display: flex;
		flex-direction: column;
		gap: 10px;
		overflow: hidden;
		min-height: 0;
	}

	.scan-list-section {
		height: 100%;
		display: flex;
		flex-direction: column;
		min-height: 0;
	}

	.scan-list-section .section-content {
		flex: 1;
		overflow: hidden;
		min-height: 0;
		padding: 0;
	}

	.section-toolbar {
		display: flex;
		align-items: center;
	}

	.mode-switcher {
		display: flex;
		align-items: center;
		gap: 8px;
	}

	.bind-product-area {
		background: #fef3c7;
		border: 1px solid #f59e0b;
		border-radius: 8px;
		padding: 8px 12px;
		flex-shrink: 0;
		min-height: 65px;
	}

	.bind-header {
		display: flex;
		align-items: center;
		gap: 8px;
		margin-bottom: 8px;
		font-weight: 600;
		color: #92400e;
	}

	.bind-stats {
		display: flex;
		gap: 8px;
		margin-left: auto;
	}

	.bind-content {
		margin-top: 4px;
	}

	.product-option {
		display: flex;
		justify-content: space-between;
		align-items: center;
		width: 100%;
	}

	.product-name { flex: 1; text-align: left; }
	.product-code { color: #6b7280; font-size: 12px; font-family: monospace; }
	.product-brand { color: #059669; font-size: 11px; font-weight: 500; margin-left: 4px; }

	.scan-input-area {
		background: #f0f9ff;
		border: 1px solid #0ea5e9;
		border-radius: 8px;
		padding: 8px 12px;
		flex-shrink: 0;
	}

	.action-buttons {
		display: flex;
		gap: 8px;
		margin-top: 4px;
	}

	.scan-input :deep(.el-input__inner) {
		font-size: 16px;
		font-weight: 500;
	}

	.scan-btn, .import-btn {
		min-width: 80px;
		font-weight: 600;
	}

	.scan-feedback { flex-shrink: 0; }

	.feedback-content {
		display: flex;
		align-items: center;
		gap: 8px;
		padding: 8px 12px;
		border-radius: 8px;
		font-weight: 500;
		transition: all 0.3s ease;
	}

	.feedback-success { background: #f0f9ff; border: 1px solid #0ea5e9; color: #0369a1; }
	.feedback-undo { background: #fef2f2; border: 1px solid #f87171; color: #dc2626; }
	.feedback-icon { font-size: 16px; }
	.feedback-text { font-size: 14px; }

	.operation-tips { flex-shrink: 0; margin-top: auto; }

	.user-brands-section {
		flex-shrink: 0;
		background: #f0f9ff;
		border: 1px solid #0ea5e9;
		border-radius: 8px;
		padding: 8px 12px;
		margin-top: 4px;
	}

	.brands-header {
		display: flex;
		align-items: center;
		gap: 4px;
		font-weight: 600;
		color: #0369a1;
		font-size: 14px;
		margin-bottom: 4px;
	}

	/* 列表头部统计样式 */
	.list-stats {
		display: flex;
		align-items: center;
		gap: 8px;
	}

	.scan-stats-inline {
		display: flex;
		gap: 4px;
	}

	/* ===== 扫码列表样式 ===== */
	.scan-list {
		flex: 1;
		background: #fafafa;
		overflow-y: auto;
		min-height: 0;
		padding: 6px;
	}

	.scan-item {
		margin-bottom: 4px;
		background: white;
		border-radius: 8px;
		border: 1px solid #e5e7eb;
		transition: all 0.2s ease;
		overflow: hidden;
	}

	.scan-item:hover {
		box-shadow: 0 2px 8px rgba(0, 0, 0, 0.08);
		border-color: #d1d5db;
	}

	/* ===== 已扫描列表条目内部样式 ===== */
	/* 箱码项头部：flex 行布局将信息区和操作按钮分开 */
	.box-header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 6px 10px;
		cursor: pointer;
		gap: 8px;
	}

	/* 箱码信息区：flex 行布局排列图标、标签、码值、产品名、件数、状态 */
	.box-info {
		display: flex;
		align-items: center;
		gap: 4px;
		flex: 1;
		min-width: 0;
		overflow: hidden;
	}

	/* 展开/收起箭头图标 */
	.expand-icon {
		font-size: 14px;
		color: #9ca3af;
		transition: transform 0.2s ease;
		flex-shrink: 0;
	}

	.expand-icon.expanded {
		transform: rotate(90deg);
	}

	/* 箱码值样式 */
	.box-info .code-text {
		font-family: 'SF Mono', 'Monaco', 'Menlo', monospace;
		font-size: 13px;
		font-weight: 600;
		color: #1f2937;
		flex-shrink: 0;
	}

	/* 产品名样式 */
	.box-info .product-text {
		font-size: 12px;
		color: #6b7280;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		min-width: 0;
	}

	/* 件数标签 */
	.count-text {
		font-size: 11px;
		font-weight: 600;
		color: #6366f1;
		background: #eef2ff;
		padding: 1px 6px;
		border-radius: 4px;
		flex-shrink: 0;
	}

	/* 状态图标 */
	.status-icon {
		font-size: 14px;
		flex-shrink: 0;
	}

	.error-icon {
		font-size: 14px;
		color: #f56c6c;
		flex-shrink: 0;
	}

	/* 箱码操作按钮区 */
	.box-actions {
		display: flex;
		align-items: center;
		gap: 4px;
		flex-shrink: 0;
	}

	/* ===== 箱内产品码展开区域 ===== */
	.box-products {
		padding: 6px 12px 10px;
		border-top: 1px solid #f1f5f9;
		background: #f8fafc;
	}

	.products-header {
		font-size: 12px;
		font-weight: 600;
		color: #374151;
		margin-bottom: 4px;
	}

	.products-grid {
		display: flex;
		flex-wrap: wrap;
		gap: 4px;
	}

	.product-code-chip {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		padding: 4px 6px 4px 10px;
		background: white;
		border: 1px solid #e5e7eb;
		border-radius: 6px;
		font-family: 'SF Mono', 'Monaco', 'Menlo', monospace;
		font-size: 11px;
		color: #374151;
	}

	/* ===== 散件产品码项样式 ===== */
	.product-item {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 6px 10px;
		gap: 8px;
	}

	.product-info {
		display: flex;
		align-items: center;
		gap: 4px;
		flex: 1;
		min-width: 0;
		overflow: hidden;
	}

	.product-info .code-text {
		font-family: 'SF Mono', 'Monaco', 'Menlo', monospace;
		font-size: 13px;
		font-weight: 600;
		color: #1f2937;
		flex-shrink: 0;
	}

	.product-info .product-text {
		font-size: 12px;
		color: #6b7280;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		min-width: 0;
	}

	.product-actions {
		display: flex;
		align-items: center;
		gap: 4px;
		flex-shrink: 0;
	}

	/* ===== 底部按钮区域 ===== */
	.dialog-footer {
		display: flex;
		justify-content: flex-end;
		gap: 8px;
		padding: 12px 20px;
		border-top: 1px solid #e5e7eb;
		background: #f9fafb;
	}

	/* ===== 通用组件样式优化 ===== */
	.el-button { border-radius: 8px; font-weight: 500; transition: all 0.2s ease; }
	.el-tag { border-radius: 6px; font-weight: 500; border: none; }

	/* ===== 动画效果 ===== */
	.is-spinning { animation: spin 1s linear infinite; }
	@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
	</style>
