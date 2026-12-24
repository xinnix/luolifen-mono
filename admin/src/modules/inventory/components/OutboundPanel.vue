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
					<el-form :model="formData" label-width="95px" class="transfer-form">
							<el-row :gutter="10">
								<el-col :span="canTransfer && selectedType === 2 ? 8 : 6">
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
								<el-col :span="canTransfer && selectedType === 2 ? 8 : 6">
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
								<!-- 品牌筛选 -->
								<el-col :span="canTransfer && selectedType === 2 ? 8 : 6">
									<el-form-item label="品牌筛选" required>
										<el-select :model-value="selectedBrandId" placeholder="请选择品牌（必选）" filterable style="width: 100%" @update:model-value="handleBrandFilterChange">
											<el-option v-for="brand in userBrandOptions" :key="brand.id" :label="brand.name" :value="brand.id" />
										</el-select>
									</el-form-item>
								</el-col>
								<!-- 非调拨模式时：收货方 -->
								<el-col v-if="!(canTransfer && selectedType === 2)" :span="6">
									<el-form-item label="收货方" required>
										<dealer-search-tree-picker
	v-if="isHeadDealer && selectedType === 0" v-model="selectedDealerId"
											:key="'dealer-picker-' + (selectedBrandId || 'none')"
											:placeholder="selectedBrandId ? '搜索或展开选择下级经销商（地区/门店）' : '请先选择品牌'"
											:disabled="!selectedBrandId"
											:load="loadDealerTreeLazy"
											:search="searchDealersForHead"
											:cache-data="dealerTreeCacheData"
											@change="handleDealerSelectChange" />
										<el-select
	v-else v-model="selectedDealerId" :placeholder="selectedType === 0
											? (!selectedBrandId ? '请先选择品牌' : '请选择下级经销商')
											: selectedType === 1
												? '请选择上级经销商'
												: '请选择同级经销商'
										" clearable filterable style="width: 100%"
										:disabled="!selectedBrandId"
										@change="handleDealerSelectChange" :loading="dealerSearchLoading">
											<template #prefix>
												<el-icon>
													<user />
												</el-icon>
											</template>
											<el-option
	v-for="dealer in dealerOptions" :key="dealer.id" :label="formatDealerName(dealer.name, dealer.dealerCode)"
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
							<!-- 调拨模式：源经销商 + 目的经销商（总部专用） -->
							<el-row v-if="canTransfer && selectedType === 2" :gutter="10">
								<el-col :span="12">
									<el-form-item :label="sourceDealerLabel" required>
										<el-select
v-model="sourceDealerId" placeholder="请选择源经销商" filterable clearable style="width: 100%"
											@change="handleSourceDealerChange" :loading="sourceDealerLoading">
											<template #prefix>
												<el-icon><user /></el-icon>
											</template>
											<el-option v-for="dealer in sourceDealerOptions" :key="dealer.id" :label="formatDealerName(dealer.name, dealer.dealerCode)" :value="dealer.id" />
										</el-select>
									</el-form-item>
								</el-col>
								<el-col :span="12">
									<el-form-item :label="targetDealerLabel" required>
										<el-select
