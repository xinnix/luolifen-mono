<template>
	<cl-crud ref="Crud">
		<cl-row>
			<!-- 刷新按钮 -->
			<cl-refresh-btn />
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
	</cl-crud>
</template>

<script lang="ts" setup>
defineOptions({
	name: 'user-expert-account'
});

import { useCrud, useSearch, useTable } from '@cool-vue/crud';
import { useI18n } from 'vue-i18n';
import { useCool } from '/@/cool';
import { ref, onMounted } from 'vue';
import { useUserStore } from '/@/modules/base/store/user';

const { t } = useI18n();
const { service } = useCool();
const user = useUserStore();

// 本页固定查看美容师积分账户（accountType=1，销售池），所有请求恒带
const ACCOUNT_TYPE = 1;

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
 * 解析当前管理员可管理的品牌 ids：管理员自身品牌权限（后端 user/account 同口径隔离）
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

// cl-table（美容师账户：销售积分为主列；门店取 user_info 归属店，兜底账户冗余门店）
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
			label: t('销售积分'),
			prop: 'salePoints',
			minWidth: 100,
			sortable: 'custom'
		},
		{
			label: t('累计销售积分'),
			prop: 'totalSalePoints',
			minWidth: 110,
			sortable: 'custom'
		},
		{
			label: t('所属门店'),
			prop: 'expertDealerName',
			minWidth: 130,
			formatter: (row: any) => {
				return row.expertDealerName || row.dealerName || '-';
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
						refresh({
							accountType: ACCOUNT_TYPE,
							brandId: val,
							keyWord: Crud.value?.params?.keyWord
						});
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
							refresh({
								page: 1,
								accountType: ACCOUNT_TYPE,
								brandId: selectedBrand.value,
								keyWord: undefined,
								phone: undefined
							});
						}
					}
				}
			}
		}
	],
	onSearch: (form: any, { next }) => {
		// 始终显式带上 keyWord（清空时为 undefined），确保旧条件不会被 assign 残留在请求里
		next({
			accountType: ACCOUNT_TYPE,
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
		app.refresh({ accountType: ACCOUNT_TYPE });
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
		accountType: ACCOUNT_TYPE,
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
		expertDealerName: item.expertDealerName || item.dealerName || '-'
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

	// 可选品牌 ≤1 → 隐藏品牌筛选（用户不感知多品牌，数据固定该品牌）
	if (brandOptions.length <= 1) {
		Search.value?.hideItem('brandId');
	}

	// 默认选中第一个可管理品牌
	if (brandOptions.length > 0) {
		selectedBrand.value = brandOptions[0].value;
		Search.value?.setForm('brandId', brandOptions[0].value);
	}

	// 首次加载按默认品牌过滤（固定美容师账户类型）
	refresh({ accountType: ACCOUNT_TYPE, brandId: selectedBrand.value });
});
</script>
