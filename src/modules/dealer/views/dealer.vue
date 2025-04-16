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

		<!-- 新增、编辑 -->
		<cl-upsert ref="Upsert" />
	</cl-crud>
</template>

<script lang="ts" setup>
defineOptions({
	name: "dealer-dealer",
});

import { useCrud, useTable, useUpsert, useSearch } from "@cool-vue/crud";
import { useCool } from "/@/cool";
import { useI18n } from "vue-i18n";
import { Plugins } from "/#/crud";
import { reactive } from "vue";

const { service } = useCool();
const { t } = useI18n();

// 选项
const options = reactive({
	level: [
		{ label: t("总部"), value: 0 },
		{ label: t("省级"), value: 1 },
		{ label: t("门店"), value: 2 },
		// { label: t("三级"), value: 3 },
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
			label: t("名称"),
			prop: "name",
			component: { name: "el-input", props: { clearable: true } },
			span: 12,
			required: true,
		},
		{
			label: t("级别"),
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
			label: t("状态"),
			prop: "status",
			component: { name: "el-radio-group", options: options.status },
			value: 1,
			required: true,
		},
		{
			label: t("地址"),
			prop: "address",
			component: { name: "el-input", props: { clearable: true } },
			span: 12,
		},
		{
			label: t("电话"),
			prop: "phone",
			component: { name: "el-input", props: { clearable: true } },
			span: 12,
		},
		{
			label: t("邮箱"),
			prop: "email",
			component: { name: "el-input", props: { clearable: true } },
			span: 12,
		},
		{
			label: t("联系人"),
			prop: "contact",
			component: { name: "el-input", props: { clearable: true } },
			span: 12,
		},
		{
			label: t("法人"),
			prop: "legalPerson",
			component: { name: "el-input", props: { clearable: true } },
			span: 12,
		},
		{
			label: t("法人身份证"),
			prop: "legalPersonIdCard",
			component: { name: "el-input", props: { clearable: true } },
			span: 12,
		},
		{
			label: t("营业执照"),
			prop: "businessLicense",
			component: {
				name: "cl-upload",
				props: {
					limit: 1,
					listType: "picture-card"
				}
			},
			span: 12,
		},
		{
			label: t("企业认证码"),
			prop: "enterpriseCode",
			component: {
				name: "el-input",
				props: {
					clearable: true,
					maxlength: 20,
					showWordLimit: true
				}
			},
			span: 12,
		},
		{
			label: t("选择上级"),
			prop: "parentId",
			component: {
				name: "cl-select",
				props: {
					tree: true,
					current: true,
					labelKey: "name",
					valueKey: "id",
					checkStrictly: true,
				},
			},
			span: 12,
		},
		{
			label: t("代理品牌"),
			prop: "brandIds",
			component: {
				name: "el-select",
				props: {
					multiple: true,
					clearable: true,
				},
				options: [],
				// options: {
				// 	label: "name",
				// 	value: "id"
				// }
			},
			span: 12,
		}
	],
	async onOpened(data) {
		//从后端拿到 brands
		const brands = await service.brand.brand.list({ pageSize: 1000 });
		Upsert.value.setOptions("brandIds", brands.map((x) => ({ label: x.name, value: x.id })));
	},
});

// cl-table
const Table = useTable({
	columns: [
		{ type: "selection" },
		{ label: t("名称"), prop: "name", minWidth: 140, align: "left" },
		// { label: t("上级"), prop: "parentName", minWidth: 140 },
		{ label: t("级别"), prop: "level", minWidth: 100, dict: options.level },
		{ label: t("联系人"), prop: "contact", minWidth: 100 },
		{
			label: t("状态"),
			prop: "status",
			minWidth: 80,
			dict: options.status,
		},
		{
			label: t("营业执照"),
			prop: "businessLicense",
			minWidth: 100,
			component: {
				name: "cl-image",
				props: {
					preview: true,
					size: 50
				}
			}
		},
		{ label: t("企业认证码"), prop: "enterpriseCode", minWidth: 120 },
		{
			label: t("代理品牌"),
			prop: "brands",
			minWidth: 150,
			component: {
				name: "cl-tags",
				props: {
					ellipsis: true,
				}
			}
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
		{
			type: "op",
			width: 250,
			buttons: [
				{
					label: t("新增"),
					hidden: !service.dealer.dealer._permission?.add,
					type: "success",
					onClick: ({ scope }) => {
						Crud.value?.rowAppend({ parentId: scope.row.id });
					},
				},
				"edit",
				"delete",
			],
		},
	],
	plugins: [Plugins.Table.toTree()],
});

// cl-search
const Search = useSearch();

// cl-crud
const Crud = useCrud(
	{
		service: service.dealer.dealer,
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