v-model="selectedDealerId" placeholder="请先选择源经销商" clearable filterable style="width: 100%"
											:disabled="!sourceDealerId" @change="handleDealerSelectChange" :loading="dealerSearchLoading">
											<template #prefix>
												<el-icon><user /></el-icon>
											</template>
											<el-option v-for="dealer in dealerOptions" :key="dealer.id" :label="formatDealerName(dealer.name, dealer.dealerCode)" :value="dealer.id" />
										</el-select>
									</el-form-item>
								</el-col>
							</el-row>
							<!-- 备注：非必填，随发货提交并保存于暂存单 -->
							<el-row :gutter="10">
								<el-col :span="24">
									<el-form-item label="备注">
										<el-input
											v-model="remark"
											type="textarea"
											:rows="2"
											maxlength="200"
											show-word-limit
											resize="none"
											placeholder="选填，可填写本次发货的补充说明（如物流、批次等信息）" />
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
										'feedback-error': lastScannedItem.errorMessage,
										'feedback-success': lastScannedItem.action !== 'undo' && !lastScannedItem.errorMessage
									}">
										<el-icon class="feedback-icon">
											<warning-filled v-if="lastScannedItem.errorMessage" />
											<minus v-else-if="lastScannedItem.action === 'undo'" />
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
							<outbound-scan-list
								:scanned-items="scannedItems"
								:scan-statistics="scanStatistics"
								:has-multiple-brands="hasMultipleBrands"
								:empty-description="getEmptyDescription()"
								@clear-all="clearAllScanned"
								@toggle-box-expansion="toggleBoxExpansion"
								@remove-item="removeItem"
								@item-retry="handleItemRetry"
								@item-delete="handleItemDelete"
								@remove-product-from-box="removeProductFromBox"
							/>

						</el-col>

						<!-- 右侧：货物统计 -->
						<el-col :span="8">
							<outbound-statistics-table :statistics="statistics" />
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
import { computed, ref, reactive, onMounted, watch, toRef } from 'vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import {
	Plus,
	Minus,
	Close,
	Box,
	Camera,
	ArrowUp,
	ArrowDown,
	Document,
	Tickets,
	User,
	Loading,
	Check,
	Connection,
	Collection,
	WarningFilled
} from '@element-plus/icons-vue';
import * as XLSX from 'xlsx';
import Crud from '../../demo/views/test/crud.vue';
import { playSuccessSound, playErrorSound, initAudioEffects } from '/@/utils/audioEffects';
import { generateCheckDigit, generateOutboundOrderNumber, isNetworkError } from '../composables/useCodeValidation';
import { useBrand } from '../composables/useBrand';
import { useBinding } from '../composables/useBinding';
import { useAutoSave } from '../composables/useAutoSave';
import { useScanStatistics } from '../composables/useScanStatistics';
import { useScan } from '../composables/useScan';
import { useDealerSelect } from '../composables/useDealerSelect';
import OutboundStatisticsTable from './OutboundStatisticsTable.vue';
import OutboundScanList from './OutboundScanList.vue';
import DealerSearchTreePicker from './DealerSearchTreePicker.vue';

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
const outboundOrderNumber = ref<string>('');
// 发货备注：非必填，随出库提交/暂存保存
const remark = ref('');
const scanMode = ref<'normal' | 'undo' | 'bind'>('normal');


// 品牌筛选状态（所有级别通用，按品牌筛选经销商）
const selectedBrandId = ref<number | undefined>(undefined);

// 快速绑定相关状态
// 最近扫码项
const lastScannedItem = ref<any>(null);

// 暂存相关状态

// 类型选择相关
const selectedType = ref<number>(0);

// 转运信息面板折叠状态
const isTransferInfoCollapsed = ref<boolean>(false);

// 经销商选择相关状态
const selectedDealerId = ref<number | undefined>(undefined);
const dealerSearchLoading = ref(false);
const dealerOptions = ref<{ id: number; name: string; dealerCode?: string; parentId?: number; brandIds?: number[] | string }[]>([]);
const dealerInfoCache = ref(new Map<number, { name: string; dealerCode?: string; brandIds?: (number | string)[] | string; parentId?: number; level?: number }>());
const dealerTreeCacheData = ref<any[]>([]);

// 调拨模式：源经销商选择（总部专用）
const sourceDealerId = ref<number | undefined>(undefined);
const sourceDealerOptions = ref<{ id: number; name: string; dealerCode?: string; parentId?: number; brandIds?: (number | string)[] | string }[]>([]);
const sourceDealerLoading = ref(false);

// 计算属性
const isHeadDealer = computed(() => {
	return props.userInfo?.dealerId == 1 || props.userInfo?.dealer?.level === 0;
});

// 区域经销商（level === 1）：拥有下辖门店，可进行门店间调拨
const isRegionalDealer = computed(() => {
	return props.userInfo?.dealer?.level === 1;
});

