<template>
	<cl-select-table
		v-model="value"
		:title="t('选择门店')"
		:service="service.dealer.dealer"
		:columns="columns"
		:multiple="false"
		:dict="{ text: 'name', value: 'id' }"
		pickerType="text"
		:query-params="{ isStore: 1, status: 1 }"
	/>
</template>

<script setup lang="ts">
defineOptions({
	name: "user-store-select",
});

import { useCool } from "/@/cool";
import { useI18n } from "vue-i18n";
import { CrudProps } from "/#/crud";
import { ref, useModel } from "vue";

const props = defineProps({
	...CrudProps,
	modelValue: null,
});

const { service } = useCool();
const { t } = useI18n();

const value = useModel(props, "modelValue");

const columns = ref([
	{ label: t("门店名称"), prop: "name", minWidth: 140 },
	{ label: t("门店编号"), prop: "dealerCode", minWidth: 120 },
	{
		label: t("地址"),
		prop: "address",
		showOverflowTooltip: true,
		minWidth: 200,
	},
	{ label: t("联系人"), prop: "contact", minWidth: 140 },
	{ label: t("联系电话"), prop: "phone", minWidth: 140 },
]);
</script>