<template>
	<cl-crud ref="Crud">
		<cl-row>
			<!-- 刷新按钮 -->
			<cl-refresh-btn />
			<!-- 出库按钮 -->
			<el-button type="success" @click="openOutboundDialog">出库</el-button>
			<!-- 异常徽章：只在有异常时显示 -->
			<div
v-if="unhandledExceptionCount > 0" class="exception-badge-wrapper" @click="filterUnhandledExceptions"
				:class="{ 'active': isExceptionFilterActive }">
				<el-badge :value="unhandledExceptionCount" type="danger">
					<el-button :type="isExceptionFilterActive ? 'danger' : ''">
						异常
					</el-button>
				</el-badge>
			</div>
			<cl-flex1 />
			<!-- 条件搜索 -->
			<cl-search ref="Search" />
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

		<!-- 出库面板组件 -->
		<outbound-panel
v-model:visible="outboundDialogVisible" :user-info="user.info" :current-dealer="currentDealer"
			:service="service" @success="handleOutboundSuccess" @refresh="refresh" @minimize="handleMinimizeEvent" ref="OutboundPanelRef" />
	</cl-crud>

	<!-- 流转单详情面板组件 -->
	<transfer-detail-panel v-model:visible="detailDrawerVisible" :transfer-data="currentTransfer" />

	<!-- 异常详情弹窗 -->
	<exception-detail-dialog v-model:visible="exceptionDetailVisible" :exception-data="currentException" />

	<!-- 解决异常弹窗 -->
	<resolve-exception-dialog
v-model:visible="resolveExceptionVisible" :transfer-data="resolveTransferData"
		@success="handleResolveSuccess" />

	<!-- 添加物流信息弹窗 -->
	<el-dialog v-model="logisticsDialogVisible" title="物流信息" width="900px" :close-on-click-modal="false">
		<div class="logistics-container">
			<!-- 上半部分：物流信息表单 -->
			<div class="logistics-form-section">
				<el-card class="form-card" shadow="never">
					<template #header>
						<div class="card-header">
							<span class="header-title">物流信息</span>
							<el-button
v-if="logisticsForm.logisticsNo && !isEditingLogistics" type="text"
								@click="startEditLogistics" class="edit-btn">
								<el-icon>
									<edit />
								</el-icon> 修改
							</el-button>
						</div>
					</template>

					<el-form :model="logisticsForm" label-width="100px" @submit.prevent>
						<el-row :gutter="20">
							<el-col :span="12">
								<el-form-item label="物流单号" required>
									<el-input
v-model="logisticsForm.logisticsNo" placeholder="请输入或扫描物流单号"
										@change="handleLogisticsNoInput" @input="handleLogisticsNoChange"
										:disabled="!isEditingLogistics && !!logisticsForm.logisticsNo" clearable>
										<!-- <template #append v-if="logisticsForm.logisticsNo && !isEditingLogistics">
											<el-button @click="queryLogisticsTracking" type="primary"
												:loading="isQuerying">
												<el-icon><search-icon-btn /></el-icon> 查询
											</el-button>
										</template> -->
									</el-input>
								</el-form-item>
							</el-col>
							<el-col :span="12">
								<el-form-item label="物流公司">
									<el-input
v-model="logisticsForm.logisticsCompany" placeholder="请输入物流公司名称"
										:disabled="!isEditingLogistics && !!logisticsForm.logisticsNo"
										clearable></el-input>
								</el-form-item>
							</el-col>
						</el-row>

						<!-- 操作按钮 -->
						<div class="form-actions" v-if="isEditingLogistics || !logisticsForm.logisticsNo">
							<el-button @click="cancelEditLogistics" v-if="isEditingLogistics">取消</el-button>
							<el-button type="primary" @click="submitLogisticsInfo" :loading="isSubmitting">
								{{ isEditingLogistics ? '保存修改' : '确定' }}
							</el-button>
						</div>
					</el-form>
				</el-card>
			</div>

			<!-- 下半部分：物流轨迹 -->
			<div class="logistics-tracking-section" v-if="logisticsForm.logisticsNo && false">
				<el-card class="tracking-card" shadow="never">
					<template #header>
						<div class="card-header">
							<span class="header-title">物流轨迹</span>
							<el-tag v-if="logisticsTracking.length > 0" type="success" size="small">
								共 {{ logisticsTracking.length }} 条记录
							</el-tag>
						</div>
					</template>

					<!-- 物流轨迹内容 -->
					<div class="tracking-content">
						<!-- 加载状态 -->
						<div v-if="isQuerying" class="loading-state">
							<el-icon class="is-loading">
								<loading />
							</el-icon>
							<span>正在查询物流信息...</span>
						</div>

						<!-- 无数据状态 -->
						<div v-else-if="logisticsTracking.length === 0 && !isQuerying" class="empty-state">
							<el-empty description="暂无物流轨迹信息">
								<el-button type="primary" @click="queryLogisticsTracking">查询物流轨迹</el-button>
							</el-empty>
						</div>

						<!-- 物流轨迹时间线 -->
						<el-timeline v-else>
							<el-timeline-item
