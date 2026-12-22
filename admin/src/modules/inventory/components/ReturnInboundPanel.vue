<template>
	<!-- 退货入库弹窗 -->
	<el-dialog
v-model="visible" width="95%" :close-on-click-modal="false"
		:before-close="handleDialogClose" class="return-inbound-dialog" :lock-scroll="true" destroy-on-close top="2vh" :show-close="false">
		<template #header="{ close }">
			<div class="custom-dialog-header">
				<span class="dialog-header-title">{{ isEditingDraft ? '编辑暂存退货' : '快捷退货入库' }}</span>
				<div class="dialog-header-actions">
					<el-button text size="small" class="header-minimize-btn" @click="handleMinimize" :disabled="!selectedSourceDealerId || scannedItems.length === 0">
						<el-icon><minus /></el-icon>
					</el-button>
					<el-button text size="small" class="header-close-btn" @click="close">
						<el-icon><close /></el-icon>
					</el-button>
				</div>
			</div>
		</template>
		<div class="return-inbound-container">
			<!-- 区域1：退货信息 -->
			<div class="section-card return-info-section" :class="{ collapsed: isReturnInfoCollapsed }">
				<div class="section-header">
					<div class="section-title">
						<el-icon class="section-icon">
							<document />
						</el-icon>
						<span>退货信息</span>
					</div>
					<div class="section-status">
						<!-- 自动保存状态 -->
						<div v-if="selectedSourceDealerId && scannedItems.length > 0" class="auto-save-status">
							<el-icon v-if="isAutoSaving" class="is-spinning" style="color: #f59e0b">
								<loading />
							</el-icon>
							<el-icon v-else style="color: #10b981">
								<check />
							</el-icon>
							<span class="save-text">已自动保存</span>
						</div>
						<!-- 模式标签 -->
						<el-tag type="danger" size="small" class="mode-tag">
							退货入库模式
						</el-tag>
						<!-- 折叠按钮 -->
						<el-button @click="toggleReturnInfoCollapse" size="small" type="info" text class="collapse-btn">
							<el-icon>
								<arrow-up v-if="!isReturnInfoCollapsed" />
								<arrow-down v-else />
							</el-icon>
							{{ isReturnInfoCollapsed ? '展开' : '收起' }}
						</el-button>
					</div>
				</div>
				<div v-show="!isReturnInfoCollapsed" class="section-content">
					<el-form :model="formData" label-width="100px" class="return-form">
						<el-row :gutter="24">
							<el-col :span="6">
								<el-form-item label="退货单号" required>
									<el-input v-model="returnOrderNumber" readonly class="readonly-input">
										<template #prefix>
											<el-icon>
												<tickets />
											</el-icon>
										</template>
									</el-input>
								</el-form-item>
							</el-col>
							<el-col :span="6">
								<el-form-item label="退货类型" required>
									<el-input value="退货" readonly class="readonly-input">
										<template #prefix>
											<el-icon>
												<refresh-left />
											</el-icon>
										</template>
									</el-input>
								</el-form-item>
							</el-col>
							<el-col :span="6">
								<el-form-item label="品牌筛选" required>
									<el-select :model-value="selectedBrandId" placeholder="请选择品牌（必选）" filterable style="width: 100%" @update:model-value="handleBrandFilterChange">
										<el-option v-for="brand in userBrandOptions" :key="brand.id" :label="brand.name" :value="brand.id" />
									</el-select>
								</el-form-item>
							</el-col>
							<el-col :span="6">
								<el-form-item label="来源经销商" required>
									<el-select
v-model="selectedSourceDealerId" filterable remote clearable
										:remote-method="remoteSearchSourceDealers" :loading="dealerSearchLoading"
										:disabled="!selectedBrandId"
										:placeholder="selectedBrandId ? '搜索或展开选择经销商（可选中任意层级）' : '请先选择品牌'"
										style="width: 100%" ref="sourceDealerSelectRef"
										@visible-change="handleDealerDropdownVisible" @change="handleSourceDealerSelectChange">
									<!-- 隐藏选项：保证下拉区域始终可见，并让选中项回显名称 -->
									<el-option :value="selectedSourceDealerId ?? '__none__'" :label="selectedSourceDealerDisplay" class="dealer-hidden-option" />
									<!-- 浏览模式：懒加载经销商树 -->
									<el-tree
v-if="!isDealerSearching" ref="sourceDealerTreeRef" :key="'source-dealer-tree-' + (selectedBrandId || 'none')"
										lazy :load="loadSourceDealerTreeLazy" node-key="id"
										:props="{ isLeaf: 'isLeaf', label: 'label' }"
										highlight-current expand-on-click-node :current-node-key="selectedSourceDealerId"
										class="dealer-tree-in-select" @node-click="handleSourceDealerNodeClick" />
									<template v-else>
										<!-- 搜索模式：全局搜索 → 平铺列表 -->
										<el-option v-for="d in sourceDealerOptions" :key="d.id" :label="formatDealerName(d.name, d.dealerCode)" :value="d.id">
											<span>{{ formatDealerName(d.name, d.dealerCode) }}</span>
										</el-option>
										<!-- 无匹配结果提示 -->
										<el-option v-if="!dealerSearchLoading && sourceDealerOptions.length === 0" :value="'__no_result__'" :label="'未找到匹配的经销商'" disabled />
									</template>
									</el-select>
								</el-form-item>
							</el-col>
						</el-row>
					</el-form>
				</div>
			</div>

			<!-- 区域2：三列布局（扫码操作 | 商品列表 | 货物统计） -->
			<div class="main-content-section">
				<el-row :gutter="16">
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
										</el-radio-group>
									</div>
								</div>
							</div>
							<div class="section-content">
								<!-- 扫码输入区域 -->
								<div class="scan-input-area">
									<el-input
v-model="scanInput" :placeholder="getScanPlaceholder()" clearable
										size="large" @keyup.enter="handleScan" :disabled="!selectedSourceDealerId"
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
												<minus v-else />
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
										'feedback-success': lastScannedItem.action !== 'undo',
										'feedback-error': lastScannedItem.error
									}">
										<el-icon class="feedback-icon">
											<minus v-if="lastScannedItem.action === 'undo'" />
											<close v-else-if="lastScannedItem.error" />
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

								<!-- 快捷退货模式，不显示品牌信息 -->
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
									<span>待退货</span>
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
															({{ item.productName || '未知产品' }})
														</span>
														<span v-if="item.catNumber" class="cat-number-text">
															货号: {{ item.catNumber }}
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
															重试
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
													<el-tag type="info" size="small">
														散件
													</el-tag>
													<span class="code-text">{{ item.code }}</span>
													<span class="product-text">
														({{ item.productName || '未知产品' }})
													</span>
													<span v-if="item.catNumber" class="cat-number-text">
														货号: {{ item.catNumber }}
													</span>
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
														重试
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
														删除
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
														{{ row.productName || '-' }}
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
									<el-empty v-else description="暂无统计数据" :image-size="60" class="stats-empty">
										<template #image>
											<el-icon size="60">
												<data-line />
											</el-icon>
										</template>
									</el-empty>
								</div>
							</div>
						</div>
					</el-col>
				</el-row>
			</div>
		</div>

		<!-- 底部操作按钮 -->
		<template #footer>
			<div class="dialog-footer">
				<el-button @click="handleDialogClose" size="large">取消</el-button>
				<el-button
