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
	name: 'itemcode-code'
});

import { useCrud, useTable, useUpsert, useSearch } from '@cool-vue/crud';
import { useCool } from '/@/cool';
import { useI18n } from 'vue-i18n';
import { reactive } from 'vue';

const { service } = useCool();
const { t } = useI18n();

// 选项
const options = reactive({
	type: [
		{ label: t('产品码'), value: 'product', type: 'success' },
		{ label: t('套盒码'), value: 'kit', type: 'warning' },
		{ label: t('米多码'), value: 'miduo', type: 'primary' }
	],
	status: [
		{ label: t('未收箱'), value: 0, type: 'danger' },
		{ label: t('已收箱'), value: 1, type: 'success' },
		{ label: t('已装套盒'), value: 2, type: 'warning' }
	],
	transferStatus: [
		{ label: t('在仓库'), value: 0, type: 'success' },
		{ label: t('在途'), value: 1, type: 'warning' }
	],
	packStatus: [
		{ label: t('未收箱'), value: 0, type: 'danger' },
		{ label: t('已收箱'), value: 1, type: 'success' },
		{ label: t('已拆箱'), value: 2, type: 'warning' }
	],
	isInStore: [
		{ label: t('未到门店'), value: 0, type: 'danger' },
		{ label: t('已到门店'), value: 1, type: 'success' }
	],
	isSold: [
		{ label: t('未售出'), value: 0, type: 'danger' },
		{ label: t('已售出'), value: 1, type: 'success' }
	]
});

// cl-upsert
const Upsert = useUpsert({
	items: [
		{
			label: t('码值'),
			prop: 'codeValue',
			component: { name: 'el-input', props: { clearable: true } },
			span: 12,
			required: true
		},
		{
			label: t('类型'),
			prop: 'type',
			component: { name: 'el-radio-group', options: options.type },
			value: 0,
			required: true
		},
		{
			label: t('状态'),
			prop: 'status',
			component: { name: 'el-radio-group', options: options.status },
			value: 0,
			required: true
		},
		{
			label: t('选择生成批次'),
			prop: 'batchId',
			component: { name: 'el-input', props: { clearable: true } },
			span: 12,
			required: true
		},
		{
			label: t('选择关联产品'),
			prop: 'productId',
			component: { name: 'el-input', props: { clearable: true } },
			span: 12
		},
		{
			label: t('关联产品名称'),
			prop: 'productName',
			component: { name: 'el-input', props: { clearable: true } },
			span: 12
		},
		{
			label: t('选择关联品牌'),
			prop: 'brandId',
			component: { name: 'el-input', props: { clearable: true } },
			span: 12,
			required: true
		},
		{
			label: t('关联品牌名称'),
			prop: 'brandName',
			component: { name: 'el-input', props: { clearable: true } },
			span: 12
		},
		{
			label: t('关联箱码'),
			prop: 'relatedBoxCode',
			component: { name: 'el-input', props: { clearable: true } },
			span: 12
		},
		// {
		// 	label: t('所含产品数量'),
		// 	prop: 'productQuantity',
		// 	component: { name: 'el-input', props: { clearable: true } },
		// 	span: 12,
		// 	required: true
		// },
		{
			label: t('元数据'),
			prop: 'metadata',
			component: { name: 'el-input', props: { clearable: true } },
			span: 12
		},
		{
			label: t('选择所在经销商'),
			prop: 'currentDealerId',
			component: { name: 'el-input', props: { clearable: true } },
			span: 12
		},
		{
			label: t('所在经销商名称'),
			prop: 'currentDealerName',
			component: { name: 'el-input', props: { clearable: true } },
			span: 12
		},
		{
			label: t('流转状态0在仓库'),
			prop: 'transferStatus',
			component: { name: 'el-input', props: { clearable: true } },
			span: 12,
			required: true
		},
		{
			label: t('打包状态0未打包'),
			prop: 'packStatus',
			component: { name: 'el-input', props: { clearable: true } },
			span: 12,
			required: true
		},
		{
			label: t('是否在门店'),
			prop: 'isInStore',
			component: { name: 'el-input', props: { clearable: true } },
			span: 12,
			required: true
		},
		{
			label: t('选择推荐人'),
			prop: 'recommenderId',
			component: { name: 'el-input', props: { clearable: true } },
			span: 12,
			required: true
		},
		{
			label: t('是否已售出'),
			prop: 'isSold',
			component: { name: 'el-input', props: { clearable: true } },
			span: 12,
			required: true
		}
	]
});

