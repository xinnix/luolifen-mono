<template>
	<cl-crud ref="Crud">
		<cl-row>
			<!-- 刷新按钮 -->
			<cl-refresh-btn />
			<!-- 新增按钮 -->
			<!-- <cl-add-btn /> -->
			<!-- 删除按钮 -->
			<!-- <cl-multi-delete-btn /> -->
			<!-- 快捷退货入库按钮 -->
			<el-button type="danger" @click="openReturnInboundPanel" v-if="isHeadDealer">
				<el-icon><refresh-left /></el-icon>
				快捷退货入库
			</el-button>
			<!-- 异常转运徽章：只在有异常时显示 -->
			<div
v-if="unhandledExceptionCount > 0" class="exception-badge-wrapper" @click="filterUnhandledExceptions"
				:class="{ 'active': isExceptionFilterActive }">
				<el-badge :value="unhandledExceptionCount" type="danger">
					<el-button :type="isExceptionFilterActive ? 'danger' : ''">
						<el-icon>
							<warning />
						</el-icon>
						异常转运
					</el-button>
				</el-badge>
			</div>
			<cl-flex1 />
			<!-- 条件搜索 -->
			<cl-search ref="Search" />
			<!-- 关键字搜索 -->
		</cl-row>

		<cl-row>
			<!-- 数据表格 -->
			<cl-table ref="Table" />
		</cl-row>

		<cl-row>
			<cl-flex1 />
			<!-- 分页控件 -->
			<cl-pagination />
		</cl-row>

		<!-- 新增、编辑 -->
		<cl-upsert ref="Upsert" />


	</cl-crud>

	<!-- 流转单详情面板组件 -->
	<transfer-detail-panel
v-model:visible="detailDrawerVisible" :transfer-data="currentTransfer" :is-inbound="true"
		@confirmed="handleConfirmed" />

	<!-- 快捷退货入库面板组件 -->
	<return-inbound-panel v-model="returnInboundPanelVisible" @success="handleReturnInboundSuccess"
		@minimize="handleMinimizeEvent" ref="ReturnInboundPanelRef" />

	<!-- 异常详情弹窗 -->
	<exception-detail-dialog v-model:visible="exceptionDetailVisible" :exception-data="currentException" />

	<!-- 添加物流信息弹窗 -->
	<el-dialog v-model="logisticsDialogVisible" title="物流信息" width="900px" :close-on-click-modal="false">
		<div class="logistics-dialog-container">
			<!-- 上半部分：物流信息表单 -->
			<div class="logistics-form-section">
				<el-card class="form-card" shadow="never">
					<template #header>
						<div class="card-header">
							<span>物流信息</span>
						</div>
					</template>
					<el-form :model="logisticsForm" label-width="100px" @submit.prevent>
						<el-form-item label="物流单号" required>
							<el-input v-model="logisticsForm.logisticsNo" placeholder="物流单号" disabled>
								<template #append>
									<el-button @click="copyLogisticsNo(logisticsForm.logisticsNo)" type="primary">

										复制
									</el-button>
								</template>
							</el-input>
						</el-form-item>
						<el-form-item label="物流公司">
							<el-input
v-model="logisticsForm.logisticsCompany" placeholder="系统自动识别物流公司" clearable
								disabled>
							</el-input>
						</el-form-item>
					</el-form>
				</el-card>
			</div>

			<!-- 下半部分：物流轨迹 -->
			<div class="logistics-tracking-section" v-if="logisticsForm.logisticsNo && false">
				<el-card class="tracking-card" shadow="never">
					<template #header>
						<div class="card-header">
							<span>物流轨迹</span>
							<el-tag v-if="logisticsTracking.length > 0" type="success" size="small">
								共 {{ logisticsTracking.length }} 条记录
							</el-tag>
						</div>
					</template>

					<div class="tracking-content">
						<!-- 加载状态 -->
						<div v-if="isQuerying" class="loading-state">
							<loading class="loading-icon" />
							<span>正在查询物流轨迹...</span>
						</div>

						<!-- 无数据状态 -->
						<div v-else-if="logisticsTracking.length === 0 && !isQuerying" class="empty-state">
							<el-empty description="暂无物流轨迹信息" :image-size="60">
								<el-button type="primary" @click="queryLogisticsTracking">查询物流轨迹</el-button>
							</el-empty>
						</div>

						<!-- 轨迹时间线 -->
						<el-timeline v-else class="tracking-timeline">
							<el-timeline-item
v-for="(item, index) in logisticsTracking" :key="index"
								:timestamp="item.time" :type="index === 0 ? 'primary' : 'info'"
								:color="index === 0 ? '#409EFF' : '#909399'" :size="index === 0 ? 'large' : 'normal'">
								<template #dot v-if="index === 0">
									<location class="timeline-icon" />
								</template>
								<div class="timeline-content">
									<div class="timeline-desc">{{ item.content }}</div>
									<div v-if="item.location" class="timeline-location">{{ item.location }}</div>
								</div>
							</el-timeline-item>
						</el-timeline>
					</div>
				</el-card>
			</div>
		</div>

		<template #footer>
			<span class="dialog-footer">
				<el-button @click="logisticsDialogVisible = false">关闭</el-button>
			</span>
		</template>
	</el-dialog>
</template>

<script lang="ts" setup>
defineOptions({
	name: 'inventory-transfer'
});

import { useCrud, useTable, useUpsert, useSearch } from '@cool-vue/crud';
import { useCool } from '/@/cool';
import { useI18n } from 'vue-i18n';
import { ref, reactive, computed, nextTick, onMounted, onActivated, onUnmounted } from 'vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import {
	Document,
	Download,
	Location,
	RefreshLeft,
	Warning
} from '@element-plus/icons-vue';
import { useUserStore } from '../../base/store/user';
import * as XLSX from 'xlsx';
import TransferDetailPanel from '../components/TransferDetailPanel.vue';
import ReturnInboundPanel from '../components/ReturnInboundPanel.vue';
import ExceptionDetailDialog from '../components/exception-detail-dialog.vue';

const { service } = useCool();
const { t } = useI18n();
const user = useUserStore();

// 是否为总部管理员（快捷退货入库仅限总部管理员使用）
const isHeadDealer = computed(() => {
    return user.info?.dealerId == 1 || user.info?.dealer?.level === 0;
});
const selectedStatus = ref<number>(0);

// 异常筛选状态
const exceptionStatusFilter = ref<number | null>(null);
const unhandledExceptionCount = ref(0);
const isExceptionFilterActive = ref(false);

// 异常详情弹窗
const exceptionDetailVisible = ref(false);
const currentException = ref<any>(null);

// 搜索关键词
const keyword = ref<string>('');

// 退货入库面板状态
const returnInboundPanelVisible = ref(false);

// 打开退货入库面板
function openReturnInboundPanel() {
	returnInboundPanelVisible.value = true;
}

// 处理退货入库成功
function handleReturnInboundSuccess(data: any) {
	ElMessage.success('退货入库成功');
	// 清除缩小状态
	if (lastMinimizedDraftId) {
		removeMinimizedDraft(lastMinimizedDraftId);
		lastMinimizedDraftId = null;
	}
	// 刷新列表
	Crud.value?.refresh();
	// 更新异常数量
	setTimeout(() => {
		updateExceptionCount();
	}, 500);
}

// 缩小暂存相关（参考 transferOut.vue）
const STORAGE_KEY = '__minimized_draft__';
let lastMinimizedDraftId: number | null = null;
const ReturnInboundPanelRef = ref();

