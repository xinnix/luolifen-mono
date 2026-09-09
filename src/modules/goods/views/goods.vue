<template>
	<cl-crud ref="Crud">
		<cl-row>
			<!-- 刷新按钮 -->
			<cl-refresh-btn />
			<!-- 新增按钮 -->
			<cl-add-btn />
			<!-- 删除按钮 -->
			<!-- <cl-multi-delete-btn /> -->
			<cl-flex1 />
			<!-- 条件搜索 -->
			<cl-search ref="Search" />
		</cl-row>

		<cl-row>
			<!-- 数据表格 -->
			<cl-table ref="Table">
				<!-- 更多操作(库存管理) -->
				<template #slot-more="{ scope }">
					<op-more :scope="scope" :items="goodsMoreItems(scope.row)" />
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

		<!-- 库存管理面板 -->
		<cl-dialog v-model="inventoryVisible" :title="'库存管理 - ' + inventoryData.goodsName" width="1000px">
			<div style="margin-bottom: 12px; display: flex; justify-content: space-between; align-items: center;">
				<div>
					<span style="margin-right: 16px;">当前库存：{{ inventoryData.currentStockQuantity }}</span>
					<el-tag type="info">商品：{{ inventoryData.goodsName }}</el-tag>
				</div>
				<div>
					<el-button type="primary" @click="openAdjust">调整库存</el-button>
				</div>
			</div>

			<el-table :data="inventoryLogs" border v-loading="logsLoading">
				<el-table-column label="调整前" prop="beforeStockQuantity" align="center" />
				<el-table-column label="调整数量" align="center">
					<template #default="{ row }">
						<span
							:style="{ color: (row.changeType ? (row.changeType === 'increase') : (row.adjustType == 1)) ? '#67C23A' : '#F56C6C' }">
							{{ row.changeType ? (row.changeType === 'increase' ? '+' : '-') : (row.adjustType == 1 ? '+'
								: '-') }}{{ row.changeQuantity ?? row.adjustQuantity }}
						</span>
					</template>
				</el-table-column>
				<el-table-column label="调整后" prop="afterStockQuantity" align="center" />
				<el-table-column label="原因" prop="reason" min-width="200" show-overflow-tooltip />
				<el-table-column label="操作人" prop="operatorName" align="center" width="160" />
				<el-table-column label="时间" prop="createTime" align="center" width="160" />
			</el-table>
			<div style="margin-top: 16px; text-align: right;">
				<el-pagination
v-model:current-page="logsPagination.page" v-model:page-size="logsPagination.size"
					:total="logsPagination.total" :page-sizes="[20, 50, 100, 200]"
					layout="total, sizes, prev, pager, next, jumper" @size-change="fetchStockRecords"
					@current-change="fetchStockRecords" />
			</div>
			<template #footer>
				<el-button @click="inventoryVisible = false">关闭</el-button>
			</template>
		</cl-dialog>

		<!-- 调整库存弹窗（参考库存模块实现） -->
		<cl-dialog v-model="adjustVisible" title="库存调整" width="500px">
			<el-form ref="adjustForm" :model="adjustData" label-width="100px">
				<el-form-item label="产品名称">
					<span>{{ adjustData.goodsName }}</span>
				</el-form-item>
				<el-form-item label="当前库存">
					<span>{{ adjustData.currentStockQuantity }}</span>
				</el-form-item>
				<el-form-item label="调整后库存">
					<span>{{ adjustData.currentStockQuantity + adjustData.adjustQuantity }}</span>
				</el-form-item>
				<el-form-item label="调整数量" prop="adjustQuantity" :rules="[{ required: true, message: '请输入调整数量' }]">
					<el-input-number