// cl-table
const Table = useTable({
	columns: [
		// { type: "selection" },
		{ label: t('码值'), prop: 'codeValue', minWidth: 120 },
		{ label: t('类型'), prop: 'type', minWidth: 120, dict: options.type },
		{
			label: t('状态'),
			prop: 'status',
			minWidth: 120,
			dict: options.status
		},
		{
			label: t('生成批次ID'),
			prop: 'batchId',
			minWidth: 120,
			formatter: row => row.batchId || '-'
		},
		// { label: t("关联产品ID"), prop: "productId", minWidth: 120 },
		{
			label: t('品牌'),
			prop: 'brandName',
			minWidth: 120,
			formatter: row => row.brandName || '-'
		},
		{
			label: t('绑定产品'),
			prop: 'productName',
			minWidth: 120,
			formatter: row => row.productName || '-'
		},
		// { label: t("关联品牌ID"), prop: "brandId", minWidth: 120 },

		{
			label: t('关联箱码'),
			prop: 'relatedBoxCode',
			minWidth: 120,
			formatter: row => row.relatedBoxCode || '-'
		},
		// {
		// 	label: t('含产品数量'),
		// 	prop: 'productQuantity',
		// 	minWidth: 120,
		// 	formatter: row => row.productQuantity || '-'
		// },
		{
			label: t('所属套盒'),
			prop: 'parentCodeValue',
			minWidth: 120,
			formatter: row => row.parentCodeValue || '-'
		},
		{
			label: t('包含产品'),
			prop: 'attachmentCodeValues',
			minWidth: 120,
			formatter: row => row.attachmentCodeValues || '-'
		},
		// { label: t("元数据"), prop: "metadata", minWidth: 120 },
		// { label: t("所在经销商ID"), prop: "currentDealerId", minWidth: 120 },
		{
			label: t('当前位置'),
			prop: 'currentDealerName',
			minWidth: 120,
			formatter: row => row.currentDealerName || '-'
		},
		{
			label: t('流转状态'),
			prop: 'transferStatus',
			minWidth: 120,
			dict: options.transferStatus
		},
		{ label: t('打包状态'), prop: 'packStatus', minWidth: 120, dict: options.packStatus },
		{ label: t('是否到店'), prop: 'isInStore', minWidth: 120, dict: options.isInStore },
		// { label: t("推荐人ID"), prop: "recommenderId", minWidth: 120 },
		{ label: t('是否售出'), prop: 'isSold', minWidth: 120, dict: options.isSold },
		{
			label: t('创建时间'),
			prop: 'createTime',
			minWidth: 170,
			sortable: 'desc',
			component: { name: 'cl-date-text' }
		},
		{
			label: t('更新时间'),
			prop: 'updateTime',
			minWidth: 170,
			sortable: 'custom',
			component: { name: 'cl-date-text' }
		}
		// { type: "op", buttons: ["edit", "delete"] },
	]
});

// cl-search
const Search = useSearch({
	items: [
		{
			label: t('码值'),
			prop: 'codeValue',
			component: {
				name: 'el-input',
				props: {
					placeholder: t('请输入或扫码查询'),
					clearable: true,
					onChange(value) {
						if (value == '') {
							Crud.value?.refresh({
								codeValue: null
							});
						}
					}
				}
			}
		},
		{
			label: t('码类型'),
			prop: 'type',
			component: {
				name: 'cl-select',

				props: {
					placeholder: t('请选择码类型'),
					clearable: true,
					options: options.type
				}
			}
		}
	]
});

// cl-crud
const Crud = useCrud(
	{
		service: service.itemcode.code
	},
	app => {
		app.refresh();
	}
);

// 刷新
function refresh(params?: any) {
	Crud.value?.refresh(params);
}
</script>