// 门店经销商（level === 2）：没有下级经销商，只能退货给总部/上级
const isStore = computed(() => {
	return (
		props.userInfo?.dealer?.level === 2 ||
		props.currentDealer?.level === 2
	);
});

// 是否允许调拨：总部或区域经销商
const canTransfer = computed(() => isHeadDealer.value || isRegionalDealer.value);

// 调拨模式下源/目的字段标签：区域经销商操作对象为其下辖门店
const sourceDealerLabel = computed(() => (isRegionalDealer.value ? '源门店' : '源经销商'));
const targetDealerLabel = computed(() => (isRegionalDealer.value ? '目的门店' : '目的经销商'));

// 出库源经销商：调拨模式为所选源经销商，其余模式为当前账户所属经销商
// 扫码校验码是否在本经销商时，应与此一致（与后端 fromDealerId 逻辑对应）
const fromDealerId = computed(() =>
	canTransfer.value && selectedType.value === 2
		? sourceDealerId.value
		: props.userInfo?.dealerId
);

const typeOptions = computed(() => {
	if (isHeadDealer.value) {
		return [
			{ id: 0, name: '普通' },
			{ id: 2, name: '调拨' },
		];
	}
	if (isRegionalDealer.value) {
		return [
			{ id: 0, name: '普通' },
			{ id: 1, name: '退货' },
			{ id: 2, name: '调拨' },
		];
	}
	if (isStore.value) {
		// 门店：没有下级经销商，只保留退货选项
		return [{ id: 1, name: '退货' }];
	}
	return [
		{ id: 0, name: '普通' },
		{ id: 1, name: '退货' },
	];
});

const selectedDealerName = computed(() => {
	if (selectedDealerId.value == null) return null;
	const fromOptions = dealerOptions.value.find(d => d.id === selectedDealerId.value);
	if (fromOptions) return fromOptions.name;
	const fromCache = dealerInfoCache.value.get(selectedDealerId.value);
	return fromCache?.name || null;
});

const selectedDealerBrands = computed(() => {
	if (selectedDealerId.value == null) return [];
	let brandIdsRaw: (number | string)[] | string | undefined;
	const fromOptions = dealerOptions.value.find(d => d.id === selectedDealerId.value);
	if (fromOptions) {
		brandIdsRaw = fromOptions.brandIds;
	} else {
		const fromCache = dealerInfoCache.value.get(selectedDealerId.value);
		brandIdsRaw = fromCache?.brandIds;
	}
	if (!brandIdsRaw) return [];
	const brandIdArray = parseBrandIds(brandIdsRaw);
	const matchedBrands = brandIdArray
		.map(brandId => brandsData.value.find(brand => brand.id === brandId)?.name)
		.filter(name => name) as string[];
	return matchedBrands;
});





// el-tree-select 通过 cacheData 将未加载的树节点注册到内部 ElSelect 的选项池，
// 这样暂存恢复时，即使树节点未加载也能正确显示经销商名称

	

	// 品牌数据组合式函数
	const {
		brandsData,
		brandsLoading,
		parseBrandIds,
		checkBrandMatch,
		checkUserBrandMatch,
		filterDealersByBrand,
		fetchBrandsData,
		userServiceableBrands,
		userBrandOptions,
	} = useBrand(props.service, toRef(props, 'userInfo'), dealerOptions, dealerInfoCache, selectedDealerId);

