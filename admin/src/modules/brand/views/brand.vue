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
				<!-- 主题（色点 + 名称） -->
				<template #column-themeCode="{ scope }">
					<div v-if="scope.row.themeCode && themeMap[scope.row.themeCode]" class="theme-cell">
						<span
							class="theme-dot"
							:style="{ background: themeMap[scope.row.themeCode].primaryColor }"
						/>
						<span>{{ themeMap[scope.row.themeCode].name }}</span>
					</div>
					<span v-else class="theme-default">默认主题</span>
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
	name: "brand-brand",
});

import { useCrud, useTable, useUpsert, useSearch } from "@cool-vue/crud";
import { useCool } from "/@/cool";
import { useI18n } from "vue-i18n";
import { onMounted, reactive, ref } from "vue";

const { service } = useCool();
const { t } = useI18n();

// 主题下拉选项（brand_theme，code 唯一）
const themeOptions = ref<any[]>([]);
const themeMap = ref<Record<string, any>>({});

onMounted(async () => {
	try {
		const list = await service.brand.theme.list({
			page: 1,
			size: 100,
			order: "sortOrder",
		});
		themeOptions.value = (list || []).map((x: any) => ({
			label: x.name,
			value: x.code,
		}));
		const map: Record<string, any> = {};
		for (const x of list || []) map[x.code] = x;
		themeMap.value = map;
	} catch (err) {
		console.error("加载品牌主题列表失败", err);
	}
});

// 选项
const options = reactive({
	status: [
		{ label: t("禁用"), value: 0, type: "danger" },
		{ label: t("启用"), value: 1, type: "success" },
	],
});

// cl-upsert
const Upsert = useUpsert({
	items: [
		{
			label: t("名称"),
			prop: "name",
			component: { name: "el-input", props: { clearable: true } },
			span: 12,
			required: true,
		},
		{ label: t("Logo"), prop: "logo", component: { name: "cl-upload" } },
		{
			label: t("成立时间"),
			prop: "foundingDate",
			component: {
				name: "el-date-picker",
				props: { type: "date", valueFormat: "YYYY-MM-DD" },
			},
			span: 12,
		},
		{
			label: t("主题"),
			prop: "themeCode",
			span: 12,
			component: {
				name: "el-select",
				props: {
					clearable: true,
					placeholder: t("选择品牌主题（清空 = 默认主题）"),
				},
				options: themeOptions,
			},
		},
		{
			label: t("描述"),
			prop: "description",
			component: {
				name: "el-input",
				props: { type: "textarea", rows: 4 },
			},
		},
		{
			label: t("码值前缀"),
			prop: "codePrefix",
			component: {
				name: "el-input",
				props: {
					maxlength: 1,
					uppercase: true,
					onInput: (val) => {
						// 只允许输入大写字母
						return val.replace(/[^A-Z]/g, '');
					}
				}
			},
			rules: {
				required: true,
				message: "请输入一个英文大写字母",
				pattern: /^[A-Z]$/
			}
		},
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

	],
});

// cl-table
const Table = useTable({
	columns: [
		{ type: "selection" },
		{ label: t("名称"), prop: "name", minWidth: 140 },
		{
			label: t("Logo"),
			prop: "logo",
			minWidth: 100,
			component: { name: "cl-image", props: { size: 60 } },
		},
		{
			label: t("成立时间"),
			prop: "foundingDate",
			minWidth: 140,
			sortable: "custom",
			component: {
				name: "cl-date-text",
				props: { format: "YYYY-MM-DD" },
			},
		},
		{
			label: t("描述"),
			prop: "description",
			showOverflowTooltip: true,
			minWidth: 200,
		},
		{
			label: t("码值前缀"),
			prop: "codePrefix",
			minWidth: 80,
		},
		{
			label: t("排序"),
			prop: "sortOrder",
			minWidth: 80,
			sortable: "custom",
		},
		{
			label: t("主题"),
			prop: "themeCode",
			minWidth: 120,
		},
		{
			label: t("状态"),
			prop: "status",
			minWidth: 120,
			component: { name: "cl-switch" },
		},
		{
			label: t("创建时间"),
			prop: "createTime",
			minWidth: 170,
			sortable: "desc",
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
		service: service.brand.brand,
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
.theme-cell {
	display: flex;
	align-items: center;
	gap: 8px;

	.theme-dot {
		display: inline-block;
		width: 14px;
		height: 14px;
		border-radius: 50%;
		border: 1px solid #e8e4e0;
	}
}

.theme-default {
	color: #999;
}
</style>