v-for="(item, index) in logisticsTracking" :key="index"
								:timestamp="item.time" :type="index === 0 ? 'primary' : 'info'" placement="top">
								<div class="tracking-item">
									<div class="tracking-status" :class="{ 'current': index === 0 }">
										{{ item.status }}
									</div>
									<div class="tracking-location" v-if="item.location">
										<el-icon>
											<location />
										</el-icon>
										{{ item.location }}
									</div>
									<div class="tracking-desc" v-if="item.description">
										{{ item.description }}
									</div>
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
import { onMounted, onActivated, onUnmounted, nextTick } from 'vue';

defineOptions({
	name: 'inventory-transfer'
});

import { useCrud, useTable, useUpsert, useSearch } from '@cool-vue/crud';
import { useCool } from '/@/cool';
import { useI18n } from 'vue-i18n';
import { ref, reactive, computed } from 'vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import {
	Search as SearchIcon,
	Download,
	Document,
	Box,
	DataLine,
	Tickets,
	Edit,
	Search as SearchIconBtn,
	Loading,
	Location,
	Warning
} from '@element-plus/icons-vue';
import { useUserStore } from '../../base/store/user';
import * as XLSX from 'xlsx';
import OutboundPanel from '../components/OutboundPanel.vue';
import TransferDetailPanel from '../components/TransferDetailPanel.vue';
import ExceptionDetailDialog from '../components/exception-detail-dialog.vue';
import ResolveExceptionDialog from '../components/resolve-exception-dialog.vue';

const { service, route, router } = useCool();
const { t } = useI18n();

const STORAGE_KEY = '__minimized_draft__';
let lastMinimizedDraftId: number | null = null;
const selectedStatus = ref<number>(0);

// 品牌列表 & 选中的品牌
const brandList = ref<any[]>([]);
const selectedBrand = ref<number | undefined>(undefined);

// 加载品牌列表
async function loadBrandList() {
	try {
		const res = await service.brand.brand.list();
		brandList.value = res || [];
	} catch (error) {
		console.error('加载品牌列表失败:', error);
	}
}

// 按当前管理员可管理品牌过滤下拉选项（超管 / 未配置品牌 → 全部品牌）
function buildBrandOptions() {
	const userBrandIds = user.info?.brandIds;
	let opts = brandList.value.map((x: any) => ({
		label: x.name,
		value: x.id,
	}));
	if (userBrandIds && userBrandIds.length > 0) {
		opts = opts.filter((x: any) => userBrandIds.includes(String(x.value)));
	}
	return opts;
}

// 出库弹窗相关状态
const outboundDialogVisible = ref(false);
const OutboundPanelRef = ref();

const user = useUserStore();
const currentDealer = ref<Eps.DealerDealerEntity | null>(null);

// 异常筛选状态
const exceptionStatusFilter = ref<number | null>(null);
const unhandledExceptionCount = ref(0);
const isExceptionFilterActive = ref(false);

// 异常详情弹窗
const exceptionDetailVisible = ref(false);
const currentException = ref<any>(null);

// 解决异常弹窗
const resolveExceptionVisible = ref(false);
const resolveTransferData = ref<any>(null);

// 搜索关键词
const keyword = ref<string>('');

// 打开出库弹窗
function openOutboundDialog() {
	outboundDialogVisible.value = true;
	// 使用 nextTick 确保组件已渲染
	setTimeout(() => {
		OutboundPanelRef.value?.openNew();
	}, 100);
}

