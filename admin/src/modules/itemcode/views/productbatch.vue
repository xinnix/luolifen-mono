<template>
	<cl-crud ref="Crud">
		<cl-row>
			<cl-refresh-btn />
			<cl-add-btn />
			<cl-multi-delete-btn />
			<cl-flex1 />
			<cl-search ref="Search" />
		</cl-row>

		<cl-row>
			<cl-table ref="Table">
				<!-- 检测报告缩略图 -->
				<template #column-reports="{ scope }">
					<div class="report-cell">
						<el-image
							v-for="(r, i) in reportsOf(scope.row.reports)"
							:key="i"
							:src="r.url"
							:preview-src-list="previewList(scope.row.reports)"
							:initial-index="i"
							fit="cover"
							preview-teleported
							class="report-thumb"
						/>
						<span v-if="!reportsOf(scope.row.reports).length" class="empty">--</span>
					</div>
				</template>
			</cl-table>
		</cl-row>

		<cl-row>
			<cl-flex1 />
			<cl-pagination />
		</cl-row>

		<cl-upsert ref="Upsert" />
	</cl-crud>
</template>

<script lang="ts" setup>
defineOptions({
	name: "item-code-productbatch",
});

import { useCrud, useTable, useUpsert, useSearch } from "@cool-vue/crud";
import { useCool } from "/@/cool";
import { useI18n } from "vue-i18n";
import { ref, onMounted } from "vue";
import { useUserStore } from "../../base/store/user";

const { service } = useCool();
const { t } = useI18n();
const user = useUserStore();
// 非超管（仅服务部分品牌）不允许清空品牌筛选
const brandClearable = !user.info?.brandIds?.length;

const brandList = ref<any[]>([]);

// 品牌列表加载
async function loadBrandList() {
	try {
		const res = await service.brand.brand.list({ status: 1 });
		brandList.value = res || [];
	} catch (error) {
		console.error("加载品牌列表失败:", error);
	}
}

// 按当前管理员可管理品牌过滤下拉选项（超管 / 未配置品牌 → 全部品牌）
function buildBrandOptions() {
	const userBrandIds = user.info?.brandIds;
	let opts = brandList.value.map((x: any) => ({
		label: x.name,
		value: x.id,
	}));
	if (userBrandIds && userBrandIds.length > 0) {
		opts = opts.filter((x: any) => userBrandIds.includes(String(x.value)));
	}
	return opts;
}

// 报告兼容：字符串数组或 {name,url} 数组
function reportsOf(reports: any): { name: string; url: string }[] {
	if (!Array.isArray(reports)) return [];
	return reports
		.map((r: any) => (typeof r === "string" ? { name: "", url: r } : r))
		.filter((r: any) => r?.url);
}
function previewList(reports: any): string[] {
	return reportsOf(reports).map((r) => r.url);
}

// cl-upsert
const Upsert = useUpsert({
	items: [
		{
			label: t("批次号"),
			prop: "batchNo",
			component: {
				name: "el-input",
				props: {
					clearable: true,
					placeholder: t("仅字母和数字"),
				},
			},
			span: 12,
			required: true,
			rules: [
				{
					pattern: /^[A-Za-z0-9]+$/,
					message: t("批次号只能包含字母和数字，不能包含汉字或其他字符"),
					trigger: "blur",
				},
			],
		},
		{
			label: t("品牌"),
			prop: "brandId",
			component: {
				name: "el-select",
				options: [],
				props: {
					clearable: brandClearable,
					filterable: true,
					placeholder: t("请选择品牌"),
					onChange(value: any) {
						// 切换品牌后原产品可能不属于该品牌，清空待重选（清空品牌不强制重选）
						if (value !== undefined && value !== null && value !== "") {
							Upsert.value?.setForm("productId", undefined);
						}
					},
				},
			},
			span: 12,
		},
		{
			label: t("产品"),
			prop: "productId",
			component: {
				name: "cl-select-table",
				props: {
					service: service.product.product,
					// 按当前表单所选品牌过滤产品（brandId 为空则不过滤）
					params: () => ({ brandId: Upsert.value?.getForm("brandId") }),
					// 弹窗内仅保留 产品名称 / 产品货号 搜索
					searchItems: [
						{
							label: t("产品名称"),
							prop: "name",
							component: {
								name: "el-input",
								props: { clearable: true },
							},
						},
						{
							label: t("产品货号"),
							prop: "catNumber",
							component: {
								name: "el-input",
								props: { clearable: true },
							},
						},
					],
					columns: [
						{ label: t("产品名称"), prop: "name", minWidth: 180 },
						{ label: t("产品货号"), prop: "catNumber", minWidth: 120 },
					],
					dict: { text: "name" },
					multiple: false,
					pickerType: "text",
				},
			},
			span: 12,
			required: true,
		},
		{
			label: t("检测报告"),
			prop: "reports",
			component: {
				name: "cl-upload",
				props: { type: "image", multiple: true, limit: 9 },
			},
		},
		{
			label: t("状态"),
			prop: "status",
			value: 1,
			component: { name: "cl-switch" },
			span: 12,
		},
		{
			label: t("备注"),
			prop: "remark",
			component: {
				name: "el-input",
				props: { type: "textarea", rows: 3 },
			},
		},
	],
	// 弹窗每次打开时刷新品牌选项（open 会重建表单项，onMounted 里设置会被覆盖）
	onOpened() {
		Upsert.value?.setOptions("brandId", buildBrandOptions());
	},
});

