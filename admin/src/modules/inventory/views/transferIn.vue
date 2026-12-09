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
			<el-button type="danger" @click="openReturnInboundPanel" v-permission="service.inventory.transfer.permission.quickReturnInbound">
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
			<cl-table ref="Table">
				<!-- 更多操作(撤销入库) -->
				<template #slot-more="{ scope }">
					<op-more :scope="scope" :items="transferInMoreItems(scope.row)" />
				</template>
			</cl-table>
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
		@confirmed="handleConfirmed" @logistics-updated="refresh" />

	<!-- 快捷退货入库面板组件 -->
	<return-inbound-panel
v-model="returnInboundPanelVisible" @success="handleReturnInboundSuccess"
		@minimize="handleMinimizeEvent" ref="ReturnInboundPanelRef" />

	<!-- 异常详情/解决二合一弹窗（待处理时内嵌逐码解决） -->
	<exception-detail-dialog v-model:visible="exceptionDetailVisible" :transfer-data="currentTransfer" @success="handleResolveExceptionSuccess" />
</template>

<script lang="ts" setup>
defineOptions({
	// 与菜单路由 /inventory/transferIn 的 keep-alive 匹配串一致（views.vue 按此缓存组件）
	name: 'inventory-transferIn'
});

import { useCrud, useTable, useUpsert, useSearch } from '@cool-vue/crud';
import { useCool } from '/@/cool';
import { useI18n } from 'vue-i18n';
import { ref, nextTick, onMounted, onActivated, onUnmounted } from 'vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import {
	Document,
	Download,
	RefreshLeft,
	Warning
} from '@element-plus/icons-vue';
import { useUserStore } from '../../base/store/user';
import { getMinimizedDraftKey, getRestoreDraftKey } from '../composables/useMinimizedDraft';
import * as XLSX from 'xlsx';
import TransferDetailPanel from '../components/TransferDetailPanel.vue';
import ReturnInboundPanel from '../components/ReturnInboundPanel.vue';
import ExceptionDetailDialog from '../components/exception-detail-dialog.vue';

const { service } = useCool();
const { t } = useI18n();
const user = useUserStore();

const selectedStatus = ref<number | undefined>(0);

// 异常筛选状态
const exceptionStatusFilter = ref<number | null>(null);
const unhandledExceptionCount = ref(0);
const isExceptionFilterActive = ref(false);

// 异常详情弹窗
const exceptionDetailVisible = ref(false);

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

// 缩小暂存相关（参考 transferOut.vue，key 按当前管理员隔离）
let lastMinimizedDraftId: number | null = null;
const ReturnInboundPanelRef = ref();

