<template>
	<div class="store-select">
		<cl-select-table
			v-model="value"
			:title="t('选择门店')"
			:service="service.dealer.dealer"
			:columns="columns"
			:multiple="false"
			:dict="{ text: 'name', value: 'id' }"
			pickerType="text"
			:query-params="{ isStore: 1, status: 1 }"
			:disabled="isDisabled"
		/>
		<div v-if="locked" class="store-select__tip">
			在职美容师不可调整门店，请先办理离职，再入职时选择新门店
		</div>
	</div>
</template>

<script setup lang="ts">
defineOptions({
	name: "user-store-select",
});

import { useCool } from "/@/cool";
import { useI18n } from "vue-i18n";
import { CrudProps } from "/#/crud";
import { computed, ref, useModel } from "vue";

const props = defineProps({
	...CrudProps,
	modelValue: null,
	// 禁用（在职美容师门店不可变）
	disabled: {
		type: Boolean,
		default: false,
	},
});

const { service } = useCool();
const { t } = useI18n();

const value = useModel(props, "modelValue");

// cl-upsert 会把表单作用域通过 scope 传入；在职（status=1）美容师门店只读
const locked = computed(() => Number((props.scope as any)?.status) === 1);
const isDisabled = computed(() => Boolean(props.disabled) || locked.value);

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

<style scoped>
.store-select__tip {
	margin-top: 4px;
	font-size: 12px;
	line-height: 1.4;
	color: var(--el-color-warning);
}
</style>
