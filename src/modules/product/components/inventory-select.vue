<template>
	<cl-select-table
		v-model="value"
		:title="t('选择库存信息')"
		:service="service.product.inventory"
		:columns="columns"
		:multiple="multiple"
		:dict="{ text: 'name' }"
		pickerType="text"
	/>
</template>

<script setup lang="ts">
defineOptions({
	name: "product-inventory-select",
});

import { useCool } from "/@/cool";
import { useI18n } from "vue-i18n";
import { CrudProps } from "/#/crud";
import { ref, useModel } from "vue";

const props = defineProps({
	...CrudProps,
	modelValue: null,
	multiple: Boolean,
});

const { service } = useCool();
const { t } = useI18n();

const value = useModel(props, "modelValue");

const columns = ref([
	{ label: t("名称"), prop: "name", minWidth: 140 },
	{ label: t("规格"), prop: "specification", minWidth: 140 },
	{ label: t("数量"), prop: "quantity", minWidth: 140, sortable: "custom" },
	{ label: t("单位"), prop: "unit", minWidth: 140 },
	{
		label: t("成本价"),
		prop: "costPrice",
		minWidth: 140,
		sortable: "custom",
	},
	{
		label: t("销售价"),
		prop: "sellingPrice",
		minWidth: 140,
		sortable: "custom",
	},
	{
		label: t("入库日期"),
		prop: "stockInDate",
		minWidth: 140,
		sortable: "custom",
		component: { name: "cl-date-text", props: { format: "YYYY-MM-DD" } },
	},
	{ label: t("供应商"), prop: "supplier", minWidth: 140 },
	{ label: t("存放位置"), prop: "location", minWidth: 140 },
	{
		label: t("最低库存量"),
		prop: "minStockQuantity",
		minWidth: 140,
		sortable: "custom",
	},
]);
</script>
