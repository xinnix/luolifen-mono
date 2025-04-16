<template>
	<cl-select-table
		v-model="value"
		:title="t('选择积分活动')"
		:service="service.points.activity"
		:columns="columns"
		:multiple="multiple"
		:dict="{ text: 'activityname' }"
		pickerType="text"
	/>
</template>

<script setup lang="ts">
defineOptions({
	name: "points-activity-select",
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
	activityStatus: [
		{ label: t("未开始"), value: 0 },
		{ label: t("进行中"), value: 1 },
		{ label: t("已结束"), value: 2 },
	],
});

const columns = ref([
	{ label: t("昵称"), prop: "creatorName", minWidth: 140 },
	{ label: t("活动名称"), prop: "activityName", minWidth: 140 },
	{
		label: t("开始时间"),
		prop: "startTime",
		minWidth: 170,
		sortable: "custom",
		component: { name: "cl-date-text" },
	},
	{
		label: t("结束时间"),
		prop: "endTime",
		minWidth: 170,
		sortable: "custom",
		component: { name: "cl-date-text" },
	},
	{
		label: t("活动状态"),
		prop: "activityStatus",
		minWidth: 120,
		dict: options.activityStatus,
	},
	{ label: t("适用经销商ID集合"), prop: "dealerIds", minWidth: 120 },
	{ label: t("创建人"), prop: "creatorId", minWidth: 140 },
	{
		label: t("备注"),
		prop: "remark",
		showOverflowTooltip: true,
		minWidth: 200,
	},
]);
</script>
