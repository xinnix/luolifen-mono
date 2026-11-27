<template>
	<cl-select-table
		v-model="value"
		:title="t('选择积分商品')"
		:service="service.points.product"
		:columns="columns"
		:multiple="multiple"
		:dict="{ img: 'productcoverimage', text: 'productname' }"
		pickerType="default"
	/>
</template>

<script setup lang="ts">
defineOptions({
	name: "points-product-select",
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
	{ label: t("商品名称"), prop: "productName", minWidth: 140 },
	{
		label: t("所需积分"),
		prop: "requiredPoints",
		minWidth: 140,
		sortable: "custom",
	},
	{
		label: t("库存数量"),
		prop: "stockQuantity",
		minWidth: 140,
		sortable: "custom",
	},
	{
		label: t("商品封面图"),
		prop: "productCoverImage",
		minWidth: 100,
		component: { name: "cl-image", props: { size: 60 } },
	},
]);
</script>