v-model="adjustData.adjustQuantity" :min="-adjustData.currentStockQuantity"
						controls-position="right" placeholder="正数为入库，负数为出库" />
				</el-form-item>
				<el-form-item label="调整原因" prop="reason" :rules="[{ required: true, message: '请输入调整原因' }]">
					<el-input v-model="adjustData.reason" type="textarea" :rows="3" placeholder="请输入库存调整原因，便于后期追溯" />
				</el-form-item>
			</el-form>
			<template #footer>
				<el-button @click="adjustVisible = false">取消</el-button>
				<el-button type="primary" @click="onAdjustSubmit">确认</el-button>
			</template>
		</cl-dialog>
	</cl-crud>
</template>

<script lang="ts" setup>
defineOptions({
	name: "goods-goods",
});

import { useCrud, useTable, useUpsert, useSearch } from "@cool-vue/crud";
import { useCool } from "/@/cool";
import { useI18n } from "vue-i18n";
import { onMounted, reactive, ref, nextTick, watch } from "vue";
import { ElMessage, FormInstance } from "element-plus";
import { useUserStore } from "../../base/store/user";

const { service } = useCool();
const { t } = useI18n();
const user = useUserStore();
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

// 选项
const options = reactive({
	payType: [
		{ label: t("积分兑换"), value: 0 },
		// { label: t("现金购买"), value: 1 },
		// { label: t("混合支付"), value: 2 },
	],
	status: [
		{ label: t("禁用"), value: 0, type: "danger" },
		{ label: t("启用"), value: 1, type: "success" },
	],
	pickupType: [
		{ label: t("发货给门店"), value: 0 },
		{ label: t("发货给用户"), value: 1 },
	],
	targetType: [
		{ label: t("普通礼品"), value: 0 },
		{ label: t("美容师礼品"), value: 1 },
	],
});

// cl-upsert
const Upsert = useUpsert({
	items: [
		{
			label: t("名称"),
			prop: "name",
			component: { name: "el-input", props: { clearable: true } },
			span: 24,
			required: true,
		},
		{
			label: t("所属品牌"),
			prop: "brandId",
			component: {
				name: "el-select",
				props: { clearable: true, filterable: true, placeholder: t("请选择品牌") },
				options: [],
			},
			span: 12,
			required: true,
		},
		{
			label: t("发货方式"),
			prop: "pickupType",
			component: {
				name: "el-select",
				props: { clearable: false },
				options: options.pickupType,
			},
			span: 12,
			value: 0,
			required: true,
		},

		{
			label: t("展示价格"),
			prop: "price",
			hook: "number",
			component: { name: "el-input-number", props: { min: 0 } },
			span: 12,
			required: true,
		},
		{
			label: t("兑换积分"),
			prop: "costPoints",
			hook: "number",
			component: { name: "el-input-number", props: { min: 0 } },
			span: 12,
			required: true,
		},
		{
			label: t("礼品类型"),
			prop: "targetType",
			component: {
				name: "el-select",
				props: { clearable: false },
				options: options.targetType,
			},
			value: 0,
			span: 12,
		},
		{
			label: t("启用库存管理"),
			prop: "stockEnabled",
			component: { name: "el-switch" },
			value: false,
		},
		{
			label: t("初次上架数量"),
			prop: "initStock",
			value: 1,
			component: { name: "el-input-number", props: { min: 1 } },
			span: 12,
			required: true,
		},
		{
			label: t("描述"),
			prop: "description",
			component: {
				name: "el-input",
				props: { type: "textarea", rows: 4 },
			},
		},
		{ label: t("列表页主图750*750"), prop: "squarePic", component: { name: "cl-upload" }, required: true, },
		{ label: t("详情页图750*1334"), prop: "detailPic", component: { name: "cl-upload" }, required: true, },

	],


	async onOpened(data) {
		if (Upsert.value.mode === "update") {
			// 编辑时始终不显示初库，保存后通过库存管理按钮手动调整
			Upsert.value.hideItem("initStock");
		} else {
			// 新增时：initStock 的显隐由 stockEnabled 控制
			if (data.stockEnabled) {
				Upsert.value.showItem("initStock");
			} else {
				Upsert.value.hideItem("initStock");
			}
		}
		data.price = data.price / 100;
		// 填充品牌下拉（按管理员品牌权限过滤）
		Upsert.value?.setOptions("brandId", buildBrandOptions());
	},
	onSubmit(data, { done, next, close }) {
		data.price = Number(data.price) * 100;
		next(data);
	},
});

