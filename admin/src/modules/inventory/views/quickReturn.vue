<template>
	<cl-crud ref="Crud">
		<cl-row>
			<!-- 刷新按钮 -->
			<cl-refresh-btn />
			<!-- 快捷退货入库按钮 -->
			<el-button type="danger" @click="openReturnInboundPanel" v-permission="service.inventory.transfer.permission.quickReturnInbound">
				<el-icon><refresh-left /></el-icon>
				快捷退货入库
			</el-button>
			<!-- 暂存退货徽章：只在有暂存单时显示，点击一键筛选 -->
			<div
				v-if="pendingDraftCount > 0"
				class="draft-badge-wrapper"
				:class="{ active: isDraftFilterActive }"
				@click="toggleDraftFilter"
			>
				<el-badge :value="pendingDraftCount" type="warning">
					<el-button :type="isDraftFilterActive ? 'warning' : ''">
						<el-icon><box /></el-icon>
						暂存退货
					</el-button>
				</el-badge>
			</div>
			<!-- 异常转运徽章：只在有异常时显示 -->
			<div
				v-if="unhandledExceptionCount > 0"
				class="exception-badge-wrapper"
				@click="filterUnhandledExceptions"
				:class="{ active: isExceptionFilterActive }"
			>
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
		</cl-row>

		<cl-row>
			<!-- 数据表格 -->
			<cl-table ref="Table">
				<!-- 更多操作 -->
				<template #slot-more="{ scope }">
					<op-more :scope="scope" :items="quickReturnMoreItems(scope.row)" />
				</template>
			</cl-table>
		</cl-row>

		<cl-row>
			<cl-flex1 />
			<!-- 分页控件 -->
			<cl-pagination />
		</cl-row>
	</cl-crud>

	<!-- 流转单详情面板组件 -->
	<transfer-detail-panel
		v-model:visible="detailDrawerVisible"
		:transfer-data="currentTransfer"
		:is-inbound="true"
		@logistics-updated="refresh"
	/>

	<!-- 快捷退货入库面板组件 -->
	<return-inbound-panel
		v-model="returnInboundPanelVisible"
		@success="handleReturnInboundSuccess"
		@minimize="handleMinimizeEvent"
		ref="ReturnInboundPanelRef"
	/>

	<!-- 异常详情/解决二合一弹窗（待处理时内嵌逐码解决） -->
	<exception-detail-dialog
		v-model:visible="exceptionDetailVisible"
		:transfer-data="currentTransfer"
		@success="handleResolveExceptionSuccess"
	/>
</template>

<script lang="ts" setup>
defineOptions({
	// 与菜单路由 /inventory/quickReturn 的 keep-alive 匹配串一致（views.vue 按此缓存组件）
	name: 'inventory-quickReturn'
});

import { useCrud, useTable, useSearch } from '@cool-vue/crud';
import { useCool } from '/@/cool';
import { useI18n } from 'vue-i18n';
import { ref, nextTick, onMounted, onActivated, onUnmounted } from 'vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import { Box, RefreshLeft, Warning } from '@element-plus/icons-vue';
import { useUserStore } from '../../base/store/user';
import { getMinimizedDraftKey, getRestoreDraftKey } from '../composables/useMinimizedDraft';
import TransferDetailPanel from '../components/TransferDetailPanel.vue';
import ReturnInboundPanel from '../components/ReturnInboundPanel.vue';
import ExceptionDetailDialog from '../components/exception-detail-dialog.vue';

const { service } = useCool();
const { t } = useI18n();
const user = useUserStore();

// 状态筛选：undefined = 全部（快捷退货单创建即完成，无「流转中」阶段）
const selectedStatus = ref<number | undefined>(undefined);

// 暂存退货筛选状态
const isDraftFilterActive = ref(false);
const pendingDraftCount = ref(0);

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
function handleReturnInboundSuccess() {
	ElMessage.success('退货入库成功');
	// 清除缩小状态
	if (lastMinimizedDraftId) {
		removeMinimizedDraft(lastMinimizedDraftId);
		lastMinimizedDraftId = null;
	}
	// 刷新列表与暂存/异常数量
	refresh();
}

// 缩小暂存相关（参考 transferOut.vue，key 按当前管理员隔离）
let lastMinimizedDraftId: number | null = null;
const ReturnInboundPanelRef = ref();

