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
	name: "coupon-coupon",
});

import { useCrud, useTable, useUpsert, useSearch } from "@cool-vue/crud";
import { useCool } from "/@/cool";
import { useI18n } from "vue-i18n";
import { reactive } from "vue";

const { service } = useCool();
const { t } = useI18n();

// 选项
const options = reactive({
	scopeType: [
		{ label: t("全部"), value: 0 },
		{ label: t("指定商品"), value: 1 },
		{ label: t("指定分类"), value: 2 },
	],
	status: [
		{ label: t("禁用"), value: 0, type: "danger" },
		{ label: t("启用"), value: 1, type: "success" },
	],
});

// cl-upsert
const Upsert = useUpsert({
	items: [
		{
			label: t("优惠券名称"),
			prop: "name",
			component: { name: "el-input", props: { clearable: true } },
			span: 12,
			required: true,
		},
		{
			label: t("描述"),
			prop: "description",
			component: { name: "el-input", props: { clearable: true } },
			span: 12,
		},
		{
			label: t("面值"),
			prop: "amount",
			component: { name: "el-input", props: { clearable: true } },
			span: 12,
			required: true,
		},
		{
			label: t("有效期开始"),
			prop: "validFrom",
			component: { name: "el-input", props: { clearable: true } },
			span: 12,
			required: true,
		},
		{
			label: t("有效期结束"),
			prop: "validTo",
			component: { name: "el-input", props: { clearable: true } },
			span: 12,
			required: true,
		},
		{
			label: t("适用类型"),
			prop: "scopeType",
			component: { name: "el-radio-group", options: options.scopeType },
			value: 0,
			required: true,
		},
		{
			label: t("适用范围"),
			prop: "scopeValue",
			component: { name: "el-input", props: { clearable: true } },
			span: 12,
		},
		{
			label: t("是否虚拟物品兑换发放"),
			prop: "isVirtualExchange",
			component: { name: "el-input", props: { clearable: true } },
			span: 12,
			required: true,
		},
		{
			label: t("状态"),
			prop: "status",
			component: { name: "el-radio-group", options: options.status },
			value: 1,
			required: true,
		},
	],
});

// cl-table
const Table = useTable({
	columns: [
		{ type: "selection" },
		{ label: t("优惠券名称"), prop: "name", minWidth: 120 },
		{ label: t("描述"), prop: "description", minWidth: 120 },
		{ label: t("面值"), prop: "amount", minWidth: 120 },
		{ label: t("有效期开始"), prop: "validFrom", minWidth: 120 },
		{ label: t("有效期结束"), prop: "validTo", minWidth: 120 },
		{
			label: t("适用类型"),
			prop: "scopeType",
			minWidth: 120,
			dict: options.scopeType,
		},
		{ label: t("适用范围"), prop: "scopeValue", minWidth: 120 },
		{
			label: t("是否虚拟物品兑换发放"),
			prop: "isVirtualExchange",
			minWidth: 120,
		},
		{
			label: t("状态"),
			prop: "status",
			minWidth: 120,
			dict: options.status,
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
		service: service.coupon.coupon,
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
