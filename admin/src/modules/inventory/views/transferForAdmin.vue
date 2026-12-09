<template>
	<cl-crud ref="Crud">
		<cl-row>
			<!-- 刷新按钮 -->
			<cl-refresh-btn />
			<!-- 新增按钮 -->
			<!-- <cl-add-btn /> -->
			<!-- 删除按钮 -->
			<!-- <cl-multi-delete-btn /> -->
			<!-- 出库按钮 -->
			<!-- 导出选中转运单的货物明细 -->
			<el-button
				type="success"
				:icon="Download"
				:loading="exportSelectedLoading"
				:disabled="!Table?.selection.length"
				@click="exportSelectedTransfers"
			>
				导出明细
			</el-button>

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
									<el-descriptions-item label="流转单号" label-class-name="desc-label">
										<span class="desc-value">{{ currentTransfer?.transferOrderNumber }}</span>
									</el-descriptions-item>
									<el-descriptions-item label="发货经销商" label-class-name="desc-label">
										<span class="desc-value">{{ currentTransfer?.fromDealerName }}</span>
									</el-descriptions-item>
									<el-descriptions-item label="目标经销商" label-class-name="desc-label">
										<span class="desc-value">{{ currentTransfer?.toDealerName }}</span>
									</el-descriptions-item>
									<el-descriptions-item label="发货时间" label-class-name="desc-label">
										<span class="desc-value">{{ currentTransfer?.transferStartTime }}</span>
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
								<el-tag v-if="productDetails.length > 0" type="info" size="small" class="count-tag">
									{{ productDetails.length }} 种产品
								</el-tag>

							</div>
							<div class="card-content">
								<div class="table-container">
									<template v-if="productDetails.length > 0">
										<el-table
:data="productDetails" size="default" stripe
											style="width: 100%; font-size: 14px;" :height="480">
											<el-table-column
prop="catNumber" label="货号" width="90"
												show-overflow-tooltip>
												<template #default="{ row }">
													<span class="product-id">{{ row.catNumber }}</span>
												</template>
											</el-table-column>
											<el-table-column
prop="productName" label="产品名" min-width="140"
												show-overflow-tooltip>
												<template #default="{ row }">
													<span class="product-name">{{ row.productName }}</span>
												</template>
											</el-table-column>
											<el-table-column
prop="packedBoxCount" label="整箱数" width="90"
												align="center">
												<template #default="{ row }">
													<el-tag type="success" size="small" effect="light">
														{{ row.packedBoxCount }}
													</el-tag>
												</template>
											</el-table-column>
											<el-table-column
prop="unpackedProductCount" label="散件数" width="90"
												align="center">
												<template #default="{ row }">
													<el-tag type="info" size="small" effect="light">
														{{ row.unpackedProductCount }}
													</el-tag>
												</template>
											</el-table-column>
											<el-table-column
prop="totalProductCount" label="总数量" width="90"
												align="center">
												<template #default="{ row }">
													<el-tag type="warning" size="small" effect="light">
														{{ row.totalProductCount }}
													</el-tag>
												</template>
											</el-table-column>
										</el-table>
									</template>
									<el-empty v-else description="暂无产品明细数据" :image-size="80">
										<template #image>
											<el-icon size="80" style="color: #d1d5db;"><data-line /></el-icon>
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
								<el-tag v-if="filteredCodes.length > 0" type="info" size="small" class="count-tag">
									{{ filteredCodes.length }} 个码
								</el-tag>
								<el-button
v-if="filteredCodes.length > 0" type="danger" size="small"
									style="margin-left: 16px;" @click="exportTransferDetailExcel">
									<el-icon style="margin-right: 4px;">
										<download />
									</el-icon>
									导出明细
								</el-button>
							</div>
							<div class="card-content">
								<!-- 搜索框 -->
								<div class="search-container mb-3">
									<el-input
v-model="codeSearchQuery" placeholder="输入箱码或产品码搜索" clearable
										@input="handleCodeSearch" size="default">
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
										<el-collapse v-model="activeCodeItems" class="code-collapse">
											<template v-for="item in filteredCodes" :key="item.code">
												<!-- 箱码使用折叠面板 -->
												<el-collapse-item
v-if="item.type === 'box'" :name="item.code"
													class="box-collapse-item">
													<template #title>
														<div class="collapse-title">
															<el-tag