// 处理从 ReturnInboundPanel 发来的缩小事件
function handleMinimizeEvent(info: {
	draftId: number;
	transferOrderNumber: string;
	fromDealerName: string;
	itemCount: number;
	brandName?: string;
}) {
	// 读取已有草稿列表，追加新记录
	let drafts: any[] = [];
	try {
		const raw = localStorage.getItem(getMinimizedDraftKey());
		if (raw) {
			drafts = JSON.parse(raw);
			if (!Array.isArray(drafts)) drafts = [];
		}
	} catch {
		drafts = [];
	}

	// 去重：同一草稿不重复添加
	if (!drafts.some((d: any) => d.draftId === info.draftId)) {
		drafts.push({
			draftId: info.draftId,
			transferOrderNumber: info.transferOrderNumber,
			dealerName: info.fromDealerName,
			itemCount: info.itemCount,
			brandName: info.brandName || '',
			flow: 'quick-return', // 快捷退货草稿（与出库页面的普通/退货草稿区分）
			timestamp: Date.now()
		});
	}

	lastMinimizedDraftId = info.draftId;
	localStorage.setItem(getMinimizedDraftKey(), JSON.stringify(drafts));
	ElMessage.success('退货数据已暂存，可从右下角卡片或列表「暂存中」筛选恢复');
	// 通知全局恢复条刷新
	const event = new CustomEvent('minimized-draft:changed', { detail: drafts });
	window.dispatchEvent(event);
}

// 移除指定草稿（退货成功后 / 恢复后 / 列表删除后调用）
function removeMinimizedDraft(draftId: number) {
	try {
		const raw = localStorage.getItem(getMinimizedDraftKey());
		if (!raw) return;
		let drafts = JSON.parse(raw);
		if (!Array.isArray(drafts)) {
			localStorage.removeItem(getMinimizedDraftKey());
			return;
		}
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

// 本页面消费恢复标记（仅处理快捷退货草稿，出库草稿交由出库页面处理）
function consumeRestoreDraftMarker() {
	const marker = readRestoreDraftMarker();
	if (marker && marker.flow === 'quick-return') {
		localStorage.removeItem(getRestoreDraftKey());
		console.log('[快捷退货页面] 检测到恢复草稿请求, draftId:', marker.draftId);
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
			refresh();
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
			console.log('[快捷退货页面] 接收到恢复草稿事件, draftId:', draftId);
			restoreMinimizedDraft(draftId);
		}
	}
}

// 列表行：编辑暂存单（打开面板恢复数据，参考 transferOut.vue）
async function editDraft(row: any) {
	try {
		returnInboundPanelVisible.value = true;
		setTimeout(() => {
			ReturnInboundPanelRef.value?.editDraft(row);
		}, 100);
	} catch (error: any) {
		console.error('加载暂存数据失败:', error);
		ElMessage.error(`加载暂存数据失败: ${error.message || '请稍后重试'}`);
	}
}

// 列表行：删除暂存单
function deleteDraft(row: any) {
	ElMessageBox.confirm('确定要删除这个暂存的退货单吗？删除后无法恢复。', '确认删除', {
		confirmButtonText: '确定删除',
		cancelButtonText: '取消',
		type: 'warning'
	})
		.then(async () => {
			try {
				await service.inventory.transfer.delete({ ids: [row.id] });
				ElMessage.success('暂存退货单删除成功');
				removeMinimizedDraft(row.id);
				refresh();
			} catch (error: any) {
				console.error('删除失败:', error);
				ElMessage.error(`删除失败: ${error.message || '请稍后重试'}`);
			}
		})
		.catch(() => {
			ElMessage.info('已取消删除');
		});
}

// cl-table
const Table = useTable({
	columns: [
		{ type: 'selection' },
		{ label: t('流转单号'), prop: 'transferOrderNumber', minWidth: 120 },
		{
			label: t('异常状态'),
			prop: 'exceptionStatus',
			minWidth: 100,
			dict: [
				{ label: '正常', value: 0, type: 'success' },
				{ label: '未解决', value: 1, type: 'danger' },
				{ label: '已解决', value: 2, type: 'info' }
			]
		},
		{ label: t('来源经销商'), prop: 'fromDealerName', minWidth: 120 },
		{ label: t('品牌'), prop: 'brandName', minWidth: 100, formatter: (row: any) => row.brandName || '-' },
		{ label: t('收货方'), prop: 'toDealerName', minWidth: 120 },
		{
			label: t('状态'),
			prop: 'status',
			minWidth: 100,
			dict: [
				{ label: '暂存中', value: 2, type: 'warning' },
				{ label: '已完成', value: 1, type: 'success' },
				{ label: '已撤销', value: 3, type: 'info' }
			]
		},
		{ label: t('确认人'), prop: 'confirmerName', minWidth: 100, formatter: (row: any) => row.confirmerName || '-' },
		{
			label: t('入库时间'),
			prop: 'transferConfirmTime',
			minWidth: 170,
			sortable: 'custom',
			component: { name: 'cl-date-text' }
		},
		{ label: t('物流单号'), prop: 'logisticsNo', minWidth: 120 },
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
				const buttons: any[] = [];

				// 按状态分支（模仿出库页：暂存单「继续编辑/删除」）
				if (scope.row.status === 2) {
					// 暂存中：继续编辑、删除
					buttons.push(
						{
							label: '继续编辑',
							type: 'success',
							onClick() {
								editDraft(scope.row);
							}
						},
						{
							label: '删除',
							type: 'danger',
							onClick() {
								deleteDraft(scope.row);
							}
						}
					);
				} else {
					// 已完成/已撤销：查看详情
					buttons.push({
						label: '查看详情',
						type: 'primary',
						onClick({ scope }) {
							showDetail(scope.row);
						}
					});

					// 快捷退货入库是自动确认的单（无「流转中」阶段），撤销即冲正本次入库；
					// 仅已完成快捷退货单显示，文案用「撤销入库」与出库页撤销流转单区分；
					// 受 revokeQuickReturn 权限控制（op 按钮支持 hidden，隐藏后不渲染），
					// 常驻位超两个时收起进「更多」
					if (scope.row.status === 1 && service.inventory.transfer._permission.revokeQuickReturn) {
						if (buttons.length >= 2) {
							buttons.push('slot-more');
						} else {
							buttons.push({
								label: '撤销入库',
								type: 'danger',
								onClick({ scope }) {
									handleRevoke(scope.row);
								}
							});
						}
					}
				}

				// 有异常的单显示异常详情按钮（正常情况下快捷退货整单确认不产生异常，保险保留）
				if (scope.row.exceptionStatus !== 0) {
					if (buttons.length >= 2) {
						buttons.push('slot-more');
					} else {
						buttons.push({
							label: '异常详情',
							type: 'warning',
							onClick({ scope }) {
								openExceptionDetailDialog(scope.row);
							}
						});
					}
				}

				return buttons;
			}
		}
	]
});

