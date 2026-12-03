<template>
	<cl-crud ref="Crud">
		<cl-row>
			<!-- 刷新按钮 -->
			<cl-refresh-btn />
			<!-- 新增按钮 -->
			<!-- <cl-add-btn /> -->
			<!-- 删除按钮 -->
			<!-- <cl-multi-delete-btn /> -->
			<!-- 导出按钮 -->
			<cl-export-btn :columns="Table?.columns" :data="onExportData" />
			<!-- 一键发货（批量美容师订单，免填物流信息） -->
			<el-button type="success" :disabled="selection.length === 0" @click="onBatchShip">一键发货</el-button>
			<cl-flex1 />
			<!-- 条件搜索 -->
			<cl-search ref="Search" />
		</cl-row>

		<cl-row>
			<!-- 数据表格 -->
			<cl-table ref="Table" @selection-change="onSelectionChange" />
		</cl-row>

		<cl-row>
			<cl-flex1 />
			<!-- 分页控件 -->
			<cl-pagination />
		</cl-row>

		<!-- 新增、编辑 -->
		<cl-upsert ref="Upsert" />

		<!-- 标记发货弹窗 -->
		<el-dialog v-model="shipDialogVisible" title="发货" width="500px" :close-on-click-modal="false">
			<el-alert
				v-if="shipForm.pickupType === 'express'"
				title="该订单为邮寄订单（发货给个人），物流单号与物流公司必填"
				type="warning"
				:closable="false"
				show-icon
				class="mb-4"
			/>
			<el-form ref="shipFormRef" :model="shipForm" :rules="shipRules" label-width="100px">
				<el-form-item label="物流单号" prop="logisticsNumber">
					<el-input v-model="shipForm.logisticsNumber" placeholder="请输入物流单号" />
				</el-form-item>
				<el-form-item label="物流公司" prop="logisticsCompany">
					<el-input v-model="shipForm.logisticsCompany" placeholder="请输入物流公司" />
				</el-form-item>
			</el-form>
			<template #footer>
				<span class="dialog-footer">
					<el-button @click="shipDialogVisible = false">取消</el-button>
					<el-button type="primary" @click="confirmShip">确认发货</el-button>
				</span>
			</template>
		</el-dialog>

		<!-- 订单详情弹窗 -->
		<el-dialog v-model="detailDialogVisible" title="订单详情" width="800px" :close-on-click-modal="false">
			<el-descriptions :column="2" border>
				<el-descriptions-item label="订单编号">{{ detailData.orderNum }}</el-descriptions-item>
				<el-descriptions-item label="订单状态">
					<el-tag :type="getStatusType(detailData.status)">
						{{ getStatusLabel(detailData.status) }}
					</el-tag>
				</el-descriptions-item>
				<el-descriptions-item label="支付方式">{{ getPayTypeLabel(detailData.payType) }}</el-descriptions-item>
				<el-descriptions-item label="实付金额">¥{{ (detailData.cash / 100).toFixed(2) }}</el-descriptions-item>
				<el-descriptions-item label="使用积分">{{ detailData.points }}</el-descriptions-item>
			<el-descriptions-item label="积分池">{{ detailData.pointsPool === 1 ? '销售积分' : '购买积分'
				}}</el-descriptions-item>
				<el-descriptions-item label="领取方式">{{ getPickupTypeLabel(detailData.pickupType)
				}}</el-descriptions-item>
				<el-descriptions-item label="自取门店">{{ detailData.dealerName }}</el-descriptions-item>
				<el-descriptions-item label="收货地址" :span="2">{{ detailData.address }}</el-descriptions-item>
				<el-descriptions-item label="联系方式">{{ detailData.contact }}</el-descriptions-item>
				<el-descriptions-item label="联系电话">{{ detailData.phone }}</el-descriptions-item>
				<el-descriptions-item label="物流公司">{{ detailData.logisticsCompany || '-' }}</el-descriptions-item>
				<el-descriptions-item label="物流单号">{{ detailData.logisticsNumber || '-' }}</el-descriptions-item>
			</el-descriptions>

			<div class="mt-4">
				<h3>商品清单</h3>
				<el-table :data="detailData.goods" border style="width: 100%">
					<el-table-column prop="goodsName" label="商品名称" min-width="180" />
					<el-table-column prop="goodsPrice" label="单价" width="120">
						<template #default="{ row }">
							¥{{ (row.goodsPrice / 100).toFixed(2) }}
						</template>
					</el-table-column>
					<el-table-column prop="goodsCount" label="数量" width="100" />
					<el-table-column label="小计" width="120">
						<template #default="{ row }">
							¥{{ (row.goodsPrice * row.goodsCount / 100).toFixed(2) }}
						</template>
					</el-table-column>
				</el-table>
			</div>

			<template #footer>
				<span class="dialog-footer">
					<el-button @click="detailDialogVisible = false">关闭</el-button>
					<el-button v-if="detailData.status === 1" type="success" @click="shipFromDetail">发货</el-button>
				</span>
			</template>
		</el-dialog>
	</cl-crud>