type="primary" @click="confirmReturnInbound"
					:disabled="!selectedSourceDealerId || scannedItems.length === 0" size="large">
					确认退货入库
				</el-button>
			</div>
		</template>
	</el-dialog>
</template>

<script lang="ts" setup>
import { ref, reactive, computed, watch, nextTick, onMounted, toRef } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import {
	Document,
	Loading,
	Check,
	ArrowUp,
	ArrowDown,
	Tickets,
	RefreshLeft,
	Collection,
	Camera,
	Plus,
	Minus,
	Box,
	DataLine,
	Delete,
	ArrowRight,
	Close,
	Refresh
} from '@element-plus/icons-vue'
import { useCool } from '/@/cool'
import { useUserStore } from '../../base/store/user'
import { useBrand } from '../composables/useBrand'
import { useAutoSave } from '../composables/useAutoSave'
import { playSuccessSound, playErrorSound, initAudioEffects } from '/@/utils/audioEffects'

// Props
interface Props {
	modelValue: boolean
}
// 全局配置
const globalConf = ref<any>(null);

const props = withDefaults(defineProps<Props>(), {
	modelValue: false
})
// 生成转运单号
function generateOutboundOrderNumber(): string {
	const timestamp = Date.now();
	const random = Math.floor(Math.random() * 1000);
	return `TR${timestamp}${random}`;
}

const { service } = useCool()
const user = useUserStore()
// Emits
const emit = defineEmits(['update:modelValue', 'success', 'minimize'])

// 弹窗显示状态
const visible = computed({
	get: () => props.modelValue,
	set: (val) => emit('update:modelValue', val)
})

// 表单数据
const formData = reactive({
	returnOrderNumber: '',
	returnType: '退货',
	sourceDealer: null
})

// 退货单号（自动生成）
const returnOrderNumber = ref('')

// 暂存（缩小）相关状态：isEditingDraft / currentDraftId 由 useAutoSave 统一提供（见下方）
const isRestoringDraft = ref(false)

// 来源经销商相关（树状懒加载浏览 + 全局搜索平铺列表）
const selectedSourceDealerId = ref<number | undefined>(undefined)
const sourceDealerOptions = ref<any[]>([])
const dealerSearchLoading = ref(false)
const dealerTreeCacheData = ref<any[]>([])
const isDealerSearching = ref(false)
const sourceDealerSelectRef = ref()
const sourceDealerTreeRef = ref()

// 品牌筛选相关（参考 OutboundPanel：筛选当前用户可管理的品牌）
const selectedBrandId = ref<number | undefined>(undefined)
const dealerInfoCache = ref(new Map<number, any>())

// 品牌组合式函数：提供当前用户可管理品牌选项、品牌数据
const {
	brandsData,
	fetchBrandsData,
	userBrandOptions
} = useBrand(service, toRef(user, 'info'), sourceDealerOptions, dealerInfoCache, selectedSourceDealerId)

// 当前选中的来源经销商名称（树节点缓存 / 全局搜索结果）
const selectedSourceDealerName = computed(() => {
	if (selectedSourceDealerId.value == null) return ''
	const cached = dealerInfoCache.value.get(selectedSourceDealerId.value)
	if (cached) return cached.name || ''
	const node = dealerTreeCacheData.value.find((d: any) => d.id === selectedSourceDealerId.value)
	if (node) return node.label || ''
	const result = sourceDealerOptions.value.find((d: any) => d.id === selectedSourceDealerId.value)
	return result ? result.name || '' : ''
})

// 经销商展示名称：名称后拼接经销商编号，便于用户核认（编号为空时不显示）
const formatDealerName = (name: string, dealerCode?: string | null) => {
	return dealerCode ? `${name} (${dealerCode})` : name
}

// 当前选中的来源经销商展示名称（含编号），用于下拉回显与确认弹窗
const selectedSourceDealerDisplay = computed(() => {
	if (selectedSourceDealerId.value == null) return ''
	const cached = dealerInfoCache.value.get(selectedSourceDealerId.value)
	if (cached && cached.name) return formatDealerName(cached.name, cached.dealerCode)
	const node = dealerTreeCacheData.value.find((d: any) => d.id === selectedSourceDealerId.value)
	if (node) return node.label || ''
	const result = sourceDealerOptions.value.find((d: any) => d.id === selectedSourceDealerId.value)
	if (result) return formatDealerName(result.name, result.dealerCode)
	return ''
})

// 扫码相关
const scanMode = ref('normal') // normal: 录入模式, undo: 撤销模式
const scanInput = ref('')
const scannedItems = ref<any[]>([])
const lastScannedItem = ref<any>(null)

// 界面状态
const isReturnInfoCollapsed = ref(false)
const scanListRef = ref<HTMLElement | null>(null)

// 扫码统计
const scanStatistics = computed(() => {
	const boxCount = scannedItems.value.filter(item => item.type === 'box').length
	const productCount = scannedItems.value.filter(item => item.type === 'product').length
	return { boxCount, productCount }
})

// 货物统计
const statistics = computed(() => {
	const productMap = new Map()
	let totalProducts = 0

	scannedItems.value.forEach(item => {
		if (item.type === 'box' && item.productCodes) {
			// 箱码中的产品
			item.productCodes.forEach(code => {
				const key = `${item.productId}_${item.catNumber}`
				if (!productMap.has(key)) {
					productMap.set(key, {
						productId: item.productId,
						catNumber: item.catNumber,
						productName: item.productName,
						packedBoxCount: 0,
						unpackedProductCount: 0,
						totalProductCount: 0
					})
				}
				const product = productMap.get(key)
				if (item.status === 1) {
					// 整包
					product.packedBoxCount += 1
				} else {
					// 拆包中的单个产品
					product.unpackedProductCount += 1
				}
				product.totalProductCount += 1
				totalProducts += 1
			})
		} else if (item.type === 'product') {
			// 单个产品码
			const key = `${item.productId}_${item.catNumber}`
			if (!productMap.has(key)) {
				productMap.set(key, {
					productId: item.productId,
					catNumber: item.catNumber,
					productName: item.productName,
					packedBoxCount: 0,
					unpackedProductCount: 0,
					totalProductCount: 0
				})
			}
			const product = productMap.get(key)
			product.unpackedProductCount += 1
			product.totalProductCount += 1
			totalProducts += 1
		}
	})

	return {
		totalProducts,
		products: Array.from(productMap.values())
	}
})