// 统计计算属性
const { scanStatistics, hasMultipleBrands, bindingStatistics, statistics } = useScanStatistics(scannedItems);
	

	// 快速绑定组合式函数
	const {
		selectedProductForBinding,
		currentBindingProduct,
		productOptions,
		productSearchLoading,
		searchProducts,
		handleProductSelect,
		handleBindScan,
		performBinding,
		undoBinding,
	} = useBinding(
		props.service, scannedItems, scanMode, selectedDealerId, dealerOptions,
		parseBrandIds, checkBrandMatch, checkUserBrandMatch, brandsData, selectedDealerName,
		scanInput, lastScannedItem, generateCheckDigit, isNetworkError,
		playSuccessSound, playErrorSound
	);

	// 自动保存组合式函数
	const {
		isEditingDraft,
		currentDraftId,
		isAutoSaving,
		isSubmitting,
		saveEpoch,
		debouncedAutoSave,
		waitForSaveComplete,
		startAutoSave,
		stopAutoSave,
		performAutoSave,
		manualSave,
		resetForm,
		deleteDraft,
		saveDraft,
	} = useAutoSave(
		props.service, scannedItems, selectedDealerId, selectedType, selectedDealerName,
		selectedBrandId, brandsData, outboundOrderNumber, toRef(props, 'userInfo'),
		sourceDealerId, remark
	);


	// 经销商选择组合式函数
	const {
		loadDealerTreeLazy,
		handleTypeSelectChange,
		handleBrandFilterChange,
		handleDealerSelectChange,
		handleSourceDealerChange,
		searchDealersForHead,
	} = useDealerSelect({
		service: props.service,
		userInfo: toRef(props, 'userInfo'),
		currentDealer: toRef(props, "currentDealer"),
		selectedBrandId,
		selectedType,
		selectedDealerId,
		dealerSearchLoading,
		dealerOptions,
		dealerInfoCache,
		dealerTreeCacheData,
		isHeadDealer,
		canTransfer,
		selectedDealerName,
		userBrandOptions,
		filterDealersByBrand,
		fetchBrandsData,
		brandsData,
		parseBrandIds,
		scannedItems,
		activeCollapseItems,
		sourceDealerId,
		sourceDealerOptions,
		sourceDealerLoading,
		onDealerChanging: {
			stopAutoSave,
			startAutoSave,
			deleteDraft,
			waitForSaveComplete,
			incrementEpoch: () => { saveEpoch.value++; },
			getDraftId: () => currentDraftId.value,
			setDraftId: (id: number | null) => { currentDraftId.value = id; },
			getEditingDraft: () => isEditingDraft.value,
			setEditingDraft: (v: boolean) => { isEditingDraft.value = v; },
		},
	});	// 扫码逻辑组合式函数
	const {
		handleScan: handleNormalScan,
		fetchCodeDetails,
		validateCodeForImport,
		downloadImportErrors,
		hasIncompleteItems,
		retryFetchCodeInfo,
		handleUndoScan,
		removeItem,
		clearAllScanned,
		toggleBoxExpansion,
		removeProductFromBox,
	} = useScan(
		props.service, scannedItems, scanInput, lastScannedItem, scanMode,
		selectedDealerId, selectedBrandId, isHeadDealer, brandsData, selectedDealerName,
		checkBrandMatch, checkUserBrandMatch, generateCheckDigit, isNetworkError,
		playSuccessSound, playErrorSound, activeCollapseItems, fromDealerId
	);

// 统一扫码入口：绑定模式分发到 useBinding 的 handleBindScan，其它模式走 useScan 的 handleNormalScan
function handleScan() {
	if (scanMode.value === 'bind') {
		if (!selectedDealerId.value) {
			ElMessage.warning('请先选择目标经销商');
			return;
		}
		if (!selectedProductForBinding.value) {
			ElMessage.warning('请先选择要绑定的产品');
			return;
		}
		handleBindScan(scanInput.value);
		return;
	}
	handleNormalScan();
}

// 处理品牌筛选变化（总部使用）

// 处理经销商选择变化


// 异步获取码详细信息

// 检查是否有未完全获取或绑定信息的码

// 重试获取码信息

// 撤销扫码处理



// 清空全部扫码项

// 切换箱码展开/折叠状态


