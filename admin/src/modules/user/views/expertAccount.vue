<template>
	<cl-crud ref="Crud">
		<cl-row>
			<!-- 刷新按钮 -->
			<cl-refresh-btn />
			<!-- 导出按钮（专用导出列集：含员工积分存量迁移所需的身份解析键） -->
			<cl-export-btn :columns="exportColumns" :data="onExportData" />
			<!-- 下载导入 CSV（机读表头，供美丽俱乐部 staff-points-import 脚本直读） -->
			<el-button :loading="csvLoading" @click="downloadImportCsv">下载导入 CSV</el-button>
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
import { ElMessage } from 'element-plus';
import dayjs from 'dayjs';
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

// 下载导入 CSV 的 loading
const csvLoading = ref(false);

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
			// 上级经销商：与“所属门店”同口径 —— 用户归属门店的上级优先，
			// 兜底账户归属门店的上级（后端 accountParentDealerName）
			label: t('上级经销商'),
			prop: 'parentDealerName',
			minWidth: 130,
			formatter: (row: any) => {
				return row.expertParentDealerName || row.accountParentDealerName || '-';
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
		expertDealerName: item.expertDealerName || item.dealerName || '-',
		// 导出不走列 formatter，需在此补齐上级经销商列的值（口径同表格列）
		parentDealerName: item.expertParentDealerName || item.accountParentDealerName || '-',
		// 员工积分存量迁移（D5-B）解析键：美丽俱乐部侧 staff_points_accounts
		// 只认 identityType+identityExtId（=user_info.identityId=user_expert.id），
		// 不做手机号匹配；identityExtId 为空=挂起账户（userId null），导入侧落失败清单
		identityType: item.identity || '',
		identityExtId: item.identityExtId ?? ''
	}));
}

// 导出专用列集（不含头像/门店等展示列；与「下载导入 CSV」同字段名）
const exportColumns: any[] = [
	{ label: t('手机号'), prop: 'userPhone' },
	{ label: t('姓名'), prop: 'nickName' },
	{ label: t('identityType'), prop: 'identityType' },
	{ label: t('identityExtId'), prop: 'identityExtId' },
	{ label: t('销售积分'), prop: 'salePoints' },
	{ label: t('brandId'), prop: 'brandId' },
	{ label: t('品牌'), prop: 'brandName' }
];

// 客户端直出机读 CSV（表头与美丽俱乐部 staff-points-import 脚本对齐：
// 手机号/姓名/identityType/identityExtId/销售积分/brandId/品牌），
// 与 cl-export-btn（xlsx，运营人读）并行；纯前端 Blob，不落任何后端模型
async function downloadImportCsv() {
	csvLoading.value = true;
	try {
		const rows = await onExportData();
		const header = ['手机号', '姓名', 'identityType', 'identityExtId', '销售积分', 'brandId', '品牌'];
		const esc = (v: any) => {
			const s = v === null || v === undefined ? '' : String(v);
			return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
		};
		const lines = [
			header.join(','),
			...rows.map(r =>
				[r.userPhone, r.nickName, r.identityType, r.identityExtId, r.salePoints, r.brandId, r.brandName]
					.map(esc)
					.join(',')
			)
		];
		// BOM：Excel 打开中文不乱码
		const blob = new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
		const url = URL.createObjectURL(blob);
		const a = document.createElement('a');
		a.href = url;
		a.download = `staff-points-import-${dayjs().format('YYYYMMDD-HHmmss')}.csv`;
		a.click();
		URL.revokeObjectURL(url);
	} catch (err: any) {
		ElMessage.error(err.message || '导出失败');
	} finally {
		csvLoading.value = false;
	}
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
