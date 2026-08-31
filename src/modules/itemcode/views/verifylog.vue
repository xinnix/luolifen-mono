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
	name: "itemcode-verifylog",
});

import { useCrud, useTable, useUpsert, useSearch } from "@cool-vue/crud";
import { useCool } from "/@/cool";
import { useI18n } from "vue-i18n";
import { ref, onMounted } from "vue";
import { useUserStore } from "../../base/store/user";

const { service } = useCool();
const { t } = useI18n();
const user = useUserStore();
// 非超管（仅服务部分品牌）不允许清空品牌筛选
const brandClearable = !user.info?.brandIds?.length;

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

// cl-upsert
const Upsert = useUpsert({
	items: [
		{
			label: t("一物一码"),
			prop: "code",
			component: { name: "el-input", props: { clearable: true } },
			span: 12,
			required: true,
		},
		{
			label: t("选择产品"),
			prop: "productId",
			component: { name: "el-input", props: { clearable: true } },
			span: 12,
		},
		{
			label: t("产品名称"),
			prop: "productName",
			component: { name: "el-input", props: { clearable: true } },
			span: 12,
		},
		{
			label: t("选择品牌"),
			prop: "brandId",
			component: { name: "el-input", props: { clearable: true } },
			span: 12,
		},
		{
			label: t("品牌名称"),
			prop: "brandName",
			component: { name: "el-input", props: { clearable: true } },
			span: 12,
		},
		{
			label: t("验真时间"),
			prop: "verifyTime",
			component: {
				name: "el-date-picker",
				props: { type: "datetime", valueFormat: "YYYY-MM-DD HH:mm:ss" },
			},
			span: 12,
			required: true,
		},
		{
			label: t("验真结果0-假1-真"),
			prop: "verifyResult",
			component: { name: "el-input", props: { clearable: true } },
			span: 12,
			required: true,
		},
		{
			label: t("验真次数"),
			prop: "verifyCount",
			component: { name: "el-input", props: { clearable: true } },
			span: 12,
			required: true,
		},
		{
			label: t("选择验证用户s"),
			prop: "verifyUserIds",
			component: { name: "el-input", props: { clearable: true } },
			span: 12,
			required: true,
		},
	],
});

// cl-table
const Table = useTable({
	columns: [
		{ type: "selection" },
		{ label: t("一物一码"), prop: "code", minWidth: 120 },
		// { label: t("产品ID"), prop: "productId", minWidth: 120 },
		{ label: t("品牌名称"), prop: "brandName", minWidth: 120 },
		{ label: t("产品名称"), prop: "productName", minWidth: 120 },
		// { label: t("品牌ID"), prop: "brandId", minWidth: 120 },
		{
			label: t("验真时间"),
			prop: "verifyTime",
			minWidth: 170,
			sortable: "custom",
			component: { name: "cl-date-text" },
		},
		{ label: t("验真结果"), prop: "verifyResult", minWidth: 120, formatter: (row) => row.verifyResult === 0 ? '假' : '真' },
		{ label: t("验真次数"), prop: "verifyCount", minWidth: 120 },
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
	],
});

// cl-search
const Search = useSearch({
	items: [
		{
			label: t("所属品牌"),
			prop: "brandId",
			component: {
				name: "el-select",
				props: {
					clearable: brandClearable,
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
	],
});

// cl-crud
const Crud = useCrud(
	{
		service: service.itemcode.verifylog,
	},
	(app) => {
		app.refresh();
	}
);

// 刷新
function refresh(params?: any) {
	Crud.value?.refresh(params);
}

// cl-export-btn 导出：走分页接口，按当前品牌筛选导出全部验真日志
async function onExportData() {
	const all: any[] = [];
	const size = 1000;
	const base: any = {
		brandId: Crud.value?.params?.brandId
	};
	for (let page = 1; ; page++) {
		const res = await service.itemcode.verifylog.page({ ...base, page, size });
		const list = res.list || [];
		all.push(...list);
		const total = res.pagination?.total ?? 0;
		if (list.length < size || all.length >= total) break;
	}
	return all.map((item: any) => ({
		...item,
		verifyResult: item.verifyResult === 0 ? '假' : '真'
	}));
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
	refresh({ brandId: selectedBrand.value });
});
</script>
