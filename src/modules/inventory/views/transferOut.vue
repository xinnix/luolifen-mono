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
		<outbound-panel
			v-model:visible="outboundDialogVisible"
			:user-info="user.info"
			:current-dealer="currentDealer"
			:service="service"
			@success="handleOutboundSuccess"
			@refresh="refresh"
			ref="OutboundPanelRef"
		/>
	</cl-crud>

	<!-- 添加侧边栏组件 -->
	<el-drawer v-model="detailDrawerVisible" title="流转单明细" size="65%" :destroy-on-close="true">
		<template #default>
			<div class="detail-drawer-content">
				<el-row :gutter="24">
					<!-- 左侧：基本信息和产品明细 -->
					<el-col :span="12">
						<!-- 基本信息卡片 -->
						<div class="info-card mb-4">
							<div class="card-header">
								<el-icon class="header-icon">
									<document />
								</el-icon>
								<span class="header-title">基本信息</span>
							</div>
							<div class="card-content">
								<el-descriptions :column="1" border size="default">
									<el-descriptions-item
										label="流转单号"
										label-class-name="desc-label"
									>
										<span class="desc-value">{{
											currentTransfer?.transferOrderNumber
										}}</span>
									</el-descriptions-item>
									<el-descriptions-item
										label="发货经销商"
										label-class-name="desc-label"
									>
										<span class="desc-value">{{
											currentTransfer?.fromDealerName
										}}</span>
									</el-descriptions-item>
									<el-descriptions-item
										label="目标经销商"
										label-class-name="desc-label"
									>
										<span class="desc-value">{{
											currentTransfer?.toDealerName
										}}</span>
									</el-descriptions-item>
									<el-descriptions-item
										label="发货时间"
										label-class-name="desc-label"
									>
										<span class="desc-value">{{
											currentTransfer?.transferStartTime
										}}</span>
									</el-descriptions-item>
								</el-descriptions>
							</div>
						</div>

						<!-- 产品明细卡片 -->
						<div class="info-card">
							<div class="card-header">
								<el-icon class="header-icon">
									<box />
								</el-icon>
								<span class="header-title">产品明细</span>
								<el-tag
									v-if="productDetails.length > 0"
									type="info"
									size="small"
									class="count-tag"
								>
									{{ productDetails.length }} 种产品
								</el-tag>
							</div>
							<div class="card-content">
								<div class="table-container">
									<template v-if="productDetails.length > 0">
										<el-table
											:data="productDetails"
											size="default"
											stripe
											style="width: 100%; font-size: 14px"
											:height="480"
										>
											<el-table-column
												prop="catNumber"
												label="货号"
												width="90"
												show-overflow-tooltip
											>
												<template #default="{ row }">
													<span class="product-id">{{
														row.catNumber
													}}</span>
												</template>
											</el-table-column>
											<el-table-column
												prop="productName"
												label="产品名"
												min-width="140"
												show-overflow-tooltip
											>
												<template #default="{ row }">
													<span class="product-name"
														>{{ row.productName || '未知产品'
														}}{{
															row.source === 'miduo' ? ' [米多]' : ''
														}}</span
													>
												</template>
											</el-table-column>
											<el-table-column
												prop="packedBoxCount"
												label="整箱数"
												width="90"
												align="center"
											>
												<template #default="{ row }">
													<el-tag
														type="success"
														size="small"
														effect="light"
													>
														{{ row.packedBoxCount }}
													</el-tag>
												</template>
											</el-table-column>
											<el-table-column
												prop="unpackedProductCount"
												label="散件数"
												width="90"
												align="center"
											>
												<template #default="{ row }">
													<el-tag type="info" size="small" effect="light">
														{{ row.unpackedProductCount }}
													</el-tag>
												</template>
											</el-table-column>
											<el-table-column
												prop="totalProductCount"
												label="总数量"
												width="90"
												align="center"
											>
												<template #default="{ row }">
													<el-tag
														type="warning"
														size="small"
														effect="light"
													>
														{{ row.totalProductCount }}
													</el-tag>
												</template>
											</el-table-column>
										</el-table>
									</template>
									<el-empty
										v-else
										description="暂无产品明细数据"
										:image-size="80"
									>
										<template #image>
											<el-icon size="80" style="color: #d1d5db"
												><data-line
											/></el-icon>
										</template>
									</el-empty>
								</div>
							</div>
						</div>
					</el-col>

					<!-- 右侧：一物一码明细 -->
					<el-col :span="12">
						<div class="info-card">
							<div class="card-header">
								<el-icon class="header-icon">
									<tickets />
								</el-icon>
								<span class="header-title">一物一码明细</span>
								<el-tag
									v-if="filteredCodes.length > 0"
									type="info"
									size="small"
									class="count-tag"
								>
									{{ filteredCodes.length }} 个码
								</el-tag>
								<el-button
									v-if="filteredCodes.length > 0"
									type="danger"
									size="small"
									style="margin-left: 16px"
									@click="exportTransferDetailExcel"
								>
									<el-icon style="margin-right: 4px">
										<download />
									</el-icon>
									导出明细
								</el-button>
							</div>
							<div class="card-content">
								<!-- 搜索框 -->
								<div class="search-container mb-3">
									<el-input
										v-model="codeSearchQuery"
										placeholder="输入箱码或产品码搜索"
										clearable
										@input="handleCodeSearch"
										size="default"
									>
										<template #prefix>
											<el-icon>
												<search-icon />
											</el-icon>
										</template>
									</el-input>
								</div>

								<!-- 码值列表 -->
								<div class="code-list-container">
									<template v-if="filteredCodes.length > 0">
										<el-collapse
											v-model="activeCodeItems"
											class="code-collapse"
										>
											<template
												v-for="item in filteredCodes"
												:key="item.code"
											>
												<!-- 箱码使用折叠面板 -->
												<el-collapse-item
													v-if="item.type === 'box'"
													:name="item.code"
													class="box-collapse-item"
												>
													<template #title>
														<div class="collapse-title">
															<el-tag
																:type="
																	item.status === 1
																		? 'success'
																		: 'warning'
																"
																size="small"
																class="status-tag"
															>
																{{
																	item.status === 1
																		? '整包'
																		: '拆包'
																}}
															</el-tag>
															<span class="code-text">{{
																item.code
															}}</span>
															<span class="product-name-text"
																>{{ item.productName || '未知产品'
																}}{{
																	item.source === 'miduo'
																		? ' [米多]'
																		: ''
																}}</span
															>
															<el-tag
																type="info"
																size="small"
																class="count-tag"
															>
																{{
																	item.productCodes?.length || 0
																}}件
															</el-tag>
														</div>
													</template>
													<div class="collapse-content">
														<div class="product-info mb-3">
															<el-descriptions
																:column="2"
																size="small"
																border
															>
																<el-descriptions-item
																	label="产品名称"
																>
																	{{
																		item.productName ||
																		'未知产品'
																	}}{{
																		item.source === 'miduo'
																			? ' [米多]'
																			: ''
																	}}
																</el-descriptions-item>
																<el-descriptions-item
																	label="箱状态"
																>
																	{{
																		item.status === 1
																			? '整包'
																			: '拆包'
																	}}
																</el-descriptions-item>
																<el-descriptions-item
																	label="产品数量"
																	:span="2"
																>
																	{{
																		item.productCodes?.length ||
																		0
																	}}
																	件
																</el-descriptions-item>
															</el-descriptions>
														</div>
														<div
															v-if="item.productCodes?.length"
															class="product-codes"
														>
															<h5 class="codes-title">
																箱内产品码：
															</h5>
															<div class="codes-grid">
																<div
																	v-for="code in item.productCodes"
																	:key="code"
																	class="code-item"
																>
																	<span
																		v-if="
																			codeSearchQuery &&
																			code
																				.toLowerCase()
																				.includes(
																					codeSearchQuery.toLowerCase()
																				)
																		"
																		class="highlighted-code"
																		>{{ code }}</span
																	>
																	<span
																		v-else
																		class="normal-code"
																		>{{ code }}</span
																	>
																</div>
															</div>
														</div>
													</div>
												</el-collapse-item>
											</template>
										</el-collapse>

										<!-- 单独的产品码 -->
										<div class="single-codes">
											<template
												v-for="item in filteredCodes"
												:key="item.code"
											>
												<div
													v-if="item.type !== 'box'"
													class="single-code-item"
												>
													<div class="single-code-header">
														<div class="collapse-title">
															<el-tag
																type="primary"
																size="small"
																class="status-tag"
															>
																产品码
															</el-tag>
															<span class="code-text">{{
																item.code
															}}</span>
															<span class="product-name-text"
																>{{ item.productName || '未知产品'
																}}{{
																	item.source === 'miduo'
																		? ' [米多]'
																		: ''
																}}</span
															>
														</div>
													</div>
												</div>
											</template>
										</div>
									</template>
									<el-empty v-else description="未找到相关码值" :image-size="80">
										<template #image>
											<el-icon size="80" style="color: #d1d5db"
												><search-icon
											/></el-icon>
										</template>
									</el-empty>
								</div>
							</div>
						</div>
					</el-col>
				</el-row>
			</div>
		</template>
	</el-drawer>

	<!-- 添加物流信息弹窗 -->
	<el-dialog
		v-model="logisticsDialogVisible"
		title="物流信息"
		width="800px"
		:close-on-click-modal="false"
	>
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
					<el-timeline-item
						v-for="(track, index) in logisticsTracking"
						:key="index"
						:timestamp="track.time"
						:type="index === 0 ? 'primary' : undefined"
					>
						{{ track.content }}
					</el-timeline-item>
				</el-timeline>
			</div>
			<el-empty v-else description="暂无物流轨迹信息" :image-size="60"></el-empty>
		</template>
		<template v-else>
			<el-form :model="logisticsForm" label-width="100px">
				<el-form-item label="物流单号" required>
					<el-input
						v-model="logisticsForm.logisticsNo"
						placeholder="请输入物流单号"
					></el-input>
				</el-form-item>
				<el-form-item label="物流公司" required>
					<el-input
						v-model="logisticsForm.logisticsCompany"
						placeholder="系统将自动识别物流公司"
						disabled
					></el-input>
				</el-form-item>
			</el-form>
		</template>
		<template #footer>
			<span class="dialog-footer">
				<el-button @click="logisticsDialogVisible = false">关闭</el-button>
				<el-button
					v-if="!logisticsForm.logisticsNo"
					type="primary"
					@click="submitLogisticsInfo"
					>确定</el-button
				>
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
			label: t('目标经销商'),
			prop: 'toDealerName',
			minWidth: 120,
			formatter: (row: any) => row.toDealerName || '-'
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
				source: item.source,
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