// 处理出库成功
function handleOutboundSuccess() {
	ElMessage.success('出库操作完成！');
	outboundDialogVisible.value = false;
	// 清除缩小状态
	if (lastMinimizedDraftId) {
		removeMinimizedDraft(lastMinimizedDraftId);
		lastMinimizedDraftId = null;
	}
}

	// 处理从 OutboundPanel 发来的缩小事件
	function handleMinimizeEvent(info: { draftId: number; transferOrderNumber: string; toDealerName: string; itemCount: number }) {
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
				dealerName: info.toDealerName,
				itemCount: info.itemCount,
				brandName: (info as any).brandName || '',
				timestamp: Date.now()
			});
		}

		lastMinimizedDraftId = info.draftId;
		localStorage.setItem(STORAGE_KEY, JSON.stringify(drafts));
		ElMessage.success('出库数据已暂存，页面底部可恢复');
		// 通知全局恢复条刷新
		const event = new CustomEvent('minimized-draft:changed', { detail: drafts });
		window.dispatchEvent(event);
	}

	// 移除指定草稿（completeOutbound / deleteDraft 后调用）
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
		outboundDialogVisible.value = true;
		try {
			const draftData = await service.inventory.transfer.info({ id: draftId });
			if (!draftData) {
				ElMessage.error('暂存数据不存在，可能已被删除');
				outboundDialogVisible.value = false;
				return;
			}
			setTimeout(() => {
				OutboundPanelRef.value?.editDraft(draftData);
			}, 100);
			router.replace({ query: {} });
		} catch (error: any) {
			console.error('恢复暂存数据失败:', error);
			ElMessage.error(`恢复暂存数据失败: ${error.message || '请稍后重试'}`);
			outboundDialogVisible.value = false;
		}
	}

// cl-upsert// cl-upsert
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
		{
			label: t('物流公司'),
			prop: 'logisticsCompany',
			component: { name: 'el-input', props: { clearable: true } },
			span: 12
		},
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
					type: 'info'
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
		{ label: t('品牌'), prop: 'brandName', minWidth: 100, formatter: (row: any) => row.brandName || '-' },
		{
			label: t('目标经销商'),
			prop: 'toDealerName',
			minWidth: 120,
			formatter: (row: any) => row.toDealerName || '-'
		},
		{ label: t('发货经销商'), prop: 'fromDealerName', minWidth: 120 },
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
					value: 0,
					color: '#FF9900'
				},
				{
					label: '已完成',
					value: 1,
					color: '#009900'
				},
				{
					label: '已撤销',
					value: 3,
					color: '#909399'
				},
				{
					label: '暂存中',
					value: 2,
					color: '#909399'
				}
			]
		},



		{
			label: t('收货人'),
			prop: 'receiverName',
			minWidth: 120,
			formatter: (row: any) => row.receiverName || '-'
		},
		{
			label: t('入库时间'),
			prop: 'transferConfirmTime',
			minWidth: 170,
			formatter: (row: any) => row.transferConfirmTime || '-'
		},

		{
			label: t('备注'),
			prop: 'remark',
			minWidth: 120,
			formatter: (row: any) => row.remark || '-'
		},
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
			width: 320,
			buttons({ scope }) {
				const baseButtons: any[] = [];

				// 异常处理按钮(有异常的流转单)
				if (scope.row.hasException === 1) {
					if (scope.row.exceptionStatus === 1) {
						// 未解决的异常:显示解决异常按钮
						baseButtons.push({
							label: '解决异常',
							type: 'warning',
							onClick() {
								openResolveExceptionDialog(scope.row);
							}
						});
					}
					// 显示异常详情按钮
					baseButtons.push({
						label: '异常详情',
						type: 'info',
						onClick() {
							openExceptionDetailDialog(scope.row);
						}
					});
				}

				// 根据状态动态添加其他按钮
				if (scope.row.status === 2) {
					// 暂存状态：显示继续编辑、取消和删除按钮
					baseButtons.push(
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
				} else if (scope.row.status === 0) {
					// 流转中状态：显示撤销、货物明细和物流信息按钮
					baseButtons.push(
						{
							label: '货物明细',
							type: 'primary',
							onClick() {
								showDetail(scope.row);
							}
						},
						{
							label: '物流信息',
							type: 'warning',
							onClick() {
								openLogisticsDialog(scope.row);
							}
						},
						{
							label: '撤销',
							type: 'danger',
							onClick() {
								revokeTransfer(scope.row);
							}
						}
					);
				} else {
					// 已完成状态：只显示查看按钮
					baseButtons.push(
						{
							label: '货物明细',
							type: 'primary',
							onClick() {
								showDetail(scope.row);
							}
						},
						{
							label: '物流信息',
							type: 'warning',
							onClick() {
								openLogisticsDialog(scope.row);
							}
						}
					);
				}

				return baseButtons;
			}
		}
	]
});