// 处理从 ReturnInboundPanel 发来的缩小事件
function handleMinimizeEvent(info: { draftId: number; transferOrderNumber: string; fromDealerName: string; itemCount: number }) {
	// 读取已有草稿列表，追加新记录
	let drafts: any[] = [];
	try {
		const raw = localStorage.getItem(STORAGE_KEY);
		if (raw) {
			drafts = JSON.parse(raw);
			if (!Array.isArray(drafts)) drafts = [];
		}
	} catch { drafts = []; }

	// 去重：同一草稿不重复添加
	if (!drafts.some((d: any) => d.draftId === info.draftId)) {
		drafts.push({
			draftId: info.draftId,
			transferOrderNumber: info.transferOrderNumber,
			dealerName: info.fromDealerName,
			itemCount: info.itemCount,
			brandName: (info as any).brandName || '',
			flow: 'quick-return', // 快捷退货草稿（与出库页面的普通/退货草稿区分）
			timestamp: Date.now()
		});
	}

	lastMinimizedDraftId = info.draftId;
	localStorage.setItem(STORAGE_KEY, JSON.stringify(drafts));
	ElMessage.success('退货数据已暂存，页面底部可恢复');
	// 通知全局恢复条刷新
	const event = new CustomEvent('minimized-draft:changed', { detail: drafts });
	window.dispatchEvent(event);
}

// 移除指定草稿（退货成功后 / 恢复后调用）
function removeMinimizedDraft(draftId: number) {
	try {
		const raw = localStorage.getItem(STORAGE_KEY);
		if (!raw) return;
		let drafts = JSON.parse(raw);
		if (!Array.isArray(drafts)) { localStorage.removeItem(STORAGE_KEY); return; }
		drafts = drafts.filter((d: any) => d.draftId !== draftId);
		if (drafts.length > 0) {
			localStorage.setItem(STORAGE_KEY, JSON.stringify(drafts));
		} else {
			localStorage.removeItem(STORAGE_KEY);
		}
		// 通知全局恢复条刷新
		const event = new CustomEvent('minimized-draft:changed', { detail: drafts });
		window.dispatchEvent(event);
	} catch (error) {
		console.error('移除暂存状态失败:', error);
	}
}

// 恢复缩小暂存的草稿
async function restoreMinimizedDraft(draftId: number) {
	removeMinimizedDraft(draftId);
	try {
		const draftData = await service.inventory.transfer.info({ id: draftId });
		if (!draftData) {
			ElMessage.error('暂存数据不存在，可能已被删除');
			return;
		}
		// editDraft 内部会打开弹窗并恢复数据
		ReturnInboundPanelRef.value?.editDraft(draftData);
	} catch (error: any) {
		console.error('恢复暂存数据失败:', error);
		ElMessage.error(`恢复暂存数据失败: ${error.message || '请稍后重试'}`);
	}
}

// 处理从 MinimizedDraftBar 发来的恢复草稿事件（仅处理快捷退货草稿）
function handleRestoreDraftEvent(e: Event) {
	const detail = (e as CustomEvent).detail;
	if (detail && detail.draftId) {
		const draftId = Number(detail.draftId);
		const flow = detail.flow || 'outbound';
		// 只处理快捷退货草稿，出库草稿交由出库页面处理
		if (!isNaN(draftId) && draftId > 0 && flow === 'quick-return') {
			console.log('[入库页面] 接收到恢复草稿事件, draftId:', draftId);
			restoreMinimizedDraft(draftId);
		}
	}
}


function copyLogisticsNo(logisticsNo: string) {
	navigator.clipboard.writeText(logisticsNo).then(() => {
		ElMessage.success('复制成功');
	});
}








// cl-upsert
const Upsert = useUpsert({
	items: [
		{
			label: t('流转单号'),
			prop: 'transferOrderNumber',
			component: { name: 'el-input', props: { clearable: true } },
			span: 12,
			required: true
		},
		{
			label: t('发货经销商'),
			prop: 'fromDealerName',
			component: { name: 'el-input', props: { clearable: true } },
			span: 12,
			required: true
		},
		{
			label: t('目标经销商'),
			prop: 'toDealerName',
			component: { name: 'el-input', props: { clearable: true } },
			span: 12,
			required: true
		},
		{
			label: t('发货时间'),
			prop: 'transferStartTime',
			component: {
				name: 'el-date-picker',
				props: { type: 'datetime', valueFormat: 'YYYY-MM-DD HH:mm:ss' }
			},
			span: 12,
			required: true
		},
		{
			label: t('入库时间'),
			prop: 'transferConfirmTime',
			component: {
				name: 'el-date-picker',
				props: { type: 'datetime', valueFormat: 'YYYY-MM-DD HH:mm:ss' }
			},
			span: 12
		},
		{
			label: t('备注'),
			prop: 'remark',
			component: { name: 'el-input', props: { clearable: true } },
			span: 12
		},
		{
			label: t('状态'),
			prop: 'status',
			component: { name: 'el-input', props: { clearable: true } },
			span: 12,
			required: true
		},
		{
			label: t('选择发货人'),
			prop: 'senderId',
			component: { name: 'el-input', props: { clearable: true } },
			span: 12,
			required: true
		},
		{
			label: t('发货人名称'),
			prop: 'senderName',
			component: { name: 'el-input', props: { clearable: true } },
			span: 12,
			required: true
		},
		{
			label: t('选择确认人'),
			prop: 'confirmerId',
			component: { name: 'el-input', props: { clearable: true } },
			span: 12
		},
		{
			label: t('确认人名称'),
			prop: 'confirmerName',
			component: { name: 'el-input', props: { clearable: true } },
			span: 12
		},
		{
			label: t('物流单号'),
			prop: 'logisticsNo',
			component: { name: 'el-input', props: { clearable: true } },
			span: 12
		},
		// {
		// 	label: t("物流公司"),
		// 	prop: "logisticsCompany",
		// 	component: { name: "el-input", props: { clearable: true } },
		// 	span: 12,
		// },
		{
			label: t('产品明细'),
			prop: 'productMetadata',
			component: { name: 'el-input', props: { clearable: true } },
			span: 12
		},
		{
			label: t('打包明细'),
			prop: 'packedMetadata',
			component: { name: 'el-input', props: { clearable: true } },
			span: 12
		}
	]
});