// 确认出库
async function confirmOutbound() {
	if (selectedType.value === 2 && canTransfer.value) {
		if (!sourceDealerId.value) {
			ElMessage.warning('请先选择源经销商');
			return;
		}
		if (!selectedDealerId.value) {
			ElMessage.warning('请先选择目的经销商');
			return;
		}
	} else {
		if (!selectedDealerId.value) {
			ElMessage.warning('请先选择收货方');
			return;
		}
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

		// 列出问题项目的码值，便于用户定位（超过 5 个时截断）
		const formatItemCodes = (items: any[]) => {
			const codes = items.map(item => item.code).filter(Boolean);
			const shown = codes.slice(0, 5).join('、');
			return codes.length > 5 ? `${shown} 等 ${codes.length} 个` : shown;
		};

		let message = '无法出库：';
		if (loadingItems.length > 0) {
			message += `有 ${loadingItems.length} 个项目正在处理中（${formatItemCodes(loadingItems)}）；`;
		}
		if (failedItems.length > 0) {
			message += `有 ${failedItems.length} 个项目获取信息失败（${formatItemCodes(failedItems)}）；`;
		}
		message += '请等待处理完成或重试网络错误的项目后再出库。';

		ElMessageBox.alert(message, '无法出库', {
			type: 'warning',
			confirmButtonText: '确定'
		});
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
				fromDealerId: selectedType.value === 2 && canTransfer.value ? sourceDealerId.value : undefined,
				toDealerId: selectedDealerId.value,
				toDealerName: selectedDealerName.value,
				scannedItems: scannedItems.value,
				type: selectedType.value,
				remark: remark.value.trim() || undefined,
				brandId: outboundBrandId,
				brandName: outboundBrandName
			};
			ElMessage.info('正在提交出库请求...');
			// 先停自动保存再发请求:防止 outBound 在途时自动保存的 update(status:2)
			// 晚于出库落库,把已出库的单据打回"暂存中"(码仍是转运中);
			// isSubmitting 同步拦住提交期间 visibilitychange/缩小/关闭弹窗等路径的暂存写入
			stopAutoSave();
			isSubmitting.value = true;
			try {
				await props.service.inventory.transfer.outBound(outboundData);

				ElMessage.success('出库成功!');
				resetForm();
				visible.value = false;
				emit('success');
				emit('refresh');
			} catch (error: any) {
				console.error('出库失败:', error);
				ElMessage.error(`出库失败: ${error.message || '请稍后重试'}`);
				// 出库失败后面板数据仍在编辑中,恢复自动保存
				startAutoSave();
			} finally {
				isSubmitting.value = false;
			}
		})
		.catch(() => {
			ElMessage.info('已取消出库');
		});
}


// 手动保存

