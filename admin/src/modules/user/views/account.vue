<template>
	<cl-crud ref="Crud">
		<cl-row>
			<!-- 刷新按钮 -->
			<cl-refresh-btn />
			<!-- 新增按钮 -->
			<cl-add-btn />
			<!-- 删除按钮 -->
			<cl-multi-delete-btn />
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
	name: "user-account",
});

import { useCrud, useTable, useUpsert, useSearch } from "@cool-vue/crud";
import { useCool } from "/@/cool";
import { useI18n } from "vue-i18n";
import { ref, onMounted } from "vue";
import UserSelect from "/$/user/components/user-select.vue";

const { service } = useCool();
const { t } = useI18n();

// 品牌列表
const brandList = ref<any[]>([]);
async function loadBrandList() {
	try {
		const res = await service.brand.brand.list();
		brandList.value = res || [];
	} catch (error) {
		console.error("加载品牌列表失败:", error);
	}
}

// cl-upsert
const Upsert = useUpsert({
	items: [
		{
			label: t("选择用户"),
			prop: "userId",
			component: { vm: UserSelect },
			required: true,
		},
		{
			label: t("选择品牌"),
			prop: "brandId",
			component: {
				name: "el-select",
				props: { clearable: true, filterable: true, placeholder: t("请选择品牌") },
				options: [],
			},
			required: true,
		},
		{
			label: t("当前积分"),
			prop: "currentPoints",
			component: { name: "el-input-number", props: { min: 0 } },
			required: true,
		},
		{
			label: t("累计积分"),
			prop: "totalPoints",
			component: { name: "el-input-number", props: { min: 0 } },
			required: true,
		},
	],
	async onOpened() {
		Upsert.value?.setOptions(
			"brandId",
			brandList.value.map((x: any) => ({ label: x.name, value: x.id }))
		);
	},
});

// cl-table
const Table = useTable({
	columns: [
		{ type: "selection" },
		{ label: t("ID"), prop: "id", minWidth: 80 },
		{ label: t("用户ID"), prop: "userId", minWidth: 100 },
		{
			label: t("品牌"),
			prop: "brandId",
			minWidth: 120,
			formatter: (row: any) => {
				const b = brandList.value.find((x: any) => x.id === row.brandId);
				return b ? b.name : row.brandId ? String(row.brandId) : "-";
			},
		},
		{
			label: t("账户类型"),
			prop: "accountType",
			minWidth: 100,
			formatter: (row: any) => (row.accountType === 1 ? "美容师账户" : "用户账户"),
		},
		{ label: t("当前积分"), prop: "currentPoints", minWidth: 120 },
		{ label: t("累计积分"), prop: "totalPoints", minWidth: 120 },
		{ label: t("销售积分"), prop: "salePoints", minWidth: 120 },
		{ label: t("累计销售积分"), prop: "totalSalePoints", minWidth: 120 },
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
		{ type: "op", align: "left", headerAlign: "left", buttons: ["edit", "delete"] },
	],
});

// cl-search
const Search = useSearch({
	items: [
		{
			prop: "brandId",
			label: t("品牌"),
			component: {
				name: "el-select",
				props: { clearable: true, placeholder: t("全部品牌") },
			},
		},
		{
			prop: "userId",
			label: t("用户ID"),
			component: { name: "el-input", props: { clearable: true } },
		},
		{
			prop: "accountType",
			label: t("账户类型"),
			value: 0,
			component: {
				name: "el-select",
				props: { clearable: true, placeholder: t("默认用户账户") },
				options: [
					{ label: "用户账户", value: 0 },
					{ label: "美容师账户", value: 1 },
				],
			},
		},
	],
});

// cl-crud
const Crud = useCrud(
	{
		service: service.user.account,
	},
	(app) => {
		app.refresh();
	}
);

onMounted(async () => {
	await loadBrandList();
	Search.value?.setOptions(
		"brandId",
		brandList.value.map((x: any) => ({ label: x.name, value: x.id }))
	);
});

// 刷新
function refresh(params?: any) {
	Crud.value?.refresh(params);
}
</script>
