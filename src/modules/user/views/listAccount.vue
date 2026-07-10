<template>
	<cl-crud ref="Crud">
		<cl-row>
			<!-- 刷新按钮 -->
			<cl-refresh-btn />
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
	name: 'user-list-account'
});

import { useCrud, useSearch, useTable } from '@cool-vue/crud';
import { useI18n } from 'vue-i18n';
import { useCool } from '/@/cool';
import { reactive, ref, onMounted } from 'vue';
import { useUserStore } from '/@/modules/base/store/user';

const { t } = useI18n();
const { service } = useCool();
const user = useUserStore();

// 当前选中品牌（默认第一个可管理品牌）
const selectedBrand = ref<number | undefined>(undefined);

// 当前登录管理员是否为总部
const brandList = ref<any[]>([]);

/**
 * 解析当前管理员的品牌权限为数字数组
 * brandIds 可能为 string[]（TypeORM simple-array 已解析）或原始字符串
 */
function getAdminBrandIds(): number[] {
	const raw = user.info?.brandIds;
	if (!raw) return [];
	if (Array.isArray(raw)) {
		return raw.map(Number).filter(id => Number.isFinite(id));
	}
	if (typeof raw === 'string') {
		return raw.split(',').map(s => Number(s.trim())).filter(id => Number.isFinite(id));
	}
	return [];
}

// 可管理的品牌列表（下拉选项用）
const manageableBrandOptions = ref<any[]>([]);

/**
 * 构建品牌下拉选项，按当前管理员品牌权限过滤
 * 超管 / 未配置 brandIds → 全部品牌
 */
function buildBrandOptions() {
	const ids = getAdminBrandIds();
	const opts = brandList.value.map((x: any) => ({
		label: x.name,
		value: x.id
	}));
	if (ids.length === 0) return opts;
	return opts.filter((x: any) => ids.includes(Number(x.value)));
}

const options = reactive({
	identity: [
		{
			label: t('普通用户'),
			value: 'user',
			type: 'primary'
		},
		{
			label: t('产品专家'),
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

// cl-table
const Table = useTable({
	columns: [
		{
			label: t('ID'),
			prop: 'id',
			minWidth: 100
		},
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
			label: t('昵称'),
			prop: 'nickName',
			minWidth: 130,
			formatter: (row: any) => {
				return row.nickName || '微信用户';
			}
		},
		{
			label: t('手机号'),
			prop: 'userPhone',
			minWidth: 120
		},
		{
			label: t('身份'),
			prop: 'identity',
			dict: options.identity,
			minWidth: 100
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
			label: t('所属经销商'),
			prop: 'dealerName',
			minWidth: 130,
			formatter: (row: any) => {
				return row.dealerName || '-';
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
						refresh({ brandId: val });
					}
				},
				options: []
			}
		},
		{
			prop: 'phone',
			label: t('手机号/昵称'),
			component: { name: 'el-input', props: { clearable: true, placeholder: '输入手机号或昵称搜索' } }
		}
	],
	onSearch: (form: any, { next }) => {
		const params: any = {
			brandId: form.brandId || selectedBrand.value
		};
		if (form.phone) {
			params.keyWord = form.phone;
		}
		next(params);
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

onMounted(async () => {
	// 确保管理员信息已加载
	try {
		await user.get();
	} catch (error) {
		console.error('获取管理员信息失败:', error);
	}

	// 加载所有品牌
	try {
		const res = await service.brand.brand.list();
		brandList.value = res || [];
	} catch (error) {
		console.error('加载品牌列表失败:', error);
	}

	// 构建可管理品牌下拉选项
	const brandOptions = buildBrandOptions();
	Search.value?.setOptions('brandId', brandOptions);

	// 默认选中第一个可管理品牌
	if (brandOptions.length > 0) {
		selectedBrand.value = brandOptions[0].value;
		Search.value?.setForm('brandId', brandOptions[0].value);
	}

	// 首次加载按默认品牌过滤
	refresh({ brandId: selectedBrand.value });
});
</script>