</template>

<script lang="ts" setup>
defineOptions({
	name: "goods-order",
});

import { useCrud, useTable, useUpsert, useSearch } from "@cool-vue/crud";
import { useCool } from "/@/cool";
import { useI18n } from "vue-i18n";
import { reactive, ref, computed, nextTick, onMounted } from "vue";
import type { FormInstance, FormRules } from "element-plus";
import { ElMessage, ElMessageBox } from "element-plus";
import { useUserStore } from "../../base/store/user";
const user = useUserStore();
const { service } = useCool();
const { t } = useI18n();
const selectedStatus = ref(1);
// 当前选中的品牌（默认第一个服务品牌）
const selectedBrand = ref<number | undefined>(undefined);

// 品牌列表
const brandList = ref<any[]>([]);
async function loadBrandList() {
	try {
		const res = await service.brand.brand.list({ status: 1 });
		brandList.value = res || [];
	} catch (error) {
		console.error("加载品牌列表失败:", error);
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

// 标记发货相关
const shipDialogVisible = ref(false);
const shipFormRef = ref<FormInstance>();
const shipForm = reactive({
	id: null as number | null,
	pickupType: 'pickup' as string,
	logisticsNumber: '',
	logisticsCompany: ''
});

// 邮寄订单（发货给个人）物流信息必填；到店自提选填
const shipRules = computed<FormRules>(() => {
	const required = shipForm.pickupType === 'express';
	return {
		logisticsNumber: required
			? [{ required: true, message: "邮寄订单发货必须填写物流单号", trigger: "blur" }]
			: [],
		logisticsCompany: required
			? [{ required: true, message: "邮寄订单发货必须填写物流公司", trigger: "blur" }]
			: [],
	};
});

// 订单详情相关
const detailDialogVisible = ref(false);
const detailData = reactive({
	id: null as number | null,
	orderNum: '',
	status: 0,
	payType: 0,
	cash: 0,
	points: 0,
	pointsPool: 0,
	pickupType: '',
	address: '',
	contact: '',
	phone: '',
	goods: [] as any[],
	dealerName: '',
	logisticsNumber: '',
	logisticsCompany: ''
});

// 选项
const options = reactive({
	payType: [
		{ label: t("积分兑换"), value: 0 },
		{ label: t("现金购买"), value: 1 },
		{ label: t("混合支付"), value: 2 },
	],
	orderStatus: [
		{ label: t("已支付"), value: 1, type: 'primary' },
		{ label: t("已发货"), value: 2, type: 'success' },
		{ label: t("已完成"), value: 3, type: 'info' },
		{ label: t("已取消"), value: 4 },
	],
	pickupType: [
		{ label: t("到店"), value: 'pickup' },
		{ label: t("邮寄"), value: 'express' },
	],
	identity: [
		{ label: t("美容师"), value: "expert", type: "warning" },
		{ label: t("会员"), value: "user", type: "info" },
	],
});

// cl-table
const Table = useTable({
	columns: [
		{
			type: "selection",
			// 仅待发货（已支付）订单可勾选，配合一键发货
			selectable: (row: any) => row.status === 1,
		},
		{ label: t("订单编号"), prop: "orderNum", minWidth: 140 },
		{
			label: t("角色"),
			prop: "identity",
			minWidth: 90,
			dict: options.identity,
		},
		{ label: t("兑换人"), prop: "userName", minWidth: 120 },
		{ label: t("电话"), prop: "userPhone", minWidth: 130 },
		{
			label: t("所属品牌"),
			prop: "brandId",
			minWidth: 140,
			formatter: (row: any) => {
				const b = brandList.value.find((x: any) => x.id === row.brandId);
				return b ? b.name : row.brandId ? String(row.brandId) : "-";
			},
		},
		{ label: t("名称"), prop: "name", minWidth: 140 },
		{ label: t("描述"), prop: "description", minWidth: 140 },
		{ label: t("数量"), prop: "goodsCount", minWidth: 80 },
		{
			label: t("使用积分值"),
			prop: "points",
			minWidth: 140,
			sortable: "custom",
		},
		{
			label: t("订单状态"),
			prop: "status",
			minWidth: 120,
			dict: options.orderStatus,
		},
		{
			label: t("领取方式"),
			prop: "pickupType",
			minWidth: 100,
			formatter: (row: any) => (row.pickupType === 'express' ? t("邮寄") : t("到店")),
		},
		{
			label: t("上级经销商"),
			prop: "agentName",
			minWidth: 140,
		},
		{
			label: t("自取门店"),
			prop: "dealerName",
			minWidth: 170,
		},
		{
			label: t("收货地址"),
			prop: "address",
			minWidth: 170,
		},
		{ label: t("收货人"), prop: "contact", minWidth: 140 },
		{ label: t("联系电话"), prop: "phone", minWidth: 140 },
		{
			label: t("下单时间"),
			prop: "createTime",
			minWidth: 170,
			sortable: "desc",
			component: { name: "cl-date-text" },
		},
		{ label: t("发货时间"), prop: "sendTime", minWidth: 170, sortable: "custom", component: { name: "cl-date-text" } },
		{ label: t("确认收货时间"), prop: "confirmTime", minWidth: 170, sortable: "custom", component: { name: "cl-date-text" } },


		{
			type: "op",
			align: "left",
			headerAlign: "left",
			buttons({ scope }) {
				const btns: any[] = []
				if (scope.row.status == 1) {
					btns.push({
						label: "发货",
						type: "success",
						onClick({ scope }) {
							openShipDialog(scope.row);
						},
					});
				}
				btns.push({
					label: "详情",
					type: "primary",
					onClick({ scope }) {
						openOrderDetail(scope.row);
					}
				});
				return btns;
			},
		},
	],
});

// 打开标记发货弹窗
function openShipDialog(row: any) {
	shipForm.id = row.id;
	shipForm.pickupType = String(row.pickupType || 'pickup');
	shipForm.logisticsNumber = row.logisticsNumber || '';
	shipForm.logisticsCompany = row.logisticsCompany || '';
	shipDialogVisible.value = true;
	// 表单复用，下次打开清掉上次的校验状态
	nextTick(() => shipFormRef.value?.clearValidate());
}

// 确认发货
async function confirmShip() {
	if (!shipForm.id) {
		ElMessage.error("订单ID不能为空");
		return;
	}

	// 邮寄订单（发货给个人）物流信息必填，先走表单校验
	const valid = await shipFormRef.value?.validate().catch(() => false);
	if (!valid) return;

	try {
		await service.order.order.update({
			id: shipForm.id,
			status: 2, // 更新为已发货状态
			logisticsNumber: shipForm.logisticsNumber,
			logisticsCompany: shipForm.logisticsCompany,
			sendTime: new Date(),
			sendUserId: user.info?.id,
			sendUserName: user.info?.name,
		});

		ElMessage.success("标记发货成功");
		shipDialogVisible.value = false;
		refresh(); // 刷新列表
	} catch (error: any) {
		console.error("标记发货失败:", error);
		ElMessage.error(`标记发货失败: ${error.message || '请稍后重试'}`);
	}
}

// 获取状态标签
function getStatusLabel(status: number) {
	return options.orderStatus.find(e => e.value === status)?.label || '';
}

// 获取状态类型
function getStatusType(status: number): 'info' | 'primary' | 'success' | 'warning' | 'danger' {
	const types: Array<'info' | 'primary' | 'success' | 'warning' | 'danger'> = ['info', 'warning', 'success', 'success', 'danger'];
	return types[status] || 'info';
}

// 获取支付方式标签
function getPayTypeLabel(type: number) {
	return options.payType.find(e => e.value === type)?.label || '';
}

// 获取领取方式标签
function getPickupTypeLabel(type: number) {
	return options.pickupType.find(e => e.value === type)?.label || '';
}

// 打开订单详情
async function openOrderDetail(row: any) {
	try {
		// 获取订单商品详情
		const res = await service.order.goods.list({
			orderId: row.id
		});

		// 更新详情数据
		Object.assign(detailData, row);
		detailData.goods = res || [];

		// 显示弹窗
		detailDialogVisible.value = true;
	} catch (error: any) {
		console.error("获取订单详情失败:", error);
		ElMessage.error(`获取订单详情失败: ${error.message || '请稍后重试'}`);
	}
}

// 从详情弹窗发货
function shipFromDetail() {
	// 关闭详情弹窗
	detailDialogVisible.value = false;
	// 打开发货弹窗
	shipForm.id = detailData.id;
	shipForm.pickupType = String(detailData.pickupType || 'pickup');
	shipForm.logisticsNumber = detailData.logisticsNumber || '';
	shipForm.logisticsCompany = detailData.logisticsCompany || '';
	shipDialogVisible.value = true;
	nextTick(() => shipFormRef.value?.clearValidate());
}

// cl-search
const Search = useSearch({
	items: [
		{
			label: t("门店搜索"),
			prop: "dealerName",
			component: {
				name: "el-input",
				props: {
					placeholder: "请输入自取门店名称",
					clearable: true,
					onChange(val) {
						if (!val) {
							refresh({
								dealerName: null
							});
						}
					}
				}
			}
		},
		{
			label: t("下单时间"),
			prop: "createTimeRange",
			component: {
				name: "el-date-picker",
				props: {
					type: "daterange",
					rangeSeparator: "至",
					startPlaceholder: t("开始日期"),
					endPlaceholder: t("结束日期"),
					format: "YYYY-MM-DD",
					valueFormat: "YYYY-MM-DD",
					onChange(val) {
						if (!val) {
							refresh({
								createTimeRange: null
							});
						}
					}
				}
			}
		},
		{
			label: t("角色"),
			prop: "identity",
			component: {
				name: "el-select",
				options: options.identity,
				props: {
					clearable: true,
					placeholder: t("请选择角色"),
					onChange(val: any) {
						refresh({ identity: val || null });
					},
				}
			}
		},
		{
			label: t("所属品牌"),
			prop: "brandId",
			component: {
				name: "el-select",
				props: {
					clearable: true,
					filterable: true,
					placeholder: t("请选择品牌"),
					onChange(val: any) {
						selectedBrand.value = val;
						refresh({ brandId: val });
					},
				},
				options: [],
			},
			value: selectedBrand,
		},
		{
			label: t("订单编号"),
			prop: "orderNum",
			component: {
				name: "el-input",
				props: {
					placeholder: "请输入订单编号",
					clearable: true,
					onChange(val) {
						if (!val) {
							refresh({
								orderNum: null
							});
						}
					}
				}
			}
		},
		{
			label: t("订单状态"),
			prop: "status",
			component: {
				name: "el-select",
				options: options.orderStatus,
				props: {
					clearable: true,
					onChange(val) {
						selectedStatus.value = val
						refresh({ status: val || null });
					}
				}
			},
			value: selectedStatus,
		},
	],
});

// cl-crud
const Crud = useCrud(
	{
		service: service.order.order,
	},
	(app) => {
		app.refresh({
			status: selectedStatus.value,
		});
	},
);

// 刷新
function refresh(params?: any) {
	Crud.value?.refresh(params);
}

// 勾选的订单（selection 列，仅待发货可勾）
const selection = ref<any[]>([]);
function onSelectionChange(rows: any[]) {
	selection.value = rows || [];
}

// 一键发货：批量发货勾选的美容师订单，免填物流信息（会员订单由后端拦截，走单个发货）
async function onBatchShip() {
	if (selection.value.length === 0) {
		ElMessage.warning("请先勾选待发货的订单");
		return;
	}
	try {
		await ElMessageBox.confirm(
			`确将对勾选的 ${selection.value.length} 笔订单一键发货？仅限美容师订单，会员订单需单个发货并填写物流信息。`,
			"一键发货",
			{ type: "warning", confirmButtonText: "确认发货", cancelButtonText: "取消" }
		);
	} catch {
		return;
	}
	try {
		const count = await service.order.order.batchShip({ ids: selection.value.map((x: any) => x.id) });
		ElMessage.success(`一键发货成功，共 ${count} 笔订单`);
		refresh();
	} catch (error: any) {
		console.error("一键发货失败:", error);
		ElMessage.error(error.message || "一键发货失败，请稍后重试");
	}
}

// cl-export-btn 导出：走分页接口，复用订单的品牌数据隔离与当前筛选，循环取全量
async function onExportData() {
	const all: any[] = [];
	const size = 1000;
	const base: any = {
		status: Crud.value?.params?.status,
		brandId: Crud.value?.params?.brandId,
		orderNum: Crud.value?.params?.orderNum,
		dealerName: Crud.value?.params?.dealerName,
		createTimeRange: Crud.value?.params?.createTimeRange,
		identity: Crud.value?.params?.identity
	};
	for (let page = 1; ; page++) {
		const res = await service.order.order.page({ ...base, page, size });
		const list = res.list || [];
		all.push(...list);
		const total = res.pagination?.total ?? 0;
		if (list.length < size || all.length >= total) break;
	}
	return all.map((item: any) => {
		const b = brandList.value.find((x: any) => x.id === item.brandId);
		return {
			...item,
			brandId: b ? b.name : item.brandId ? String(item.brandId) : '-',
			status: getStatusLabel(item.status) || (item.status ?? ''),
			identity: options.identity.find((e) => e.value === item.identity)?.label || (item.identity || '')
		};
	});
}

onMounted(async () => {
	await loadBrandList();
	// 搜索栏品牌下拉限定在本人可管理品牌范围内，并默认选中第一个
	const brandOptions = buildBrandOptions();
	Search.value?.setOptions("brandId", brandOptions);
	// 可选品牌 ≤1 → 隐藏品牌筛选（用户不感知多品牌，数据固定该品牌）
	if (brandOptions.length <= 1) {
		Search.value?.hideItem("brandId");
	}
	if (brandOptions.length > 0) {
		selectedBrand.value = brandOptions[0].value;
		Search.value?.setForm("brandId", brandOptions[0].value);
	}
	refresh({
		status: selectedStatus.value,
		brandId: selectedBrand.value,
	});
});
</script>

<style scoped>
.mt-4 {
	margin-top: 16px;
}

.mb-4 {
	margin-bottom: 16px;
}
</style>
