<template>
	<cl-crud ref="Crud">
		<cl-row>
			<!-- 刷新按钮 -->
			<cl-refresh-btn />
			<!-- 删除按钮 -->
			<!-- <cl-multi-delete-btn /> -->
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

		<!-- 新增、编辑 -->
		<cl-upsert ref="Upsert" />
	</cl-crud>
</template>

<script lang="ts" setup>
defineOptions({
	name: 'user-list'
});

import { useCrud, useSearch, useTable, useUpsert } from '@cool-vue/crud';
import { useI18n } from 'vue-i18n';
import { useCool } from '/@/cool';
import { h, reactive, ref, computed, onMounted } from 'vue';
import { useUserStore } from '/@/modules/base/store/user';

const { t } = useI18n();
const { service } = useCool();
const user = useUserStore();

// 当前登录管理员是否为总部（所属经销商 level=0 或超管 admin）
const isHeadquarters = computed(
	() =>
		user.info?.username === 'admin' ||
		user.info?.dealer?.level === 0
);

// 品牌列表
const brandList = ref<any[]>([]);
// 经销商列表
const dealerList = ref<any[]>([]);

const options = reactive({
	loginType: [
		{
			label: t('小程序'),
			value: 0,
			type: 'danger'
		},
		{
			label: t('公众号'),
			value: 1,
			type: 'success'
		},
		{
			label: t('H5'),
			value: 2
		}
	],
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
	],
	gender: [
		{
			label: t('未知'),
			value: 0,
			type: 'info'
		},
		{
			label: t('男'),
			value: 1,
			type: 'success'
		},
		{
			label: t('女'),
			value: 2,
			type: 'danger'
		}
	],
	status: [
		{
			label: t('禁用'),
			value: 0,
			type: 'danger'
		},
		{
			label: t('正常'),
			value: 1,
			type: 'success'
		},
		{
			label: t('已注销'),
			value: 2,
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
			minWidth: 150,
			formatter: (row: any) => {
				return row.id;
			}
		},
		{
			label: t('昵称'),
			prop: 'nickName',
			minWidth: 150,
			formatter: (row: any) => {
				return row.nickName || '微信用户';
			}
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
			label: t('手机号'),
			prop: 'phone',
			minWidth: 120
		},
		// {
		// 	label: t('性别'),
		// 	prop: 'gender',
		// 	dict: options.gender,
		// 	minWidth: 120
		// },
		{
			label: t('当前积分'),
			prop: 'currentPoints',
			minWidth: 220,
			formatter: (row: any) => {
				const total = row.currentPoints || 0;
				let accounts: any[] = [];
				try {
					const raw = typeof row.brandAccounts === 'string'
						? JSON.parse(row.brandAccounts)
						: row.brandAccounts || [];
					if (Array.isArray(raw)) accounts = raw;
				} catch (_) {}
				if (accounts.length <= 1) return total;
				return h('div', null, [
					h('div', { style: 'font-weight: bold' }, String(total)),
					h('div', { style: 'font-size: 12px; color: #999; line-height: 1.6' },
						accounts.map(a => h('div', null, (a.brandName || '未知品牌') + ': ' + (a.currentPoints ?? 0) + '分'))
					)
				]);
			}
		},
		{
			label: t('累计积分'),
			prop: 'totalPoints',
			minWidth: 220,
			formatter: (row: any) => {
				const total = row.totalPoints || 0;
				let accounts: any[] = [];
				try {
					const raw = typeof row.brandAccounts === 'string'
						? JSON.parse(row.brandAccounts)
						: row.brandAccounts || [];
					if (Array.isArray(raw)) accounts = raw;
				} catch (_) {}
				if (accounts.length <= 1) return total;
				return h('div', null, [
					h('div', { style: 'font-weight: bold' }, String(total)),
					h('div', { style: 'font-size: 12px; color: #999; line-height: 1.6' },
						accounts.map(a => h('div', null, (a.brandName || '未知品牌') + ': ' + (a.totalPoints ?? 0) + '分'))
					)
				]);
			}
		},
		{
			label: t('所属经销商'),
			prop: 'dealerName1',

			minWidth: 120
		},
		{
			label: t('身份'),
			prop: 'identity',
			dict: options.identity,
			minWidth: 120
		},

		{
			label: t('状态'),
			prop: 'status',
			minWidth: 120,
			dict: options.status
		},
		{
			label: t('创建时间'),
			prop: 'createTime',
			sortable: 'desc',
			minWidth: 170
		},
		// {
		// 	type: 'op'
		// }
	]
});

