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
	name: "product-inventory",
});

import { useCrud, useTable, useUpsert, useSearch } from "@cool-vue/crud";
import { useCool } from "/@/cool";
import { useI18n } from "vue-i18n";

const { service } = useCool();
const { t } = useI18n();

// cl-upsert
const Upsert = useUpsert({
	items: [
		{
			label: t("名称"),
			prop: "name",
			component: { name: "el-input", props: { clearable: true } },
			span: 12,
			required: true,
		},
		{
			label: t("规格"),
			prop: "specification",
			component: { name: "el-input", props: { clearable: true } },
			span: 12,
		},
		{
			label: t("数量"),
			prop: "quantity",
			hook: "number",
			component: { name: "el-input-number", props: { min: 0 } },
			span: 12,
			required: true,
		},
		{
			label: t("单位"),
			prop: "unit",
			component: { name: "el-input", props: { clearable: true } },
			span: 12,
		},
		{
			label: t("成本价"),
			prop: "costPrice",
			hook: "number",
			component: { name: "el-input-number", props: { min: 0 } },
			span: 12,
			required: true,
		},
		{
			label: t("销售价"),
			prop: "sellingPrice",
			hook: "number",
			component: { name: "el-input-number", props: { min: 0 } },
			span: 12,
			required: true,
		},
		{
			label: t("入库日期"),
			prop: "stockInDate",
			component: {
				name: "el-date-picker",
				props: { type: "date", valueFormat: "YYYY-MM-DD" },
			},
			span: 12,
		},
		{
			label: t("供应商"),
			prop: "supplier",
			component: { name: "el-input", props: { clearable: true } },
			span: 12,
		},
		{
			label: t("存放位置"),
			prop: "location",
			component: { name: "el-input", props: { clearable: true } },
			span: 12,
		},
		{
			label: t("最低库存量"),
			prop: "minStockQuantity",
			hook: "number",
			component: { name: "el-input-number", props: { min: 0 } },
			span: 12,
			required: true,
		},
	],
});

// cl-table
const Table = useTable({
	columns: [
		{ type: "selection" },
		{ label: t("名称"), prop: "name", minWidth: 140 },
		{ label: t("规格"), prop: "specification", minWidth: 140 },
		{
			label: t("数量"),
			prop: "quantity",
			minWidth: 140,
			sortable: "custom",
		},
		{ label: t("单位"), prop: "unit", minWidth: 140 },
		{
			label: t("成本价"),
			prop: "costPrice",
			minWidth: 140,
			sortable: "custom",
		},
		{
			label: t("销售价"),
			prop: "sellingPrice",
			minWidth: 140,
			sortable: "custom",
		},
		{
			label: t("入库日期"),
			prop: "stockInDate",
			minWidth: 140,
			sortable: "custom",
			component: {
				name: "cl-date-text",
				props: { format: "YYYY-MM-DD" },
			},
		},
		{ label: t("供应商"), prop: "supplier", minWidth: 140 },
		{ label: t("存放位置"), prop: "location", minWidth: 140 },
		{
			label: t("最低库存量"),
			prop: "minStockQuantity",
			minWidth: 140,
			sortable: "custom",
		},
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
		{ type: "op", buttons: ["edit", "delete"] },
	],
});

// cl-search
const Search = useSearch();

// cl-crud
const Crud = useCrud(
	{
		service: service.product.inventory,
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
