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
	name: "news-news",
});

import { useCrud, useTable, useUpsert, useSearch } from "@cool-vue/crud";
import { useCool } from "/@/cool";
import { useI18n } from "vue-i18n";
import { onMounted, ref } from "vue";

const brandOptions = ref([]);

const { service } = useCool();
const { t } = useI18n();

const options = {
	type: [
		{ label: t("图文"), value: 1 },
		{ label: t("视频号"), value: 2 },
		{ label: t("公众号"), value: 3 }
	],
	showType: [
		{ label: t("首页大图轮播"), value: 2 },
	],
};
// cl-upsert
const Upsert = useUpsert({
	items: [
		{
			label: t("标题"),
			prop: "title",
			component: { name: "el-input", props: { clearable: true } },
			span: 12,
			required: true,
		},
		{
			label: t("品牌"),
			prop: "brandId",
			component: {
				name: "el-select",
				props: {
					clearable: true,
					options: []
				}
			},
			span: 12,
		},
		{
			label: t("媒体类型"),
			prop: "type",
			component: {
				name: "el-select",
				options: [
					// { label: t("图文"), value: 1 },
					{ label: t("视频号"), value: 2 },
					{ label: t("公众号"), value: 3 }
				],
				props: { clearable: true }
			},
			span: 12,
		},
		{
			label: t("展示方式"),
			prop: "showType",
			component: {
				name: "el-select",
				options: [
					// { label: t("弹窗"), value: 1 },
					{ label: t("首页大图轮播"), value: 2 },
					// { label: t("首页底部横幅"), value: 3 }
				],
				props: { clearable: true }
			},
			span: 12,
		},
		{
			label: t("主图"),
			prop: "mainPic",
			component: { name: "cl-upload", props: { limit: 1 } },
			span: 24,
		},
		{
			label: t("跳转链接"),
			prop: "link",
			component: { name: "el-input", props: { clearable: true } },
			span: 24,
		},
		{
			label: t("排序"),
			prop: "sort",
			component: { name: "el-input-number", props: { min: 0, max: 999 } },
			span: 12,
			value: 0,
		},
		{
			label: t("是否启用"),
			prop: "status",
			component: {
				name: "el-switch",
				props: {
					activeValue: 1,
					inactiveValue: 0
				}
			},
			span: 12,
			value: 1,
		},


	],
	async onOpen() {
		const res = await service.brand.brand.list();
		brandOptions.value = res.map((e: any) => ({
			label: e.name,
			value: e.id
		}));
		Upsert.value.setOptions('brandId', brandOptions.value);
	},
});

// cl-table
const Table = useTable({
	columns: [
		{ type: "selection" },
		{ label: t("标题"), prop: "title", minWidth: 120 },
		{ label: t("品牌"), prop: "brandName" },
		{ label: t("媒体类型"), prop: "type", minWidth: 120, dict: options.type },
		{ label: t("展示方式"), prop: "showType", minWidth: 120, dict: options.showType },
		{ label: t("主图"), prop: "mainPic", minWidth: 120, component: { name: "cl-image" } },
		// { label: t("跳转链接"), prop: "link", minWidth: 120 },
		{ label: t("排序"), prop: "sort", minWidth: 120 },
		{ label: t("是否启用"), prop: "status", minWidth: 120, component: { name: "cl-switch" } },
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
			label: t("品牌"),
			prop: "brandId",
			component: {
				name: "el-select", props: {
					clearable: true,
					onChange(val) {
						refresh({ brandId: val });
					}
				}
			},
		},
	],

});

// cl-crud
const Crud = useCrud(
	{
		service: service.news.news,
	},
	(app) => {
		app.refresh();
	},
);
onMounted(() => {
	service.brand.brand.list().then((res: any) => {
		brandOptions.value = res.map((e: any) => ({
			label: e.name,
			value: e.id
		}));
		Search.value.setOptions("brandId", brandOptions.value);

	});
});
// 刷新
function refresh(params?: any) {
	Crud.value?.refresh(params);
}
</script>
