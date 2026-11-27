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
</template>

<script lang="ts" setup>
defineOptions({
	name: "product-point",
});

import { useCrud, useTable, useUpsert, useSearch } from "@cool-vue/crud";
import { useCool } from "/@/cool";
import { useI18n } from "vue-i18n";
import { onMounted, ref } from "vue";
import dayjs from "dayjs";
import { useUserStore } from "../../base/store/user";

const { service } = useCool();
const { t } = useI18n();
const user = useUserStore();
const selectedBrand = ref<any>(null);
const brandList = ref<any[]>([]);
const brandOptions = ref<any[]>([]);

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

// 加载品牌列表
async function loadBrandList() {
	try {
		const res = await service.brand.brand.list({ status: 1 });
		brandList.value = res || [];
	} catch (error) {
		console.error("加载品牌列表失败:", error);
	}
}

onMounted(async () => {
	await loadBrandList();
	const brandOptions = buildBrandOptions();
	Search.value?.setOptions('brandId', brandOptions);
	// 可选品牌 ≤1 → 隐藏品牌筛选（用户不感知多品牌，数据固定该品牌）
	if (brandOptions.length <= 1) {
		Search.value?.hideItem('brandId');
	}
	if (brandOptions.length > 0) {
		selectedBrand.value = brandOptions[0].value;
		Search.value?.setForm('brandId', brandOptions[0].value);
	}
	// 首次加载按默认品牌过滤
	refresh({
		brandId: selectedBrand.value,
	});
});

// cl-upsert
const Upsert = useUpsert({
	items: [
		{
			label: t("选择品牌"),
			prop: "brandId",
			component: {
				name: "el-select", props: {
					clearable: true, async onChange(value) {
						const productList = await service.product.product.list({
							brandId: value,
						});
						Upsert.value?.setOptions('productId', productList.map((item: any) => ({
							label: item.name,
							value: item.id,
						})));
					},
				}
			},
			span: 24,
			required: true,

		},
		{
			label: t("选择产品"),
			prop: "productId",
			component: { name: "el-select", props: { clearable: true, filterable: true } },
			span: 24,
			required: true,
		},
		{
			label: t("购买积分"),
			prop: "buyPoint",
			component: { name: "el-input", props: { clearable: true } },
			span: 12,
			required: true,
		},
		{
			label: t("销售积分"),
			prop: "salePoint",
			component: { name: "el-input", props: { clearable: true } },
			span: 12,
			required: true,
		},
		{
			label: t("活动时间"),
			prop: "time",
			component: {
				name: "el-date-picker",
				props: {
					type: "daterange",
					valueFormat: "YYYY-MM-DD",

				},
			},
			span: 12,
			required: true,
			hook: "datetimeRange",
		}
	],
	async onOpened(data) {
		// 填充品牌下拉（按管理员品牌权限过滤）
		Upsert.value?.setOptions('brandId', buildBrandOptions());


		if (Upsert.value?.mode == 'update') {
			const productList = await service.product.product.list({
				brandId: data.brandId,
			});
			Upsert.value?.setOptions('productId', productList.map((item: any) => ({
				label: item.name,
				value: item.id,
			})));

		}
	},
});

// cl-table
const Table = useTable({
	columns: [
		{ type: "selection" },
		{ label: t("品牌"), prop: "brandName", minWidth: 120 },
		{ label: t("产品"), prop: "productName", minWidth: 120 },
		{ label: t("产品编码"), prop: "productCatNumber", minWidth: 120 },
		{ label: t("购买积分"), prop: "buyPoint", minWidth: 120 },
		{ label: t("销售积分"), prop: "salePoint", minWidth: 120 },
		{
			label: t("活动状态"), prop: "status", minWidth: 120, dict: [
				{ label: t("未开始"), value: 0, type: "warning" },
				{ label: t("进行中"), value: 1, type: "success" },
				{ label: t("已结束"), value: 2, type: "danger" },
			]
		},
		{
			label: t("进行时间"), prop: "time", minWidth: 220, formatter: (row: any) => {

				return dayjs(row.startTime).format("YYYY-MM-DD") + " - " + dayjs(row.endTime).format("YYYY-MM-DD");
			}
		},
		{
			label: t("创建时间"),
			prop: "createTime",
			minWidth: 170,

		},
		{
			label: t("更新时间"),
			prop: "updateTime",
			minWidth: 170,
		},
		{ type: "op", align: "left", headerAlign: "left", buttons: ["edit", "delete"] },
	],
});

// cl-search
const Search = useSearch({
	items: [
		{
			label: t("品牌"),
			prop: "brandId",
			component: {
				name: "el-select", props: {
					clearable: true, onChange(value) {
						selectedBrand.value = value;
						refresh({
							brandId: value,
						});
					},
				}
			},
		},
		{
			label: t("活动状态"),
			prop: "status",
			component: {
				name: "el-select", props: {
					clearable: true,
					placeholder: t("请选择活动状态"),
					onChange(value) {
						refresh({
							status: value,
						});
					},
				},
				options: [
					{ label: t("未开始"), value: 0 },
					{ label: t("进行中"), value: 1 },
					{ label: t("已结束"), value: 2 },
				],
			},

		},
		{
			label: t("产品"),
			prop: "productName",
			component: {
				name: "el-input", props: {
					clearable: true,
					placeholder: t("请输入产品名称"),
					onChange(value) {
						refresh({
							productName: value,
						});
					},
				}
			},
		},

	],
});

// cl-crud
const Crud = useCrud(
	{
		service: service.product.point,
	},
	(app) => {
		app.refresh();
	},
);

// 刷新
function refresh(params?: any) {
	Crud.value?.refresh(params);
}
</script>
