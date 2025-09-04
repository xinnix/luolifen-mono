<template>
	<cl-crud ref="Crud">
		<cl-row>
			<!-- 刷新按钮 -->
			<cl-refresh-btn />
			<!-- 出库按钮 -->
			<el-button type="success" @click="openOutboundDialog">出库</el-button>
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
		<outbound-panel v-model:visible="outboundDialogVisible" :user-info="user.info" :current-dealer="currentDealer"
			:service="service" @success="handleOutboundSuccess" @refresh="refresh" ref="OutboundPanelRef" />
	</cl-crud>

	<!-- 流转单详情面板组件 -->
	<transfer-detail-panel v-model:visible="detailDrawerVisible" :transfer-data="currentTransfer" />

	<!-- 添加物流信息弹窗 -->
	<el-dialog v-model="logisticsDialogVisible" title="物流信息" width="800px" :close-on-click-modal="false">
		<template v-if="logisticsForm.logisticsNo">
			<div class="logistics-info mb-4">
				<el-descriptions :column="2" border>
					<el-descriptions-item label="物流单号">
						{{ logisticsForm.logisticsNo }}
						<el-button type="primary" link @click="editLogisticsNo">修改</el-button>
					</el-descriptions-item>
					<el-descriptions-item label="物流公司">
						{{ logisticsForm.logisticsCompany }}
					</el-descriptions-item>
				</el-descriptions>
			</div>
			<div class="logistics-tracking" v-if="logisticsTracking.length > 0">
				<h4 class="mb-2">物流轨迹</h4>
				<el-timeline>
					<el-timeline-item v-for="(track, index) in logisticsTracking" :key="index" :timestamp="track.time"
						:type="index === 0 ? 'primary' : undefined">
						{{ track.content }}
					</el-timeline-item>
				</el-timeline>
			</div>
			<el-empty v-else description="暂无物流轨迹信息" :image-size="60"></el-empty>
		</template>
		<template v-else>
			<el-form :model="logisticsForm" label-width="100px">
				<el-form-item label="物流单号" required>
					<el-input v-model="logisticsForm.logisticsNo" placeholder="请输入物流单号"></el-input>
				</el-form-item>
				<el-form-item label="物流公司" required>
					<el-input v-model="logisticsForm.logisticsCompany" placeholder="系统将自动识别物流公司" disabled></el-input>
				</el-form-item>
			</el-form>
		</template>
		<template #footer>
			<span class="dialog-footer">
				<el-button @click="logisticsDialogVisible = false">关闭</el-button>
				<el-button v-if="!logisticsForm.logisticsNo" type="primary" @click="submitLogisticsInfo">确定</el-button>
			</span>
		</template>
	</el-dialog>
</template>

<script lang="ts" setup>
import { onMounted } from 'vue';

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
	Tickets
} from '@element-plus/icons-vue';
import { useUserStore } from '../../base/store/user';
import * as XLSX from 'xlsx';
import OutboundPanel from '../components/OutboundPanel.vue';
import TransferDetailPanel from '../components/TransferDetailPanel.vue';

const { service } = useCool();
const { t } = useI18n();
const selectedStatus = ref<number>(0);

// 出库弹窗相关状态
const outboundDialogVisible = ref(false);
const OutboundPanelRef = ref();

const user = useUserStore();
const currentDealer = ref<Eps.DealerDealerEntity | null>(null);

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

				// 根据状态动态添加按钮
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

// 打开补充物流信息弹窗
async function openLogisticsDialog(row: any) {
	logisticsForm.id = row.id;
	logisticsForm.logisticsNo = row.logisticsNo || '';
	logisticsForm.logisticsCompany = row.logisticsCompany || '';
	logisticsTracking.value = [];
	logisticsDialogVisible.value = true;

	// 如果已有物流单号，获取物流轨迹
	if (logisticsForm.logisticsNo) {
		await fetchLogisticsTracking();
	}
}

// 获取物流轨迹
async function fetchLogisticsTracking() {
	// 暂时注释掉物流查询功能
}

// 修改物流单号
function editLogisticsNo() {
	logisticsForm.logisticsNo = '';
	logisticsForm.logisticsCompany = '';
	logisticsTracking.value = [];
}

// 提交物流信息
async function submitLogisticsInfo() {
	if (!logisticsForm.id) {
		ElMessage.error('缺少流转单ID');
		return;
	}
	if (!logisticsForm.logisticsNo || !logisticsForm.logisticsCompany) {
		ElMessage.warning('请填写物流单号');
		return;
	}

	try {
		ElMessage.info('正在提交物流信息...');
		await service.inventory.transfer.update({
			id: logisticsForm.id,
			logisticsNo: logisticsForm.logisticsNo,
			logisticsCompany: logisticsForm.logisticsCompany
		});
		ElMessage.success('物流信息更新成功');
		await fetchLogisticsTracking(); // 获取物流轨迹
		Crud.value?.refresh(); // 刷新列表
	} catch (error: any) {
		console.error('更新物流信息失败:', error);
		ElMessage.error(`更新物流信息失败: ${error.message || '请稍后重试'}`);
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
		`确定要撤销这个流转中的转运单吗？撤销后相关产品将回到库存状态，此操作不可恢复。`,
		'确认撤销',
		{
			confirmButtonText: '确定撤销',
			cancelButtonText: '继续保留',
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
}



// 在 setup 中初始化
onMounted(async () => {
	// 默认设置为正常出库的搜索逻辑
	currentDealer.value = await service.dealer.dealer.info({
		id: user.info?.dealerId
	});
});
</script>

<style scoped>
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