// 生成退货单号
const generateReturnOrderNumber = () => {
	const now = new Date()
	const year = now.getFullYear()
	const month = String(now.getMonth() + 1).padStart(2, '0')
	const day = String(now.getDate()).padStart(2, '0')
	const hour = String(now.getHours()).padStart(2, '0')
	const minute = String(now.getMinutes()).padStart(2, '0')
	const second = String(now.getSeconds()).padStart(2, '0')
	const random = Math.floor(Math.random() * 1000).toString().padStart(3, '0')
	returnOrderNumber.value = `RT${year}${month}${day}${hour}${minute}${second}${random}`
}

// 自动保存组合式函数：与出库面板共用同一套防护（isSubmitting 提交旗标 / saveEpoch 竞态守卫 /
// 页面隐藏防抖保存 / 卸载兜底保存），草稿字段按快捷退货语义构造（from=来源经销商，to=当前用户，
// type=1、isQuickReturn=1），保证自动保存创建的暂存单能被快捷退货页面列表正常查询与恢复
const autoSaveType = ref(1) // 快捷退货固定 type=1（退货），仅用于满足组合式函数签名
const {
	isEditingDraft,
	currentDraftId,
	isAutoSaving,
	isSubmitting,
	saveEpoch,
	waitForSaveComplete,
	startAutoSave,
	stopAutoSave,
	deleteDraft,
	saveDraft: autoSaveSaveDraft,
	resetForm: autoSaveResetForm
} = useAutoSave(
	service,
	scannedItems,
	selectedSourceDealerId,
	autoSaveType,
	selectedSourceDealerName,
	selectedBrandId,
	brandsData,
	returnOrderNumber,
	toRef(user, 'info'),
	undefined,
	undefined,
	{
		submitHint: '正在提交入库，请稍候',
		refreshOrderNumber: generateReturnOrderNumber,
		buildDraftData: (validItems: any[]) => ({
			transferOrderNumber: returnOrderNumber.value,
			type: 1, // 退货
			isQuickReturn: 1, // 快捷退货草稿标记：快捷退货页面按此字段查询暂存单
			fromDealerId: selectedSourceDealerId.value,
			fromDealerName: selectedSourceDealerName.value,
			toDealerId: user.info?.dealerId,
			toDealerName: user.info?.dealerName,
			brandId: selectedBrandId.value,
			brandName: selectedBrandId.value ? (brandsData.value.find((b: any) => b.id === selectedBrandId.value)?.name || '') : '',
			scannedMetadata: validItems,
			status: 2 // 暂存中
		})
	}
)

// 懒加载来源经销商树（按品牌加载，参考 OutboundPanel 的 loadDealerTreeLazy）
async function loadSourceDealerTreeLazy(node: any, resolve: (data: any[]) => void) {
	try {
		const parentId = node.level === 0 ? user.info?.dealerId : node.data.id
		const params: any = { parentId, status: 1 }
		if (selectedBrandId.value) {
			params.brandId = selectedBrandId.value
		}
		const res = await service.dealer.dealer.list(params)
		const children = (res || []).map((d: any) => {
			// 树节点 label 拼接经销商编号，便于用户核认；name 保留纯名称供缓存/提交使用
			const label = d.dealerCode ? `${d.name} (${d.dealerCode})` : d.name
			return {
				id: d.id,
				name: d.name,
				label,
				value: d.id,
				dealerCode: d.dealerCode,
				brandIds: d.brandIds,
				parentId: d.parentId,
				level: d.level,
				isLeaf: d.level >= 2 || d.isStore === 1
			}
		})
		children.forEach((c: any) => {
			dealerInfoCache.value.set(c.id, { name: c.name, dealerCode: c.dealerCode, brandIds: c.brandIds, parentId: c.parentId, level: c.level })
		})
		children.forEach((c: any) => {
			if (!dealerTreeCacheData.value.some((d: any) => d.id === c.id)) {
				dealerTreeCacheData.value.push(c)
			}
		})
		resolve(children)
	} catch (error) {
		console.error('加载来源经销商树子节点失败:', error)
		resolve([])
	}
}

// 全局搜索来源经销商（输入时触发，返回平铺列表）
async function remoteSearchSourceDealers(query: string) {
	const keyword = (query || '').trim()
	if (!keyword) {
		// 清空搜索 → 回到树浏览模式
		isDealerSearching.value = false
		sourceDealerOptions.value = []
		return
	}
	isDealerSearching.value = true
	dealerSearchLoading.value = true
	try {
		const res = await service.dealer.dealer.list({
			keyWord: keyword,
			brandId: selectedBrandId.value
		})
		sourceDealerOptions.value = res || []
	} catch (e) {
		console.error('搜索来源经销商失败:', e)
		sourceDealerOptions.value = []
	} finally {
		dealerSearchLoading.value = false
	}
}

// 点击树节点选择经销商（根节点/父节点/叶子节点均可直接选中；
// 需要展开查看下级时，点击节点前的箭头图标即可，不会触发选中）
function handleSourceDealerNodeClick(data: any) {
	selectedSourceDealerId.value = data.id
	// 关闭下拉
	sourceDealerSelectRef.value?.blur()
}

// 下拉可见性变化：关闭时清理搜索状态
function handleDealerDropdownVisible(visible: boolean) {
	if (!visible) {
		isDealerSearching.value = false
		sourceDealerOptions.value = []
	}
}

// 品牌筛选变化（参考 OutboundPanel）
const handleBrandFilterChange = async (brandId: number | undefined) => {
	if (brandId === selectedBrandId.value) return

	// 切换品牌将清空当前已扫描的商品
	if (scannedItems.value.length > 0) {
		try {
			await ElMessageBox.confirm(
				'切换品牌将清空当前已扫描的商品，是否继续？',
				'确认切换',
				{ type: 'warning', confirmButtonText: '确认', cancelButtonText: '取消' }
			)
		} catch {
			return
		}
	}

	// 切换品牌前先停自动保存并清理已关联草稿（对齐出库面板切换经销商的处理），
	// 避免旧品牌草稿在后续自动保存中被新品牌数据覆写
	stopAutoSave()
	await waitForSaveComplete()
	saveEpoch.value++
	await deleteDraft()

	selectedBrandId.value = brandId
	scannedItems.value = []
	lastScannedItem.value = null
	selectedSourceDealerId.value = undefined
	isDealerSearching.value = false
	sourceDealerOptions.value = []
	// 品牌变化后重建经销商树（lazy 树按品牌加载）
	dealerInfoCache.value = new Map()
	dealerTreeCacheData.value = []
	// 面板仍打开，重新启动自动保存（待重新选择来源经销商并录入商品后才会实际写入）
	startAutoSave()
}