// cl-table
const Table = useTable({
	columns: [
		{ type: 'selection' },
		{ label: t('流转单号'), prop: 'transferOrderNumber', minWidth: 120 },
		{
			label: t('流转类型'),
			prop: 'type',
			minWidth: 120,
			dict: [
				{
					label: t('普通'),
					value: 0,
					type: 'success'
				},
				{
					label: t('退货'),
					value: 1,
					type: 'danger'
				},
				{
					label: t('调拨'),
					value: 2,
					type: 'warning'
				}
			]
		},
		{
			label: t('异常状态'),
			prop: 'exceptionStatus',
			minWidth: 100,
			dict: [
				{
					label: '正常',
					value: 0,
					type: 'success',
				},
				{
					label: '未解决',
					value: 1,
					type: 'danger',
				},
				{
					label: '已解决',
					value: 2,
					type: 'info',
				}
			]
		},
		{ label: t('发货经销商'), prop: 'fromDealerName', minWidth: 120 },
		{ label: t('品牌'), prop: 'brandName', minWidth: 100, formatter: (row: any) => row.brandName || '-' },
		{ label: t('目标经销商'), prop: 'toDealerName', minWidth: 120 },
		{
			label: t('出库时间'),
			prop: 'transferStartTime',
			minWidth: 170,
			sortable: 'custom',
			component: { name: 'cl-date-text' }
		},

		{ label: t('发货人'), prop: 'senderName', minWidth: 120 },

		{
			label: t('状态'),
			prop: 'status',
			minWidth: 120,
			dict: [
				{
					label: '流转中',
					value: 0
				},
				{
					label: '已完成',
					value: 1
				}
			]
		},
		{
			label: t('入库时间'),
			prop: 'transferConfirmTime',
			minWidth: 170,
			sortable: 'custom',
			component: { name: 'cl-date-text' }
		},
		{ label: t('收货人'), prop: 'receiverName', minWidth: 120 },
		{ label: t('物流单号'), prop: 'logisticsNo', minWidth: 120 },
		// { label: t("物流公司"), prop: "logisticsCompany", minWidth: 120 },
		{ label: t('备注'), prop: 'remark', minWidth: 120 },
		{
			label: t('创建时间'),
			prop: 'createTime',
			minWidth: 170,
			sortable: 'desc',
			component: { name: 'cl-date-text' }
		},
		{
			label: t('更新时间'),
			prop: 'updateTime',
			minWidth: 170,
			sortable: 'custom',
			component: { name: 'cl-date-text' }
		},
		{
			type: 'op',
			width: 380,
			buttons({ scope }) {
				const buttons = [
					{
						label: '查看详情',
						type: 'primary',
						onClick({ scope }) {
							showDetail(scope.row);
						}
					},
					{
						label: '物流信息',
						type: 'info',
						onClick({ scope }) {
							openLogisticsDialog(scope.row);
						}
					}
				];

				// 有异常的流转单显示异常详情按钮
				if (scope.row.hasException === 1) {
					buttons.push({
						label: '异常详情',
						type: 'warning',
						onClick({ scope }) {
							openExceptionDetailDialog(scope.row);
						}
					});
				}

				// 只有已完成且为快捷退货的转运单才显示撤销按钮
				if (scope.row.status === 1 && scope.row.isQuickReturn === 1) {
					buttons.push({
						label: '撤销',
						type: 'danger',
						onClick({ scope }) {
							handleRevoke(scope.row);
						}
					});
				}

				return buttons;
			}
		}
	]
});

// 筛选相关响应式变量
const selectedType = ref<number>();
const dateRange = ref<[string, string] | null>(null);

// cl-search
const Search = useSearch({
	items: [
		{
			label: t('状态'),
			prop: 'status',
			value: selectedStatus,
			component: {
				name: 'el-select',
				props: {
					onChange(val: number) {
						selectedStatus.value = val;
						Crud.value?.refresh({
							status: selectedStatus.value
						});
					}
				},
				options: [
					{
						label: '流转中',
						value: 0
					},
					{
						label: '已完成',
						value: 1
					}
				]
			}
		},
		{
			label: t('发货时间'),
			prop: 'dateRange',
			value: dateRange,
			component: {
				name: 'el-date-picker',
				props: {
					type: 'datetimerange',
					rangeSeparator: '至',
					startPlaceholder: '开始时间',
					endPlaceholder: '结束时间',
					valueFormat: 'YYYY-MM-DD',
					clearable: true,
					onChange(val: [string, string] | null) {
						dateRange.value = val;
						Crud.value?.refresh({
							startTime: val ? val[0] : null,
							endTime: val ? val[1] : null
						});
					}
				}
			}
		},
		{
			label: t('关键字'),
			prop: 'keyword',
			value: keyword,
			component: {
				name: 'el-input',
				props: {
					clearable: true,
					placeholder: '经销商名称/流转单号',
					onChange(val: string) {
						keyword.value = val;
						if (val) {
							Crud.value?.refresh({
								keyWord: val
							});
						} else {
							Crud.value?.refresh({ keyWord: null });
						}
					}
				}
			}
		}
	],
	onSearch(data, { next }) {
		// 处理搜索逻辑
		const params = { ...data };

		// 处理时间范围
		if (params.dateRange && Array.isArray(params.dateRange)) {
			params.startTime = params.dateRange[0];
			params.endTime = params.dateRange[1];
		}
		delete params.dateRange;

		next(params);
	}
});

// cl-crud
const Crud = useCrud(
	{
		service: service.inventory.transfer
	},
	app => {
		app.refresh({
			toDealerId: user.info?.dealerId,
			status: selectedStatus.value
		});
		// 确保 dealerId 存在后再加载未处理异常数量
		if (user.info?.dealerId) {
			updateExceptionCount();
		}
	}
);

// 刷新
function refresh(params?: any) {
	Crud.value?.refresh(params);
	// 刷新后更新异常数量
	setTimeout(() => {
		updateExceptionCount();
	}, 500);
}

// 添加明细相关的响应式变量
const detailDrawerVisible = ref(false);
const currentTransfer = ref<any>(null);
const productDetails = ref<any[]>([]);

// 显示明细的方法
async function showDetail(row: any) {
	currentTransfer.value = row;
	detailDrawerVisible.value = true;

	try {
		// 解析产品明细数据
		if (row.productStats) {
			productDetails.value = Object.values(row.productStats || {});
		} else {
			productDetails.value = [];
		}

		// 获取码值数据
		if (row.scannedMetadata) {
			const metadata = row.scannedMetadata;
			allCodes.value = metadata.map((item: any) => ({
				code: item.code,
				type: item.type,
				productName: item.productName,
				status: item.status,
				productCodes: item.productCodes || [],
				productId: item.productId
			}));
			filteredCodes.value = allCodes.value;
		} else {
			allCodes.value = [];
			filteredCodes.value = [];
		}
	} catch (error) {
		console.error('解析明细数据失败:', error);
		ElMessage.error('解析明细数据失败');
		productDetails.value = [];
		allCodes.value = [];
		filteredCodes.value = [];
	}
}

// 处理确认收货后的事件
function handleConfirmed() {
	// 刷新列表
	Crud.value?.refresh();
	// 更新异常数量（因为确认收货可能产生异常）
	setTimeout(() => {
		updateExceptionCount();
	}, 500);
}

// 添加物流信息弹窗相关的响应式变量
const logisticsDialogVisible = ref(false);
const logisticsForm = reactive({
	id: null as number | null,
	logisticsNo: '',
	logisticsCompany: ''
});
const logisticsTracking = ref<any[]>([]);
const isQuerying = ref(false);

// 打开补充物流信息弹窗
function openLogisticsDialog(row: any) {
	logisticsForm.id = row.id;
	logisticsForm.logisticsNo = row.logisticsNo || '';
	logisticsForm.logisticsCompany = row.logisticsCompany || '';
	logisticsTracking.value = [];
	isQuerying.value = false;
	logisticsDialogVisible.value = true;

	// 如果有物流单号，自动查询物流轨迹
	if (logisticsForm.logisticsNo) {
		queryLogisticsTracking();
	}
}