// cl-table
const Table = useTable({
	columns: [
		{ type: "selection" },
		{ label: t("批次号"), prop: "batchNo", minWidth: 140 },
		{ label: t("品牌"), prop: "brandName", minWidth: 100 },
		{ label: t("产品名称"), prop: "productName", minWidth: 140 },
		{ label: t("货号"), prop: "catNumber", minWidth: 120 },
		{ label: t("检测报告"), prop: "reports", minWidth: 200 },
		{
			label: t("状态"),
			prop: "status",
			minWidth: 100,
			component: { name: "cl-switch" },
		},
		{ label: t("备注"), prop: "remark", minWidth: 140, showOverflowTooltip: true },
		{
			label: t("创建时间"),
			prop: "createTime",
			minWidth: 170,
			sortable: "desc",
			component: { name: "cl-date-text" },
		},
		{ type: "op", buttons: ["edit", "delete"] },
	],
});

// cl-search
const Search = useSearch({
	items: [
		{
			label: t("品牌"),
			prop: "brandId",
			component: {
				name: "el-select",
				props: {
					clearable: brandClearable,
					placeholder: t("请选择品牌"),
					filterable: true,
					onChange(value: any) {
						Crud.value?.refresh({ brandId: value, page: 1 });
					},
				},
			},
			options: [],
		},
		{
			label: t("批次号"),
			prop: "batchNo",
			component: { name: "el-input", props: { clearable: true } },
		},
		{
			label: t("产品名称"),
			prop: "productName",
			component: { name: "el-input", props: { clearable: true } },
		},
	],
	async onLoad() {
		// 搜索栏品牌下拉限定在本人可管理品牌范围内
		Search.value?.setOptions("brandId", buildBrandOptions());
	},
});

// cl-crud
const Crud = useCrud(
	{
		service: service.itemcode.productbatch,
	},
	(app) => {
		app.refresh();
	},
);

function refresh(params?: any) {
	Crud.value?.refresh(params);
}

onMounted(async () => {
	await loadBrandList();
	const brandOptions = buildBrandOptions();
	// 搜索栏品牌下拉限定在本人可管理品牌范围内
	Search.value?.setOptions("brandId", brandOptions);
	// 可选品牌 ≤1 → 隐藏品牌筛选（用户不感知多品牌，数据固定该品牌）
	if (brandOptions.length <= 1) {
		Search.value?.hideItem("brandId");
	}
	if (brandOptions.length > 0) {
		Search.value?.setForm("brandId", brandOptions[0].value);
	}
	// 首次加载按默认品牌过滤
	refresh({ brandId: brandOptions[0]?.value, page: 1 });
});
</script>

<style lang="scss" scoped>
.report-cell {
	display: flex;
	flex-wrap: wrap;
	gap: 6px;

	.report-thumb {
		width: 48px;
		height: 48px;
		border-radius: 4px;
		border: 1px solid #eee;
	}

	.empty {
		color: #999;
	}
}
</style>