// 添加时间范围筛选的响应式变量
const dateRange = ref<[string, string] | null>(null);

// cl-search
const Search = useSearch({
	items: [
		{
			label: t('品牌'),
			prop: 'brandId',
			component: {
				name: 'el-select',
				props: {
					clearable: true,
					filterable: true,
					placeholder: t('请选择品牌'),
					onChange(val: number) {
						selectedBrand.value = val;
						Crud.value?.refresh({
							fromDealerId: user.info?.dealerId,
							status: selectedStatus.value,
							brandId: val
						});
						// 切换品牌时同步更新异常数量
						updateExceptionCount(val);
					}
				},
				options: []
			}
		},
		{
			label: t('状态'),
			prop: 'status',
			value: selectedStatus,
			component: {
				name: 'el-select',
				props: {
					clearable: true,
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
					},
					{
						label: '已撤销',
						value: 3
					},
					{
						label: '暂存中',
						value: 2
					}
				]
			}
		},
		{
			label: t('类型'),
			prop: 'type',
			component: {
				name: 'el-select',
				props: {
					clearable: true,
					onChange(val: number) {
						Crud.value?.refresh({
							type: val
						});
					}
				},
				options: [
					{
						label: '普通',
						value: 0
					},
					{
						label: '退货',
						value: 1
					},
					{
						label: '调拨',
						value: 2
					}
				]
			}
		},
		{
			label: t('出库时间'),
			prop: 'dateRange',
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
						if (val && val.length === 2) {
							Crud.value?.refresh({
								startTime: val[0],
								endTime: val[1]
							});
						} else {
							// 清空时间筛选
							Crud.value?.refresh({
								startTime: null,
								endTime: null
							});
						}
					}
				}
			}
		},
		{
			label: t(''),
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
	]
});