// 「更多」菜单项：撤销入库（与常驻位二选一渲染，避免重复）
function quickReturnMoreItems(row: any) {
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

	if (row.exceptionStatus !== 0) {
		items.push({
			label: '异常详情',
			type: 'warning',
			onClick: () => openExceptionDetailDialog(row)
		});
	}

	return items;
}

// 筛选相关响应式变量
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
					clearable: true,
					placeholder: '全部',
					onChange(val: number | undefined) {
						selectedStatus.value = val;
						Crud.value?.refresh({ status: val });
					}
				},
				options: [
					{ label: '暂存中', value: 2 },
					{ label: '已完成', value: 1 },
					{ label: '已撤销', value: 3 }
				]
			}
		},
		{
			label: t('退货时间'),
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
		// status 传 null 显式覆盖 crud.params 中的旧筛选（crud.refresh 用 lodash assign 合并参数）
		Crud.value?.refresh({ keyWord: kw, status: null });
	} else if (!kw) {
		selectedStatus.value = undefined;
		Search.value?.setForm('status', undefined);
		Crud.value?.refresh({ keyWord: null, status: null });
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
			isQuickReturn: 1
			// status 默认不过滤：暂存中/已完成/已撤销全部展示，便于退货员直接看到暂存单
		});
		// 确保 dealerId 存在后再加载徽章数量
		if (user.info?.dealerId) {
			updateDraftCount();
			updateExceptionCount();
		}
	}
);

// 刷新（列表 + 徽章数量）
function refresh(params?: any) {
	Crud.value?.refresh(params);
	// 刷新后更新徽章数量
	setTimeout(() => {
		updateDraftCount();
		updateExceptionCount();
	}, 500);
}

