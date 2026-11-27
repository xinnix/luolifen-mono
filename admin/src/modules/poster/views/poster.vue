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
			<cl-table ref="Table" />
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
	name: "poster-poster",
});

import { useCrud, useTable, useUpsert, useSearch } from "@cool-vue/crud";
import { useCool } from "/@/cool";
import { useI18n } from "vue-i18n";
import { ElMessage } from "element-plus";
import { onMounted, ref } from "vue";
import { useUserStore } from "../../base/store/user";

const { service } = useCool();
const { t } = useI18n();
const user = useUserStore();
const selectedBrand = ref<any>(null);
const brandList = ref<any[]>([]);
const brandOptions = ref<any[]>([]);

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

// 加载品牌列表
async function loadBrandList() {
	try {
		const res = await service.brand.brand.list({ status: 1 });
		brandList.value = res || [];
	} catch (error) {
		console.error("加载品牌列表失败:", error);
	}
}

// 选项配置
const options = {
	mediaType: [
		{ label: t("图片"), value: "image" },
		{ label: t("视频"), value: "video" },
		{ label: t("轮播图"), value: "carousel" },
	],
	showType: [
		{ label: t("横幅"), value: "banner" },
		{ label: t("弹窗"), value: "popup" },
		{ label: t("内嵌"), value: "embed" },
		{ label: t("浮动"), value: "float" },
	],
	status: [
		{ label: t("启用"), value: 1 },
		{ label: t("禁用"), value: 0 },
	],
};

// cl-upsert
const Upsert = useUpsert({
	items: [
		{
			label: t("标题"),
			prop: "title",
			component: {
				name: "el-input",
				props: {
					clearable: true,
					placeholder: t("请输入海报标题"),
					maxlength: 100,
					showWordLimit: true
				}
			},
			span: 24,
			required: true,
		},
		// {
		// 	label: t("媒体类型"),
		// 	prop: "type",
		// 	component: {
		// 		name: "el-select",
		// 		props: {
		// 			clearable: true,
		// 			placeholder: t("请选择媒体类型")
		// 		},
		// 		options: options.mediaType
		// 	},
		// 	span: 12,
		// 	required: true,
		// },
		// {
		// 	label: t("展示方式"),
		// 	prop: "showType",
		// 	component: {
		// 		name: "el-select",
		// 		props: {
		// 			clearable: true,
		// 			placeholder: t("请选择展示方式")
		// 		},
		// 		options: options.showType
		// 	},
		// 	span: 12,
		// 	required: true,
		// },
		{
			label: t("主图"),
			prop: "mainPic",
			component: {
				name: "cl-upload",
				props: {
					accept: "image/*",
					limit: 1,
					size: [400, 300],
					tips: t("建议尺寸：400x300px，支持jpg、png格式")
				}
			},
			span: 24,
			required: true,
		},
		{
			label: t("跳转链接"),
			prop: "link",
			component: {
				name: "el-input",
				props: {
					clearable: true,
					placeholder: t("请输入跳转链接，如：https://example.com"),
					type: "url"
				}
			},
			span: 24,
			rules: [
				{
					pattern: /^(https?:\/\/)?([\da-z\.-]+)\.([a-z\.]{2,6})([\/\w \.-]*)*\/?$/,
					message: t("请输入正确的链接格式"),
					trigger: "blur"
				}
			]
		},
		{
			label: t("排序"),
			prop: "sort",
			component: {
				name: "el-input-number",
				props: {
					min: 0,
					max: 9999,
					placeholder: t("数字越小排序越靠前")
				}
			},
			span: 12,
			value: 0,
			required: true,
		},
		// {
		// 	label: t("是否启用"),
		// 	prop: "status",
		// 	component: {
		// 		name: "el-radio-group",
		// 		options: options.status
		// 	},
		// 	span: 12,
		// 	value: 1,
		// 	required: true,
		// },
		{
			label: t("选择品牌"),
			prop: "brandId",
			component: {
				name: "el-select",
				props: {
					clearable: true,
					filterable: true,
					placeholder: t("请选择品牌")
				},
				options: [],
			},
			span: 12,
			required: true,
		},
	],
	onOpened: async () => {
		Upsert.value?.setOptions("brandId", buildBrandOptions());
	},
});

// cl-table
const Table = useTable({
	columns: [
		{ type: "selection" },
		{
			label: t("标题"),
			prop: "title",
			minWidth: 200,
		},
		{
			label: t("主图"),
			prop: "mainPic",
			minWidth: 120,
			component: {
				name: "cl-image",
				props: {
					size: 60,
					preview: true,
					fit: "cover"
				}
			}
		},

		{
			label: t("排序"),
			prop: "sort",
			minWidth: 80,
			sortable: "custom",
		},
		{
			label: t("状态"),
			prop: "status",
			minWidth: 100,
			component: {
				name: "cl-switch"
			}
		},
		{
			label: t("品牌"),
			prop: "brandId",
			minWidth: 120,
			formatter: (row: any) => {
				const b = (brandOptions.value as any[]).find(
					(x: any) => x.value === row.brandId
				);
				return b ? b.label : row.brandId ? String(row.brandId) : "-";
			},
		},
		// {
		// 	label: t("跳转链接"),
		// 	prop: "link",
		// 	minWidth: 180,
		// 	formatter: (row) => {
		// 		if (!row.link) return "-";
		// 		return row.link.length > 30 ?
		// 			row.link.substring(0, 30) + "..." :
		// 			row.link;
		// 	},
		// 	component: {
		// 		name: "el-link",
		// 		props: {
		// 			type: "primary",
		// 			href: (scope) => scope.row.link,
		// 			target: "_blank"
		// 		}
		// 	}
		// },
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
		{
			type: "op",
			align: "left",
			headerAlign: "left",
			buttons: [
				"edit",
				"delete"
			]
		},
	],
});

// cl-search
const Search = useSearch({
	items: [
		{
			label: t("所属品牌"),
			prop: "brandId",
			component: {
				name: "el-select",
				props: {
					clearable: true,
					filterable: true,
					placeholder: t("请选择品牌"),
					onChange(val: any) {
						selectedBrand.value = val;
						refresh({ brandId: val });
					},
				},
				options: [],
			},
			value: selectedBrand,
		},
		{
			label: t("标题"),
			prop: "title",
			component: {
				name: "el-input",
				props: {
					clearable: true,
					placeholder: t("请输入海报标题")
				}
			}
		}
	],
});

// cl-crud
const Crud = useCrud(
	{
		service: service.poster.poster,
	},
	(app) => {
		app.refresh();
	},
);

// 刷新
function refresh(params?: any) {
	Crud.value?.refresh(params);
}
onMounted(async () => {
	await loadBrandList();
	const opts = buildBrandOptions();
	brandOptions.value = opts;
	// 搜索栏品牌下拉限定在本人可管理品牌范围内，并默认选中第一个
	Search.value?.setOptions("brandId", opts);
	// 可选品牌 ≤1 → 隐藏品牌筛选（用户不感知多品牌，数据固定该品牌）
	if (opts.length <= 1) {
		Search.value?.hideItem("brandId");
	}
	if (opts.length > 0) {
		selectedBrand.value = opts[0].value;
		Search.value?.setForm("brandId", opts[0].value);
	}
	// 首次加载按默认品牌过滤
	refresh({
		brandId: selectedBrand.value,
	});
});
</script>
