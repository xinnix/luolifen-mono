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
	name: "brand-conf",
});

import { useCrud, useTable, useUpsert, useSearch } from "@cool-vue/crud";
import { useCool } from "/@/cool";
import { useI18n } from "vue-i18n";
import { onMounted, ref } from "vue";

const { service } = useCool();
const { t } = useI18n();
const brandList = ref([]);

// cl-upsert
const Upsert = useUpsert({
	items: [
		{
			label: t("选择品牌"),
			prop: "brandId",
			component: {
				name: "el-select",
				options: [],
				props: {
					disabled: true,
				}
			},
		},
		{
			label: t("有赞商城 id"), prop: "youzanKdtId", component: { name: "el-input", props: { clearable: true } },
		},
		{
			label: t("企业id"), prop: "corpId", component: { name: "el-input", props: { clearable: true } },
		},
		{
			label: t("企业密钥"), prop: "corpSecret", component: { name: "el-input", props: { clearable: true } },
		},
		{
			label: t("企业微信应用 id"), prop: "agentId", component: { name: "el-input", props: { clearable: true } },
		},
		// {
		// 	label: t("小程序appid"),
		// 	prop: "appId",
		// 	component: { name: "el-input", props: { clearable: true } },
		// },
		// {
		// 	label: t("小程序secret"),
		// 	prop: "secret",
		// 	component: { name: "el-input", props: { clearable: true } },

		// },
		// {
		// 	label: t("开屏图"),
		// 	prop: "splashScreen",
		// 	component: { name: "cl-upload", props: { clearable: true } },

		// },
		// {
		// 	label: t("主背景图"),
		// 	prop: "mainBg",
		// 	component: { name: "cl-upload", props: { clearable: true } },
		// },
		// {
		// 	label: t("logo图"),
		// 	prop: "logo",
		// 	component: { name: "cl-upload", props: { clearable: true } },
		// },
		// {
		// 	label: t("域名"),
		// 	prop: "domain",
		// 	component: { name: "el-input", props: { clearable: true } },

		// },
		// {
		// 	label: t("客服电话"),
		// 	prop: "servicePhone",
		// 	component: { name: "el-input", props: { clearable: true } },
		// },
	],
	onOpen() {
		Upsert.value?.setOptions("brandId", brandList.value.map((item: any) => ({
			label: item.name,
			value: item.id
		})));
	},

});

// cl-table
const Table = useTable({
	columns: [
		{
			label: t("品牌名称"), prop: "brandName", minWidth: 120, formatter: (row: any) => {
				return brandList.value.find((item: any) => item.id === row.brandId)?.name || '';
			}
		},
		{
			label: t("有赞商城 id"), prop: "youzanKdtId", minWidth: 120,
		},
		{ label: t("企业id"), prop: "corpId", minWidth: 120 },
		{ label: t("企业密钥"), prop: "corpSecret", minWidth: 120 },
		{ label: t("企业微信应用 id"), prop: "agentId", minWidth: 120 },
		// { label: t("小程序appid"), prop: "appId", minWidth: 120 },
		// { label: t("小程序secret"), prop: "secret", minWidth: 120 },
		// {
		// 	label: t("开屏图"), prop: "splashScreen", component: { name: "cl-image" },
		// },
		// {
		// 	label: t("主背景图"),
		// 	prop: "mainBg",
		// 	component: { name: "cl-image" },
		// },
		// {
		// 	label: t("logo图"),
		// 	prop: "logo",
		// 	component: { name: "cl-image" },
		// },
		// {
		// 	label: t("客服电话"),
		// 	prop: "servicePhone",

		// },
		// {
		// 	label: t("域名"),
		// 	prop: "domain",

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
		{ type: "op", buttons: ["edit"] },
	],
});

// cl-search
const Search = useSearch();

// cl-crud
const Crud = useCrud(
	{
		service: service.brand.conf,
	},
	(app) => {
		app.refresh();
	},
);


onMounted(() => {
	service.brand.brand.list().then((res: any) => {
		brandList.value = res;
		console.log(brandList.value);
	});
});
</script>
