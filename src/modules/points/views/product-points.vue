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
	name: "points-product-points",
});

import { useCrud, useTable, useUpsert, useSearch } from "@cool-vue/crud";
import { useCool } from "/@/cool";
import { useI18n } from "vue-i18n";
import { reactive } from "vue";
import ActivitySelect from "/$/points/components/activity-select.vue";

const { service } = useCool();
const { t } = useI18n();

// 选项
const options = reactive({
	effectStatus: [
		{ label: t("未生效"), value: 0, type: "danger" },
		{ label: t("已生效"), value: 1, type: "success" },
	],
});

// cl-upsert
const Upsert = useUpsert({
	items: [
		{
			label: t("选择关联活动"),
			prop: "activityId",
			component: { vm: ActivitySelect },
			span: 12,
			required: true,
		},
		{
			label: t("选择产品"),
			prop: "productId",
			component: { name: "el-input", props: { clearable: true } },
			span: 12,
			required: true,
		},
		{
			label: t("调整后积分值"),
			prop: "pointsValue",
			hook: "number",
			component: { name: "el-input-number", props: { min: 0 } },
			span: 12,
			required: true,
		},
		{
			label: t("生效状态"),
			prop: "effectStatus",
			component: {
				name: "el-radio-group",
				options: options.effectStatus,
			},
			value: 0,
			required: true,
		},
	],
});

// cl-table
const Table = useTable({
	columns: [
		{ type: "selection" },
		{ label: t("产品ID"), prop: "productId", minWidth: 120 },
		{
			label: t("调整后积分值"),
			prop: "pointsValue",
			minWidth: 140,
			sortable: "custom",
		},
		{
			label: t("生效状态"),
			prop: "effectStatus",
			minWidth: 100,
			component: { name: "cl-switch" },
			dict: options.effectStatus,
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
		{ type: "op", align: "left", headerAlign: "left", buttons: ["edit", "delete"] },
	],
});

// cl-search
const Search = useSearch();

// cl-crud
const Crud = useCrud(
	{
		service: service.points.product - points,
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