// 切换暂存筛选：激活 → 只看暂存中；再点 → 恢复全部
function toggleDraftFilter() {
	isDraftFilterActive.value = !isDraftFilterActive.value;
	// 暂存筛选与异常筛选互斥
	if (isDraftFilterActive.value) {
		isExceptionFilterActive.value = false;
		exceptionStatusFilter.value = null;
	}

	nextTick(async () => {
		await Search.value?.reset();
		Search.value?.setForm('status', isDraftFilterActive.value ? 2 : undefined);
		if (isDraftFilterActive.value) {
			Crud.value?.refresh({
				toDealerId: user.info?.dealerId,
				isQuickReturn: 1,
				status: 2,
				exceptionStatus: undefined
			});
		} else {
			selectedStatus.value = undefined;
			Crud.value?.refresh({
				toDealerId: user.info?.dealerId,
				isQuickReturn: 1,
				status: null,
				exceptionStatus: undefined
			});
		}
	});
}

// 更新暂存退货数量（徽章）
async function updateDraftCount() {
	try {
		const result = await service.inventory.transfer.page({
			toDealerId: user.info?.dealerId,
			isQuickReturn: 1,
			status: 2, // 暂存中
			size: 1,
			page: 1
		});
		pendingDraftCount.value = result.pagination?.total || 0;
	} catch (error) {
		console.error('[快捷退货页面] 获取暂存数量失败:', error);
	}
}

// 筛选未处理的异常
function filterUnhandledExceptions() {
	if (isExceptionFilterActive.value) {
		// 取消筛选，恢复默认全部
		exceptionStatusFilter.value = null;
		isExceptionFilterActive.value = false;
		selectedStatus.value = undefined;
	} else {
		// 激活筛选：已完成 + 未处理异常（与暂存筛选互斥）
		exceptionStatusFilter.value = 1;
		isExceptionFilterActive.value = true;
		isDraftFilterActive.value = false;
		selectedStatus.value = 1;
	}

	nextTick(async () => {
		await Search.value?.reset();

		if (isExceptionFilterActive.value) {
			Crud.value?.refresh({
				toDealerId: user.info?.dealerId,
				isQuickReturn: 1,
				status: 1,
				exceptionStatus: 1
			});
		} else {
			Crud.value?.refresh({
				toDealerId: user.info?.dealerId,
				isQuickReturn: 1,
				status: null,
				exceptionStatus: undefined
			});
		}
	});
}

// 更新未处理异常数量
async function updateExceptionCount() {
	try {
		// 只统计已完成的快捷退货单中的异常（整单确认理论上不产生异常，保险保留）
		const result = await service.inventory.transfer.page({
			toDealerId: user.info?.dealerId,
			isQuickReturn: 1,
			status: 1,
			exceptionStatus: 1,
			size: 1,
			page: 1
		});
		unhandledExceptionCount.value = result.pagination?.total || 0;
	} catch (error) {
		console.error('[快捷退货页面] 获取异常数量失败:', error);
	}
}

// 打开异常详情弹窗（详情+待处理解决二合一）
function openExceptionDetailDialog(row: any) {
	currentTransfer.value = row;
	exceptionDetailVisible.value = true;
}

// 处理异常解决成功（合并弹窗 emit success）
function handleResolveExceptionSuccess() {
	ElMessage.success('异常已解决');
	refresh();
}

// 添加明细相关的响应式变量
const detailDrawerVisible = ref(false);
const currentTransfer = ref<any>(null);

// 显示明细的方法
function showDetail(row: any) {
	currentTransfer.value = row;
	detailDrawerVisible.value = true;
}

// 撤销快捷退货入库（冲正）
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
	// 重新激活时刷新徽章数量（可能在其他页面提交/删除了暂存）
	updateDraftCount();
	updateExceptionCount();
});

onUnmounted(() => {
	window.removeEventListener('restore-minimized-draft', handleRestoreDraftEvent);
});
</script>

<style scoped>
/* ===== 暂存退货徽章样式 ===== */
.draft-badge-wrapper {
	cursor: pointer;
	transition: all 0.3s ease;
	display: inline-block;
}

.draft-badge-wrapper:hover {
	transform: translateY(-2px);
}

.draft-badge-wrapper.active .el-button {
	animation: pulse 2s ease-in-out infinite;
}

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
		box-shadow: 0 0 0 0 rgba(230, 162, 60, 0.4);
	}

	50% {
		box-shadow: 0 0 0 8px rgba(230, 162, 60, 0);
	}
}
</style>