// cl-upsert
const Upsert = useUpsert({
	items: [
		{
			prop: 'avatarUrl',
			label: t('头像'),
			component: { name: 'cl-upload' }
		},
		{
			prop: 'nickName',
			label: t('昵称'),
			component: { name: 'el-input' },
			required: true
		},
		{
			prop: 'phone',
			label: t('手机号'),
			component: {
				name: 'el-input',
				props: {
					maxlength: 11
				}
			}
		},
		{
			prop: 'gender',
			label: t('性别'),
			value: 1,
			component: {
				name: 'el-radio-group',
				options: options.gender
			}
		},
		{
			prop: 'status',
			label: t('状态'),
			value: 1,
			component: {
				name: 'el-radio-group',
				options: options.status
			}
		}
	]
});

// cl-search
const Search = useSearch({
	items: [
		{
			prop: 'identity',
			label: t('身份'),
			component: {
				name: 'el-select',
				options: options.identity,
				props: {
					clearable: true
				}
			}
		},
		{
			prop: 'dealerId',
			label: t('所属经销商'),
			// 仅总部管理员显示；经销商管理员由后端强制隔离，无需也不应选择
			hidden: () => !isHeadquarters.value,
			component: {
				name: 'el-select',
				options: dealerList,
				props: {
					clearable: true,
					filterable: true,
					remote: true,
					remoteMethod: searchDealers,
					placeholder: '请输入经销商名称搜索',
					loading: false,
					onChange(value) {
						if (!value)
							Crud.value.refresh({
								dealerId: null
							});
					}
				}
			}
		},
		{
			prop: 'phone',
			label: t('手机号'),
			component: { name: 'el-input' }
		}
	],
	onSearch: (form: any) => {
		Crud.value?.refresh({
			identity: form.identity,
			dealerId: form.dealerId,
			keyWord: form.phone
		});
	}
});

// cl-crud
const Crud = useCrud(
	{
		service: service.user.info
	},
	app => {
		// 初始刷新时不设置身份筛选，展示所有用户
		app.refresh();
	}
);

// 刷新处理
function onRefresh(params?: any) {
	Crud.value?.refresh(params);
}

// 搜索经销商
async function searchDealers(query: string) {
	if (!query) {
		dealerList.value = [];
		return;
	}

	try {
		const res = await service.dealer.dealer.list({
			keyWord: query,
			status: 1 // 只获取启用状态的经销商
		});

		dealerList.value = res.map((dealer: any) => ({
			label: dealer.name,
			value: dealer.id
		}));
	} catch (error) {
		console.error('搜索经销商失败:', error);
		dealerList.value = [];
	}
}

// 组件挂载时加载品牌列表
onMounted(async () => {
	// 确保拿到最新的管理员信息（含 dealer.level）以决定是否显示经销商搜索项
	try {
		await user.get();
	} catch (error) {
		console.error('获取管理员信息失败:', error);
	}

	// 总部管理员才需要加载经销商下拉选项
	if (!isHeadquarters.value) return;

	// 初始化时加载部分经销商数据
	try {
		const res = await service.dealer.dealer.list({
			status: 1,
			pageSize: 20
		});

		dealerList.value = res.map((dealer: any) => ({
			label: dealer.name,
			value: dealer.id
		}));
	} catch (error) {
		console.error('加载经销商列表失败:', error);
	}
});
</script>