// 处理来源经销商选择变化
const handleSourceDealerSelectChange = async (dealerId: number | undefined) => {
	// 仅记录所选经销商，货物归属校验在扫码/提交时处理
}

// 切换退货信息折叠状态
const toggleReturnInfoCollapse = () => {
	isReturnInfoCollapsed.value = !isReturnInfoCollapsed.value
}

// 获取扫码输入框占位符
const getScanPlaceholder = () => {
	if (!selectedSourceDealerId.value) {
		return '请先选择来源经销商'
	}
	return scanMode.value === 'normal' ? '请扫描或输入要退货的箱码/产品码' : '请扫描或输入要撤销的箱码/产品码'
}

// 获取扫码按钮文本
const getScanButtonText = () => {
	return scanMode.value === 'normal' ? '加入退货' : '撤销退货'
}

// 获取扫码按钮类型
const getScanButtonType = () => {
	return scanMode.value === 'normal' ? 'primary' : 'warning'
}

// 获取扫码按钮禁用状态
const getScanButtonDisabled = () => {
	return !selectedSourceDealerId.value || !scanInput.value.trim()
}

// 获取操作提示
const getOperationTip = () => {
	if (!selectedSourceDealerId.value) {
		return '请先选择来源经销商，然后开始扫码操作'
	}
	if (scanMode.value === 'normal') {
		return '录入模式：扫描箱码或产品码加入退货列表'
	} else {
		return '撤销模式：扫描已录入的码进行撤销操作'
	}
}

// 获取空列表描述
const getEmptyDescription = () => {
	if (!selectedSourceDealerId.value) {
		return '请先选择来源经销商'
	}
	return '暂无退货商品，请开始扫码录入'
}

// 获取反馈文本
const getFeedbackText = (item: any) => {
	if (item.error) {
		return item.code + item.errorMessage || '操作失败'
	}
	if (item.action === 'undo') {
		return `已撤销: ${item.code}`
	}
	return `已加入: ${item.code} (${item.productName || '未知产品'})`
}