// 处理弹窗关闭
async function handleDialogClose() {
	stopAutoSave();
	// 等待正在进行的自动保存完成，避免与 deleteDraft/saveDraft 并发导致 500
	await waitForSaveComplete();

	const hasData = selectedDealerId.value && scannedItems.value.length > 0;

	if (hasData && !isEditingDraft.value) {
		try {
			await ElMessageBox.confirm('当前有未保存的出库数据，是否要暂存？', '确认关闭', {
				confirmButtonText: '暂存并关闭',
				cancelButtonText: '直接关闭',
				distinguishCancelAndClose: true,
				type: 'warning'
			});
			// 用户点击"暂存并关闭"
			await saveDraft(props.userInfo, () => emit('refresh'), true);
		} catch (action: any) {
			if (action === 'cancel') {
				// 用户点击"直接关闭"——清除草稿并关闭弹窗
				if (scannedItems.value.length === 0 && isEditingDraft.value && currentDraftId.value) {
					await deleteDraft();
				}
				resetForm();
				visible.value = false;
			}
			// 'close'（点击弹窗右上角 X）→ 不做任何操作，弹窗保持打开
		}
	} else {
		// 如果列表为空但存在草稿，则删除草稿
		if (scannedItems.value.length === 0 && isEditingDraft.value && currentDraftId.value) {
			await deleteDraft();
		}
		resetForm();
		visible.value = false;
	}
}

	// 处理缩小按钮点击：暂存数据并关闭弹窗，通知父组件显示恢复条
	async function handleMinimize() {
		if (!selectedDealerId.value || scannedItems.value.length === 0) {
			ElMessage.warning('请先选择收货方并添加产品');
			return;
		}

		// 先捕获数据，因为 saveDraft 内部会 resetForm 清空
		const minimizeInfo = {
			transferOrderNumber: outboundOrderNumber.value,
			toDealerName: selectedDealerName.value || '未知经销商',
			itemCount: scannedItems.value.length,
			brandName: selectedBrandId.value ? (brandsData.value.find(b => b.id === selectedBrandId.value)?.name || '') : ''
		};
		const draftId = await saveDraft(props.userInfo, () => emit('refresh'), true);
		if (draftId) {
			emit('minimize', { draftId, ...minimizeInfo });
			// 缩小后关闭弹窗，避免空面板残留；下次打开会经 openNew 生成新单号
			visible.value = false;
		}

	}


	function beforeImportExcel(file: File) {
		// 调拨模式：导入归属校验依赖源经销商，必须先选择源经销商
		if (selectedType.value === 2 && canTransfer.value && !sourceDealerId.value) {
			ElMessage.warning('调拨模式请先选择源经销商，再导入码');
			return false;
		}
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

				// 收集所有码值
				const allCodes: string[] = [];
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

				const skipCount = allCodes.length - newCodes.length;
				ElMessage.info('正在校验码的有效性...');

				// 1. 批量基础校验
				const checkResult = await props.service.itemcode.code.batchCheck({ codes: newCodes });
				const allErrors: { code: string; reason: string }[] = [];
				if (checkResult.invalidCodes && checkResult.invalidCodes.length > 0) {
					allErrors.push(...checkResult.invalidCodes);
				}

				// 获取通过 batchCheck 的码
				const batchInvalidCodes = new Set(allErrors.map(e => e.code));
				const codesToValidate = newCodes.filter(code => !batchInvalidCodes.has(code));

				// 2. 逐个校验（格式 + 业务逻辑），不修改列表
				const validItems: any[] = [];
				for (const code of codesToValidate) {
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
						} else {
							allErrors.push({ code, reason: '产品码校验码不匹配，请检查输入是否正确' });
						}
					} else if (boxCodePattern.test(code)) {
						const dateStr = code.substring(1, 7);
						const year = '20' + dateStr.substring(0, 2);
						const month = dateStr.substring(2, 4);
						const day = dateStr.substring(4, 6);
						const date = new Date(parseInt(year), parseInt(month) - 1, parseInt(day));
						if (
							date.toString() !== 'Invalid Date' &&
							date.getFullYear() === parseInt(year) &&
							date.getMonth() === parseInt(month) - 1 &&
							date.getDate() === parseInt(day)
						) {
							isValidFormat = true;
							codeType = 'box';
						} else {
							allErrors.push({ code, reason: '箱码中的日期无效' });
						}
					} else if (miduoCodePattern.test(code)) {
						isValidFormat = true;
						source = 'miduo';
						codeType = 'product';
					} else {
						allErrors.push({ code, reason: '无效的码格式' });
					}

					if (!isValidFormat) continue;

					// 3. 异步业务校验（不修改列表）
					const result = await validateCodeForImport(code, codeType, source);
					if (result.valid && result.itemData) {
						validItems.push(result.itemData);
					} else {
						allErrors.push({ code, reason: result.error || '未知错误' });
					}
				}

				// 4. 统一处理错误——有错不导入任何码
				if (allErrors.length > 0) {
					playErrorSound();
					downloadImportErrors(allErrors);
					const errorMessages = allErrors
						.map(item => `${item.code}: ${item.reason}`)
						.join('\n');
					await ElMessageBox.alert(
						`以下码校验未通过，已下载问题码报告，请检查后重新导入：\n${errorMessages}`,
						'导入失败',
						{ type: 'error', confirmButtonText: '确定', dangerouslyUseHTMLString: false }
					);
					return false;
				}

				// 5. 全部校验通过后，才统一加入列表
				const successCount = validItems.length;
				for (const item of validItems) {
					if (!item.status) {
						item.status = 'loaded';
					}
					scannedItems.value.push(item);
				}

				lastScannedItem.value = {
					code: '批量导入',
					type: 'import',
					productName: `${successCount} 个码值`,
					action: 'add'
				};

				let message = `成功导入 ${successCount} 个码值`;
				if (skipCount > 0) {
					message += `，跳过 ${skipCount} 个重复码值`;
				}
				ElMessage.success(message);

				playSuccessSound();
				debouncedAutoSave();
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
		// 门店没有下级经销商，只能退货，暂存单类型强制为退货(1)
		selectedType.value = isStore.value ? 1 : (draftData.type || 0);
		const targetDealerId = draftData.toDealerId;
		const sourceDealerFromDraft = draftData.fromDealerId;
		outboundOrderNumber.value = draftData.transferOrderNumber || '';
		remark.value = draftData.remark || '';

		// 恢复品牌筛选
		if (draftData.brandId != null) {
		selectedBrandId.value = draftData.brandId;
		}

		if (draftData.scannedMetadata) {
			// 历史草稿可能残留 loading/binding 在途中间态：恢复时已不存在对应的异步请求，
			// 若不重置会永久命中「正在处理中」拦截且界面无重试入口（仅 loadError 有重试按钮）
			scannedItems.value = (Array.isArray(draftData.scannedMetadata) ? draftData.scannedMetadata : []).map(
				(item: any) =>
					item && (item.status === 'loading' || item.status === 'binding')
						? { ...item, status: 'normal' }
						: item
			);
		} else {
			scannedItems.value = [];
		}

		await handleTypeSelectChange(selectedType.value);

		// 调拨模式：恢复源经销商和目的经销商
		if (selectedType.value === 2 && sourceDealerFromDraft) {
		sourceDealerId.value = sourceDealerFromDraft;
		await handleSourceDealerChange(sourceDealerFromDraft);
		}

		if (targetDealerId && !dealerInfoCache.value.has(targetDealerId)) {
		try {
			const info = await props.service.dealer.dealer.info({ id: targetDealerId });
			if (info) {
				dealerInfoCache.value.set(targetDealerId, {
					name: info.name,
					dealerCode: info.dealerCode,
					brandIds: info.brandIds,
					parentId: info.parentId,
					level: info.level
				});
				dealerTreeCacheData.value.push({
					id: info.id,
					label: info.dealerCode ? `${info.name} (${info.dealerCode})` : info.name,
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

	// 经销商展示名称：名称后拼接经销商编号，便于用户核认（编号为空时不显示）
	function formatDealerName(name: string, dealerCode?: string | null): string {
		return dealerCode ? `${name} (${dealerCode})` : name;
	}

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

		// 如果包含错误信息，显示错误文本而非产品名
		if (item.errorMessage) {
			return `${actionText}${typeText}: ${item.code} - ${item.errorMessage}`;
		}

		const productText = `(${item.productName || '未知产品'}${item.source === 'miduo' ? ' [米多]' : ''})`;
		const countText = item.type === 'box' ? ` - ${item.productCodes?.length || 0}件` : '';
		return `${actionText}${typeText}: ${item.code} ${productText}${countText}`;
	}

	// 获取空状态描述
	function getEmptyDescription() {
		const typeText = selectedType.value === 1 ? '退货' : selectedType.value === 2 ? '调拨' : '';
		return `请选择收货方后开始扫码${typeText}商品`;
	}

	// 获取操作提示信息
	function getOperationTip() {
		if (!selectedDealerId.value) return '请先选择收货方';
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
		// 门店没有下级经销商，只允许退货，默认类型固定为退货(1)
		const defaultType = isStore.value ? 1 : 0;
		selectedType.value = defaultType;
		handleTypeSelectChange(defaultType);
		startAutoSave();
	}

	// 暴露方法给父组件


	// 暴露方法给父组件
	defineExpose({
		editDraft,
		openNew
	});

	// 初始化音效（自动保存/可见性处理已迁移至 useAutoSave 中）
	onMounted(() => {
		try {
			initAudioEffects();
		} catch (error) {
			console.log('初始化音效失败:', error);
		}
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
	.feedback-error { background: #fef2f2; border: 1px solid #ef4444; color: #991b1b; }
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