// 监听库存管理开关，新增时动态显示/隐藏初库数量
watch(() => Upsert.value?.form?.stockEnabled, (val) => {
	if (Upsert.value?.mode === "add") {
		if (val) {
			Upsert.value?.showItem("initStock");
		} else {
			Upsert.value?.hideItem("initStock");
		}
	}
});

// cl-table
const Table = useTable({
	columns: [

		{ label: t("ID"), prop: "id", minWidth: 80 },
		{ label: t("名称"), prop: "name", minWidth: 140 },
		{
			label: t("描述"),
			prop: "description",
			showOverflowTooltip: true,
			minWidth: 200,
		},
		{
			label: t("所属品牌"),
			prop: "brandId",
			minWidth: 140,
			formatter: (row: any) => {
				const b = brandList.value.find((x: any) => x.id === row.brandId);
				return b ? b.name : row.brandId ? String(row.brandId) : "-";
			},
		},
		{ label: t("展示价格"), prop: "price", minWidth: 140, formatter: (row) => '¥' + (row.price / 100).toFixed(2) },

		{
			label: t("兑换积分"),
			prop: "costPoints",
			minWidth: 140,
			sortable: "custom",
		},
		{
			label: t("礼品类型"),
			prop: "targetType",
			minWidth: 120,
			dict: options.targetType,
		},
		{
			label: t("当前库存"),
			prop: "currentStockQuantity",
			minWidth: 140,
			sortable: "custom",
			formatter(row: any, column, value, index: number) {
				return row.stockEnabled ? (row.currentStockQuantity || 0) : '-';
			}
		},
		{
			label: t("累计补货"),
			prop: "totalStockQuantity",
			minWidth: 140,
			sortable: "custom",
			formatter(row: any, column, value, index: number) {
				return row.stockEnabled ? (row.totalStockQuantity || 0) : '-';
			}
		},
		{
			label: t("库存管理"),
			prop: "stockEnabled",
			minWidth: 100,
			formatter: (row) => (row.stockEnabled ? '启用' : '未启用'),
		},
		{
			label: t("主图"),
			prop: "squarePic",
			minWidth: 100,
			component: { name: "cl-image", props: { size: 60 } },
		},
		{
			label: t("支付方式"),
			prop: "payType",
			minWidth: 120,
			dict: options.payType,
		},
		{
			label: t("发货方式"),
			prop: "pickupType",
			minWidth: 120,
			dict: options.pickupType,
		},
		{
			label: t("启用状态"),
			prop: "status",
			minWidth: 120,
			component: { name: "cl-switch" },
		},
		// {
		// 	label: t("是否精选"),
		// 	prop: "isRecommend",
		// 	minWidth: 120,
		// 	component: { name: "cl-switch" },
		// },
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
			buttons: ({ scope }) => {
				// 常用度排序：编辑 > 删除 > 库存管理（进「更多」）
				const btns: any[] = ["edit", "delete"];

				if (scope.row.stockEnabled) {
					btns.push("slot-more");
				}

				return btns;
			},
		},
	],
});

// cl-search
const Search = useSearch({
	//品牌筛选
	items: [
		{
			label: t("礼品名称"),
			prop: "keyWord",
			component: {
				name: "el-input",
				props: {
					clearable: true,
					placeholder: t("请输入礼品名称"),
					onChange(val: any) {
						refresh({
							keyWord: val || undefined,
							page: 1,
						});
					},
				},
			},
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
						// 切品牌时回第一页，避免停留在旧页码
						refresh({ page: 1, brandId: val });
					},
				},
				options: [],
			},
			value: selectedBrand,
		},
	],

});

