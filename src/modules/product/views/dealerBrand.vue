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
	name: "product-dealerBrand",
});

import { useCrud, useTable, useUpsert, useSearch } from "@cool-vue/crud";
import { useCool } from "/@/cool";
import { useI18n } from "vue-i18n";
import { reactive } from "vue";
import BrandSelect from "/$/product/components/brand-select.vue";

const { service } = useCool();
const { t } = useI18n();

// 选项
const options = reactive({
	level: [
		{ label: t("省级"), value: 0 },
		{ label: t("市级"), value: 1 },
		{ label: t("区级"), value: 2 },
	],
});

// cl-upsert
const Upsert = useUpsert({
	items: [
		{
			label: t("选择经销商"),
			prop: "dealerId",
			component: { name: "el-input", props: { clearable: true } },
			span: 12,
			required: true,
		},
		{
			label: t("选择品牌"),
			prop: "brandId",
			component: { vm: BrandSelect },
			span: 12,
			required: true,
		},
		{
			label: t("代理级别"),
			prop: "level",
			hook: "number",
			component: {
				name: "el-radio-group",
				props: { min: 0 },
				options: options.level,
			},
			value: 0,
			required: true,
		},
		{
			label: t("授权书文件"),
			prop: "authorizationFile",
			component: { name: "cl-upload", props: { type: "file", limit: 1 } },
		},
	],
});

// cl-table
const Table = useTable({
	columns: [
		{ type: "selection" },
		{ label: t("经销商ID"), prop: "dealerId", minWidth: 120 },
		{
			label: t("代理级别"),
			prop: "level",
			minWidth: 140,
			dict: options.level,
		},
		{
			label: t("授权书文件"),
			prop: "authorizationFile",
			minWidth: 120,
			component: { name: "cl-link" },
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
		service: service.product.dealerBrand,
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
