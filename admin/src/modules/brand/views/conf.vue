<template>
	<cl-crud ref="Crud">
		<cl-row>
			<!-- 刷新按钮 -->
			<cl-refresh-btn />
			<!-- 新增按钮 -->
			<!-- <cl-add-btn /> -->
			<!-- 删除按钮 -->
			<!-- <cl-multi-delete-btn /> -->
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
	name: "brand-conf",
});

import { useCrud, useTable, useUpsert, useSearch } from "@cool-vue/crud";
import { useCool } from "/@/cool";
import { useI18n } from "vue-i18n";
import { h, onMounted, ref } from "vue";
import { ElTooltip } from 'element-plus';

const { service } = useCool();
const { t } = useI18n();
const brandList = ref([]);

// cl-upsert
const Upsert = useUpsert({
	items: [
		{
			label: t("选择品牌"),
			prop: "brandId",
			component: {
				name: "el-select",
				options: [],
				props: {
					disabled: true,
				}
			},
		},
			{
				renderLabel({ h }) {
					return h("span", null, [
						"积分关联模式 ",
						h(ElTooltip, {
							content: "关联模式：美容师积分依赖用户扫码；用户先扫美容师后扫可得，美容师先扫则挂起待用户扫码后到账。不关联：用户和美容师各自独立获得积分。仅对该品牌下非电商产品生效。",
							placement: "top"
						}, {
							default: () => h("span", {
								style: "display: inline-flex; align-items: center; justify-content: center; width: 16px; height: 16px; border-radius: 50%; border: 1px solid #d9d9d9; color: #999; font-size: 12px; cursor: pointer; margin-left: 4px;"
							}, "?")
						})
					]);
				},
				prop: "isScoreLinked",
				component: {
					name: "el-switch",
					props: {
						"active-value": 1,
						"inactive-value": 0,
						"active-text": "关联",
						"inactive-text": "不关联"
					}
				},
			},
		{
			label: t("绑定查询渠道"),
			prop: "boundApiChannel",
			component: {
				name: "el-input",
				props: {
					clearable: true,
					placeholder: "如 meishifen，留空则使用默认值"
				}
			},
		},
		{
			label: t("美丽俱乐部地址"),
			prop: "mallBaseUrl",
			component: {
				name: "el-input",
				props: {
					clearable: true,
					placeholder: "如 https://mall.example.com；员工票换取商城会话的基底地址，签票依赖"
				}
			},
		},
		{
			label: t("小程序appid"),
			prop: "appId",
			component: { name: "el-input", props: { clearable: true } },
		},
		{
			label: t("企业微信id"),
			prop: "corpId",
			component: { name: "el-input", props: { clearable: true } },
		},
		{
			label: t("客服电话"),
			prop: "servicePhone",
			component: { name: "el-input", props: { clearable: true } },
		},
		{
			label: t("开屏图"),
			prop: "splashScreen",
			component: { name: "cl-upload", props: { clearable: true } },
		},
		{
			label: t("客服链接"),
			prop: "serviceLink",
			component: { name: "el-input", props: { clearable: true } },
		},
	],
	onOpen() {
		Upsert.value?.setOptions("brandId", brandList.value.map((item: any) => ({
			label: item.name,
			value: item.id
		})));
	},

});

// cl-table
const Table = useTable({
	columns: [
		{
			label: t("品牌名称"), prop: "brandName", minWidth: 120, formatter: (row: any) => {
				return brandList.value.find((item: any) => item.id === row.brandId)?.name || '';
			}
		},
		{ label: t("小程序appid"), prop: "appId", minWidth: 120 },
		{
			label: t("积分关联模式"),
			prop: "isScoreLinked",
			minWidth: 100,
			formatter: (row) => row.isScoreLinked === 1 ? "关联" : "不关联"
		},
		{ label: t("绑定查询渠道"), prop: "boundApiChannel", minWidth: 140 },
		{
			label: t("美丽俱乐部地址"),
			prop: "mallBaseUrl",
			minWidth: 160,
			formatter: (row: any) => row.mallBaseUrl || "（未配置，签票会失败）",
		},
		{ label: t("企业微信客服id"), prop: "corpId", minWidth: 120 },
		{ label: t("客服电话"), prop: "servicePhone", minWidth: 120 },
		{ label: t("开屏图"), prop: "splashScreen", component: { name: "cl-image" }, minWidth: 120 },
		{ label: t("客服链接"), prop: "serviceLink", minWidth: 120 },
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
		{ type: "op", align: "left", headerAlign: "left", buttons: ["edit"] },
	],
});

// cl-search
const Search = useSearch();

// cl-crud
const Crud = useCrud(
	{
		service: service.brand.conf,
	},
	(app) => {
		app.refresh();
	},
);


onMounted(() => {
	service.brand.brand.list().then((res: any) => {
		brandList.value = res;
		console.log(brandList.value);
	});
});
</script>
