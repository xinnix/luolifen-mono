<template>
	<cl-crud ref="Crud">
		<cl-row>
			<!-- 刷新按钮 -->
			<cl-refresh-btn />
			<!-- 新增按钮 -->
			<cl-add-btn v-text="t('新增积分活动')" />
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
	name: "product-point",
});

import { useCrud, useTable, useUpsert, useSearch } from "@cool-vue/crud";
import { useCool } from "/@/cool";
import { useI18n } from "vue-i18n";
import { onMounted, ref } from "vue";
import dayjs from "dayjs";

const { service } = useCool();
const { t } = useI18n();
const selectedBrand = ref<any>(null);
const brandOptions = ref<any[]>([]);


onMounted(() => {
	service.brand.brand.list().then((res) => {
		brandOptions.value = res.map((item: any) => ({
			label: item.name,
			value: item.id,
		}));
		Search.value?.setOptions('brandId', brandOptions.value);
	});
});
// cl-upsert
const Upsert = useUpsert({
	items: [
		{
			label: t("选择品牌"),
			prop: "brandId",
			component: {
				name: "el-select", props: {
					clearable: true, async onChange(value) {
						const productList = await service.product.product.list({
							brandId: value,
						});
						Upsert.value?.setOptions('productId', productList.map((item: any) => ({
							label: item.name,
							value: item.id,
						})));
					},
				}
			},
			span: 24,
			required: true,

		},
		{
			label: t("选择产品"),
			prop: "productId",
			component: { name: "el-select", props: { clearable: true } },
			span: 24,
			required: true,
		},
		{
			label: t("用户积分"),
			prop: "point",
			component: { name: "el-input", props: { clearable: true } },
			span: 12,
			required: true,
		},
		{
			label: t("销售积分"),
			prop: "salePoint",
			component: { name: "el-input", props: { clearable: true } },
			span: 12,
			required: true,
		},
		{
			label: t("积分活动"),
			prop: "isActivity",
			component: { name: "el-switch", props: { clearable: true, activeValue: 1, inactiveValue: 0 } },
			span: 12,
			required: true,
			hook: {
				bind: 'booleanNumber',
			}

		},
		{
			label: t("活动时间"),
			prop: "time",
			component: {
				name: "el-date-picker",
				props: {
					type: "datetimerange",
					valueFormat: "YYYY-MM-DD",

				},
			},
			span: 12,
			required: true,
			hook: "datetimeRange",
			hidden: ({ scope }) => {
				return !scope.isActivity;
			},
		}
	],
	async onInfo(data, { done, next }) {
		const res = await service.brand.brand.list({});
		brandOptions.value = res.map((item: any) => ({
			label: item.name,
			value: item.id,
		}));
		Upsert.value?.setOptions('brandId', brandOptions.value);
		console.log(Upsert.value?.data);
		console.log(Upsert.value?.mode);

		if (Upsert.value?.mode == 'update') {
			const productList = await service.product.product.list({
				brandId: data.brandId,
			});
			Upsert.value?.setOptions('productId', productList.map((item: any) => ({
				label: item.name,
				value: item.id,
			})));
			// 把品牌和产品设置为不可编辑
			Upsert.value?.setProps('brandId', { disabled: true });
			Upsert.value?.setProps('productId', { disabled: true });
		} else {
			Upsert.value?.setProps('brandId', { disabled: false });
			Upsert.value?.setProps('productId', { disabled: false });
		}
		done(data);


	},
	async onOpen() {
		const res = await service.brand.brand.list({});
		brandOptions.value = res.map((item: any) => ({
			label: item.name,
			value: item.id,
		}));
		if (Upsert.value?.mode == 'add') {
			Upsert.value?.setOptions('brandId', brandOptions.value);
			Upsert.value?.setForm('isActivity', 1);
			Upsert.value?.setProps('isActivity', { disabled: true });
			Upsert.value?.setProps('brandId', { disabled: false });
			Upsert.value?.setProps('productId', { disabled: false });
		}
	},
});

// cl-table
const Table = useTable({
	columns: [
		{ type: "selection" },
		{ label: t("品牌"), prop: "brandName", minWidth: 120 },
		{ label: t("产品"), prop: "productName", minWidth: 120 },
		{ label: t("积分值"), prop: "point", minWidth: 120 },
		{ label: t("销售积分"), prop: "salePoint", minWidth: 120 },
		{ label: t("是否启用"), prop: "status", minWidth: 120, component: { name: "cl-switch" } },
		{ label: t("是否活动"), prop: "isActivity", minWidth: 120, dict: [{ label: t("活动"), value: 1, color: "#409EFF" }, { label: t("常规"), value: 0, color: "#999" }] },
		{
			label: t("活动时间"), prop: "time", minWidth: 220, formatter: (row: any) => {
				if (row.isActivity === 0) {
					return "";
				}
				return dayjs(row.startTime).format("YYYY-MM-DD") + " - " + dayjs(row.endTime).format("YYYY-MM-DD");
			}
		},

		{
			label: t("创建时间"),
			prop: "createTime",
			minWidth: 170,

		},
		{
			label: t("更新时间"),
			prop: "updateTime",
			minWidth: 170,
		},
		{ type: "op", buttons: ["edit"] },
	],
});

// cl-search
const Search = useSearch({
	items: [
		{
			label: t("品牌"),
			prop: "brandId",
			component: {
				name: "el-select", props: {
					clearable: true, onChange(value) {
						selectedBrand.value = value;
						refresh({
							brandId: value,
						});
					},
				}
			},
		},
	],
});

// cl-crud
const Crud = useCrud(
	{
		service: service.product.point,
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