// cl-crud
const Crud = useCrud(
	{
		service: service.goods.goods,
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
	// 首次加载按默认品牌过滤
	refresh({
		status: selectedStatus.value,
		brandId: selectedBrand.value,
	});
});

// =========================
// 库存管理面板 & 调整库存弹窗
// =========================

// 库存管理面板
const inventoryVisible = ref(false);
const inventoryLoading = ref(false);
const inventoryData = reactive({
	goodsId: 0,
	goodsName: "",
	currentStockQuantity: 0,
	stockId: 0,
});

// 变动记录
const inventoryLogs = ref<any[]>([]);
const logsLoading = ref(false);
const logsPagination = reactive({
	page: 1,
	size: 20,
	total: 0,
});

// 更多操作：库存管理
function goodsMoreItems(row: any) {
	const items: any[] = [];

	if (row.stockEnabled) {
		items.push({
			label: t('库存管理'),
			type: 'primary',
			onClick: () => openStockManage(row)
		});
	}

	return items;
}

// 打开库存管理面板
async function openStockManage(row: any) {
	inventoryData.goodsId = row.id;
	inventoryData.goodsName = row.name;
	if (typeof row.currentStockQuantity === "number") {
		inventoryData.currentStockQuantity = row.currentStockQuantity;
	}
	inventoryVisible.value = true;

	// 重置分页
	logsPagination.page = 1;
	logsPagination.size = 20;

	await fetchStock();
	await fetchStockRecords();
}

// 查询该产品在总部的库存记录（获取 stockId 与当前库存量）
async function fetchStock() {
	try {
		inventoryLoading.value = true;
		const res = await service.goods.stock.page({
			goodsId: inventoryData.goodsId,
			page: 1,
			size: 1,
		});
		const record = (res.list && res.list[0]) || null;
		if (record) {
			inventoryData.currentStockQuantity = record.currentStockQuantity || 0;
		} else {
			inventoryData.currentStockQuantity = 0;
		}
	} catch (err: any) {
		ElMessage.error(err.message || "获取库存信息失败");
	} finally {
		inventoryLoading.value = false;
	}
}

// 获取库存调整记录
async function fetchStockRecords() {
	try {
		logsLoading.value = true;
		// 优先使用礼品库存变更记录接口

		const res = await service.goods.stockRecord.page({
			goodsId: inventoryData.goodsId,
			page: logsPagination.page,
			size: logsPagination.size,
		});

		inventoryLogs.value = res.list || [];
		logsPagination.total = res.pagination?.total || 0;
	} catch (err: any) {
		ElMessage.error(err.message || "获取库存调整记录失败");
	} finally {
		logsLoading.value = false;
	}
}

// 调整库存弹窗
const adjustVisible = ref(false);
const adjustForm = ref<FormInstance>();
const adjustData = reactive({
	id: 0,
	currentStockQuantity: 0,
	adjustQuantity: 0,
	reason: "",
	dealerId: 1,
	goodsId: 0,
	goodsName: "",
});

function openAdjust() {
	adjustData.currentStockQuantity = inventoryData.currentStockQuantity;
	adjustData.adjustQuantity = 0;
	adjustData.reason = "";
	adjustData.goodsId = inventoryData.goodsId;
	adjustData.goodsName = inventoryData.goodsName;
	adjustVisible.value = true;
}

// 提交库存调整
async function onAdjustSubmit() {
	if (!adjustForm.value) {
		ElMessage.error("表单未初始化");
		return;
	}

	adjustForm.value.validate(async (valid) => {
		if (valid) {
			try {
				await service.goods.stock.reStock({
					goodsId: adjustData.goodsId,
					adjustQuantity: adjustData.adjustQuantity,
					reason: adjustData.reason,
				});
				ElMessage.success("库存调整成功");
				adjustVisible.value = false;
				await fetchStock();
				await fetchStockRecords();
				Crud.value?.refresh();
			} catch (err: any) {
				ElMessage.error(err.message || "调整失败");
			}
		}
	});
}
</script>