// 生成校验位
const generateCheckDigit = (code: string): string => {
	// 使用与出库面板相同的校验算法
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

// 处理扫码
const handleScan = async () => {
	if (!selectedSourceDealerId.value) {
		// 设置错误反馈信息
		lastScannedItem.value = {
			code: scanInput.value.trim(),
			action: 'add',
			error: true,
			errorMessage: '请先选择来源经销商'
		};

		ElMessage.warning('请先选择来源经销商');
		playErrorSound();
		return;
	}

	const code = scanInput.value.trim()
	if (!code) {
		// 设置错误反馈信息
		lastScannedItem.value = {
			code: '',
			action: 'add',
			error: true,
			errorMessage: '请输入或扫描码值'
		};

		ElMessage.warning('请输入或扫描码值');
		playErrorSound();
		return;
	}

	if (scanMode.value === 'undo') {
		handleUndoScan(code);
		scanInput.value = ''
		return
	}

	// 检查是否已扫描过
	if (scannedItems.value.some(item => item.code === code)) {
		// 设置错误反馈信息
		lastScannedItem.value = {
			code: code,
			action: 'add',
			error: true,
			errorMessage: '该码已扫描'
		};

		ElMessage.warning(`码 ${code} 已扫描`);
		playErrorSound();
		scanInput.value = '';
		return;
	}

	// 检查是否在已扫描的箱子中
	const isInBox = scannedItems.value.some(item => {
		if (item.type === 'box' && item.productCodes) {
			return item.productCodes.some(product => product === code)
		}
		return false
	})

	if (isInBox) {
		// 设置错误反馈信息
		lastScannedItem.value = {
			code: code,
			action: 'add',
			error: true,
			errorMessage: '该码已在箱内'
		};

		ElMessage.warning(`码 ${code} 已在箱内`);
		playErrorSound();
		scanInput.value = '';
		return;
	}

	// 检查码格式
	const productCodePattern = /^[A-Z][0-9A-Z]{7}$/
	const miduoCodePattern = /^[0-9]{8}$/
	const boxCodePattern = /^X\d{6}[A-Z]{2}\d{4}$/

	let isValidFormat = false
	let source = 'normal'
	let codeType = ''

	if (productCodePattern.test(code)) {
		const codeWithoutCheck = code.slice(0, -1)
		const providedCheck = code.slice(-1)
		const calculatedCheck = generateCheckDigit(codeWithoutCheck)

		if (providedCheck !== calculatedCheck) {
			ElMessage.warning(`产品码 ${code} 校验失败，请检查输入是否正确`)
			playErrorSound()
			scanInput.value = ''
			return
		}

		isValidFormat = true
		codeType = 'product'
	} else if (boxCodePattern.test(code)) {
		const dateStr = code.substring(1, 7)
		const year = '20' + dateStr.substring(0, 2)
		const month = dateStr.substring(2, 4)
		const day = dateStr.substring(4, 6)

		const date = new Date(parseInt(year), parseInt(month) - 1, parseInt(day))
		if (
			date.toString() === 'Invalid Date' ||
			date.getFullYear() !== parseInt(year) ||
			date.getMonth() !== parseInt(month) - 1 ||
			date.getDate() !== parseInt(day)
		) {
			ElMessage.warning(`箱码 ${code} 中的日期无效`)
			playErrorSound()
			scanInput.value = ''
			return
		}

		isValidFormat = true
		codeType = 'box'
	} else if (miduoCodePattern.test(code)) {
		isValidFormat = true
		source = 'miduo'
		codeType = 'product'
	}

	if (!isValidFormat) {
		const errorMsg = '无效的码格式，产品码格式为：字母(1位)+字母数字(7位)，如：A000001K，箱码格式为：X+年月日(6位)+字母(2位)+序列号(4位)，如：X241210AC0125';

		// 设置错误反馈信息
		lastScannedItem.value = {
			code: code,
			action: 'add',
			error: true,
			errorMessage: '无效的码格式'
		};

		ElMessage.warning(errorMsg);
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
	}

	scannedItems.value.push(tempItem)

	lastScannedItem.value = {
		...tempItem,
		action: 'add'
	}

	ElMessage.success(`码 ${code} 已添加，正在获取详细信息...`)
	scanInput.value = ''
	scrollToBottom()

	// 异步获取详细信息
	fetchCodeDetails(code, codeType, source, scannedItems.value.length - 1)
}

// 异步获取码详细信息
async function fetchCodeDetails(code: string, codeType: string, source: string, itemIndex: number) {
	let isSuccess = true; // 标记是否成功添加到列表
	try {
		if (codeType === 'box') {
			const packlog = await service.itemcode.packlog.getInfoByBoxCode({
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

			if (packlog.currentDealerId !== selectedSourceDealerId.value) {
				isSuccess = false;
				throw new Error('该箱码不属于当前选择的来源经销商，无法添加');
			}

			const conflictProducts: string[] = [];
			const remainingProducts: string[] = [];

			packlog.productCodes.forEach((productCode: string) => {
				const existingIndex = scannedItems.value.findIndex(
					item => item.type === 'product' && item.code === productCode
				);

				if (existingIndex !== -1) {
					conflictProducts.push(productCode);
					scannedItems.value.splice(existingIndex, 1);
					// 被删除的产品码索引在 box 临时项之前时，itemIndex 需要同步减一
					if (existingIndex < itemIndex) {
						itemIndex--;
					}
				} else {
					remainingProducts.push(productCode);
				}
			});

			if (conflictProducts.length > 0) {
				ElMessage.warning(
					`箱码 ${code} 中有 ${conflictProducts.length} 个产品码之前已作为散件扫描，已自动合并到整箱中`
				);
			}

			// 更新列表项
			scannedItems.value[itemIndex] = {
				code: code,
				type: 'box',
				packlogId: packlog.id,
				status: 1, // 整箱（服务端按 BoxStatus 1=整箱/2=拆箱 严格读取，勿透传 packlog.status 原值）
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

			// 检查退货期限（需要查询箱内第一个产品码的transferStartTime）
			if (packlog.productCodes && packlog.productCodes.length > 0 && packlog.source !== 'miduo') {
				try {
					const firstCodeInfo = await service.itemcode.code.getInfoByCode({
						code: packlog.productCodes[0],
						source: packlog.source || 'normal'
					});

					if (firstCodeInfo && firstCodeInfo.transferStartTime) {
						const returnCheck = checkReturnDeadline(firstCodeInfo.transferStartTime);
						if (returnCheck && returnCheck.isOverdue) {
							isSuccess = false;
							throw new Error(
								`该箱码已超过退货期限（${returnCheck.threshold}天，已出库${returnCheck.daysDiff}天），不能退货`
							);
						}
					}
				} catch (err) {
					console.error('获取产品码出库时间失败:', err);
					// 获取失败不影响主流程
				}
			}
		} else if (codeType === 'product') {
			const codeInfo = await service.itemcode.code.getInfoByCode({ code, source });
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
			if (codeInfo.currentDealerId !== selectedSourceDealerId.value) {
				isSuccess = false;
				throw new Error('该产品码不属于当前选择的来源经销商，无法添加');
			}

			// 更新列表项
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

			// 检查退货期限
			if (codeInfo.transferStartTime) {
				const returnCheck = checkReturnDeadline(codeInfo.transferStartTime);
				if (returnCheck && returnCheck.isOverdue) {
					isSuccess = false;
					throw new Error(
						`该产品码已超过退货期限（${returnCheck.threshold}天，已出库${returnCheck.daysDiff}天），不能退货`
					);
				}
			}
		}

		lastScannedItem.value = {
			...scannedItems.value[itemIndex],
			action: 'add'
		};

		console.log(`码 ${code} 详细信息获取成功`);
	} catch (error: any) {
		console.error(`获取码 ${code} 详细信息失败:`, error);
		isSuccess = false;

		// 设置错误反馈信息
		lastScannedItem.value = {
			code: code,
			action: 'add',
			error: true,
			errorMessage: error.message || '操作失败'
		};

		// 检查是否为网络错误
		if (isNetworkError(error)) {
			// 网络错误，允许重试
			scannedItems.value[itemIndex] = {
				...scannedItems.value[itemIndex],
				loadError: true,
				errorMessage: error.message || '网络错误，请重试'
			};
			ElMessage.error(`获取码 ${code} 详细信息失败: ${error.message || '网络错误，请稍后重试'}`);
		} else {
			// 其他业务错误，从列表中移除
			ElMessage.error(`码 ${code} 查询失败: ${error.message || '未知错误'}`);
			scannedItems.value.splice(itemIndex, 1);
		}
	} finally {
		// 播放对应的提示音
		if (isSuccess) {
			playSuccessSound();
		} else {
			playErrorSound();
		}
	}
}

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
// 获取全局配置
async function fetchGlobalConf() {
	try {
		const res = await service.globalConf.conf.list();
		if (res && res.length > 0) {
			globalConf.value = res[0];
			console.log('全局配置获取成功:', globalConf.value);
		}
	} catch (error) {
		console.error('获取全局配置失败:', error);
	}
}

// 检查退货期限
function checkReturnDeadline(transferStartTime: Date | string | null): { isOverdue: boolean; daysDiff: number; threshold: number } | null {
	if (!transferStartTime || !globalConf.value?.productReturnDaysThreshold) {
		return null;
	}

	const daysDiff = Math.floor(
		(new Date().getTime() - new Date(transferStartTime).getTime()) / (1000 * 60 * 60 * 24)
	);

	const threshold = globalConf.value.productReturnDaysThreshold;

	if (daysDiff > threshold) {
		return {
			isOverdue: true,
			daysDiff,
			threshold
		};
	}

	return null;
}
// 自动滚动到底部
const scrollToBottom = () => {
	nextTick(() => {
		if (scanListRef.value) {
			(scanListRef.value as HTMLElement).scrollTop = (scanListRef.value as HTMLElement).scrollHeight
		}
	})
}

// 切换箱码展开状态
const toggleBoxExpansion = (index: number) => {
	if (scannedItems.value[index] && scannedItems.value[index].type === 'box') {
		scannedItems.value[index].isExpanded = !scannedItems.value[index].isExpanded
	}
}

// 移除单个项目
const removeItem = (index: number) => {
	scannedItems.value.splice(index, 1)
}

// 处理项目删除
const handleItemDelete = (item: any, index: number) => {
	removeItem(index)
}

// 处理项目重试
const handleItemRetry = async (item: any, index: number) => {
	if (!item.loadError) return

	// 重置状态
	scannedItems.value[index].status = 'loading'
	scannedItems.value[index].loadError = false
	scannedItems.value[index].errorMessage = ''

	try {
		// 重新验证
		const res = await service.request({
			url: '/admin/inventory/validate-return-code',
			method: 'POST',
			data: {
				code: item.code,
				sourceDealerId: selectedSourceDealerId.value
			}
		})

		if (res.code === 1000) {
			Object.assign(scannedItems.value[index], {
				...res.data,
				status: res.data.status || 1,
				loadError: false
			})
		} else {
			scannedItems.value[index].loadError = true
			scannedItems.value[index].errorMessage = res.message || '验证失败'
			scannedItems.value[index].status = 'error'
		}
	} catch (error) {
		console.error('重试验证失败:', error)
		scannedItems.value[index].loadError = true
		scannedItems.value[index].errorMessage = '网络错误，请重试'
		scannedItems.value[index].status = 'error'
	}
}

// 从箱码中移除产品码
const removeProductFromBox = (boxIndex: number, productIndex: number) => {
	const boxItem = scannedItems.value[boxIndex]
	if (boxItem && boxItem.productCodes) {
		boxItem.productCodes.splice(productIndex, 1)
		// 如果箱内没有产品码了，移除整个箱码
		if (boxItem.productCodes.length === 0) {
			scannedItems.value.splice(boxIndex, 1)
		}
	}
}

// 清空所有已扫描商品
const clearAllScanned = async () => {
	try {
		await ElMessageBox.confirm(
			'确定要清空所有已扫描的商品吗？',
			'确认清空',
			{
				confirmButtonText: '确定',
				cancelButtonText: '取消',
				type: 'warning'
			}
		)
		scannedItems.value = []
		lastScannedItem.value = null
		ElMessage.success('已清空所有商品')
	} catch {
		// 用户取消
	}
}

// Excel导入前处理
const beforeImportExcel = (file: File) => {
	if (!selectedSourceDealerId.value) {
		ElMessage.warning('请先选择来源经销商')
		return false
	}
	// TODO: 实现Excel导入逻辑
	ElMessage.info('Excel导入功能开发中')
	return false
}



// 确认退货入库
const confirmReturnInbound = async () => {
	if (!selectedSourceDealerId.value || scannedItems.value.length === 0) {
		ElMessage.warning('请选择来源经销商并添加退货商品')
		return
	}

	// 检查是否有错误项目
	const hasErrors = scannedItems.value.some(item => item.loadError || item.status === 'error')
	if (hasErrors) {
		ElMessage.warning('列表中存在错误项目，请处理后再提交')
		return
	}

	const tryConfirm = async () => {
		try {
			await ElMessageBox.confirm(
				`确定要提交退货入库吗？

退货单号：${returnOrderNumber.value}
来源经销商：${selectedSourceDealerDisplay.value}
退货商品：${statistics.value.totalProducts} 件`,
				'确认退货入库',
				{
					confirmButtonText: '确定提交',
					cancelButtonText: '取消',
					type: 'warning'
				}
			)
			return true
		} catch {
			return false
		}
	}

	if (!(await tryConfirm())) return

	// 确定品牌：优先使用筛选的品牌，否则从第一个扫描商品推断（参考 OutboundPanel）
	let returnBrandId = selectedBrandId.value;
	let returnBrandName = brandsData.value.find((b: any) => b.id === returnBrandId)?.name || '';
	if (!returnBrandId) {
		const firstItem = scannedItems.value.find((item: any) => item.brandId);
		if (firstItem) {
			returnBrandId = firstItem.brandId;
			returnBrandName = brandsData.value.find((b: any) => b.id === firstItem.brandId)?.name || firstItem.brandName || '';
		}
	}

	// 先停自动保存再发请求：防止提交在途时自动保存的 update(status:2) 晚于提交落库后
	// 经 deleteDraft 与暂存写入并发产生僵尸草稿；isSubmitting 同步拦住提交期间
	// visibilitychange/缩小/关闭弹窗等一切路径的暂存写入（与出库面板同一套防护）
	stopAutoSave()
	isSubmitting.value = true
	try {
		// 等待在途自动保存完成，避免 deleteDraft 与 update 并发导致 500
		await waitForSaveComplete()

		const res = await service.inventory.transfer.quickReturnInbound({

			transferOrderNumber: returnOrderNumber.value,
			fromDealerId: selectedSourceDealerId.value,
			scannedItems: scannedItems.value,
			brandId: returnBrandId,
			brandName: returnBrandName

		})

		// 提交已落库，先复位提交旗标再清理草稿（deleteDraft 内部会跳过 isSubmitting 期间的删除）
		isSubmitting.value = false
		ElMessage.success('退货入库成功')
		emit('success', res.data)
		// 成功后清理暂存草稿并直接关闭弹窗（不经过关闭确认）
		await deleteDraft()
		resetForm()
		visible.value = false

	} catch (error) {
		console.error('退货入库失败:', error)
		ElMessage.error('退货入库失败')
		// 失败后面板数据仍在编辑中，恢复自动保存
		startAutoSave()
	} finally {
		isSubmitting.value = false
	}
}

// 缩小按钮：暂存当前数据并通知父组件显示恢复条（参考 OutboundPanel）
async function handleMinimize() {
	if (!selectedSourceDealerId.value || scannedItems.value.length === 0) {
		ElMessage.warning('请先选择来源经销商并添加商品')
		return
	}

	// 先捕获数据，因为保存后会清空
	const minimizeInfo = {
		transferOrderNumber: returnOrderNumber.value,
		fromDealerName: selectedSourceDealerName.value,
		itemCount: scannedItems.value.length,
		brandName: selectedBrandId.value ? (brandsData.value.find((b: any) => b.id === selectedBrandId.value)?.name || '') : ''
	}

	const draftId = await autoSaveSaveDraft(user.info, () => {}, false)
	if (draftId) {
		emit('minimize', { draftId, ...minimizeInfo })
		stopAutoSave()
		resetForm()
		visible.value = false
	} else {
		// 暂存失败（面板保持打开）：若自动保存此前已被停止，重新启动，避免后续录入不再自动暂存
		startAutoSave()
	}
}

// 处理弹窗关闭（对齐 OutboundPanel：有数据时提供「暂存并关闭」，避免退货员误关丢数据）
const handleDialogClose = async () => {
	stopAutoSave()
	// 等待正在进行的自动保存完成，避免与 deleteDraft/saveDraft 并发导致 500
	await waitForSaveComplete()

	const hasData = selectedSourceDealerId.value && scannedItems.value.length > 0
	if (hasData) {
		try {
			await ElMessageBox.confirm('当前有未保存的退货数据，是否要暂存？', '确认关闭', {
				confirmButtonText: '暂存并关闭',
				cancelButtonText: '直接关闭',
				distinguishCancelAndClose: true,
				type: 'warning'
			})
			// 用户点击"暂存并关闭"：保存草稿并通知宿主页面显示恢复条（handleMinimize 内部保存+关弹窗）
			await handleMinimize()
		} catch (action: any) {
			if (action === 'cancel') {
				// 用户点击"直接关闭"：丢弃数据（编辑草稿场景则删除草稿），关闭弹窗
				await deleteDraft()
				resetForm()
				visible.value = false
			} else {
				// 点击确认框右上角 X：弹窗保持打开，恢复自动保存（本函数开头已停止）
				startAutoSave()
			}
		}
	} else {
		// 无数据但存在草稿（编辑暂存后清空列表），删除草稿避免残留
		await deleteDraft()
		resetForm()
		visible.value = false
	}
}

// 重置表单
const resetForm = () => {
	// 扫码列表 / 来源经销商 / 草稿状态 / 退货单号由自动保存组合式函数统一重置
	autoSaveResetForm()
	selectedBrandId.value = undefined
	lastScannedItem.value = null
	scanInput.value = ''
	scanMode.value = 'normal'
	isReturnInfoCollapsed.value = false
}



// 监听弹窗显示状态
watch(visible, async (newVal) => {
	if (newVal) {
		// 恢复草稿时由 editDraft 负责初始化，跳过默认重置
		if (isRestoringDraft.value) {
			fetchGlobalConf()
			return
		}
		resetForm()
		await fetchBrandsData()
		// 默认选中当前用户可管理的第一个品牌（参考 OutboundPanel）
		if (selectedBrandId.value === undefined && userBrandOptions.value.length > 0) {
			selectedBrandId.value = userBrandOptions.value[0].id
		}
		// 来源经销商为懒加载树，无需预取，展开时按品牌加载
		fetchGlobalConf()
		// 启动自动保存（条件不满足时定时器空转检查，无副作用）
		startAutoSave()
	} else {
		// 面板关闭后停止自动保存，避免残留定时器
		stopAutoSave()
	}
})

// 恢复暂存草稿（编辑暂存退货，参考 OutboundPanel 的 editDraft）
async function editDraft(draftData: any) {
	isRestoringDraft.value = true
	visible.value = true
	try {
		await fetchBrandsData()

		isEditingDraft.value = true
		currentDraftId.value = draftData.id
		if (draftData.transferOrderNumber) {
			returnOrderNumber.value = draftData.transferOrderNumber
		} else {
			generateReturnOrderNumber()
		}

		// 恢复品牌：优先使用草稿品牌，否则默认当前用户第一个可管理品牌
		if (draftData.brandId != null) {
			selectedBrandId.value = draftData.brandId
		} else if (userBrandOptions.value.length > 0) {
			selectedBrandId.value = userBrandOptions.value[0].id
		}

		// 恢复扫码列表
		scannedItems.value = draftData.scannedMetadata || []

		// 恢复来源经销商（把草稿经销商注册进树缓存，保证 el-tree-select 正确显示）
		if (draftData.fromDealerId != null) {
			selectedSourceDealerId.value = draftData.fromDealerId
			if (!dealerInfoCache.value.has(draftData.fromDealerId)) {
				try {
					const info = await service.dealer.dealer.info({ id: draftData.fromDealerId })
					if (info && info.id != null) {
						dealerInfoCache.value.set(info.id, { name: info.name, dealerCode: info.dealerCode, brandIds: info.brandIds, parentId: info.parentId, level: info.level })
						if (!dealerTreeCacheData.value.some((d: any) => d.id === info.id)) {
							dealerTreeCacheData.value.push({
								id: info.id,
								label: info.dealerCode ? `${info.name} (${info.dealerCode})` : info.name,
								value: info.id,
								brandIds: info.brandIds,
								parentId: info.parentId,
								level: info.level,
								isLeaf: (info.level ?? 0) >= 2 || info.isStore === 1
							})
						}
					}
				} catch (e) {
					console.error('获取来源经销商信息失败:', e)
				}
			}
		}
	} finally {
		isRestoringDraft.value = false
		// 草稿数据恢复完成后启动自动保存，继续编辑期间持续暂存
		startAutoSave()
	}
}

// 新建快捷退货入库
function openNew() {
	visible.value = true
}

// 对外暴露的方法 - 用于新建 / 恢复草稿
defineExpose({
	editDraft,
	openNew
});

// 组件挂载时初始化
onMounted(() => {
	generateReturnOrderNumber()
	fetchBrandsData()
	fetchGlobalConf()
	initAudioEffects()
})
</script>

<style scoped>
.return-inbound-dialog {
	--el-dialog-padding-primary: 20px;
}

/* ===== 自动保存状态指示器（对齐 OutboundPanel） ===== */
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

.is-spinning {
	animation: spin 1s linear infinite;
}

@keyframes spin {
	from {
		transform: rotate(0deg);
	}

	to {
		transform: rotate(360deg);
	}
}

/* ===== 自定义标题栏样式（参考 OutboundPanel） ===== */
.return-inbound-dialog :deep(.el-dialog__header) {
	padding: 10px 16px 0;
	margin: 0;
	border-bottom: 1px solid #e5e7eb;
}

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

/* ===== 来源经销商下拉：隐藏回显选项 + 树浏览 ===== */
.dealer-hidden-option {
	display: none;
}

/* 树放在 el-select 下拉列表中 */
.dealer-tree-in-select {
	width: 100%;
	max-height: 260px;
	overflow-y: auto;
	padding: 4px 0;
}

.return-inbound-container {
	display: flex;
	flex-direction: column;
	gap: 16px;
	height: 80vh;
	overflow: hidden;
}

/* 区域卡片样式 */
.section-card {
	border: 1px solid var(--el-border-color-light);
	border-radius: 8px;
	background: var(--el-bg-color);
	overflow: hidden;
	display: flex;
	flex-direction: column;
}

.section-header {
	display: flex;
	justify-content: space-between;
	align-items: center;
	padding: 12px 16px;
	background: var(--el-bg-color-page);
	border-bottom: 1px solid var(--el-border-color-lighter);
}

.section-title {
	display: flex;
	align-items: center;
	gap: 8px;
	font-weight: 500;
	color: var(--el-text-color-primary);
}

.section-icon {
	color: var(--el-color-primary);
}

.section-content {
	padding: 16px;
	flex: 1;
	overflow: auto;
}

/* 退货信息区域 */
.return-info-section {
	transition: all 0.3s ease;
}

.return-info-section.collapsed .section-content {
	display: none;
}

.section-status {
	display: flex;
	align-items: center;
	gap: 12px;
}

.mode-tag {
	font-size: 12px;
}

.collapse-btn {
	font-size: 12px;
}

.return-form .el-row {
	margin: 0;
}

.readonly-input {
	background-color: var(--el-fill-color-lighter);
}

.dealer-brands-display {
	margin-top: 8px;
	padding: 8px;
	background: var(--el-fill-color-extra-light);
	border-radius: 4px;
}

.brands-label {
	display: flex;
	align-items: center;
	gap: 4px;
	font-size: 12px;
	color: var(--el-text-color-regular);
	margin-bottom: 4px;
}

.brands-content {
	display: flex;
	flex-wrap: wrap;
	gap: 4px;
}

.brand-tag {
	margin: 0;
}

.brands-loading {
	display: flex;
	align-items: center;
	gap: 4px;
	font-size: 12px;
	color: var(--el-text-color-regular);
}

/* 主要内容区域 */
.main-content-section {
	flex: 1;
	overflow: hidden;
}

.main-content-section .el-col {
	height: 100%;
}

.main-content-section .section-card {
	height: 100%;
}

/* 扫码操作区域 */
.scan-operation-section .section-toolbar {
	display: flex;
	align-items: center;
	gap: 12px;
}

.mode-switcher .el-radio-group {
	--el-radio-button-checked-bg-color: var(--el-color-primary);
}

.scan-input-area {
	margin-bottom: 16px;
}

.scan-input {
	margin-bottom: 8px;
}

.action-buttons {
	display: flex;
	gap: 8px;
}

.scan-btn,
.import-btn {
	flex: 1;
}

.scan-feedback {
	margin-bottom: 16px;
	padding: 8px;
	border-radius: 4px;
	border: 1px solid var(--el-border-color-lighter);
}

.feedback-content {
	display: flex;
	align-items: center;
	gap: 8px;
	font-size: 14px;
}

.feedback-success {
	color: var(--el-color-success);
	background: var(--el-color-success-light-9);
	border-color: var(--el-color-success-light-5);
}

.feedback-undo {
	color: var(--el-color-warning);
	background: var(--el-color-warning-light-9);
	border-color: var(--el-color-warning-light-5);
}

.feedback-error {
	color: var(--el-color-danger);
	background: var(--el-color-danger-light-9);
	border-color: var(--el-color-danger-light-5);
}

.operation-tips {
	margin-bottom: 16px;
}

.user-brands-section .brands-header {
	display: flex;
	align-items: center;
	gap: 4px;
	font-size: 12px;
	font-weight: 500;
	color: var(--el-text-color-regular);
	margin-bottom: 8px;
}

/* 扫描列表区域 */
.section-summary {
	display: flex;
	align-items: center;
	justify-content: space-between;
	gap: 12px;
}

.list-stats {
	display: flex;
	align-items: center;
	gap: 8px;
}

.scan-stats-inline {
	display: flex;
	gap: 4px;
}

.clear-btn {
	font-size: 12px;
}

.scan-list {
	height: 100%;
	overflow-y: auto;
	padding-right: 4px;
}

.scan-item {
	margin-bottom: 8px;
	border: 1px solid var(--el-border-color-lighter);
	border-radius: 6px;
	overflow: hidden;
	transition: all 0.2s ease;
}

.scan-item:hover {
	border-color: var(--el-color-primary-light-5);
	box-shadow: 0 2px 4px rgba(0, 0, 0, 0.1);
}

.scan-item:last-child {
	margin-bottom: 0;
}

/* 箱码项样式 */
.box-item {
	background: var(--el-color-success-light-9);
}

.box-header {
	display: flex;
	justify-content: space-between;
	align-items: center;
	padding: 8px 12px;
	cursor: pointer;
	transition: background-color 0.2s ease;
}

.box-header:hover {
	background: var(--el-color-success-light-8);
}

.box-info {
	display: flex;
	align-items: center;
	gap: 8px;
	flex: 1;
}

.expand-icon {
	transition: transform 0.2s ease;
}

.expand-icon.expanded {
	transform: rotate(90deg);
}

.code-text {
	font-family: 'Courier New', monospace;
	font-weight: 500;
	color: var(--el-text-color-primary);
}

.product-text {
	color: var(--el-text-color-regular);
	font-size: 12px;
}

.cat-number-text {
	color: var(--el-color-primary);
	font-size: 11px;
	font-weight: 500;
	background: var(--el-color-primary-light-9);
	padding: 2px 6px;
	border-radius: 4px;
}

.count-text {
	color: var(--el-color-success);
	font-weight: 500;
	font-size: 12px;
}

.status-icon {
	color: var(--el-color-primary);
}

.error-icon {
	color: var(--el-color-danger);
}

.box-actions {
	display: flex;
	gap: 4px;
}

.box-products {
	padding: 8px 12px;
	background: var(--el-bg-color);
	border-top: 1px solid var(--el-border-color-lighter);
}

.products-header {
	font-size: 12px;
	color: var(--el-text-color-regular);
	margin-bottom: 8px;
}

.products-grid {
	display: flex;
	flex-wrap: wrap;
	gap: 4px;
}

.product-code-chip {
	display: flex;
	align-items: center;
	gap: 4px;
	padding: 2px 6px;
	background: var(--el-fill-color-light);
	border-radius: 4px;
	font-size: 11px;
	font-family: 'Courier New', monospace;
}

.product-code-chip .code {
	color: var(--el-text-color-primary);
}

/* 产品项样式 */
.product-item {
	background: var(--el-color-info-light-9);
	display: flex;
	justify-content: space-between;
	align-items: center;
	padding: 8px 12px;
}

.product-info {
	display: flex;
	align-items: center;
	gap: 8px;
	flex: 1;
}

.product-actions {
	display: flex;
	gap: 4px;
}

.scan-empty {
	height: 100%;
	display: flex;
	flex-direction: column;
	justify-content: center;
	align-items: center;
}

/* 统计区域 */
.stats-table-container {
	height: 100%;
	overflow: hidden;
}

.stats-table {
	height: 100%;
}

.stats-empty {
	height: 100%;
	display: flex;
	flex-direction: column;
	justify-content: center;
	align-items: center;
}

.cat-number {
	font-family: 'Courier New', monospace;
	font-weight: 500;
}

.product-name {
	color: var(--el-text-color-primary);
}

/* 底部操作按钮 */
.dialog-footer {
	display: flex;
	justify-content: flex-end;
	gap: 12px;
	padding: 16px 0 0;
	border-top: 1px solid var(--el-border-color-lighter);
}

/* 响应式设计 */
@media (max-width: 1200px) {
	.main-content-section .el-col {
		margin-bottom: 16px;
	}

	.main-content-section .el-col:last-child {
		margin-bottom: 0;
	}
}

/* 滚动条样式 */
.scan-list::-webkit-scrollbar {
	width: 6px;
}

.scan-list::-webkit-scrollbar-track {
	background: var(--el-fill-color-lighter);
	border-radius: 3px;
}

.scan-list::-webkit-scrollbar-thumb {
	background: var(--el-fill-color-dark);
	border-radius: 3px;
}

.scan-list::-webkit-scrollbar-thumb:hover {
	background: var(--el-fill-color-darker);
}
</style>