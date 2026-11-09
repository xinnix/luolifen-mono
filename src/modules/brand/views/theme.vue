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
			<cl-table ref="Table">
				<!-- 主色 -->
				<template #column-primaryColor="{ scope }">
					<div class="color-cell">
						<span class="color-swatch" :style="{ background: scope.row.primaryColor }" />
						<span>{{ scope.row.primaryColor }}</span>
					</div>
				</template>
				<!-- 渐变预览（与小程序主 CTA 同公式） -->
				<template #column-gradientPreview="{ scope }">
					<span
						class="gradient-pill"
						:style="{
							background: `linear-gradient(135deg, ${scope.row.primaryColor} 0%, ${scope.row.primaryColorDark} 100%)`,
						}"
					>
						预览
					</span>
				</template>
				<!-- 积分数字色 -->
				<template #column-points="{ scope }">
					<div class="color-cell">
						<span class="color-swatch" :style="{ background: scope.row.points }" />
						<span :style="{ color: scope.row.points }">{{ scope.row.points }}</span>
					</div>
				</template>
			</cl-table>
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
	name: "brand-theme",
});

import { useCrud, useTable, useUpsert, useSearch } from "@cool-vue/crud";
import { useCool } from "/@/cool";
import { useI18n } from "vue-i18n";
import { ref } from "vue";

const { service } = useCool();
const { t } = useI18n();

// 编辑态禁止改 code（code 被品牌引用，改动会使映射悬空）
const codeDisabled = ref(false);

// 色板取色器公共配置
function colorItem(label: string, prop: string) {
	return {
		label: t(label),
		prop,
		span: 12,
		component: { name: "el-color-picker", props: { showAlpha: false } },
		required: true,
	};
}

// cl-upsert
const Upsert = useUpsert({
	items: [
		{
			label: t("主题名称"),
			prop: "name",
			span: 12,
			component: { name: "el-input", props: { clearable: true } },
			required: true,
		},
		{
			label: t("主题编码"),
			prop: "code",
			span: 12,
			component: {
				name: "el-input",
				props: {
					clearable: true,
					disabled: codeDisabled,
					placeholder: t("如 gelinruo，创建后不可修改"),
				},
			},
			required: true,
		},
		colorItem("主色", "primaryColor"),
		colorItem("主色深端", "primaryColorDark"),
		colorItem("主色浅端", "primaryColorLight"),
		colorItem("主色浅底", "primaryBg"),
		colorItem("主色浅底描边", "primaryBorder"),
		colorItem("积分数字色", "points"),
		{
			label: t("排序"),
			prop: "sortOrder",
			span: 12,
			// valueOnClear: 0 —— 清空输入提交 0（列 NOT NULL，清空提交 null 会在严格模式下报 1048）
			component: {
				name: "el-input-number",
				props: { min: 0, max: 999, valueOnClear: 0 },
			},
		},
		{
			label: t("状态"),
			prop: "status",
			span: 12,
			flex: false,
			component: {
				name: "el-switch",
				props: { activeValue: 1, inactiveValue: 0 },
			},
		},
	],
	onOpened(method) {
		codeDisabled.value = method === "update";
	},
});

// cl-table
const Table = useTable({
	columns: [
		{ type: "selection" },
		{ label: t("主题名称"), prop: "name", minWidth: 120 },
		{ label: t("主题编码"), prop: "code", minWidth: 120 },
		{ label: t("主色"), prop: "primaryColor", minWidth: 140 },
		{ label: t("渐变预览"), prop: "gradientPreview", minWidth: 120 },
		{ label: t("积分数字色"), prop: "points", minWidth: 140 },
		{
			label: t("排序"),
			prop: "sortOrder",
			minWidth: 80,
			sortable: "custom",
		},
		{
			label: t("状态"),
			prop: "status",
			minWidth: 100,
			component: { name: "cl-switch" },
		},
		{
			label: t("创建时间"),
			prop: "createTime",
			minWidth: 170,
			component: { name: "cl-date-text" },
		},
		{
			label: t("更新时间"),
			prop: "updateTime",
			minWidth: 170,
			sortable: "custom",
			component: { name: "cl-date-text" },
		},
		{ type: "op", align: "left", headerAlign: "left", buttons: ["edit", "delete"] },
	],
});

// cl-search
const Search = useSearch();

// cl-crud
const Crud = useCrud(
	{
		service: service.brand.theme,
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

<style lang="scss" scoped>
.color-cell {
	display: flex;
	align-items: center;
	gap: 8px;

	.color-swatch {
		display: inline-block;
		width: 18px;
		height: 18px;
		border-radius: 4px;
		border: 1px solid #e8e4e0;
	}
}

.gradient-pill {
	display: inline-flex;
	align-items: center;
	justify-content: center;
	height: 28px;
	padding: 0 14px;
	border-radius: 14px;
	color: #fff;
	font-size: 12px;
}
</style>
