<template>
	<cl-crud ref="Crud">
		<cl-row>
			<!-- 刷新按钮 -->
			<cl-refresh-btn />
			<!-- 新增按钮 -->
			<!-- <cl-add-btn /> -->
			<!-- 删除按钮 -->
			<!-- <cl-multi-delete-btn /> -->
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
	name: "user-performance",
});

import { useCrud, useTable, useUpsert, useSearch } from "@cool-vue/crud";
import { useCool } from "/@/cool";
import { useI18n } from "vue-i18n";
import UserSelect from "/$/user/components/user-select.vue";

const { service } = useCool();
const { t } = useI18n();

// 导出数据函数
function onExportData() {
	return service.user.performance.list({
		guideName: Crud.value?.params?.guideName,
		guideCode: Crud.value?.params?.guideCode,
		dealerName: Crud.value?.params?.dealerName,
		startTime: Crud.value?.params?.startTime,
		endTime: Crud.value?.params?.endTime
	});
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
			label: t("code"),
			prop: "code",
			component: { name: "el-input", props: { clearable: true } },
			span: 12,
		},
		{
			label: t("选择code"),
			prop: "productId",
			component: { name: "el-input", props: { clearable: true } },
			span: 12,
		},
		{
			label: t("code"),
			prop: "productName",
			component: { name: "el-input", props: { clearable: true } },
			span: 12,
		},
		{
			label: t("选择code"),
			prop: "brandId",
			component: { name: "el-input", props: { clearable: true } },
			span: 12,
		},
		{
			label: t("code"),
			prop: "brandName",
			component: { name: "el-input", props: { clearable: true } },
			span: 12,
		},
		// {
		// 	label: t("扫码坐标"),
		// 	prop: "longitude",
		// 	component: { name: "el-input", props: { clearable: true } },
		// 	span: 12,
		// },
		// {
		// 	label: t("扫码坐标"),
		// 	prop: "latitude",
		// 	component: { name: "el-input", props: { clearable: true } },
		// 	span: 12,
		// },
	],
});

// cl-table
const Table = useTable({
	columns: [
		{ type: "selection" },
		{ label: t("扫码美导"), prop: "guideName", minWidth: 120 },
		{ label: t("美导编码"), prop: "guideCode", minWidth: 120 },
		{ label: t("所属经销商"), prop: "dealerName", minWidth: 120 },
		{ label: t("扫码所在门店"), prop: "storeName", minWidth: 120 },
		{ label: t("产品码"), prop: "code", minWidth: 120 },
		{ label: t("产品名称"), prop: "productName", minWidth: 120 },
		{ label: t("品牌"), prop: "brandName", minWidth: 120 },
		// { label: t("扫码坐标"), prop: "longitude", minWidth: 120 },
		// { label: t("扫码坐标"), prop: "latitude", minWidth: 120 },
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
		}
	],
});

// cl-search
const Search = useSearch({
	items: [
		{
			label: t("美导名称"),
			prop: "guideName",
			component: { name: "el-input", props: { clearable: true, placeholder: "请输入美导名称" } },
		},
		{
			label: t("美导编号"),
			prop: "guideCode",
			component: { name: "el-input", props: { clearable: true, placeholder: "请输入美导编号" } },
		},
		{
			label: t("经销商"),
			prop: "dealerName",
			component: { name: "el-input", props: { clearable: true, placeholder: "请输入经销商名称" } },
		},
		{
			label: t("开始时间"),
			prop: "startTime",
			component: {
				name: "el-date-picker",
				props: {
					type: "datetime",
					placeholder: "请选择开始时间",
					clearable: true,
					format: "YYYY-MM-DD HH:mm:ss",
					valueFormat: "YYYY-MM-DD HH:mm:ss"
				}
			},
		},
		{
			label: t("结束时间"),
			prop: "endTime",
			component: {
				name: "el-date-picker",
				props: {
					type: "datetime",
					placeholder: "请选择结束时间",
					clearable: true,
					format: "YYYY-MM-DD HH:mm:ss",
					valueFormat: "YYYY-MM-DD HH:mm:ss"
				}
			},
		},
	],
});

// cl-crud
const Crud = useCrud(
	{
		service: service.user.performance,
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