// 查询物流轨迹
async function queryLogisticsTracking() {
	if (!logisticsForm.logisticsNo) {
		ElMessage.warning('请先输入物流单号');
		return;
	}

	try {
		isQuerying.value = true;
		// 模拟物流轨迹数据（实际项目中应调用真实的物流查询接口）
		await new Promise(resolve => setTimeout(resolve, 1500)); // 模拟网络延迟

		logisticsTracking.value = [
			{
				time: '2024-01-15 14:30:00',
				content: '快件已签收，签收人：张三',
				location: '北京市朝阳区'
			},
			{
				time: '2024-01-15 09:15:00',
				content: '快件正在派送中，派送员：李四 13800138000',
				location: '北京市朝阳区营业部'
			},
			{
				time: '2024-01-14 22:30:00',
				content: '快件已到达北京市朝阳区营业部',
				location: '北京市朝阳区营业部'
			},
			{
				time: '2024-01-14 18:45:00',
				content: '快件已从上海转运中心发出',
				location: '上海转运中心'
			},
			{
				time: '2024-01-13 15:20:00',
				content: '快件已收寄',
				location: '上海市浦东新区营业部'
			}
		];

		ElMessage.success('物流轨迹查询成功');
	} catch (error: any) {
		console.error('查询物流轨迹失败:', error);
		ElMessage.error('查询物流轨迹失败，请稍后重试');
		logisticsTracking.value = [];
	} finally {
		isQuerying.value = false;
	}
}

// 入库时物流信息为只读，不提供修改功能

// 在 script 部分添加相关变量和方法
const codeSearchQuery = ref('');
const activeCodeItems = ref<string[]>([]);
const allCodes = ref<any[]>([]);
const filteredCodes = ref<any[]>([]);

// 核验模式相关状态
const isCheckMode = ref(false);
const scanCodeInput = ref('');
const scannedCodes = ref<Set<string>>(new Set());
const lastScanResult = ref<{ type: 'success' | 'error'; message: string } | null>(null);

// 计算属性 - 码值统计信息
const codeStatistics = computed(() => {
	const codes = allCodes.value;
	let boxCount = 0;
	let singleCount = 0;
	let totalProductCount = 0;

	codes.forEach(item => {
		if (item.type === 'box') {
			boxCount++;
			totalProductCount += item.productCodes?.length || 0;
		} else {
			singleCount++;
			totalProductCount++;
		}
	});

	return {
		boxCount,
		singleCount,
		totalCount: totalProductCount
	};
});

// 计算属性 - 扫码统计（计算实际扫描的产品数量）
const scannedCount = computed(() => {
	let count = 0;
	scannedCodes.value.forEach(code => {
		// 查找这个码对应的条目
		const item = allCodes.value.find(item => item.code === code);
		if (item) {
			if (item.type === 'box') {
				// 如果是箱码，计算箱内产品数量
				count += item.productCodes?.length || 0;
			} else {
				// 如果是单独产品码，计算为1
				count += 1;
			}
		} else {
			// 如果是箱内产品码，计算为1
			let foundInBox = false;
			for (const boxItem of allCodes.value) {
				if (
					boxItem.type === 'box' &&
					boxItem.productCodes &&
					boxItem.productCodes.includes(code)
				) {
					foundInBox = true;
					count += 1;
					break;
				}
			}
			if (!foundInBox) {
				// 如果不在任何箱子里，可能是独立的产品码
				count += 1;
			}
		}
	});
	return count;
});

const totalCodesCount = computed(() => {
	let total = 0;
	allCodes.value.forEach(item => {
		if (item.type === 'box') {
			total += item.productCodes?.length || 0;
		} else {
			total++;
		}
	});
	return total;
});

// 计算已扫的散件数量（实际产品数量）
const scannedSingleCount = computed(() => {
	let count = 0;

	// 统计直接扫描的散件
	allCodes.value.forEach(item => {
		if (item.type !== 'box' && scannedCodes.value.has(item.code)) {
			count++;
		}
	});

	// 统计箱内被单独扫描的产品码
	scannedCodes.value.forEach(code => {
		// 检查是否是箱内产品码
		for (const boxItem of allCodes.value) {
			if (
				boxItem.type === 'box' &&
				boxItem.productCodes &&
				boxItem.productCodes.includes(code)
			) {
				// 只有当箱码本身没有被扫描时，才计算箱内单独扫描的产品码
				if (!scannedCodes.value.has(boxItem.code)) {
					count++;
				}
				break;
			}
		}
	});

	return count;
});

// 计算已扫的整箱数量（实际产品数量）
const scannedBoxCount = computed(() => {
	let count = 0;
	allCodes.value.forEach(item => {
		if (item.type === 'box' && scannedCodes.value.has(item.code)) {
			// 如果箱码被扫描，计算箱内所有产品数量
			count += item.productCodes?.length || 0;
		}
	});
	return count;
});

// 计算是否所有码都已扫描
const isAllScanned = computed(() => {
	return scannedCount.value >= totalCodesCount.value && totalCodesCount.value > 0;
});

// 计算核验是否完成（用于确认收货按钮的禁用状态）
const isCheckComplete = computed(() => {
	return scannedCount.value >= totalCodesCount.value && totalCodesCount.value > 0;
});

// 计算进度百分比
const progressPercentage = computed(() => {
	if (totalCodesCount.value === 0) return 0;
	return Math.round((scannedCount.value / totalCodesCount.value) * 100);
});

// 进度条颜色
const progressColor = computed(() => {
	if (progressPercentage.value < 30) return '#f56c6c';
	if (progressPercentage.value < 70) return '#e6a23c';
	return '#67c23a';
});

// 处理码值搜索
function handleCodeSearch() {
	if (!codeSearchQuery.value) {
		filteredCodes.value = allCodes.value;
		activeCodeItems.value = []; // 清空展开状态
		return;
	}

	const query = codeSearchQuery.value.toLowerCase();
	const matchedBoxCodes: string[] = []; // 存储需要展开的箱码

	filteredCodes.value = allCodes.value.filter(item => {
		// 检查箱码本身是否匹配
		const codeMatches = item.code.toLowerCase().includes(query);

		// 检查产品名称是否匹配
		const nameMatches = item.productName && item.productName.toLowerCase().includes(query);

		// 检查箱内产品码是否匹配
		const productCodeMatches =
			item.productCodes &&
			item.productCodes.some((code: string) => code.toLowerCase().includes(query));

		// 如果箱内产品码匹配，记录这个箱码需要展开
		if (productCodeMatches && item.type === 'box') {
			matchedBoxCodes.push(item.code);
		}

		return codeMatches || nameMatches || productCodeMatches;
	});

	// 自动展开包含匹配产品码的箱码
	activeCodeItems.value = matchedBoxCodes;
}

// 音效播放函数
function playSuccessSound() {
	try {
		// 创建音频上下文
		const audioContext = new (window.AudioContext || (window as any).webkitAudioContext)();

		// 成功音效：高音调的双音调
		const oscillator1 = audioContext.createOscillator();
		const oscillator2 = audioContext.createOscillator();
		const gainNode = audioContext.createGain();

		oscillator1.connect(gainNode);
		oscillator2.connect(gainNode);
		gainNode.connect(audioContext.destination);

		// 设置频率
		oscillator1.frequency.setValueAtTime(800, audioContext.currentTime);
		oscillator1.frequency.setValueAtTime(1000, audioContext.currentTime + 0.1);

		oscillator2.frequency.setValueAtTime(600, audioContext.currentTime);
		oscillator2.frequency.setValueAtTime(800, audioContext.currentTime + 0.1);

		// 设置音量
		gainNode.gain.setValueAtTime(0.1, audioContext.currentTime);
		gainNode.gain.exponentialRampToValueAtTime(0.01, audioContext.currentTime + 0.2);

		// 播放
		oscillator1.start(audioContext.currentTime);
		oscillator1.stop(audioContext.currentTime + 0.2);
		oscillator2.start(audioContext.currentTime);
		oscillator2.stop(audioContext.currentTime + 0.2);
	} catch (error) {
		console.warn('播放成功音效失败:', error);
	}
}