// 在 script 部分添加相关变量和方法
const codeSearchQuery = ref('');
const activeCodeItems = ref<string[]>([]);
const allCodes = ref<any[]>([]);
const filteredCodes = ref<any[]>([]);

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

		// 检查箱内产品码是否匹配
		const productCodeMatches =
			item.productCodes &&
			item.productCodes.some((code: string) => code.toLowerCase().includes(query));

		// 如果箱内产品码匹配，记录这个箱码需要展开
		if (productCodeMatches && item.type === 'box') {
			matchedBoxCodes.push(item.code);
		}

		return codeMatches || productCodeMatches;
	});

	// 自动展开包含匹配产品码的箱码
	activeCodeItems.value = matchedBoxCodes;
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
				// 使用箱码的原始数量
				productCount = item.productCodes?.length || 0;
			} else {
				// 拆包
				// 使用实际的产品码数量
				productCount = item.productCodes?.length || 0;
			}

			rows.push({
				...transferInfo,
				类型: '箱码',
				码值: item.code,
				产品名称: item.productName || '未知产品',
				来源: item.source === 'miduo' ? '米多' : '系统',
				箱状态: item.status === 1 ? '整包' : '拆包',
				产品数量: productCount || '未知'
			});
		} else {
			// 单独的产品码
			rows.push({
				...transferInfo,
				类型: '产品码',
				码值: item.code,
				产品名称: item.productName || '未知产品',
				来源: item.source === 'miduo' ? '米多' : '系统',
				箱状态: '-',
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
