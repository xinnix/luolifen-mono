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
// 加载品牌列表（仅启用品牌）
async function loadBrandList() {
	try {
		const res = await service.brand.brand.list({ status: 1 });
		brandList.value = res || [];
	} catch (error) {
		console.error('加载品牌列表失败:', error);
	}
}

// 配置品牌筛选：选项限定在当前管理员可管理品牌范围内（参考礼品管理页 goods.vue）
// 可选品牌 ≤1 时隐藏品牌选择框，用户不感知多品牌（数据固定该品牌）
function setupBrandFilter() {
	const raw = (user.info as any)?.brandIds;
	const ids: string[] = Array.isArray(raw) ? raw : [];
	// 未配置 brandIds 或管理全部启用品牌 → 视为不限
	const managesAll = ids.length === 0 || brandList.value.every(x => ids.includes(String(x.id)));

	// 不限 → 全部启用品牌；否则仅本人可管理品牌
	const concrete = brandList.value
		.filter(x => managesAll || ids.includes(String(x.id)))
		.map(x => ({ label: x.name, value: x.id }));

	const brandOptions = [...concrete];
	if (managesAll && concrete.length > 1) {
		brandOptions.unshift({ label: t('全部品牌'), value: '' });
	}
	Search.value?.setOptions('brandId', brandOptions);

	if (concrete.length <= 1) {
		Search.value?.hideItem('brandId');
	}

	// 默认值：不限 → 全部品牌；否则第一个可管理品牌
	const defaultBrandId = managesAll ? '' : (concrete[0]?.value ?? '');
	Search.value?.setForm('brandId', defaultBrandId);
	Crud.value?.refresh(managesAll ? {} : { brandId: defaultBrandId });
}

const options = reactive({
	source: [
		{ label: t('兑换礼物'), value: 'EXCHANGE_GIFT' },
		{ label: t('购买产品'), value: 'BUY_PRODUCT' },
		{ label: t('销售推荐'), value: 'SALE_RECOMMEND' },
		{ label: t('退货回收'), value: 'RETURN' }
	],
	pool: [
		{ label: t('购买积分'), value: 0 },
		{ label: t('销售积分'), value: 1 }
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
		{ label: t('积分池'), prop: 'pool', minWidth: 100, dict: options.pool },
		// { label: t('备注'), prop: 'remark', minWidth: 120 },
		// { label: t('订单ID'), prop: 'orderId', minWidth: 120 },
		{ label: t('产品码'), prop: 'code', minWidth: 120 },
		{ label: t('订单编号'), prop: 'orderNum', minWidth: 120 },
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
						// 切品牌时带上当前关键字并回第一页，避免旧 keyWord 残留在请求里
						Crud.value?.refresh({
							page: 1,
							brandId: value,
							keyWord: Crud.value?.params?.keyWord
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
					placeholder: t('请输入手机号或产品码'),
					// 点 × 清空搜索条件时立即刷新并显式置空 keyWord，避免仍按旧关键字筛选
					onChange: (value: any) => {
						if (!value) {
							Crud.value?.refresh({
								page: 1,
								brandId: Crud.value?.params?.brandId,
								keyWord: undefined
							});
						}
					}
				}
			}
		}
	]
});

onMounted(async () => {
	// 先加载品牌再配置筛选并触发首屏加载，避免品牌未返回时下拉为空的竞态
	await loadBrandList();
	setupBrandFilter();
});

// cl-crud
const Crud = useCrud(
	{
		service: service.user.accountRecord
	},
	app => {
		// 不在这里调用 refresh，初始加载由 onMounted 中 setupBrandFilter 统一处理
	}
);

// 刷新
function refresh(params?: any) {
	Crud.value?.refresh(params);
}
</script>
