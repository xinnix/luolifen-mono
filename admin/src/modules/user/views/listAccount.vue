<template>
	<cl-crud ref="Crud">
		<cl-row>
			<!-- 刷新按钮 -->
			<cl-refresh-btn />
			<!-- 新增按钮（本页为品牌管理员查看全局品牌客户，新增功能已移至门店店长页 storeAccount） -->
			<!-- <cl-add-btn /> -->
			<!-- 导出按钮 -->
			<cl-export-btn :columns="Table?.columns" :data="onExportData" />
			<cl-flex1 />

			<!-- 搜索 -->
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

		<!-- 新增 -->
		<cl-upsert ref="Upsert" />
	</cl-crud>
</template>

<script lang="ts" setup>
defineOptions({
	name: 'user-list-account'
});

import { useCrud, useSearch, useTable, useUpsert } from '@cool-vue/crud';
import { useI18n } from 'vue-i18n';
import { useCool } from '/@/cool';
import { reactive, ref, onMounted } from 'vue';
import { useUserStore } from '/@/modules/base/store/user';

const { t } = useI18n();
const { service } = useCool();
const user = useUserStore();

// 当前选中品牌（默认第一个可管理品牌）
const selectedBrand = ref<number | undefined>(undefined);

// 全部品牌（用于名称映射 & 兜底）
const brandList = ref<any[]>([]);

// 当前管理员可管理的品牌 ids（超管 / 未配置 → 空数组，视为不限品牌）
const adminBrandIds = ref<number[]>([]);

/**
 * 把品牌 ids（可能为 string[] 或逗号分隔字符串）规整为数字数组
 */
function toNumArray(raw: any): number[] {
	if (!raw) return [];
	if (Array.isArray(raw)) {
		return raw.map(Number).filter(id => Number.isFinite(id));
	}
	if (typeof raw === 'string') {
		return raw.split(',').map(s => Number(s.trim())).filter(id => Number.isFinite(id));
	}
	return [];
}

/**
 * 解析当前管理员可管理的品牌 ids：管理员自身品牌权限（与其它页面、后端 user/account 隔离一致）
 * 超管 / 未配置 brandIds → 空数组（buildBrandOptions 视为全部品牌）
 */
function resolveAdminBrandIds(): number[] {
	return toNumArray(user.info?.brandIds);
}

/**
 * 构建品牌下拉选项，按传入的可管理品牌 ids 过滤
 */
function buildBrandOptions(ids: number[]) {
	const opts = brandList.value.map((x: any) => ({
		label: x.name,
		value: x.id
	}));
	if (!ids || ids.length === 0) return opts;
	const allowed = new Set(ids);
	return opts.filter((x: any) => allowed.has(Number(x.value)));
}

const options = reactive({
	identity: [
		{
			label: t('普通用户'),
			value: 'user',
			type: 'primary'
		},
		{
			label: t('美容师'),
			value: 'expert',
			type: 'success'
		},
		{
			label: t('美导'),
			value: 'guide',
			type: 'warning'
		}
	]
});

// cl-upsert（新增品牌客户）
const Upsert = useUpsert({
	items: [
		{
			label: t('姓名'),
			prop: 'name',
			component: { name: 'el-input', props: { clearable: true } },
			span: 12,
			required: true
		},
		{
			label: t('手机号'),
			prop: 'phone',
			component: { name: 'el-input', props: { clearable: true } },
			span: 12,
			rules: {
				required: true,
				message: '请输入手机号',
				pattern: /^1\d{10}$/
			}
		},
		{
			label: t('品牌'),
			prop: 'brandId',
			component: {
				name: 'el-select',
				props: {
					filterable: true,
					placeholder: t('请选择品牌'),
					options: []
				}
			},
			required: true
		}
	],

	// 弹窗每次打开时刷新品牌选项，并设置默认品牌（缺省取第一个可管理品牌）
	onOpened() {
		const opts = buildBrandOptions(adminBrandIds.value);
		Upsert.value?.setOptions('brandId', opts);
		if (opts.length > 0) {
			Upsert.value?.setForm('brandId', opts[0].value);
		}
	}
});

