<template>
	<cl-crud ref="Crud">
		<cl-row>
			<!-- 刷新按钮 -->
			<cl-refresh-btn />
			<cl-export-btn :columns="Table?.columns" :data="onExportData" type="success" />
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
	name: 'user-account-record'
});

import { useCrud, useTable, useUpsert, useSearch } from '@cool-vue/crud';
import { useCool } from '/@/cool';
import { useI18n } from 'vue-i18n';
import { reactive, ref, onMounted } from 'vue';
import { useUserStore } from '/@/modules/base/store/user';
import UserSelect from '/$/user/components/user-select.vue';

const { service } = useCool();
const { t } = useI18n();
const user = useUserStore();

// 品牌列表
const brandList = ref<any[]>([]);
function onExportData() {
	return service.user.accountRecord.list({
		brandId: Crud.value?.params?.brandId,
		type: Crud.value?.params?.type,
		keyWord: Crud.value?.params?.keyWord
	});
}
// 加载品牌列表
async function loadBrandList() {
	try {
		const res = await service.brand.brand.list();
		brandList.value = res || [];
	} catch (error) {
		console.error('加载品牌列表失败:', error);
	}
}

const options = reactive({
	source: [
		{ label: t('兑换礼物'), value: 'EXCHANGE_GIFT' },
		{ label: t('购买产品'), value: 'BUY_PRODUCT' },
		{ label: t('销售推荐'), value: 'SALE_RECOMMEND' }
	]
});

// cl-upsert
const Upsert = useUpsert({
	items: [
		{
			label: t('选择用户'),
			prop: 'userId',
			component: { vm: UserSelect },
			required: true
		},
		{
			label: t('选择小程序'),
			prop: 'appId',
			component: { name: 'el-input', props: { clearable: true } },
			span: 12,
			required: true
		},
		{
			label: t('选择积分账户'),
			prop: 'accountId',
			component: { name: 'el-input', props: { clearable: true } },
			span: 12,
			required: true
		},
		{
			label: t('描述'),
			prop: 'description',
			component: { name: 'el-input', props: { clearable: true } },
			span: 12
		},
		{
			label: t('积分'),
			prop: 'points',
			component: { name: 'el-input', props: { clearable: true } },
			span: 12,
			required: true
		},
		// {
		// 	label: t("类型"),
		// 	prop: "type",
		// 	component: { name: "el-input", props: { clearable: true } },
		// 	span: 12,
		// 	required: true,
		// },
		{
			label: t('来源'),
			prop: 'source',
			component: { name: 'el-input', props: { clearable: true } },
			span: 12,
			required: true
		},
		{
			label: t('备注'),
			prop: 'remark',
			component: { name: 'el-input', props: { clearable: true } },
			span: 12,
			required: true
		},
		{
			label: t('选择订单'),
			prop: 'orderId',
			component: { name: 'el-input', props: { clearable: true } },
			span: 12
		},
		{
			label: t('code'),
			prop: 'code',
			component: { name: 'el-input', props: { clearable: true } },
			span: 12
		},
		{
			label: t('状态'),
			prop: 'status',
			component: { name: 'el-input', props: { clearable: true } },
			span: 12,
			required: true
		}
	]
});

// cl-table
const Table = useTable({
	columns: [
		{
			label: t('ID'),
			prop: 'id',
			minWidth: 80
		},
		{
			label: t('用户'),
			prop: 'phone',
			minWidth: 120
		},
		{
			label: t('品牌'),
			prop: 'brandName',
			minWidth: 120,
			formatter: (row: any) => {
				const brand = brandList.value.find(x => x.id === row.brandId);
				return brand ? brand.name : row.brandId || '-';
			}
		},
		// { label: t("小程序"), prop: "appId", minWidth: 120 },
		// { label: t("积分账户id"), prop: "accountId", minWidth: 120 },
		{ label: t('描述'), prop: 'description', minWidth: 120 },
		{ label: t('积分'), prop: 'points', minWidth: 120 },
		{
			label: t('类型'),
			prop: 'type',
			minWidth: 120,
			dict: [
				{ label: t('增加'), value: 0, type: 'success' },
				{ label: t('消耗'), value: 1, type: 'warning' }
			]
		},
		{ label: t('来源'), prop: 'source', minWidth: 120, dict: options.source },
		// { label: t('备注'), prop: 'remark', minWidth: 120 },
		// { label: t('订单ID'), prop: 'orderId', minWidth: 120 },
		{ label: t('产品码'), prop: 'code', minWidth: 120 },
		{
			label: t('状态'),
			prop: 'status',
			minWidth: 120,
			dict: [
				{ label: t('未到账'), value: 0, type: 'warning' },
				{ label: t('已完成'), value: 1, type: 'success' },
				{ label: t('已取消'), value: 2, type: 'danger' }
			]
		},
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
			prop: 'brandId',
			label: t('服务品牌'),
			component: {
				name: 'el-select',
				props: {
					clearable: false,
					onChange: (value: any) => {
						Crud.value?.refresh({
							brandId: value
						});
					}
				}
			}
		},
		// {
		// 	prop: 'type',
		// 	label: t('类型'),
		// 	component: {
		// 		name: 'el-select',
		// 		props: {
		// 			clearable: true,
		// 			onChange: (value: any) => {
		// 				Crud.value?.refresh({
		// 					type: value
		// 				});
		// 			}

		// 		},
		// 		options: [
		// 			{ label: t('收入'), value: 1 },
		// 			{ label: t('支出'), value: 0 }
		// 		]
		// 	}
		// },
		{
			prop: 'keyWord',
			label: t('搜索'),
			component: {
				name: 'el-input',
				props: {
					clearable: true,
					placeholder: t('请输入手机号或产品码')
				}
			}
		}
	],
	onSearch: (form: any) => {
		Crud.value?.refresh({
			brandId: form.brandId,
			type: form.type,
			keyWord: form.keyWord
		});
	},
	onLoad: (form: any) => {
		// 设置品牌选项
		const userBrandIds = user.info?.brandIds;
		let brandOptions = brandList.value.map(x => ({
			label: x.name,
			value: x.id
		}));

		// 根据用户权限筛选品牌
		if (userBrandIds && userBrandIds.length > 0) {
			brandOptions = brandOptions.filter(x => userBrandIds.includes(x.value + ''));
		}

		// 判断是否显示"全部品牌"选项
		const showAllOption = !userBrandIds || userBrandIds.length === brandList.value.length;
		if (showAllOption) {
			brandOptions.unshift({ label: t('全部品牌'), value: '' });
			form.brandId = ''; // 默认选择全部
		} else if (brandOptions.length > 0) {
			form.brandId = brandOptions[0].value; // 默认选择第一个品牌
		}

		Search.value?.setOptions('brandId', brandOptions);

		// 触发初始搜索
		const initialParams = showAllOption ? {} : { brandId: form.brandId };
		Crud.value?.refresh(initialParams);
	}
});

onMounted(() => {
	loadBrandList();
});

// cl-crud
const Crud = useCrud(
	{
		service: service.user.accountRecord
	},
	app => {
		// 不在这里调用 refresh，由 Search 的 onLoad 处理初始加载
	}
);

// 刷新
function refresh(params?: any) {
	Crud.value?.refresh(params);
}
</script>