:type="item.status === 1 ? 'success' : 'warning'"
																size="small" class="status-tag">
																{{ item.status === 1 ? '整包' : '拆包' }}
															</el-tag>
															<span class="code-text">{{ item.code }}</span>
															<span class="product-name-text">{{ item.productName
															}}</span>
															<el-tag type="info" size="small" class="count-tag">
																{{ item.productCodes?.length || 0 }}件
															</el-tag>
														</div>
													</template>
													<div class="collapse-content">
														<div class="product-info mb-3">
															<el-descriptions :column="2" size="small" border>
																<el-descriptions-item label="产品名称">
																	{{ item.productName }}
																</el-descriptions-item>
																<el-descriptions-item label="箱状态">
																	{{ item.status === 1 ? '整包' : '拆包' }}
																</el-descriptions-item>
																<el-descriptions-item label="产品数量" :span="2">
																	{{ item.productCodes?.length || 0 }} 件
																</el-descriptions-item>
															</el-descriptions>
														</div>
														<div v-if="item.productCodes?.length" class="product-codes">
															<h5 class="codes-title">箱内产品码：</h5>
															<div class="codes-grid">
																<div
v-for="code in item.productCodes" :key="code"
																	class="code-item">
																	<span
																		v-if="codeSearchQuery && code.toLowerCase().includes(codeSearchQuery.toLowerCase())"
																		class="highlighted-code">{{ code }}</span>
																	<span v-else class="normal-code">{{ code }}</span>
																</div>
															</div>
														</div>
													</div>
												</el-collapse-item>
											</template>
										</el-collapse>

										<!-- 单独的产品码 -->
										<div class="single-codes">
											<template v-for="item in filteredCodes" :key="item.code">
												<div v-if="item.type !== 'box'" class="single-code-item">
													<div class="single-code-header">
														<div class="collapse-title">
															<el-tag type="primary" size="small" class="status-tag">
																产品码
															</el-tag>
															<span class="code-text">{{ item.code }}</span>
															<span class="product-name-text">{{ item.productName
															}}</span>
														</div>
													</div>
												</div>
											</template>
										</div>
									</template>
									<el-empty v-else description="未找到相关码值" :image-size="80">
										<template #image>
											<el-icon size="80" style="color: #d1d5db;"><search-icon /></el-icon>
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
					<el-timeline-item
v-for="(track, index) in logisticsTracking" :key="index" :timestamp="track.time"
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
import { onMounted } from "vue";

defineOptions({
	// 与菜单路由 /inventory/transferForAdmin 的 keep-alive 匹配串一致（views.vue 按此缓存组件）
	name: "inventory-transferForAdmin",
});

import { useCrud, useTable, useUpsert, useSearch } from "@cool-vue/crud";
import { useCool } from "/@/cool";
import { useI18n } from "vue-i18n";
import { ref, reactive } from "vue";
import { ElMessage } from 'element-plus';
import { Box, Document, Tickets, Download } from '@element-plus/icons-vue';
import { useUserStore } from "../../base/store/user";
import * as XLSX from 'xlsx';
import dayjs from 'dayjs';

const { service } = useCool();
const { t } = useI18n();
const selectedStatus = ref<number | undefined>(0);
const user = useUserStore();
// 搜索关键词
const keyword = ref<string>("");

// 品牌列表 & 选中的品牌
const brandList = ref<any[]>([]);
const selectedBrand = ref<number | undefined>(undefined);

// 加载品牌列表
async function loadBrandList() {
	try {
		const res = await service.brand.brand.list({ status: 1 });
		brandList.value = res || [];
	} catch (error) {
		console.error('加载品牌列表失败:', error);
	}
}

// 按当前管理员可管理品牌过滤下拉选项（超管 / 未配置品牌 → 全部品牌；brandIds 为 simple-array 返回的 string[]）
function buildBrandOptions() {
	const userBrandIds = user.info?.brandIds;
	let opts = brandList.value.map((x: any) => ({ label: x.name, value: x.id }));
	if (userBrandIds && userBrandIds.length > 0) {
		opts = opts.filter((x: any) => userBrandIds.includes(String(x.value)));
	}
	return opts;
}

const selectedType = ref<number>(0);