// cl-table
const Table = useTable({
	columns: [
		{
			label: t('用户ID'),
			prop: 'userId',
			minWidth: 100
		},
		{
			label: t('品牌'),
			prop: 'brandName',
			minWidth: 120
		},
		{
			label: t('头像'),
			prop: 'avatarUrl',
			minWidth: 100,
			component: {
				name: 'cl-avatar'
			}
		},
		{
			label: t('昵称/姓名'),
			prop: 'nickName',
			minWidth: 130,
			formatter: (row: any) => {
				return row.name || row.nickName || '微信用户';
			}
		},
		{
			label: t('手机号'),
			prop: 'userPhone',
			minWidth: 120,
			formatter: (row: any) => {
				return row.userPhone || row.phone || '-';
			}
		},
		{
			label: t('关联状态'),
			prop: 'isBound',
			minWidth: 100,
			dict: [
				{ label: '已关联', value: 1, type: 'success' },
				{ label: '未关联', value: 0, type: 'info' }
			]
		},
		{
			label: t('当前积分'),
			prop: 'currentPoints',
			minWidth: 100
		},
		{
			label: t('累计积分'),
			prop: 'totalPoints',
			minWidth: 100
		},
		{
			label: t('销售积分'),
			prop: 'salePoints',
			minWidth: 100
		},
		{
			label: t('累计销售积分'),
			prop: 'totalSalePoints',
			minWidth: 100
		},
		{
			label: t('所属门店'),
			prop: 'dealerName',
			minWidth: 130,
			formatter: (row: any) => {
				return row.dealerName || '-';
			}
		},
		{
			// 上级经销商：与“所属门店”同口径 —— 账户归属门店的上级优先，
			// 账户无归属时兜底用户归属门店的上级（后端 expertParentDealerName）
			label: t('上级经销商'),
			prop: 'parentDealerName',
			minWidth: 130,
			formatter: (row: any) => {
				return row.accountParentDealerName || row.expertParentDealerName || '-';
			}
		},
		{
			label: t('创建时间'),
			prop: 'createTime',
			sortable: 'desc',
			minWidth: 170
		}
	]
});

// cl-search
const Search = useSearch({
	items: [
		{
			prop: 'brandId',
			label: t('品牌'),
			value: selectedBrand,
			component: {
				name: 'el-select',
				props: {
					clearable: false,
					filterable: true,
					placeholder: t('请选择品牌'),
					onChange(val: any) {
						selectedBrand.value = val;
						// 切品牌时带上当前关键字，避免旧 keyWord 残留在请求里
						refresh({ brandId: val, keyWord: Crud.value?.params?.keyWord });
					}
				},
				options: []
			}
		},
		{
			prop: 'phone',
			label: t('手机号/昵称'),
			component: {
				name: 'el-input',
				props: {
					clearable: true,
					placeholder: '输入手机号或昵称搜索',
					// 点 × 清空搜索条件时立即刷新并显式清空 keyWord，避免仍按旧关键字筛选
					onChange(value: any) {
						if (!value) {
							refresh({ page: 1, brandId: selectedBrand.value, keyWord: undefined, phone: undefined });
						}
					}
				}
			}
		}
	],
	onSearch: (form: any, { next }) => {
		// 始终显式带上 keyWord（清空时为 undefined），确保旧条件不会被 assign 残留在请求里
		next({
			brandId: form.brandId || selectedBrand.value,
			keyWord: form.phone || undefined,
			phone: undefined
		});
	}
});

// cl-crud
const Crud = useCrud(
	{
		service: service.user.account
	},
	app => {
		app.refresh();
	}
);

// 刷新
function refresh(params?: any) {
	Crud.value?.refresh(params);
}

// cl-export-btn 导出：走分页接口，复用品牌数据隔离与当前品牌/关键字筛选，循环取全量
async function onExportData() {
	const all: any[] = [];
	const size = 1000;
	const base: any = {
		brandId: Crud.value?.params?.brandId,
		keyWord: Crud.value?.params?.keyWord
	};
	for (let page = 1; ; page++) {
		const res = await service.user.account.page({ ...base, page, size });
		const list = res.list || [];
		all.push(...list);
		const total = res.pagination?.total ?? 0;
		if (list.length < size || all.length >= total) break;
	}
	return all.map((item: any) => ({
		...item,
		nickName: item.name || item.nickName || '微信用户',
		userPhone: item.userPhone || item.phone || '-',
		isBound: item.isBound === 1 ? '已关联' : '未关联',
		// 导出不走列 formatter，需在此补齐上级经销商列的值（口径同表格列）
		parentDealerName: item.accountParentDealerName || item.expertParentDealerName || '-'
	}));
}

onMounted(async () => {
	// 确保管理员信息已加载
	try {
		await user.get();
	} catch (error) {
		console.error('获取管理员信息失败:', error);
	}

	// 加载所有品牌（仅启用品牌）
	try {
		const res = await service.brand.brand.list({ status: 1 });
		brandList.value = res || [];
	} catch (error) {
		console.error('加载品牌列表失败:', error);
	}

	// 解析当前管理员可管理的品牌 ids（管理员自身品牌权限）
	adminBrandIds.value = resolveAdminBrandIds();

	// 构建可管理品牌下拉选项
	const brandOptions = buildBrandOptions(adminBrandIds.value);
	Search.value?.setOptions('brandId', brandOptions);
	Upsert.value?.setOptions('brandId', brandOptions);

	// 可选品牌 ≤1 → 隐藏品牌筛选（用户不感知多品牌，数据固定该品牌）
	if (brandOptions.length <= 1) {
		Search.value?.hideItem('brandId');
	}

	// 默认选中第一个可管理品牌
	if (brandOptions.length > 0) {
		selectedBrand.value = brandOptions[0].value;
		Search.value?.setForm('brandId', brandOptions[0].value);
	}

	// 首次加载按默认品牌过滤
	refresh({ brandId: selectedBrand.value });
});
</script>