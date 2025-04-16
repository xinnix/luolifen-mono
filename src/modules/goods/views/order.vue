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
	name: "goods-order",
});

import { useCrud, useTable, useUpsert, useSearch } from "@cool-vue/crud";
import { useCool } from "/@/cool";
import { useI18n } from "vue-i18n";
import { reactive } from "vue";
import GoodsSelect from "/$/goods/components/goods-select.vue";
import UserSelect from "/$/user/components/user-select.vue";

const { service } = useCool();
const { t } = useI18n();

// 选项
const options = reactive({
	payType: [
		{ label: t("积分兑换"), value: 0 },
		{ label: t("现金购买"), value: 1 },
		{ label: t("混合支付"), value: 2 },
	],
	orderStatus: [
		{ label: t("待支付"), value: 0 },
		{ label: t("已支付"), value: 1 },
		{ label: t("已发货"), value: 2 },
		{ label: t("已完成"), value: 3 },
		{ label: t("已取消"), value: 4 },
	],
});

// cl-upsert
const Upsert = useUpsert({
	items: [
		{
			label: t("选择商品"),
			prop: "goodsId",
			component: { vm: GoodsSelect },
			span: 12,
			required: true,
		},
		{
			label: t("选择用户"),
			prop: "userId",
			component: { vm: UserSelect },
			required: true,
		},
		{
			label: t("支付方式"),
			prop: "payType",
			component: { name: "el-checkbox-group", options: options.payType },
			required: true,
		},
		{
			label: t("使用积分值"),
			prop: "useIntegral",
			hook: "number",
			component: { name: "el-input-number", props: { min: 0 } },
			span: 12,
			required: true,
		},
		{
			label: t("实付金额"),
			prop: "realPrice",
			hook: "number",
			component: { name: "el-input-number", props: { min: 0 } },
			span: 12,
			required: true,
		},
		{
			label: t("订单状态"),
			prop: "orderStatus",
			component: {
				name: "cl-select",
				props: { options: options.orderStatus },
			},
			value: 0,
			span: 12,
			required: true,
		},
		{
			label: t("发货时间"),
			prop: "deliveryTime",
			component: {
				name: "el-date-picker",
				props: { type: "datetime", valueFormat: "YYYY-MM-DD HH:mm:ss" },
			},
			span: 12,
		},
		{
			label: t("收货时间"),
			prop: "receivingTime",
			component: {
				name: "el-date-picker",
				props: { type: "datetime", valueFormat: "YYYY-MM-DD HH:mm:ss" },
			},
			span: 12,
		},
		{
			label: t("物流单号"),
			prop: "logisticsNumber",
			component: { name: "el-input", props: { clearable: true } },
			span: 12,
		},
	],
});

// cl-table
const Table = useTable({
	columns: [
		{ type: "selection" },
		{ label: t("昵称"), prop: "userName", minWidth: 140 },
		{ label: t("名称"), prop: "goodsName", minWidth: 140 },
		{
			label: t("支付方式"),
			prop: "payType",
			minWidth: 120,
			dict: options.payType,
		},
		{
			label: t("使用积分值"),
			prop: "useIntegral",
			minWidth: 140,
			sortable: "custom",
		},
		{
			label: t("实付金额"),
			prop: "realPrice",
			minWidth: 140,
			sortable: "custom",
		},
		{
			label: t("订单状态"),
			prop: "orderStatus",
			minWidth: 120,
			dict: options.orderStatus,
		},
		{
			label: t("发货时间"),
			prop: "deliveryTime",
			minWidth: 170,
			sortable: "custom",
			component: { name: "cl-date-text" },
		},
		{
			label: t("收货时间"),
			prop: "receivingTime",
			minWidth: 170,
			sortable: "custom",
			component: { name: "cl-date-text" },
		},
		{ label: t("物流单号"), prop: "logisticsNumber", minWidth: 140 },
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
		service: service.goods.order,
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