// cl-upsert
const Upsert = useUpsert({
	items: [
		{
			label: t("流转单号"),
			prop: "transferOrderNumber",
			component: { name: "el-input", props: { clearable: true } },
			span: 12,
			required: true,
		},
		{
			label: t("发货经销商"),
			prop: "fromDealerName",
			component: { name: "el-input", props: { clearable: true } },
			span: 12,
			required: true,
		},
		{
			label: t("目标经销商"),
			prop: "toDealerName",
			component: { name: "el-input", props: { clearable: true } },
			span: 12,
			required: true,
		},
		{
			label: t("发货时间"),
			prop: "transferStartTime",
			component: {
				name: "el-date-picker",
				props: { type: "datetime", valueFormat: "YYYY-MM-DD HH:mm:ss" },
			},
			span: 12,
			required: true,
		},
		{
			label: t("入库时间"),
			prop: "transferConfirmTime",
			component: {
				name: "el-date-picker",
				props: { type: "datetime", valueFormat: "YYYY-MM-DD HH:mm:ss" },
			},
			span: 12,
		},
		{
			label: t("备注"),
			prop: "remark",
			component: { name: "el-input", props: { clearable: true } },
			span: 12,
		},
		{
			label: t("状态"),
			prop: "status",
			component: { name: "el-input", props: { clearable: true } },
			span: 12,
			required: true,
		},
		{
			label: t("选择发货人"),
			prop: "senderId",
			component: { name: "el-input", props: { clearable: true } },
			span: 12,
			required: true,
		},
		{
			label: t("发货人名称"),
			prop: "senderName",
			component: { name: "el-input", props: { clearable: true } },
			span: 12,
			required: true,
		},
		{
			label: t("选择确认人"),
			prop: "confirmerId",
			component: { name: "el-input", props: { clearable: true } },
			span: 12,
		},
		{
			label: t("确认人名称"),
			prop: "confirmerName",
			component: { name: "el-input", props: { clearable: true } },
			span: 12,
		},
		{
			label: t("物流单号"),
			prop: "logisticsNo",
			component: { name: "el-input", props: { clearable: true } },
			span: 12,
		},
		{
			label: t("物流公司"),
			prop: "logisticsCompany",
			component: { name: "el-input", props: { clearable: true } },
			span: 12,
		},
		{
			label: t("产品明细"),
			prop: "productMetadata",
			component: { name: "el-input", props: { clearable: true } },
			span: 12,
		},
		{
			label: t("打包明细"),
			prop: "packedMetadata",
			component: { name: "el-input", props: { clearable: true } },
			span: 12,
		},
	],
});

// cl-table
const Table = useTable({
	columns: [
		{ type: "selection", fixed: "left", width: 55, reserveSelection: true },
		{ label: t("流转单号"), prop: "transferOrderNumber", minWidth: 120 },
		{
			label: t("流转类型"), prop: "type", minWidth: 120, dict: [{
				label: t("普通"), value: 0, type: "success"
			}, {
				label: t("退货"), value: 1, type: "danger"
			}, {
				label: t("调拨"), value: 2, type: "info"
			}]
		},
		{ label: t("发货经销商"), prop: "fromDealerName", minWidth: 120 },
		{ label: t("发货人"), prop: "senderName", minWidth: 120 },
		{
			label: t("出库时间"),
			prop: "transferStartTime",
			minWidth: 170,
			sortable: "custom",
			component: { name: "cl-date-text" },
		},
		{
			label: t("状态"), prop: "status", minWidth: 120, dict: [{
				label: "流转中",
				value: 0,
				color: '#FF9900'
			}, {
				label: "已完成",
				value: 1,
				color: "#009900"
			}, {
				label: "已撤销",
				value: 3,
				color: "#909399"
			},
			{
				label: "暂存中",
				value: 2,
				color: "#409EFF"
			},
			]
		},

		{ label: t("品牌"), prop: "brandName", minWidth: 100, formatter: (row: any) => row.brandName || '-' },
		{ label: t("目标经销商"), prop: "toDealerName", minWidth: 120, formatter: (row: any) => row.toDealerName || '-' },

		{ label: t("收货人"), prop: "receiverName", minWidth: 120, formatter: (row: any) => row.receiverName || '-' },
		{
			label: t("入库时间"),
			prop: "transferConfirmTime",
			minWidth: 170,
			formatter: (row: any) => row.transferConfirmTime || '-'
		},

		{ label: t("备注"), prop: "remark", minWidth: 120, formatter: (row: any) => row.remark || '-' },
		{
			label: t("创建时间"),
			prop: "createTime",
			minWidth: 170,
			sortable: "desc",
			component: { name: "cl-date-text" },
		},
		{
			label: t("更新时间"),
			prop: "updateTime",
			minWidth: 170,
			sortable: "custom",
			component: { name: "cl-date-text" },
		},
		{
			type: "op",
			align: "left",
			headerAlign: "left",
			buttons({ scope }) {
				const baseButtons: any[] = [];

				// 根据状态动态添加按钮
				if (scope.row.status === 2) {
					// 暂存状态：显示继续编辑、取消和删除按钮


				} else if (scope.row.status === 0) {
					// 流转中状态：显示撤销、货物明细和物流信息按钮
					baseButtons.push(

						{
							label: "货物明细",
							type: "primary",
							onClick() {
								showDetail(scope.row);
							}
						},
						{
							label: "物流信息",
							type: "warning",
							onClick() {
								openLogisticsDialog(scope.row);
							}
						},

					);
				} else {
					// 已完成状态：只显示查看按钮
					baseButtons.push({
						label: "货物明细",
						type: "primary",
						onClick() {
							showDetail(scope.row);
						}
					}, {
						label: "物流信息",
						type: "warning",
						onClick() {
							openLogisticsDialog(scope.row);
						}
					});
				}

				return baseButtons;
			}
		},
	],
});