function playErrorSound() {
	try {
		// 创建音频上下文
		const audioContext = new (window.AudioContext || (window as any).webkitAudioContext)();

		// 错误音效：低音调的单音调
		const oscillator = audioContext.createOscillator();
		const gainNode = audioContext.createGain();

		oscillator.connect(gainNode);
		gainNode.connect(audioContext.destination);

		// 设置频率（低音调）
		oscillator.frequency.setValueAtTime(300, audioContext.currentTime);
		oscillator.frequency.setValueAtTime(200, audioContext.currentTime + 0.15);

		// 设置音量
		gainNode.gain.setValueAtTime(0.1, audioContext.currentTime);
		gainNode.gain.exponentialRampToValueAtTime(0.01, audioContext.currentTime + 0.3);

		// 播放
		oscillator.start(audioContext.currentTime);
		oscillator.stop(audioContext.currentTime + 0.3);
	} catch (error) {
		console.warn('播放错误音效失败:', error);
	}
}

// 核验模式相关方法
function enterCheckMode() {
	isCheckMode.value = true;
	codeSearchQuery.value = '';
	filteredCodes.value = allCodes.value;
	ElMessage.success('已进入核验模式，请使用扫码枪扫描条码');
}

function exitCheckMode() {
	isCheckMode.value = false;
	lastScanResult.value = null;
	// 清空已扫描的记录
	scannedCodes.value.clear();
	ElMessage.info('已退出核验模式');
}

// 扫码处理
function handleScanCode() {
	if (!scanCodeInput.value.trim()) {
		ElMessage.warning('请输入条码');
		return;
	}

	handleScanResult(scanCodeInput.value.trim());
	scanCodeInput.value = '';
}

function handleScanResult(code: string) {
	// 检查是否已经扫过
	if (isCodeScanned(code)) {
		lastScanResult.value = {
			type: 'error',
			message: `条码 ${code} 已经核验过了`
		};
		playErrorSound();
		return;
	}

	// 检查条码是否在列表中
	let found = false;
	let scanMessage = '';

	// 检查是否是箱码
	for (const item of allCodes.value) {
		if (item.code === code && item.type === 'box') {
			found = true;
			const productCount = item.productCodes?.length || 0;
			scanMessage = `箱码 ${code} 核验成功，包含 ${productCount} 个产品`;
			break;
		}
	}

	// 如果不是箱码，检查是否是产品码
	if (!found) {
		for (const item of allCodes.value) {
			// 检查独立产品码
			if (item.code === code && item.type !== 'box') {
				found = true;
				scanMessage = `产品码 ${code} 核验成功`;
				break;
			}

			// 检查箱内产品码
			if (item.type === 'box' && item.productCodes && item.productCodes.includes(code)) {
				// 检查箱码是否已被扫描
				if (scannedCodes.value.has(item.code)) {
					lastScanResult.value = {
						type: 'error',
						message: `产品码 ${code} 所在箱码已核验，无需重复扫描`
					};
					playErrorSound();
					return;
				}
				found = true;
				scanMessage = `产品码 ${code} 核验成功`;
				break;
			}
		}
	}

	if (found) {
		scannedCodes.value.add(code);
		lastScanResult.value = {
			type: 'success',
			message: scanMessage
		};
		playSuccessSound();

		// 自动清除结果提示
		setTimeout(() => {
			lastScanResult.value = null;
		}, 3000);
	} else {
		lastScanResult.value = {
			type: 'error',
			message: `条码 ${code} 不在当前转运单中`
		};
		playErrorSound();
	}
}

function isCodeScanned(code: string): boolean {
	// 只检查直接扫描，不检查箱码间接扫描
	return scannedCodes.value.has(code);
}

// 异常上报
async function reportException() {
	try {
		const { value: description } = await ElMessageBox.prompt('请描述遇到的异常情况', '异常上报', {
			confirmButtonText: '提交',
			cancelButtonText: '取消',
			inputPlaceholder: '请详细描述异常情况...',
			inputType: 'textarea',
			inputValidator: (value: string) => {
				if (!value || value.trim().length === 0) {
					return '异常描述不能为空';
				}
				if (value.trim().length < 5) {
					return '异常描述至少需要5个字符';
				}
				return true;
			}
		});

		if (description) {
			ElMessage.info('正在提交异常上报...');

			await service.inventory.transfer.reportException({
				transferId: currentTransfer.value?.id,
				description: description.trim()
			});

			ElMessage.success('异常上报提交成功，我们会尽快处理');
		}
	} catch (error: any) {
		if (error !== 'cancel') {
			console.error('异常上报失败:', error);
			ElMessage.error(`异常上报失败: ${error.message || '请稍后重试'}`);
		}
	}
}

// 确认收货
async function confirmReceipt() {
	try {
		// 根据当前模式显示不同的确认信息
		const confirmMessage = isCheckMode.value
			? '所有条码已核验完成，是否确认收货？'
			: '是否确认收货？（未进行核验）';

		const result = await ElMessageBox.confirm(confirmMessage, '确认收货', {
			confirmButtonText: '确认收货',
			cancelButtonText: '取消',
			type: 'success'
		});

		if (result) {
			ElMessage.info('正在确认收货...');
			// 调用确认收货的API
			await service.inventory.transfer.confirmTransfer({
				id: currentTransfer.value?.id,
				scannedCodes: Array.from(scannedCodes.value),
				confirmerId: user.info?.id,
				confirmerName: user.info?.name,
				isVerified: isCheckMode.value && isCheckComplete.value
			});

			ElMessage.success('收货确认成功');

			// 关闭面板并刷新列表
			detailDrawerVisible.value = false;
			if (isCheckMode.value) {
				exitCheckMode();
			}
			Crud.value?.refresh();
		}
	} catch (error: any) {
		if (error !== 'cancel') {
			console.error('确认收货失败:', error);
			ElMessage.error(`确认收货失败: ${error.message || '请稍后重试'}`);
		}
	}
}

function exportTransferDetailExcel() {
	// 整理导出数据
	const rows: any[] = [];
	// 获取流转单基本信息
	const transferInfo = {
		流转单号: currentTransfer.value?.transferOrderNumber || '',
		原经销商: currentTransfer.value?.fromDealerName || '',
		目标经销商: currentTransfer.value?.toDealerName || ''
	};
	// 导出箱码和单独的产品码
	filteredCodes.value.forEach(item => {
		if (item.type === 'box') {
			// 箱码
			let productCount = 0;
			if (item.status === 1) {
				// 整包
				productCount = item.productCodes?.length || 0;
			} else {
				productCount = item.productCodes?.length || 0;
			}
			rows.push({
				...transferInfo,
				类型: '箱码',
				码值: item.code,
				产品名称: item.productName || '未知产品',
				来源: item.source === 'miduo' ? '米多' : '系统',
				箱状态: item.status === 1 ? '整包' : '拆包',
				产品数量: productCount
			});
		} else {
			// 单独的产品码
			rows.push({
				...transferInfo,
				类型: '产品码',
				码值: item.code,
				产品名称: item.productName || '未知产品',
				来源: item.source === 'miduo' ? '米多' : '系统',
				箱状态: '',
				产品数量: 1
			});
		}
	});
	if (rows.length === 0) {
		ElMessage.warning('没有可导出的扫码明细');
		return;
	}
	// 生成 worksheet
	const ws = XLSX.utils.json_to_sheet(rows);
	// 生成 workbook
	const wb = XLSX.utils.book_new();
	XLSX.utils.book_append_sheet(wb, ws, '扫码明细');
	// 文件名
	const fileName = `流转单扫码明细_${currentTransfer.value?.transferOrderNumber || ''}_${new Date().toLocaleDateString()}.xlsx`;
	XLSX.writeFile(wb, fileName);
	ElMessage.success('扫码明细已导出');
}

