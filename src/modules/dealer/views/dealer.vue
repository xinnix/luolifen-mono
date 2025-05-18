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
			<cl-table ref="Table">
				<template #column-brandIds="{ scope }">
					<div class="flex gap-1">
						<el-tag v-for="brand in scope.row.brandIds" :key="brand" size="small" effect="light">
							{{brandList.find(x => x.id === Number(brand))?.name}}
						</el-tag>
					</div>
				</template>
			</cl-table>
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
import { onMounted, reactive, ref } from "vue";
import { useUserStore } from "/@/modules/base/store/user";
const { service } = useCool();
const { t } = useI18n();
const brandList = ref([]);
const curUserDealer = ref();
const user = useUserStore();
// 选项
const options = reactive({
	level: [
		{ label: t("总部"), value: 0 },
		{ label: t("地区"), value: 1 },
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
				props: { min: 1 },
				options: options.level.filter((x) => x.value !== 0),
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

		// {
		// 	label: t("邮箱"),
		// 	prop: "email",
		// 	component: { name: "el-input", props: { clearable: true } },
		// 	span: 12,
		// },
		{
			label: t("联系人"),
			prop: "contact",
			component: { name: "el-input", props: { clearable: true } },
			span: 12,
		},
		{
			label: t("电话"),
			prop: "phone",
			component: { name: "el-input", props: { clearable: true } },
			span: 12,
		},

		// {
		// 	label: t("营业执照"),
		// 	prop: "businessLicense",
		// 	component: {
		// 		name: "cl-upload",
		// 		props: {
		// 			limit: 1,
		// 			listType: "picture-card"
		// 		}
		// 	},
		// 	span: 12,
		// },

		// {
		// 	label: t("选择上级"),
		// 	prop: "parentId",
		// 	component: {
		// 		name: "cl-select",
		// 		props: {
		// 			tree: true,
		// 			labelKey: "name",
		// 			valueKey: "id",
		// 			checkStrictly: true,
		// 		}
		// 	},
		// 	span: 12,
		// },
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

			},
			span: 12,
		}
	],
	async onOpened(data) {
		//从后端拿到 brands
		brandList.value = await service.brand.brand.list({
			status: 1
		});
		console.log(curUserDealer.value.brandIds);
		Upsert.value.setOptions("brandIds", curUserDealer.value.brandIds.map(x => {
			console.log(x);
			return { label: brandList.value.find(y => y.id + '' === x)?.name, value: x }
		}));
	},
});

// cl-table
const Table = useTable({
	columns: [
		{ type: "selection" },
		{ label: t("名称"), prop: "name", minWidth: 240, align: "left" },
		// { label: t("上级"), prop: "parentName", minWidth: 140 },
		{ label: t("级别"), prop: "level", minWidth: 100, dict: options.level },
		{ label: t("联系人"), prop: "contact", minWidth: 100 },
		{ label: t("电话"), prop: "phone", minWidth: 100 },
		{ label: t("状态"), prop: "status", minWidth: 80, dict: options.status },
		{
			label: t("代理品牌"),
			prop: "brandIds",
			minWidth: 150,
			// formatter(row) {
			// 	if (row.brandIds) {
			// 		const brandIds = row.brandIds.split(",");
			// 		return brandList.value.filter((x: any) => brandIds.includes(x.id + "")).map((x: any) => x.name).join(",");
			// 	}
			// 	return "";
			// },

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
	plugins: [Plugins.Table.toTree({
		lazy: true,
		onRefresh: async (params) => {
			return await service.dealer.dealer.getChildrenDealers({
				dealerId: user.info?.dealerId,

			});
		}
	})],
});

// cl-search
const Search = useSearch();

// cl-crud
const Crud = useCrud(
	{
		service: service.dealer.dealer,
	},
	(app) => {
		app.refresh({});
	},
);
onMounted(async () => {
	console.log('mounted');
	brandList.value = await service.brand.brand.list();
	curUserDealer.value = await service.dealer.dealer.info({
		id: user.info?.dealerId
	});
	console.log(curUserDealer.value);

});

// 刷新
function refresh(params?: any) {
	Crud.value?.refresh(params);
}
</script>