// 添加时间范围筛选的响应式变量
const dateRange = ref<[string, string] | null>(null);

// cl-search
const Search = useSearch({
	items: [
		{
			label: t("品牌"),
			prop: "brandId",
			component: {
				name: "el-select",
				props: {
					clearable: true,
					filterable: true,
					placeholder: t("请选择品牌"),
					onChange(val: number) {
						selectedBrand.value = val;
						// 清空时传 null：crud 的 refresh 合并会忽略 undefined，无法清除筛选
						Crud.value?.refresh({ brandId: val ?? null });
					}
				},
				options: []
			}
		},
		{
			label: t("状态"),
			prop: "status",
			value: selectedStatus,
			component: {
				name: "el-select",
				props: {
					clearable: true,
					onChange(val: number) {
						selectedStatus.value = val;
						Crud.value?.refresh({
							status: selectedStatus.value
						});
					}
				}, options: [{
					label: "流转中",
					value: 0,
				}, {
					label: "已完成",
					value: 1,
				}, {
					label: "已撤销",
					value: 3,
				}, {
					label: "暂存中",
					value: 2,
				},]

			},

		},
		{
			label: t("出库类型"),
			prop: "type",
			value: selectedType,
			component: {
				name: "el-select",
				props: {
					clearable: true,
					onChange(val: number) {
						selectedType.value = val;
						Crud.value?.refresh({
							type: selectedType.value
						});
					}
				}, options: [{
					label: "普通",
					value: 0,
				}, {
					label: "退货",
					value: 1,
				}, {
					label: "调拨",
					value: 2,
				}]

			},
		},
		{
			label: t("出库时间"),
			prop: "dateRange",
			component: {
				name: "el-date-picker",
				props: {
					type: "datetimerange",
					rangeSeparator: "至",
					startPlaceholder: "开始时间",
					endPlaceholder: "结束时间",
					valueFormat: "YYYY-MM-DD",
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
			label: t("关键字"),
			prop: "keyword",
			value: keyword,
			component: {
				name: "el-input",
				props: {
					clearable: true,
					placeholder: "经销商名称/流转单号/产品码/箱码/产品名称",
					onChange(val: string) {
						handleKeyWordChange(val);
					}
				}
			}
		}
	]
});

// 码格式判断（与后端 buildKeyWordCondition/getTraceInfo 一致）：产品码/米多码/箱码
const TRACE_CODE_PATTERN = /^(?:[A-Z][0-9A-Z]{7}|[0-9]{8}|X\d{6}[A-Z]{2}\d{4})$/;

// 关键字/按码追踪合一输入：码格式 → 后端路由为按码追踪并放宽状态展示全链路；
// 普通关键字 → 经销商名称/流转单号/产品名称模糊查询；清空 → 恢复初始状态
function handleKeyWordChange(val: string) {
	const kw = (val || "").trim();
	keyword.value = kw;
	if (kw && TRACE_CODE_PATTERN.test(kw)) {
		selectedStatus.value = undefined;
		Search.value?.setForm("status", undefined);
		// status 传 null 清除已保留的状态筛选（crud 的 assign 会忽略 undefined）
		Crud.value?.refresh({ keyWord: kw, status: null });
	} else if (!kw) {
		// 恢复页面初始状态：下拉显示「流转中」默认项，列表不限状态（与本页初始加载一致）
		selectedStatus.value = 0;
		Search.value?.setForm("status", 0);
		Crud.value?.refresh({ keyWord: null, status: null });
	} else {
		// 普通关键字：保持当前状态筛选不变
		Crud.value?.refresh({ keyWord: kw });
	}
}

// cl-crud
const Crud = useCrud(
	{
		service: service.inventory.transfer,
	},
	(app) => {
		app.refresh({
		}
		);
	},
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
				productCodes: item.productCodes || [],
				productId: item.productId
			}));
			filteredCodes.value = allCodes.value;
		} else {
			allCodes.value = [];
			filteredCodes.value = [];
		}
	} catch (error) {
		console.error("解析明细数据失败:", error);
		ElMessage.error("解析明细数据失败");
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
const isEditingLogisticsNo = ref(false);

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
	// if (!logisticsForm.logisticsNo || !logisticsForm.logisticsCompany) return;

	// try {
	// 	ElMessage.info("正在获取物流轨迹...");
	// 	const res = await service.inventory.transfer.getLogisticsTracking({
	// 		logisticsNo: logisticsForm.logisticsNo,
	// 		company: logisticsForm.logisticsCompany
	// 	});

	// 	if (res?.traces) {
	// 		logisticsTracking.value = res.traces;
	// 	} else {
	// 		logisticsTracking.value = [];
	// 	}
	// } catch (error: any) {
	// 	console.error("获取物流轨迹失败:", error);
	// 	ElMessage.error(`获取物流轨迹失败: ${error.message || '请稍后重试'}`);
	// 	logisticsTracking.value = [];
	// }
}

