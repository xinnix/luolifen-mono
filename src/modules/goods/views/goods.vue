<template>
	<cl-crud ref="Crud">
		<cl-row>
			<!-- 刷新按钮 -->
			<cl-refresh-btn />
			<!-- 新增按钮 -->
			<cl-add-btn />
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
	name: "goods-goods",
});

import { useCrud, useTable, useUpsert, useSearch } from "@cool-vue/crud";
import { useCool } from "/@/cool";
import { useI18n } from "vue-i18n";
import { onMounted, reactive, ref } from "vue";

const { service } = useCool();
const { t } = useI18n();
const brandOptions = ref([]);
const selectedBrandId = ref(1);
const selectedStatus = ref(1);

// 选项
const options = reactive({
	payType: [
		{ label: t("积分兑换"), value: 0 },
		// { label: t("现金购买"), value: 1 },
		// { label: t("混合支付"), value: 2 },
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
			label: t("所属品牌"),
			prop: "brandId",
			component: {
				name: "el-select",
				options: [],
			},
			required: true,
		},
		{
			label: t("展示价格"),
			prop: "price",
			hook: "number",
			component: { name: "el-input-number", props: { min: 0 } },
			span: 12,
			required: true,
		},
		{
			label: t("兑换积分"),
			prop: "costPoints",
			hook: "number",
			component: { name: "el-input-number", props: { min: 0 } },
			span: 12,
			hidden({ scope }) {
				return scope.payType !== 0;
			},
		},
		{
			label: t("兑换现金"),
			prop: "costCash",
			hook: "number",
			component: { name: "el-input-number", props: { min: 0 } },
			span: 12,
			hidden({ scope }) {
				return scope.payType !== 1;
			},
		},
		{
			label: t("派发类型"),
			prop: "sendType",
			component: {
				name: "el-select",
				options: [
					{ label: t("自提"), value: 0 },
					{ label: t("邮寄"), value: 1 },
				],
			},
			value: 0,
		},
		// {
		// 	label: t("核销卡卷"),
		// 	prop: "couponId",
		// 	component: {
		// 		name: "el-select",
		// 		options: [],
		// 	},
		// },
		// {
		// 	label: t("库存量"),
		// 	prop: "stock",
		// 	hook: "number",
		// 	component: { name: "el-input-number", props: { min: 0 } },
		// 	span: 12,
		// 	required: true,
		// },
		{
			label: t("描述"),
			prop: "description",
			component: {
				name: "el-input",
				props: { type: "textarea", rows: 4 },
			},
		},
		{ label: t("主图"), prop: "mainPic", component: { name: "cl-upload" } },
		// { label: t("方图"), prop: "squarePic", component: { name: "cl-upload" } },
		{ label: t("详情图"), prop: "detailPic", component: { name: "cl-upload" } },
		{
			label: t("支付方式"),
			prop: "payType",
			component: {
				name: "el-radio-group",
				options: options.payType,
			},
			value: 0,
			required: true,
		},

	],
	onOpen() {

		service.brand.brand.list().then((res) => {

			Upsert.value.setOptions("brandId", res.map((item) => ({
				label: item.name,
				value: item.id,
			})));
		});
		service.coupon.coupon.list().then((res) => {
			Upsert.value.setOptions("couponId", res.map((item) => ({
				label: item.name,
				value: item.id,
			})));
		});
	},
});

// cl-table
const Table = useTable({
	columns: [
		{ type: "selection" },
		{ label: t("名称"), prop: "name", minWidth: 140 },
		{
			label: t("描述"),
			prop: "description",
			showOverflowTooltip: true,
			minWidth: 200,
		},
		{ label: t("所属品牌"), prop: "brandName", minWidth: 140 },
		{ label: t("展示价格"), prop: "price", minWidth: 140, sortable: "custom" },
		{
			label: t("兑换积分"),
			prop: "costPoints",
			minWidth: 140,
			sortable: "custom",
		},
		{
			label: t("库存量"),
			prop: "stock",
			minWidth: 140,
			sortable: "custom",
		},

		{
			label: t("主图"),
			prop: "mainPic",
			minWidth: 100,
			component: { name: "cl-image", props: { size: 60 } },
		},
		{
			label: t("支付方式"),
			prop: "payType",
			minWidth: 120,
			dict: options.payType,
		},
		{
			label: t("启用状态"),
			prop: "status",
			minWidth: 120,
			component: { name: "cl-switch" },
		},
		// {
		// 	label: t("是否精选"),
		// 	prop: "isRecommend",
		// 	minWidth: 120,
		// 	component: { name: "cl-switch" },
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
const Search = useSearch({
	//品牌筛选
	items: [
		{
			label: t("品牌"),
			prop: "brandId",
			value: selectedBrandId,
			component: {
				name: "el-select", options: brandOptions.value, clearable: true, props: {
					onChange(val) {
						selectedBrandId.value = val
						refresh({ brandId: val });
					}
				}
			},
		},
		{
			label: t("状态"),
			prop: "status",
			value: selectedStatus,
			component: {
				name: "el-select", options: options.status, clearable: true, props: {
					onChange(val) {
						selectedStatus.value = val
						refresh({ status: val });
					}
				},

			},
		},
	],

});

// cl-crud
const Crud = useCrud(
	{
		service: service.goods.goods,
	},
	(app) => {
		app.refresh({
			brandId: selectedBrandId.value,
			status: selectedStatus.value,
		});
	},
);

// 刷新
function refresh(params?: any) {
	Crud.value?.refresh(params);
}

onMounted(() => {
	service.brand.brand.list().then((res) => {
		brandOptions.value = res.map((item) => ({
			label: item.name,
			value: item.id,
		}));
		Search.value.setOptions("brandId", brandOptions.value);
	});
});
</script>
