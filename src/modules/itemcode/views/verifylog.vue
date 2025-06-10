<template>
	<cl-crud ref="Crud">
		<cl-row>
			<!-- 刷新按钮 -->
			<cl-refresh-btn />
			<!-- 新增按钮 -->
			<!-- <cl-add-btn /> -->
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
	name: "itemcode-verifylog",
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
const Search = useSearch();

// cl-crud
const Crud = useCrud(
	{
		service: service.itemcode.verifylog,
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