// 修改物流单号
function editLogisticsNo() {
	isEditingLogisticsNo.value = true;
	logisticsForm.logisticsNo = '';
	logisticsForm.logisticsCompany = '';
	logisticsTracking.value = [];
}

// 提交物流信息
async function submitLogisticsInfo() {
	if (!logisticsForm.id) {
		ElMessage.error("缺少流转单ID");
		return;
	}
	if (!logisticsForm.logisticsNo || !logisticsForm.logisticsCompany) {
		ElMessage.warning("请填写物流单号");
		return;
	}

	try {
		ElMessage.info("正在提交物流信息...");
		await service.inventory.transfer.update({
			id: logisticsForm.id,
			logisticsNo: logisticsForm.logisticsNo,
			logisticsCompany: logisticsForm.logisticsCompany
		});
		ElMessage.success("物流信息更新成功");
		await fetchLogisticsTracking(); // 获取物流轨迹
		Crud.value?.refresh(); // 刷新列表
	} catch (error: any) {
		console.error("更新物流信息失败:", error);
		ElMessage.error(`更新物流信息失败: ${error.message || '请稍后重试'}`);
	}
}

// 在 setup 中初始化
onMounted(async () => {
	// 加载品牌列表并初始化品牌筛选
	await loadBrandList();
	const brandOptions = buildBrandOptions();
	Search.value?.setOptions('brandId', brandOptions);
	// 可选品牌 ≤1 → 隐藏品牌筛选（用户不感知多品牌，数据固定该品牌）
	if (brandOptions.length <= 1) {
		Search.value?.hideItem('brandId');
	}
	// 默认选中第一个品牌，首次列表按该品牌过滤
	if (brandOptions.length > 0) {
		selectedBrand.value = brandOptions[0].value;
		Search.value?.setForm('brandId', brandOptions[0].value);
		Crud.value?.refresh({ brandId: selectedBrand.value });
	}
});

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
		const productCodeMatches = item.productCodes && item.productCodes.some((code: string) =>
			code.toLowerCase().includes(query)
		);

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
		目标经销商: currentTransfer.value?.toDealerName || '',
	};

	// 导出箱码和单独的产品码
	filteredCodes.value.forEach(item => {
		if (item.type === 'box') {
			// 箱码
			let productCount = 0;
			if (item.status === 1) { // 整包
				// 使用箱码的原始数量
				productCount = (item.productCodes?.length || 0);
			} else { // 拆包
				// 使用实际的产品码数量
				productCount = (item.productCodes?.length || 0);
			}

			rows.push({
				...transferInfo,
				类型: '箱码',
				码值: item.code,
				产品名称: item.productName,
				箱状态: item.status === 1 ? '整包' : '拆包',
				产品数量: productCount,
			});
		} else {
			// 单独的产品码
			rows.push({
				...transferInfo,
				类型: '产品码',
				码值: item.code,
				产品名称: item.productName,
				箱状态: '',
				产品数量: 1,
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

// ===================== 导出选中转运单的货物明细 =====================

const exportSelectedLoading = ref(false);

// 状态中文，与 columns 里 status dict 保持一致
const TRANSFER_STATUS_TEXT: Record<number, string> = {
	0: '流转中',
	1: '已完成',
	2: '暂存中',
	3: '已撤销'
};

// 导出列顺序：json_to_sheet 以 header 为准，不受对象 key 顺序影响
const TRANSFER_GOODS_HEADERS = [
	'转运单号',
	'出库经销商编号',
	'出库经销商名称',
	'收货经销商编号',
	'收货经销商名称',
	'出库数量',
	'商品编号',
	'商品名称',
	'产品码/箱码',
	'类型',
	'出库时间',
	'接收时间',
	'操作人',
	'当前状态'
];

// scannedMetadata 是 json 列，正常是数组；历史脏数据/字符串兜底
function normalizeScannedMetadata(raw: any): any[] {
	if (!raw) return [];
	let v = raw;
	if (typeof v === 'string') {
		try {
			v = JSON.parse(v);
		} catch {
			return [];
		}
	}
	return Array.isArray(v) ? v.filter((e: any) => e && typeof e === 'object') : [];
}

// 时间：null/空 → '-'；非法值原样回显，格式与表格 cl-date-text 一致
function formatExportTime(v: any): string {
	if (!v) return '-';
	const d = dayjs(v);
	return d.isValid() ? d.format('YYYY-MM-DD HH:mm:ss') : String(v);
}

/**
 * 单个转运单 → 货物明细行（纯函数，不含订单级字段）
 * 展开规则（对齐 server transfer.ts processScannedItems 的语义）：
 *  - 箱 + 拆箱(status/packStatus===2)：箱内 productCodes 每个一行，数量 1，类型=产品码
 *  - 箱 + 其它（整箱/缺 status）：箱码一行，数量=箱内码数，类型=箱码
 *  - 散件：一行，数量 1，类型=产品码
 * catNumber 扫码主流程不写，用 productStats 兜底
 */
function flattenTransferGoods(row: any): Array<Record<string, any>> {
	const list = normalizeScannedMetadata(row?.scannedMetadata);
	const stats = row?.productStats && typeof row.productStats === 'object' ? row.productStats : {};

	// catNumber 兜底：item → productStats[productId] → '-'
	const resolve = (item: any) => {
		const s = item?.productId != null ? stats[String(item.productId)] : null;
		return {
			catNumber: String(item?.catNumber || s?.catNumber || '-'),
			productName: String(item?.productName || s?.productName || '未知产品')
		};
	};

	const goods: Array<Record<string, any>> = [];
	const seen = new Set<string>(); // 单张单内按码值去重，跨单不合并
	const add = (code: any, qty: number, typeText: string, item: any) => {
		const c = String(code ?? '-');
		if (seen.has(c)) return;
		seen.add(c);
		const { catNumber, productName } = resolve(item);
		goods.push({ 出库数量: qty, 商品编号: catNumber, 商品名称: productName, '产品码/箱码': c, 类型: typeText });
	};

	list.forEach((item: any) => {
		const codes: string[] = Array.isArray(item.productCodes) ? item.productCodes.filter(Boolean) : [];
		// 兼容两种生产者形状：内联扫码写 type/status，OutboundPanel 写 codeType/packStatus
		const kind = item.type || item.codeType;
		const isBox = kind === 'box';
		const isUnpacked = Number(item.status) === 2 || Number(item.packStatus) === 2;

		if (isBox && isUnpacked) {
			// 拆箱：展开成每产品码一行；拿不到箱内码时退化成箱码一行+数量 0，让异常可见
			if (codes.length === 0) {
				add(item.code, 0, '箱码', item);
			} else {
				codes.forEach((pc) => add(pc, 1, '产品码', item));
			}
		} else if (isBox) {
			// 整箱（含历史缺 status 的箱）：箱码一行
			add(item.code, codes.length, '箱码', item);
		} else {
			// 散件产品
			add(item.code, 1, '产品码', item);
		}
	});

	return goods;
}

// 经销商 id → 经销商编号(dealerCode)：promise 级缓存，一次挂载只拉一次；失败清缓存可重试
let dealerCodePromise: Promise<Map<number, string>> | null = null;
function getDealerCodeMap(): Promise<Map<number, string>> {
	if (!dealerCodePromise) {
		dealerCodePromise = service.dealer.dealer
			.list({})
			.then((res: any[]) => {
				const m = new Map<number, string>();
				(res || []).forEach((d: any) => {
					if (d?.id != null && d.dealerCode) m.set(Number(d.id), String(d.dealerCode));
				});
				return m;
			})
			.catch((e: any) => {
				dealerCodePromise = null;
				throw e;
			});
	}
	return dealerCodePromise;
}

// 导出勾选转运单的货物明细：每个独立产品一条、完整箱一条
async function exportSelectedTransfers() {
	const selection: any[] = Table.value?.selection || [];
	if (!selection.length) {
		ElMessage.warning('请先勾选需要导出的转运单');
		return;
	}

	exportSelectedLoading.value = true;
	try {
		// dealerCode 拉取失败不阻断导出，编号列退化为 '-'
		let dealerCodes = new Map<number, string>();
		try {
			dealerCodes = await getDealerCodeMap();
		} catch (e) {
			console.error('获取经销商编号失败:', e);
			ElMessage.warning('经销商编号获取失败，编号列将以 - 输出');
		}
		const codeOf = (id: any) => (id == null || id === '' ? '-' : dealerCodes.get(Number(id)) || '-');

		// 按单号排序，结果稳定便于逐单核对
		const ordered = [...selection].sort((a, b) =>
			String(a.transferOrderNumber || a.id).localeCompare(String(b.transferOrderNumber || b.id))
		);

		const rows: any[] = [];
		const emptyTickets: string[] = [];

		ordered.forEach((row: any) => {
			const orderNo = row.transferOrderNumber || `#${row.id}`;
			const base = {
				转运单号: orderNo,
				出库经销商编号: codeOf(row.fromDealerId),
				出库经销商名称: row.fromDealerName || '-',
				收货经销商编号: codeOf(row.toDealerId), // 暂存/历史单可能为空
				收货经销商名称: row.toDealerName || '-',
				出库时间: formatExportTime(row.transferStartTime), // 暂存中为空
				接收时间: formatExportTime(row.transferConfirmTime), // 流转中为空
				操作人: row.senderName || '-',
				当前状态: TRANSFER_STATUS_TEXT[Number(row.status)] || (row.status == null ? '-' : String(row.status))
			};

			const goods = flattenTransferGoods(row);
			if (goods.length === 0) {
				// 无扫码明细：出一行占位，避免静默丢单
				emptyTickets.push(orderNo);
				rows.push({ ...base, 出库数量: 0, 商品编号: '-', 商品名称: '-', '产品码/箱码': '-', 类型: '-' });
			} else {
				goods.forEach((g) => rows.push({ ...base, ...g }));
			}
		});

		if (!rows.length) {
			ElMessage.warning('没有可导出的数据');
			return;
		}

		const ws = XLSX.utils.json_to_sheet(rows, { header: TRANSFER_GOODS_HEADERS });
		ws['!cols'] = [
			{ wch: 20 },
			{ wch: 16 },
			{ wch: 22 },
			{ wch: 16 },
			{ wch: 22 },
			{ wch: 10 },
			{ wch: 14 },
			{ wch: 26 },
			{ wch: 20 },
			{ wch: 10 },
			{ wch: 20 },
			{ wch: 20 },
			{ wch: 12 },
			{ wch: 10 }
		];

		const wb = XLSX.utils.book_new();
		XLSX.utils.book_append_sheet(wb, ws, '货物明细');
		XLSX.writeFile(wb, `转运货物明细_${dayjs().format('YYYYMMDD_HHmmss')}.xlsx`);

		ElMessage.success(`已导出 ${ordered.length} 张转运单 / ${rows.length} 行明细`);
		if (emptyTickets.length) {
			ElMessage.warning(
				`${emptyTickets.length} 张单无扫码明细，已按空明细行输出：${emptyTickets.slice(0, 5).join('、')}${
					emptyTickets.length > 5 ? ' …' : ''
				}`
			);
		}
	} catch (error: any) {
		console.error('导出货物明细失败:', error);
		ElMessage.error(`导出失败: ${error?.message || '请稍后重试'}`);
	} finally {
		exportSelectedLoading.value = false;
	}
}
</script>

<style scoped>
/* 弹窗整体样式 */
.transfer-dialog {
	--el-dialog-padding-primary: 24px;
}

/* 基础信息卡片 */
.info-card {
	background: #ffffff;
	border: 1px solid #e5e7eb;
	border-radius: 12px;
	overflow: hidden;
	box-shadow: 0 1px 3px 0 rgba(0, 0, 0, 0.1);
	margin-bottom: 20px;
}

.card-header {
	color: white;
	padding: 16px 20px;
	display: flex;
	align-items: center;
	justify-content: space-between;
	font-weight: 600;
	transition: background-color 0.3s ease;
}

/* 正常出库模式 - 蓝色 */
.card-header.normal-mode {
	background-color: #22c55e
}

/* 退货模式 - 红色*/
.card-header.return-mode {
	background-color: #F56C6C;
}

/* 调拨模式 - 绿色 */
.card-header.transfer-mode {
	background-color: #3b82f6;
	;
}

.header-icon {
	margin-right: 8px;
	font-size: 18px;
}

.header-title {
	font-size: 16px;
	font-weight: 600;
	flex: 1;
}

.mode-tag {
	margin-left: 12px;
	font-weight: 500;
}

.info-form {
	padding: 20px;
}

/* 只读输入框样式 */
.readonly-input {
	background-color: #f8fafc;
}

.readonly-input :deep(.el-input__inner) {
	background-color: #f8fafc;
	color: #374151;
	font-weight: 500;
}

/* 扫码模式切换样式 */
.mode-switch {
	background: #f8fafc;
	padding: 12px 16px;
	border-radius: 8px;
	border: 1px solid #e5e7eb;
}

/* 扫码统计信息样式 */
.scan-statistics {
	background: linear-gradient(135deg, #e0f2fe 0%, #f0f9ff 100%);
	border: 1px solid #0ea5e9;
	border-radius: 8px;
	padding: 12px 16px;
}

/* 最近扫码信息样式 */
.recent-scan-info {
	border-radius: 8px;
	padding: 12px 16px;
	transition: all 0.3s ease;
}

/* 扫码列表样式 */
.scanned-list-header {
	display: flex;
	justify-content: space-between;
	align-items: center;
	margin-bottom: 12px;
	padding: 0 4px;
}

.scanned-list {
	border: 1px solid #e5e7eb;
	border-radius: 8px;
	background: #fafafa;
	height: 38vh;
	overflow-y: auto;
}

.scanned-item {
	margin: 8px;
	background: white;
	border-radius: 8px;
	border: 1px solid #e5e7eb;
	transition: all 0.2s ease;
}

.scanned-item:hover {
	box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1);
	border-color: #d1d5db;
}

/* 箱码项样式 */
.box-header {
	background: #f8fafc;
	padding: 12px 16px;
	border-radius: 8px 8px 0 0;
	border-bottom: 1px solid #e5e7eb;
	cursor: pointer;
	transition: background-color 0.2s ease;
}

.box-header:hover {
	background: #f1f5f9;
}

.box-products {
	padding: 8px 12px;
	background: #fafbfc;
}

.box-products-header {
	padding: 8px 0;
	border-bottom: 1px solid #e5e7eb;
	margin-bottom: 8px;
	font-size: 12px;
	color: #6b7280;
	font-weight: 500;
}

/* 产品项样式 */
.product-item {
	padding: 12px 16px;
	display: flex;
	justify-content: space-between;
	align-items: center;
}

/* 统计面板样式 */
.stats-panel {
	border: 1px solid #e5e7eb;
	border-radius: 12px;
	background: #fafafa;
	height: calc(45vh + 85px);
	display: flex;
	flex-direction: column;
	overflow: hidden;
}

.stats-header {
	background: linear-gradient(135deg, #f8fafc 0%, #f1f5f9 100%);
	padding: 16px;
	border-radius: 12px 12px 0 0;
	border-bottom: 1px solid #e5e7eb;
	flex-shrink: 0;
}

.stats-content {
	padding: 16px;
	flex-shrink: 0;
}

.stats-details {
	padding: 16px;
	flex: 1;
	overflow-y: auto;
}

/* 表格样式优化 */
.stats-details :deep(.el-table) {
	border-radius: 6px;
	overflow: hidden;
}

.stats-details :deep(.el-table th) {
	background-color: #f8fafc;
	color: #374151;
	font-weight: 600;
	font-size: 12px;
}

.stats-details :deep(.el-table td) {
	font-size: 12px;
}

/* 按钮样式优化 */
.el-button {
	border-radius: 6px;
	font-weight: 500;
}

/* 标签样式优化 */
.el-tag {
	border-radius: 4px;
	font-weight: 500;
}

/* 输入框样式优化 */
.el-input {
	border-radius: 6px;
}

.el-select {
	border-radius: 6px;
}

/* 分割线样式 */
.el-divider {
	margin: 20px 0;
	border-color: #e5e7eb;
}

/* 空状态样式 */
.el-empty {
	padding: 40px 20px;
}

/* 滚动条样式 */
.scanned-list::-webkit-scrollbar,
.stats-details::-webkit-scrollbar {
	width: 6px;
}

.scanned-list::-webkit-scrollbar-track,
.stats-details::-webkit-scrollbar-track {
	background: #f1f1f1;
	border-radius: 3px;
}

.scanned-list::-webkit-scrollbar-thumb,
.stats-details::-webkit-scrollbar-thumb {
	background: #c1c1c1;
	border-radius: 3px;
}

.scanned-list::-webkit-scrollbar-thumb:hover,
.stats-details::-webkit-scrollbar-thumb:hover {
	background: #a8a8a8;
}

/* 响应式优化 */
@media (max-width: 1200px) {
	.info-form .el-row .el-col {
		margin-bottom: 16px;
	}

	.stats-panel {
		height: auto;
		min-height: 400px;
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

/* 自动保存指示器样式 */
.auto-save-indicator {
	display: flex;
	align-items: center;
	background: rgba(255, 255, 255, 0.1);
	padding: 4px 8px;
	border-radius: 4px;
	border: 1px solid rgba(255, 255, 255, 0.2);
	transition: all 0.3s ease;
}

.auto-save-indicator:hover {
	background: rgba(255, 255, 255, 0.15);
}

/* 旋转动画 */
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

ritten_file>