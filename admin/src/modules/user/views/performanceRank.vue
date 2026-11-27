<template>
	<cl-crud ref="Crud">
		<cl-row>
			<!-- 刷新按钮 -->
			<cl-refresh-btn />
			<!-- 新增按钮 -->
			<!-- <cl-add-btn /> -->
			<!-- 删除按钮 -->
			<!-- <cl-multi-delete-btn /> -->
			<!-- 导出按钮 -->
			<cl-export-btn :columns="Table?.columns" :data="onExportData" />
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
	</cl-crud>
</template>

<script lang="ts" setup>
defineOptions({
	name: "user-performance-rank",
});

import { useCrud, useTable, useSearch } from "@cool-vue/crud";
import { useCool } from "/@/cool";
import { useI18n } from "vue-i18n";

const { service } = useCool();
const { t } = useI18n();

// cl-table
const Table = useTable({
	columns: [
		{
			label: t("排名"),
			prop: "rank",
			minWidth: 80,
			formatter(row: any, column, value, index: number) {
				console.log(row);
				console.log(index);
				return index + 1;
			}
		},
		{ label: t("扫码美导"), prop: "guideName", minWidth: 120 },
		{ label: t("美导编码"), prop: "guideCode", minWidth: 120 },
		{ label: t("所属经销商"), prop: "dealerName", minWidth: 120 },
		{
			label: t("业绩数量"),
			prop: "performanceCount",
			minWidth: 120,
			sortable: "custom"
		},


	],
});

// cl-search
const Search = useSearch({
	items: [
		{
			label: t("美导名称"),
			prop: "guideName",
			component: { name: "el-input", props: { clearable: true, placeholder: "请输入美导名称" } },
		},
		{
			label: t("美导编号"),
			prop: "guideCode",
			component: { name: "el-input", props: { clearable: true, placeholder: "请输入美导编号" } },
		},
		{
			label: t("经销商"),
			prop: "dealerName",
			component: { name: "el-input", props: { clearable: true, placeholder: "请输入经销商名称" } },
		},
		{
			label: t("时间范围"),
			prop: "timeRange",
			component: {
				name: "el-date-picker",
				props: {
					type: "datetimerange",
					rangeSeparator: "至",
					startPlaceholder: "开始时间",
					endPlaceholder: "结束时间",
					clearable: true,
					format: "YYYY-MM-DD",
					valueFormat: "YYYY-MM-DD"
				}
			},
		}

	],
});

// cl-crud
const Crud = useCrud(
	{
		service: service.user.performanceRank,
	},
	(app) => {
		app.refresh();
	},
);

// 刷新
function refresh(params?: any) {
	Crud.value?.refresh(params);
}

// cl-export-btn 导出：业绩排行按美导聚合，服务端 page 每页上限 100，循环取全量
async function onExportData() {
	const all: any[] = [];
	const size = 100;
	const base: any = {
		guideName: Crud.value?.params?.guideName,
		guideCode: Crud.value?.params?.guideCode,
		dealerName: Crud.value?.params?.dealerName,
		timeRange: Crud.value?.params?.timeRange
	};
	for (let page = 1; ; page++) {
		const res = await service.user.performanceRank.page({ ...base, page, size });
		const list = res.list || [];
		all.push(...list);
		const total = res.pagination?.total || 0;
		if (list.length < size || all.length >= total) break;
	}
	// 排名列按聚合结果顺序补序号
	return all.map((item: any, index: number) => ({
		...item,
		rank: index + 1
	}));
}

</script>