// 筛选未处理的异常
function filterUnhandledExceptions() {
	if (isExceptionFilterActive.value) {
		// 如果已经激活，则取消筛选，恢复到默认的流转中状态
		exceptionStatusFilter.value = null;
		isExceptionFilterActive.value = false;
		selectedStatus.value = 0; // 恢复到流转中
	} else {
		// 激活筛选，切换到已完成状态
		exceptionStatusFilter.value = 1;
		isExceptionFilterActive.value = true;
		selectedStatus.value = 1; // 切换到已完成
	}

	// 使用 nextTick 确保 UI 更新后再刷新列表
	nextTick(async () => {
		// 先重置搜索表单，确保下拉框显示正确
		await Search.value?.reset();

		// 再刷新列表
		if (isExceptionFilterActive.value) {
			Crud.value?.refresh({
				toDealerId: user.info?.dealerId,
				status: 1,
				hasException: 1,
				exceptionStatus: 1
			});
		} else {
			Crud.value?.refresh({
				toDealerId: user.info?.dealerId,
				status: 0,
				hasException: undefined,
				exceptionStatus: undefined
			});
		}
	});
}

// 筛选异常（保留用于其他可能的筛选需求）
function filterByExceptionStatus(status: number | null) {
	exceptionStatusFilter.value = status;
	isExceptionFilterActive.value = status === 1;
	// 如果筛选异常，自动切换到已完成状态
	if (status === 1) {
		selectedStatus.value = 1;
	}
	Crud.value?.refresh({
		toDealerId: user.info?.dealerId,
		hasException: status === null ? undefined : 1,
		exceptionStatus: status === null ? undefined : status,
		status: status === 1 ? 1 : selectedStatus.value
	});
}

// 更新未处理异常数量
async function updateExceptionCount() {
	try {
		console.log('[入库页面] 开始统计异常数量, dealerId:', user.info?.dealerId);
		// 只统计已完成的流转单中的异常，因为异常只有在收货确认后才会产生
		const result = await service.inventory.transfer.page({
			toDealerId: user.info?.dealerId,
			status: 1, // 只统计已完成的流转单
			hasException: 1,
			exceptionStatus: 1, // 未处理的异常
			size: 1, // 只需要获取总数
			page: 1
		});
		console.log('[入库页面] 异常统计结果:', result);
		// 修正：从 pagination 中读取 total
		unhandledExceptionCount.value = result.pagination?.total || 0;
		console.log('[入库页面] 更新异常数量为:', unhandledExceptionCount.value);
	} catch (error) {
		console.error('[入库页面] 获取异常数量失败:', error);
	}
}

// 打开异常详情弹窗
function openExceptionDetailDialog(row: any) {
	currentException.value = row.exceptionMeta;
	exceptionDetailVisible.value = true;
}

// 撤销快捷退货转运单
function handleRevoke(row: any) {
	ElMessageBox.confirm(
		`确定要撤销转运单 ${row.transferOrderNumber} 吗？\n\n撤销后：\n• 所有码将返回原经销商\n• 库存状态将回滚\n• 此操作不可逆转`,
		'撤销确认',
		{
			confirmButtonText: '确定撤销',
			cancelButtonText: '取消',
			type: 'warning',
			dangerouslyUseHTMLString: true
		}
	)
		.then(async () => {
			try {
				// 调用撤销接口
				await service.inventory.transfer.revokeQuickReturn({
					transferId: row.id
				});

				ElMessage.success('撤销成功');
				// 刷新列表
				refresh();
			} catch (error: any) {
				ElMessage.error(error.message || '撤销失败');
			}
		})
		.catch(() => {
			// 用户取消操作
		});
}

// 恢复草稿事件监听与初始化（参考 transferOut.vue）
onMounted(() => {
	// 注册自定义事件监听，用于接收从 MinimizedDraftBar 发来的恢复草稿事件
	window.addEventListener('restore-minimized-draft', handleRestoreDraftEvent);

	// 检测 localStorage 标记：从缩小恢复条跳转回来，自动恢复草稿
	const restoreDraftId = localStorage.getItem('__restore_draft__');
	if (restoreDraftId) {
		localStorage.removeItem('__restore_draft__');
		const draftId = Number(restoreDraftId);
		if (!isNaN(draftId) && draftId > 0) {
			console.log('[入库页面] 检测到恢复草稿请求, draftId:', draftId);
			restoreMinimizedDraft(draftId);
		}
	}
});

// keep-alive 重新激活时检查 localStorage 恢复标记
onActivated(() => {
	// 每次激活时重新注册事件监听（keep-alive 重新激活时 listener 可能丢失）
	window.addEventListener('restore-minimized-draft', handleRestoreDraftEvent);
	const restoreDraftId = localStorage.getItem('__restore_draft__');
	if (restoreDraftId) {
		localStorage.removeItem('__restore_draft__');
		const draftId = Number(restoreDraftId);
		if (!isNaN(draftId) && draftId > 0) {
			console.log('[入库页面] 检测到恢复草稿请求, draftId:', draftId);
			restoreMinimizedDraft(draftId);
		}
	}
});

onUnmounted(() => {
	window.removeEventListener('restore-minimized-draft', handleRestoreDraftEvent);
});
</script>

<style scoped>
/* ===== 异常转运徽章样式 ===== */
.exception-badge-wrapper {
	cursor: pointer;
	transition: all 0.3s ease;
	display: inline-block;
}

.exception-badge-wrapper:hover {
	transform: translateY(-2px);
}

.exception-badge-wrapper.active .el-button {
	animation: pulse 2s ease-in-out infinite;
}

@keyframes pulse {

	0%,
	100% {
		box-shadow: 0 0 0 0 rgba(245, 108, 108, 0.4);
	}

	50% {
		box-shadow: 0 0 0 8px rgba(245, 108, 108, 0);
	}
}

/* ===== 核验模式样式 ===== */
.mode-switch-container {
	background: #ffffff;
	border: 1px solid #e5e7eb;
	border-radius: 12px;
	margin-bottom: 20px;
	overflow: hidden;
	box-shadow: 0 2px 8px rgba(0, 0, 0, 0.06);
}

.mode-switch-header {
	background: linear-gradient(135deg, #6366f1 0%, #8b5cf6 100%);
	color: white;
	padding: 16px 20px;
	display: flex;
	align-items: center;
	justify-content: space-between;
}

.mode-info {
	display: flex;
	align-items: center;
	gap: 12px;
}

.mode-icon {
	font-size: 18px;
	opacity: 0.9;
}

.mode-title {
	font-size: 16px;
	font-weight: 600;
}

.mode-tag {
	background: rgba(255, 255, 255, 0.2);
	border: 1px solid rgba(255, 255, 255, 0.3);
	color: white;
	font-weight: 500;
}

.mode-actions .el-button {
	border-color: rgba(255, 255, 255, 0.3);
	background: rgba(255, 255, 255, 0.1);
	color: white;
}

.mode-actions .el-button:hover {
	background: rgba(255, 255, 255, 0.2);
	border-color: rgba(255, 255, 255, 0.5);
}

/* 核验扫码区域 */
.check-scan-container {
	background: #f8fafc;
	border: 1px solid #e5e7eb;
	border-radius: 12px;
	padding: 20px;
	margin-bottom: 20px;
	box-shadow: 0 2px 8px rgba(0, 0, 0, 0.06);
}

.scan-input-section {
	margin-bottom: 20px;
}

.scan-input-wrapper {
	margin-bottom: 12px;
}

.scan-input {
	box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1);
}

