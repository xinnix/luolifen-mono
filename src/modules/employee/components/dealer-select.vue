<template>
	<cl-select-table
		v-model="value"
		:title="t('选择经销商')"
		:service="service.employee.dealer"
		:columns="columns"
		:multiple="multiple"
		:dict="{ text: 'name' }"
		pickerType="text"
	/>
</template>

<script setup lang="ts">
defineOptions({
	name: "employee-dealer-select",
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
	{
		label: t("地址"),
		prop: "address",
		showOverflowTooltip: true,
		minWidth: 200,
	},
	{ label: t("联系人"), prop: "contactPerson", minWidth: 140 },
	{ label: t("联系电话"), prop: "contactPhone", minWidth: 140 },
]);
</script>