// 处理从 ReturnInboundPanel 发来的缩小事件
function handleMinimizeEvent(info: { draftId: number; transferOrderNumber: string; fromDealerName: string; itemCount: number }) {
	// 读取已有草稿列表，追加新记录
	let drafts: any[] = [];
	try {
		const raw = localStorage.getItem(getMinimizedDraftKey());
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
	localStorage.setItem(getMinimizedDraftKey(), JSON.stringify(drafts));
	ElMessage.success('退货数据已暂存，页面底部可恢复');
	// 通知全局恢复条刷新
	const event = new CustomEvent('minimized-draft:changed', { detail: drafts });
	window.dispatchEvent(event);
}

// 移除指定草稿（退货成功后 / 恢复后调用）
function removeMinimizedDraft(draftId: number) {
	try {
		const raw = localStorage.getItem(getMinimizedDraftKey());
		if (!raw) return;
		let drafts = JSON.parse(raw);
		if (!Array.isArray(drafts)) { localStorage.removeItem(getMinimizedDraftKey()); return; }
		drafts = drafts.filter((d: any) => d.draftId !== draftId);
		if (drafts.length > 0) {
			localStorage.setItem(getMinimizedDraftKey(), JSON.stringify(drafts));
		} else {
			localStorage.removeItem(getMinimizedDraftKey());
		}
		// 通知全局恢复条刷新
		const event = new CustomEvent('minimized-draft:changed', { detail: drafts });
		window.dispatchEvent(event);
	} catch (error) {
		console.error('移除暂存状态失败:', error);
	}
}

// 读取并解析「恢复草稿」标记：返回 { draftId, flow }；标记缺失或无效时返回 null
function readRestoreDraftMarker(): { draftId: number; flow: string } | null {
	const raw = localStorage.getItem(getRestoreDraftKey());
	if (!raw) return null;
	let draftId = 0;
	let flow = 'outbound';
	try {
		const parsed = JSON.parse(raw);
		if (parsed && parsed.draftId) {
			draftId = Number(parsed.draftId);
			flow = parsed.flow || 'outbound';
		} else {
			draftId = Number(raw);
		}
	} catch {
		draftId = Number(raw);
	}
	if (!draftId || isNaN(draftId) || draftId <= 0) {
		localStorage.removeItem(getRestoreDraftKey());
		return null;
	}
	return { draftId, flow };
}

// 入库页面消费恢复标记（仅处理快捷退货草稿，出库草稿交由出库页面处理）
function consumeRestoreDraftMarker() {
	const marker = readRestoreDraftMarker();
	if (marker && marker.flow === 'quick-return') {
		localStorage.removeItem(getRestoreDraftKey());
		console.log('[入库页面] 检测到恢复草稿请求, draftId:', marker.draftId);
		restoreMinimizedDraft(marker.draftId);
	}
}

// 恢复缩小暂存的草稿
async function restoreMinimizedDraft(draftId: number) {
	// 恢复成功后主动清除标记，避免残留导致重复/跨页误恢复
	localStorage.removeItem(getRestoreDraftKey());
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
			label: t('发货方'),
			prop: 'fromDealerName',
			component: { name: 'el-input', props: { clearable: true } },
			span: 12,
			required: true
		},
		{
			label: t('收货方'),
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
		{ label: t('发货方'), prop: 'fromDealerName', minWidth: 120 },
		{ label: t('品牌'), prop: 'brandName', minWidth: 100, formatter: (row: any) => row.brandName || '-' },
		{ label: t('收货方'), prop: 'toDealerName', minWidth: 120 },
		{ label: t('发货人'), prop: 'senderName', minWidth: 120 },
		{
			label: t('出库时间'),
			prop: 'transferStartTime',
			minWidth: 170,
			sortable: 'custom',
			component: { name: 'cl-date-text' }
		},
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
		{ label: t('收货人'), prop: 'receiverName', minWidth: 120 },
		{
			label: t('入库时间'),
			prop: 'transferConfirmTime',
			minWidth: 170,
			sortable: 'custom',
			component: { name: 'cl-date-text' }
		},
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
			align: 'left',
			headerAlign: 'left',
			buttons({ scope }) {
				// 常用度排序：查看详情 > 异常详情 > 撤销（撤销进「更多」）
				const buttons: any[] = [
					{
						label: '查看详情',
						type: 'primary',
						onClick({ scope }) {
							showDetail(scope.row);
						}
					}
				];

				// 有异常的流转单显示异常详情按钮（弹窗内嵌"待处理清单"解决，见组件内）
				if (scope.row.exceptionStatus !== 0) {
					buttons.push({
						label: '异常详情',
						type: 'warning',
						onClick({ scope }) {
							openExceptionDetailDialog(scope.row);
						}
					});
				}

				// 快捷退货入库是自动确认的单（无「流转中」阶段），撤销即冲正本次入库；
				// 仅已完成快捷退货单显示，文案用「撤销入库」与出库页撤销流转单区分；
				// 受 revokeQuickReturn 权限控制（op 按钮支持 hidden，隐藏后不渲染），已满两个可见时收起进更多
				if (scope.row.status === 1 && scope.row.isQuickReturn === 1) {
					if (buttons.length >= 2) {
						buttons.push('slot-more');
					} else {
						buttons.push({
							label: '撤销入库',
							type: 'danger',
							hidden: !service.inventory.transfer._permission.revokeQuickReturn,
							onClick({ scope }) {
								handleRevoke(scope.row);
							}
						});
					}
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
					placeholder: '经销商名称/流转单号/产品码/箱码/产品名称',
					onChange(val: string) {
						handleKeyWordChange(val);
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

// 码格式判断（与后端 buildKeyWordCondition/getTraceInfo 一致）：产品码/米多码/箱码
const TRACE_CODE_PATTERN = /^(?:[A-Z][0-9A-Z]{7}|[0-9]{8}|X\d{6}[A-Z]{2}\d{4})$/;

// 关键字/按码追踪合一输入：码格式 → 后端路由为按码追踪并放宽状态展示全链路；
// 普通关键字 → 经销商名称/流转单号/产品名称模糊查询；清空 → 恢复默认状态
function handleKeyWordChange(val: string) {
	const kw = (val || '').trim();
	keyword.value = kw;
	if (kw && TRACE_CODE_PATTERN.test(kw)) {
		selectedStatus.value = undefined;
		Search.value?.setForm('status', undefined);
		// status 传 null 显式覆盖 crud.params 中的旧筛选（crud.refresh 用 lodash assign 合并参数，
		// undefined 同样会覆盖，但 axios 序列化会丢弃 undefined 字段；后端 fieldEq 对 null/缺失都不加条件，
		// 两者等效，null 语义更明确）
		Crud.value?.refresh({ keyWord: kw, status: null });
	} else if (!kw) {
		selectedStatus.value = 0;
		Search.value?.setForm('status', 0);
		Crud.value?.refresh({ keyWord: null, status: 0 });
	} else {
		// 普通关键字：保持当前状态筛选不变
		Crud.value?.refresh({ keyWord: kw });
	}
}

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

// 显示明细的方法
async function showDetail(row: any) {
	currentTransfer.value = row;
	detailDrawerVisible.value = true;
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
				exceptionStatus: 1
			});
		} else {
			Crud.value?.refresh({
				toDealerId: user.info?.dealerId,
				status: 0,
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

// 打开异常详情弹窗（详情+待处理解决二合一，传整行：方案A清单在 receiptMeta、报告/解决记录在 exceptionMeta）
function openExceptionDetailDialog(row: any) {
	currentTransfer.value = row;
	exceptionDetailVisible.value = true;
}

// 处理异常解决成功（合并弹窗 emit success）
function handleResolveExceptionSuccess() {
	ElMessage.success('异常已解决');
	Crud.value?.refresh();
	setTimeout(() => {
		updateExceptionCount();
	}, 500);
}

// 撤销快捷退货入库（冲正）
// 更多操作：快捷退货撤销入库，受 revokeQuickReturn 权限控制
function transferInMoreItems(row: any) {
	const items: any[] = [];

	if (
		row.status === 1 &&
		row.isQuickReturn === 1 &&
		service.inventory.transfer._permission.revokeQuickReturn
	) {
		items.push({
			label: '撤销入库',
			type: 'danger',
			onClick: () => handleRevoke(row)
		});
	}

	return items;
}

function handleRevoke(row: any) {
	ElMessageBox.confirm(
		`确定要撤销转运单 ${row.transferOrderNumber} 的入库吗？\n\n撤销入库后：\n• 所有码将返回原经销商\n• 库存状态将回滚\n• 此操作不可逆转`,
		'撤销入库确认',
		{
			confirmButtonText: '确定撤销入库',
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

				ElMessage.success('入库已撤销');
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

	// 检测 localStorage 标记：从缩小恢复条跳转回来，自动恢复草稿（仅快捷退货草稿）
	consumeRestoreDraftMarker();
});

// keep-alive 重新激活时检查 localStorage 恢复标记
onActivated(() => {
	// 每次激活时重新注册事件监听（keep-alive 重新激活时 listener 可能丢失）
	window.addEventListener('restore-minimized-draft', handleRestoreDraftEvent);
	consumeRestoreDraftMarker();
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
}
</style>