.scan-input :deep(.el-input__wrapper) {
	border: 2px solid #e5e7eb;
	border-radius: 8px;
	transition: all 0.3s ease;
}

.scan-input :deep(.el-input__wrapper:hover) {
	border-color: #3b82f6;
}

.scan-input :deep(.el-input__wrapper.is-focus) {
	border-color: #3b82f6;
	box-shadow: 0 0 0 3px rgba(59, 130, 246, 0.1);
}

.scan-result {
	display: flex;
	align-items: center;
	gap: 8px;
	padding: 12px 16px;
	border-radius: 8px;
	font-size: 14px;
	font-weight: 500;
	transition: all 0.3s ease;
}

.scan-result.success {
	background: #f0f9ff;
	border: 1px solid #0ea5e9;
	color: #0c4a6e;
}

.scan-result.error {
	background: #fef2f2;
	border: 1px solid #f87171;
	color: #991b1b;
}

.result-text {
	flex: 1;
}

/* 核验进度区域 */
.check-progress-section {
	background: white;
	border: 1px solid #e5e7eb;
	border-radius: 8px;
	padding: 16px;
}

.progress-header {
	display: flex;
	align-items: center;
	justify-content: space-between;
	margin-bottom: 12px;
}

.progress-title {
	display: flex;
	align-items: center;
	gap: 8px;
	font-weight: 600;
	color: #374151;
}

.progress-summary {
	font-size: 14px;
	color: #6b7280;
	font-weight: 500;
}

.progress-bar-container {
	margin-bottom: 16px;
}

.stats-grid {
	display: grid;
	grid-template-columns: repeat(3, 1fr);
	gap: 16px;
}

.stat-item {
	text-align: center;
	padding: 12px;
	background: #f8fafc;
	border-radius: 8px;
	border: 1px solid #e5e7eb;
}

.stat-label {
	display: block;
	font-size: 12px;
	color: #6b7280;
	margin-bottom: 4px;
	font-weight: 500;
}

.stat-value {
	display: block;
	font-size: 16px;
	font-weight: 600;
}

.stat-value.single-count {
	color: #3b82f6;
}

.stat-value.box-count {
	color: #059669;
}

.stat-value.total-count {
	color: #dc2626;
}

/* 操作按钮区域 */
.progress-actions {
	margin-top: 16px;
	padding-top: 16px;
	border-top: 1px solid #e5e7eb;
	display: flex;
	gap: 12px;
	justify-content: center;
}

.progress-actions .el-button {
	flex: 1;
	font-weight: 600;
	border-radius: 8px;
	box-shadow: 0 2px 4px rgba(0, 0, 0, 0.1);
	transition: all 0.3s ease;
}

.progress-actions .el-button:hover {
	transform: translateY(-1px);
	box-shadow: 0 4px 8px rgba(0, 0, 0, 0.15);
}

/* 已核验状态样式 */
.verified-item {
	background: #f0fdf4 !important;
	border-color: #22c55e !important;
}

.verified-item :deep(.el-collapse-item__header) {
	background: #f0fdf4 !important;
	border-color: #22c55e !important;
}

.verified-code {
	color: #059669 !important;
	font-weight: 600 !important;
}

.verified-icon {
	color: #22c55e;
	font-size: 16px;
	margin-left: 8px;
}

.verified-code-item {
	background: #f0fdf4 !important;
	border-color: #22c55e !important;
}

.code-verified-icon {
	color: #22c55e;
	font-size: 12px;
	margin-left: 4px;
}

/* 底部操作按钮区域 */
.bottom-actions {
	position: sticky;
	bottom: 0;
	background: linear-gradient(135deg, #f8fafc 0%, #ffffff 100%);
	border: 1px solid #e5e7eb;
	border-radius: 12px;
	padding: 16px 20px;
	margin-top: 20px;
	display: flex;
	align-items: center;
	justify-content: space-between;
	box-shadow: 0 -2px 8px rgba(0, 0, 0, 0.1);
	backdrop-filter: blur(10px);
}

.action-info {
	flex: 1;
}

.progress-info {
	display: flex;
	align-items: center;
	gap: 12px;
}

.progress-text {
	font-size: 14px;
	color: #374151;
	font-weight: 500;
	white-space: nowrap;
}

.mini-progress {
	flex: 1;
	max-width: 200px;
}

.action-buttons {
	display: flex;
	gap: 12px;
}

.action-buttons .el-button {
	font-size: 16px;
	padding: 12px 24px;
	border-radius: 8px;
	font-weight: 600;
	box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1);
	transition: all 0.3s ease;
}

.action-buttons .el-button:hover {
	transform: translateY(-1px);
	box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
}

/* 详情面板样式 - 参考transferOut.vue */
.detail-drawer-content {
	padding: 20px;
	background: #f8fafc;
	min-height: 100%;
}

/* 信息卡片通用样式 */
.detail-drawer-content .info-card {
	background: #ffffff;
	border: 1px solid #e5e7eb;
	border-radius: 12px;
	overflow: hidden;
	box-shadow: 0 2px 8px rgba(0, 0, 0, 0.06);
	margin-bottom: 20px;
	transition: all 0.3s ease;
}

.detail-drawer-content .info-card:hover {
	box-shadow: 0 4px 16px rgba(0, 0, 0, 0.1);
	transform: translateY(-1px);
}

