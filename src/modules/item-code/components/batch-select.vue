<template>
	<cl-select-table
		v-model="value"
		:title="t('选择码批次')"
		:service="service.item - code.batch"
		:columns="columns"
		:multiple="multiple"
		:dict="{ text: 'operatorname' }"
		pickerType="text"
	/>
</template>

<script setup lang="ts">
defineOptions({
	name: "item-code-batch-select",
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
	{ label: t("用户名"), prop: "operatorName", minWidth: 140 },
	{ label: t("品牌ID"), prop: "brandId", minWidth: 120 },
	{ label: t("产品类型ID"), prop: "productTypeId", minWidth: 120 },
	{
		label: t("生成数量"),
		prop: "generateQuantity",
		minWidth: 140,
		sortable: "custom",
	},
	{
		label: t("生成时间"),
		prop: "generateTime",
		minWidth: 170,
		sortable: "custom",
		component: { name: "cl-date-text" },
	},
	{ label: t("操作人ID"), prop: "operatorId", minWidth: 120 },
]);
</script>