// cl-crud
const Crud = useCrud(
	{
		service: service.inventory.transfer
	},
	app => {
		app.refresh({
			fromDealerId: user.info?.dealerId,
			status: selectedStatus.value
		});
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

// 添加物流信息弹窗相关的响应式变量
const logisticsDialogVisible = ref(false);
const logisticsForm = reactive({
	id: null as number | null,
	logisticsNo: '',
	logisticsCompany: ''
});
const logisticsTracking = ref<any[]>([]);
const isEditingLogistics = ref(false);
const isQuerying = ref(false);
const isSubmitting = ref(false);
const originalLogisticsForm = ref<any>(null);

// 打开补充物流信息弹窗
async function openLogisticsDialog(row: any) {
	logisticsForm.id = row.id;
	logisticsForm.logisticsNo = row.logisticsNo || '';
	logisticsForm.logisticsCompany = row.logisticsCompany || '';
	logisticsTracking.value = [];

	// 重置编辑状态
	isEditingLogistics.value = !logisticsForm.logisticsNo; // 如果没有物流单号，默认进入编辑状态
	originalLogisticsForm.value = null;
	isQuerying.value = false;
	isSubmitting.value = false;

	logisticsDialogVisible.value = true;

	// 如果已有物流单号，自动查询物流轨迹
	if (logisticsForm.logisticsNo) {
		await queryLogisticsTracking();
	}
}

// 获取物流轨迹
async function fetchLogisticsTracking() {
	// 暂时注释掉物流查询功能
}

// 查询物流轨迹
async function queryLogisticsTracking() {
	if (!logisticsForm.logisticsNo) {
		ElMessage.warning('请先输入物流单号');
		return;
	}

	isQuerying.value = true;
	try {
		// 模拟物流查询数据
		await new Promise(resolve => setTimeout(resolve, 1500));

		// 模拟物流轨迹数据
		logisticsTracking.value = [
			{
				time: '2024-01-15 14:30:00',
				status: '已签收',
				location: '北京市朝阳区',
				description: '快件已被签收，签收人：张三'
			},
			{
				time: '2024-01-15 08:20:00',
				status: '派送中',
				location: '北京市朝阳区',
				description: '快件正在派送中，派送员：李四 13800138000'
			},
			{
				time: '2024-01-14 22:15:00',
				status: '到达目的地',
				location: '北京朝阳分拣中心',
				description: '快件已到达目的地分拣中心'
			},
			{
				time: '2024-01-14 15:45:00',
				status: '运输中',
				location: '天津转运中心',
				description: '快件正在运输途中'
			},
			{
				time: '2024-01-13 18:30:00',
				status: '已发货',
				location: '上海浦东分拣中心',
				description: '快件已从发货地发出'
			}
		];

		ElMessage.success('物流轨迹查询成功');
	} catch (error: any) {
		console.error('查询物流轨迹失败:', error);
		ElMessage.error('查询物流轨迹失败，请稍后重试');
	} finally {
		isQuerying.value = false;
	}
}

// 开始编辑物流信息
function startEditLogistics() {
	// 保存原始数据
	originalLogisticsForm.value = {
		logisticsNo: logisticsForm.logisticsNo,
		logisticsCompany: logisticsForm.logisticsCompany
	};
	isEditingLogistics.value = true;
}

// 取消编辑物流信息
function cancelEditLogistics() {
	if (originalLogisticsForm.value) {
		logisticsForm.logisticsNo = originalLogisticsForm.value.logisticsNo;
		logisticsForm.logisticsCompany = originalLogisticsForm.value.logisticsCompany;
	}
	isEditingLogistics.value = false;
	originalLogisticsForm.value = null;
}

// 修改物流单号
function editLogisticsNo() {
	logisticsForm.logisticsNo = '';
	logisticsForm.logisticsCompany = '';
	logisticsTracking.value = [];
	isEditingLogistics.value = true;
}

// 处理物流单号输入变化
function handleLogisticsNoChange(value: string) {
	// 清理输入值，只保留数字和字母
	const cleanValue = value.replace(/[^a-zA-Z0-9]/g, '');
	if (cleanValue !== value) {
		logisticsForm.logisticsNo = cleanValue;
	}
}

// 处理物流单号回车确认
function handleLogisticsNoInput() {
	if (logisticsForm.logisticsNo && logisticsForm.logisticsNo.length >= 8) {
		// 物流单号长度足够时，可以尝试自动识别物流公司
		autoDetectLogisticsCompany();
	}
}

// 自动识别物流公司（简单的规则匹配）
function autoDetectLogisticsCompany() {
	const trackingNo = logisticsForm.logisticsNo;
	if (!trackingNo) return;

	// 简单的物流公司识别规则
	if (trackingNo.startsWith('SF') || trackingNo.startsWith('sf')) {
		logisticsForm.logisticsCompany = '顺丰速运';
	} else if (trackingNo.startsWith('YT') || trackingNo.startsWith('yt')) {
		logisticsForm.logisticsCompany = '圆通速递';
	} else if (trackingNo.startsWith('ZTO') || trackingNo.startsWith('zto')) {
		logisticsForm.logisticsCompany = '中通快递';
	} else if (trackingNo.startsWith('STO') || trackingNo.startsWith('sto')) {
		logisticsForm.logisticsCompany = '申通快递';
	} else if (trackingNo.startsWith('YD') || trackingNo.startsWith('yd')) {
		logisticsForm.logisticsCompany = '韵达速递';
	} else if (trackingNo.startsWith('JT') || trackingNo.startsWith('jt')) {
		logisticsForm.logisticsCompany = '极兔速递';
	} else if (trackingNo.startsWith('JD') || trackingNo.startsWith('jd')) {
		logisticsForm.logisticsCompany = '京东物流';
	} else if (trackingNo.startsWith('EMS') || trackingNo.startsWith('ems')) {
		logisticsForm.logisticsCompany = '中国邮政EMS';
	} else {
		// 如果无法识别，提示用户手动输入
		if (!logisticsForm.logisticsCompany) {
			logisticsForm.logisticsCompany = '';
		}
	}
}

// 提交物流信息
async function submitLogisticsInfo() {
	if (!logisticsForm.id) {
		ElMessage.error('缺少流转单ID');
		return;
	}
	if (!logisticsForm.logisticsNo) {
		ElMessage.warning('请填写物流单号');
		return;
	}
	if (logisticsForm.logisticsNo.length < 8) {
		ElMessage.warning('物流单号长度不能少于8位');
		return;
	}

	isSubmitting.value = true;
	try {
		ElMessage.info('正在提交物流信息...');
		await service.inventory.transfer.update({
			id: logisticsForm.id,
			logisticsNo: logisticsForm.logisticsNo,
			logisticsCompany: logisticsForm.logisticsCompany
		});
		ElMessage.success('物流信息更新成功');

		// 如果是编辑模式，退出编辑状态
		if (isEditingLogistics.value) {
			isEditingLogistics.value = false;
			originalLogisticsForm.value = null;
		}

		// 自动查询物流轨迹
		await queryLogisticsTracking();
		Crud.value?.refresh(); // 刷新列表
	} catch (error: any) {
		console.error('更新物流信息失败:', error);
		ElMessage.error(`更新物流信息失败: ${error.message || '请稍后重试'}`);
	} finally {
		isSubmitting.value = false;
	}
}

// 编辑暂存单
async function editDraft(row: any) {
	try {
		outboundDialogVisible.value = true;
		setTimeout(() => {
			OutboundPanelRef.value?.editDraft(row);
		}, 100);
		ElMessage.success('暂存数据已加载，可以继续编辑');
	} catch (error: any) {
		console.error('加载暂存数据失败:', error);
		ElMessage.error(`加载暂存数据失败: ${error.message || '请稍后重试'}`);
	}
}

// 删除暂存单
function deleteDraft(row: any) {
	ElMessageBox.confirm(`确定要删除这个暂存的出库单吗？删除后无法恢复。`, '确认删除', {
		confirmButtonText: '确定删除',
		cancelButtonText: '取消',
		type: 'warning'
	})
		.then(async () => {
			try {
				await service.inventory.transfer.delete({ ids: [row.id] });
				ElMessage.success('暂存单删除成功');
				removeMinimizedDraft(row.id);
				Crud.value?.refresh();
			} catch (error: any) {
				console.error('删除失败:', error);
				ElMessage.error(`删除失败: ${error.message || '请稍后重试'}`);
			}
		})
		.catch(() => {
			ElMessage.info('已取消删除');
		});
}

// 撤销流转中的转运单
function revokeTransfer(row: any) {
	ElMessageBox.confirm(
		'撤销后相关产品将回到库存状态。是否需要撤销后编辑详情？',
		'确认撤销',
		{
			confirmButtonText: '撤销后编辑',
			cancelButtonText: '直接撤销',
			distinguishCancelAndClose: true,
			type: 'warning'
		}
	)
		.then(async () => {
			// 撤销后编辑：撤销并转为暂存中（toStatus=2）
			try {
				ElMessage.info('正在撤销并准备编辑...');
				await service.inventory.transfer.revokeOutBound({
					transferId: row.id,
					toStatus: 2
				});
				ElMessage.success('转运单已撤销，正在加载编辑面板');
				Crud.value?.refresh();
				// 打开出库面板加载已撤销的数据进行编辑
				outboundDialogVisible.value = true;
				setTimeout(() => {
					OutboundPanelRef.value?.editDraft(row);
				}, 100);
			} catch (error: any) {
				console.error('撤销失败:', error);
				ElMessage.error(`撤销失败: ${error.message || '请稍后重试'}`);
			}
		})
		.catch((action: string) => {
			if (action === 'cancel') {
				// 直接撤销（不编辑，设置为已撤销）
				ElMessageBox.confirm(
					`确定要撤销这个流转中的转运单吗？撤销后相关产品将回到库存状态，此操作不可恢复。`,
					'确认直接撤销',
					{
						confirmButtonText: '确定撤销',
						cancelButtonText: '取消',
						type: 'error'
					}
				)
					.then(async () => {
						try {
							ElMessage.info('正在撤销转运单...');
							await service.inventory.transfer.revokeOutBound({
								transferId: row.id
							});
							ElMessage.success('转运单撤销成功，相关产品已回到库存状态');
							Crud.value?.refresh();
						} catch (error: any) {
							console.error('撤销失败:', error);
							ElMessage.error(`撤销失败: ${error.message || '请稍后重试'}`);
						}
					})
					.catch(() => {
						ElMessage.info('已取消操作');
					});
			} else {
				// 点击关闭按钮，取消所有操作
				ElMessage.info('已取消操作');
			}
		});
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
		// 先重置搜索表单（仅更新状态），再恢复品牌筛选
		await Search.value?.reset({
			status: selectedStatus.value
		});
		// reset 会清空所有搜索字段，恢复品牌下拉选择
		if (selectedBrand.value) {
			Search.value?.setForm('brandId', selectedBrand.value);
		}

		// 再刷新列表
		if (isExceptionFilterActive.value) {
			Crud.value?.refresh({
				fromDealerId: user.info?.dealerId,
				status: 1,
				hasException: 1,
				exceptionStatus: 1,
				brandId: selectedBrand.value
			});
		} else {
			Crud.value?.refresh({
				fromDealerId: user.info?.dealerId,
				status: 0,
				hasException: undefined,
				exceptionStatus: undefined,
				brandId: selectedBrand.value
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
		hasException: status === null ? undefined : 1,
		exceptionStatus: status === null ? undefined : status,
		status: status === 1 ? 1 : selectedStatus.value
	});
}

// 打开异常详情弹窗
function openExceptionDetailDialog(row: any) {
	currentException.value = row.exceptionMeta;
	exceptionDetailVisible.value = true;
}

// 打开解决异常弹窗
function openResolveExceptionDialog(row: any) {
	resolveTransferData.value = row;
	resolveExceptionVisible.value = true;
}

// 处理解决异常成功
async function handleResolveSuccess() {
	ElMessage.success('异常已解决');
	// 先更新异常数量
	await updateExceptionCount();

	// 如果异常数量为0且按钮处于激活状态，自动取消激活并切换到流转中
	if (unhandledExceptionCount.value === 0 && isExceptionFilterActive.value) {
		isExceptionFilterActive.value = false;
		exceptionStatusFilter.value = null;
		selectedStatus.value = 0; // 恢复到流转中
		Crud.value?.refresh({
			fromDealerId: user.info?.dealerId,
			status: 0,
			hasException: undefined,
			exceptionStatus: undefined,
			brandId: selectedBrand.value
		});
	} else {
		// 否则正常刷新列表
		Crud.value?.refresh();
	}
}

// 更新未处理异常数量（支持按当前选中的品牌过滤）
async function updateExceptionCount(brandId?: number | undefined) {
	try {
		console.log('[出库页面] 开始统计异常数量, dealerId:', user.info?.dealerId, 'brandId:', brandId);
		const params: any = {
			fromDealerId: user.info?.dealerId,
			status: 1,
			hasException: 1,
			exceptionStatus: 1,
			size: 1,
			page: 1
		};
		// 根据当前选中的品牌过滤，保证徽章数字与列表数据同步
		const brand = brandId ?? selectedBrand.value;
		if (brand) {
			params.brandId = brand;
		}
		const result = await service.inventory.transfer.page(params);
		console.log('[出库页面] 异常统计结果:', result);
		// 修正：从 pagination 中读取 total
		unhandledExceptionCount.value = result.pagination?.total || 0;
		console.log('[出库页面] 更新异常数量为:', unhandledExceptionCount.value);
	} catch (error) {
		console.error('[出库页面] 获取异常数量失败:', error);
	}
}

// 处理从 MinimizedDraftBar 或其他地方发来的恢复草稿事件
function handleRestoreDraftEvent(e: Event) {
	const detail = (e as CustomEvent).detail;
	if (detail && detail.draftId) {
		const draftId = Number(detail.draftId);
		const flow = detail.flow || 'outbound';
		// 只处理出库草稿（含出库退货），快捷退货草稿交由入库页面处理
		if (flow === 'quick-return') return;
		if (!isNaN(draftId) && draftId > 0) {
			console.log('[出库页面] 接收到恢复草稿事件, draftId:', draftId);
			restoreMinimizedDraft(draftId);
		}
	}
}

// 在 setup 中初始化
onMounted(async () => {
	// 加载品牌列表并初始化品牌筛选
	await loadBrandList();
	const brandOptions = buildBrandOptions();
	Search.value?.setOptions('brandId', brandOptions);
	if (brandOptions.length > 0) {
		selectedBrand.value = brandOptions[0].value;
		Search.value?.setForm('brandId', brandOptions[0].value);
	}

	// 首次加载按默认品牌过滤
	refresh({
		fromDealerId: user.info?.dealerId,
		status: selectedStatus.value,
		brandId: selectedBrand.value,
	});

	// 默认设置为正常出库的搜索逻辑
	currentDealer.value = await service.dealer.dealer.info({
		id: user.info?.dealerId
	});
	// 确保 dealerId 存在后再加载未处理异常数量
	if (user.info?.dealerId) {
		await updateExceptionCount();
	}

		// 检测 localStorage 标记：从缩小恢复条跳转回来，自动恢复草稿
		const restoreDraftId = localStorage.getItem('__restore_draft__');
		if (restoreDraftId) {
			localStorage.removeItem('__restore_draft__');
			const draftId = Number(restoreDraftId);
			if (!isNaN(draftId) && draftId > 0) {
				console.log('[出库页面] 检测到恢复草稿请求, draftId:', draftId);
				await restoreMinimizedDraft(draftId);
			}
		}

		// 注册自定义事件监听，用于接收从 MinimizedDraftBar 发来的恢复草稿事件
		window.addEventListener('restore-minimized-draft', handleRestoreDraftEvent);
	});

// keep-alive 重新激活时检查 localStorage 恢复标记
onActivated(async () => {
	// 每次激活时重新注册事件监听（keep-alive 重新激活时 listener 可能丢失）
	window.addEventListener('restore-minimized-draft', handleRestoreDraftEvent);
	const restoreDraftId = localStorage.getItem('__restore_draft__');
	if (restoreDraftId) {
		localStorage.removeItem('__restore_draft__');
		const draftId = Number(restoreDraftId);
		if (!isNaN(draftId) && draftId > 0) {
			console.log('[出库页面] 检测到恢复草稿请求, draftId:', draftId);
			await restoreMinimizedDraft(draftId);
		}
	}
});
</script>

<style scoped>
/* ===== 异常徽章样式 ===== */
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

/* ===== 物流信息弹窗样式 ===== */
.logistics-container {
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
	border: 1px solid #e5e7eb;
	border-radius: 12px;
	overflow: hidden;
}

.card-header {
	display: flex;
	align-items: center;
	justify-content: space-between;
	font-weight: 600;
	color: #374151;
}

.header-title {
	font-size: 16px;
	flex: 1;
}

.edit-btn {
	color: #6366f1;
	font-size: 14px;
	padding: 4px 8px;
}

.edit-btn:hover {
	color: #4f46e5;
	background-color: #f0f9ff;
}

.form-actions {
	margin-top: 20px;
	text-align: right;
}

.form-actions .el-button {
	margin-left: 12px;
}

.tracking-content {
	max-height: 400px;
	overflow-y: auto;
	padding: 0 4px;
}

.loading-state {
	display: flex;
	align-items: center;
	justify-content: center;
	padding: 40px 20px;
	color: #6b7280;
	font-size: 14px;
	gap: 8px;
}

.empty-state {
	padding: 20px;
}

.tracking-item {
	padding: 8px 0;
}

.tracking-status {
	font-weight: 600;
	color: #374151;
	font-size: 15px;
	margin-bottom: 4px;
}

.tracking-status.current {
	color: #059669;
}

.tracking-location {
	display: flex;
	align-items: center;
	gap: 4px;
	color: #6b7280;
	font-size: 13px;
	margin-bottom: 2px;
}

.tracking-desc {
	color: #9ca3af;
	font-size: 13px;
	line-height: 1.4;
}

/* Element Plus 时间线样式覆盖 */
:deep(.el-timeline) {
	padding-left: 0;
}

:deep(.el-timeline-item__timestamp) {
	color: #6b7280;
	font-size: 12px;
	font-weight: 500;
}

:deep(.el-timeline-item__node) {
	border-width: 3px;
}

:deep(.el-timeline-item__node--primary) {
	background-color: #059669;
	border-color: #059669;
}

:deep(.el-timeline-item__node--info) {
	background-color: #e5e7eb;
	border-color: #e5e7eb;
}

:deep(.el-timeline-item__content) {
	padding-bottom: 16px;
}

/* 响应式设计 */
@media (max-width: 768px) {
	.logistics-container {
		max-height: 80vh;
	}

	.tracking-content {
		max-height: 300px;
	}
}

/* ===== 货物明细面板样式 ===== */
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

.detail-drawer-content .count-tag {
	font-weight: 600;
	border: none;
	font-size: 12px;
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
	height: calc(100vh - 320px);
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
	margin-left: 4px;
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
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
}
</style>