/* 卡片头部样式 */
.detail-drawer-content .card-header {
	background: linear-gradient(135deg, #4f46e5 0%, #7c3aed 100%);
	color: white;
	padding: 16px 20px;
	display: flex;
	align-items: center;
	justify-content: space-between;
	font-weight: 600;
	border-bottom: none;
}

.detail-drawer-content .header-icon {
	margin-right: 10px;
	font-size: 18px;
	opacity: 0.9;
}

.detail-drawer-content .header-title {
	font-size: 16px;
	font-weight: 600;
	flex: 1;
}

.detail-drawer-content .count-tag {
	margin-left: 12px;
	background: rgba(255, 255, 255, 0.2);
	border: 1px solid rgba(255, 255, 255, 0.3);
	color: white;
	font-weight: 500;
}

/* 卡片内容样式 */
.detail-drawer-content .card-content {
	padding: 20px;
}

/* 描述列表样式 */
.detail-drawer-content :deep(.el-descriptions__label) {
	font-weight: 600;
	color: #374151;
	font-size: 14px;
}

.detail-drawer-content .desc-value {
	color: #1f2937;
	font-size: 14px;
	font-weight: 500;
}

/* 表格容器样式 */
.table-container {
	border-radius: 8px;
	overflow: hidden;
	border: 1px solid #e5e7eb;
}

/* 表格内容样式 */
.detail-drawer-content .product-id {
	font-family: 'Monaco', 'Menlo', 'Ubuntu Mono', monospace;
	font-size: 13px;
	color: #6366f1;
	font-weight: 600;
	background: #f0f9ff;
	padding: 2px 6px;
	border-radius: 4px;
}

.detail-drawer-content .product-name {
	color: #374151;
	font-size: 14px;
	font-weight: 500;
}

/* 搜索容器样式 */
.search-container {
	margin-bottom: 16px;
}

.search-container :deep(.el-input) {
	border-radius: 8px;
}

.search-container :deep(.el-input__wrapper) {
	box-shadow: 0 1px 3px rgba(0, 0, 0, 0.1);
	border: 1px solid #e5e7eb;
	transition: all 0.2s ease;
}

.search-container :deep(.el-input__wrapper:hover) {
	border-color: #d1d5db;
	box-shadow: 0 2px 6px rgba(0, 0, 0, 0.1);
}

/* 码值列表容器样式 */
.code-list-container {
	overflow-y: auto;
	border-radius: 8px;
	border: 1px solid #e5e7eb;
	background: #fafbfc;
}

/* 折叠面板样式 */
.code-collapse {
	border: none;
	background: transparent;
}

.code-collapse :deep(.el-collapse-item) {
	margin: 8px;
	border-radius: 8px;
	overflow: hidden;
	background: white;
	border: 1px solid #e5e7eb;
}

.code-collapse :deep(.el-collapse-item__header) {
	background: #f8fafc;
	border: none;
	padding: 12px 16px;
	font-size: 14px;
	font-weight: 500;
	transition: all 0.2s ease;
}

.code-collapse :deep(.el-collapse-item__header:hover) {
	background: #f1f5f9;
}

.code-collapse :deep(.el-collapse-item__content) {
	padding: 16px;
	border: none;
	background: white;
}

/* 折叠标题样式 */
.collapse-title {
	display: flex;
	align-items: center;
	gap: 8px;
	width: 100%;
}

.status-tag {
	flex-shrink: 0;
	font-weight: 600;
}

.code-text {
	font-family: 'Monaco', 'Menlo', 'Ubuntu Mono', monospace;
	font-size: 13px;
	color: #1f2937;
	font-weight: 600;
	background: #f0f9ff;
	padding: 2px 6px;
	border-radius: 4px;
	flex-shrink: 0;
}

.product-name-text {
	color: #6b7280;
	font-size: 13px;
	flex: 1;
	margin-left: 8px;
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
	text-align: left;
}

.count-text {
	color: #059669;
	font-size: 12px;
	font-weight: 600;
	background: #d1fae5;
	padding: 2px 6px;
	border-radius: 4px;
	flex-shrink: 0;
	margin-left: 8px;
}

/* 折叠内容样式 */
.collapse-content {
	padding: 0;
}

.product-info {
	margin-bottom: 16px;
}

.product-codes {
	background: #f8fafc;
	padding: 12px;
	border-radius: 6px;
	border: 1px solid #e5e7eb;
}

.codes-title {
	margin: 0 0 12px 0;
	font-size: 14px;
	font-weight: 600;
	color: #374151;
}

.codes-grid {
	display: grid;
	grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
	gap: 8px;
}

.code-item {
	background: white;
	padding: 8px 12px;
	border-radius: 6px;
	border: 1px solid #e5e7eb;
	transition: all 0.2s ease;
	display: flex;
	align-items: center;
	justify-content: space-between;
}

.code-item:hover {
	border-color: #d1d5db;
	box-shadow: 0 1px 3px rgba(0, 0, 0, 0.1);
}

.normal-code {
	font-family: 'Monaco', 'Menlo', 'Ubuntu Mono', monospace;
	font-size: 12px;
	color: #374151;
	font-weight: 500;
}

.highlighted-code {
	font-family: 'Monaco', 'Menlo', 'Ubuntu Mono', monospace;
	font-size: 12px;
	color: #dc2626;
	font-weight: 600;
	background: #fef3c7;
	padding: 2px 4px;
	border-radius: 3px;
}

/* 单独产品码样式 */
.single-codes {
	margin-top: 12px;
}

.single-code-item {
	background: white;
	margin: 8px;
	border-radius: 8px;
	border: 1px solid #e5e7eb;
	transition: all 0.2s ease;
	overflow: hidden;
}

.single-code-item:hover {
	border-color: #d1d5db;
	box-shadow: 0 2px 6px rgba(0, 0, 0, 0.1);
}

.single-code-header {
	background: #f8fafc;
	padding: 12px 16px;
	border: none;
	font-size: 14px;
	font-weight: 500;
	transition: all 0.2s ease;
}

.single-code-header:hover {
	background: #f1f5f9;
}

/* 自定义滚动条 */
.code-list-container::-webkit-scrollbar {
	width: 6px;
}

.code-list-container::-webkit-scrollbar-track {
	background: #f1f5f9;
	border-radius: 3px;
}

.code-list-container::-webkit-scrollbar-thumb {
	background: #cbd5e1;
	border-radius: 3px;
	transition: background 0.2s ease;
}

.code-list-container::-webkit-scrollbar-thumb:hover {
	background: #94a3b8;
}

/* 物流信息弹窗样式 */
.logistics-dialog-container {
	display: flex;
	flex-direction: column;
	gap: 20px;
	max-height: 70vh;
}

.logistics-form-section {
	flex-shrink: 0;
}

.logistics-tracking-section {
	flex: 1;
	min-height: 0;
}

.form-card,
.tracking-card {
	border: 1px solid #e4e7ed;
	border-radius: 8px;
}

.card-header {
	display: flex;
	justify-content: space-between;
	align-items: center;
	font-weight: 600;
	color: #303133;
}

.form-actions {
	display: flex;
	gap: 12px;
	justify-content: flex-end;
	margin-top: 16px;
}

.tracking-content {
	max-height: 400px;
	overflow-y: auto;
}

.loading-state {
	display: flex;
	align-items: center;
	justify-content: center;
	gap: 8px;
	padding: 40px 20px;
	color: #909399;
}

.loading-icon {
	width: 16px;
	height: 16px;
	animation: rotate 2s linear infinite;
}

@keyframes rotate {
	from {
		transform: rotate(0deg);
	}

	to {
		transform: rotate(360deg);
	}
}

.empty-state {
	padding: 20px;
}

.tracking-timeline {
	padding: 16px 0;
}

.timeline-icon {
	width: 14px;
	height: 14px;
	color: #409eff;
}

.timeline-content {
	padding-left: 8px;
}

.timeline-desc {
	font-size: 14px;
	color: #303133;
	line-height: 1.5;
	margin-bottom: 4px;
}

.timeline-location {
	font-size: 12px;
	color: #909399;
}

/* Element Plus 时间线样式覆盖 */
.el-timeline-item__timestamp {
	font-size: 12px !important;
	color: #909399 !important;
}

.el-timeline-item__wrapper {
	padding-left: 28px !important;
}

.el-timeline-item__tail {
	left: 6px !important;
}

.el-timeline-item__node {
	left: 2px !important;
}

/* 响应式设计 */
@media (max-width: 1400px) {
	.detail-drawer-content {
		padding: 16px;
	}

	.detail-drawer-content .card-content {
		padding: 16px;
	}

	.codes-grid {
		grid-template-columns: repeat(auto-fill, minmax(180px, 1fr));
	}

	.stats-grid {
		grid-template-columns: repeat(3, 1fr);
		gap: 12px;
	}

	.check-scan-container {
		padding: 16px;
	}

	.bottom-actions {
		flex-direction: column;
		gap: 12px;
		text-align: center;
	}

	.action-info {
		width: 100%;
	}

	.progress-info {
		justify-content: center;
	}

	.logistics-dialog-container {
		max-height: 60vh;
	}

	.tracking-content {
		max-height: 300px;
	}
}
</style>
