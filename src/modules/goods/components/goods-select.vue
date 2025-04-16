<template>
	<cl-select-table
		v-model="value"
		:title="t('选择商品信息')"
		:service="service.goods.goods"
		:columns="columns"
		:multiple="multiple"
		:dict="{ img: 'pic', text: 'name' }"
		pickerType="default"
	/>
</template>

<script setup lang="ts">
defineOptions({
	name: "goods-goods-select",
});

import { useCool } from "/@/cool";
import { useI18n } from "vue-i18n";
import { CrudProps } from "/#/crud";
import { reactive, ref, useModel } from "vue";

const props = defineProps({
	...CrudProps,
	modelValue: null,
	multiple: Boolean,
});

const { service } = useCool();
const { t } = useI18n();

const value = useModel(props, "modelValue");

// 选项
const options = reactive({
	payType: [
		{ label: t("积分兑换"), value: 0 },
		{ label: t("现金购买"), value: 1 },
		{ label: t("混合支付"), value: 2 },
	],
	status: [
		{ label: t("禁用"), value: 0, type: "danger" },
		{ label: t("启用"), value: 1, type: "success" },
	],
});

const columns = ref([
	{ label: t("名称"), prop: "name", minWidth: 140 },
	{ label: t("价格"), prop: "price", minWidth: 140, sortable: "custom" },
	{ label: t("积分值"), prop: "integral", minWidth: 140, sortable: "custom" },
	{ label: t("库存量"), prop: "stock", minWidth: 140, sortable: "custom" },
	{
		label: t("描述"),
		prop: "description",
		showOverflowTooltip: true,
		minWidth: 200,
	},
	{
		label: t("主图"),
		prop: "pic",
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
		dict: options.status,
	},
]);
</script>
