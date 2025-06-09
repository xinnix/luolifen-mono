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
import { reactive, ref, onMounted } from 'vue';
import { useUserStore } from '/@/modules/base/store/user';

const { t } = useI18n();
const { service } = useCool();
const user = useUserStore();

// 品牌列表
const brandList = ref<any[]>([]);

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
			value: 0,
			type: 'primary'
		},
		{
			label: t('产品专家'),
			value: 1,
			type: 'success'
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
			type: 'selection',
			width: 60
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
		{
			label: t('性别'),
			prop: 'gender',
			dict: options.gender,
			minWidth: 120
		},
		{
			label: t('品牌'),
			prop: 'brandName',
			minWidth: 120,
			formatter: (row: any) => {
				return brandList.value.find(x => x.id === row.brandId)?.name || '';
			}
		},
		{
			label: t('当前积分'),
			prop: 'currentPoints',
			minWidth: 120
		},
		{
			label: t('累计积分'),
			prop: 'totalPoints',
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
		{
			prop: 'identity',
			label: t('身份'),
			component: {
				name: 'el-select',
				options: options.identity,
				props: {
					clearable: false,
					onChange: (value: any) => {
						Crud.value?.refresh({
							identity: value
						});
					}
				}
			},

		},
		{
			prop: 'phone',
			label: t('手机号'),
			component: { name: 'el-input' }
		},
		// {
		// 	prop: 'status',
		// 	label: t('状态'),
		// 	component: {
		// 		name: 'el-select',
		// 		options: options.status,
		// 		props: {
		// 			clearable: true
		// 		}
		// 	}
		// }
	],
	onSearch: (form: any) => {
		Crud.value?.refresh({
			brandId: form.brandId,
			identity: form.identity,
			keyWord: form.phone
		});
	}
});

// cl-crud
const Crud = useCrud(
	{
		service: service.user.wx
	},
	app => {
		// 初始刷新时使用用户自身的品牌权限
		app.refresh({
			identity: 0
		});
	}
);

// 刷新处理
function onRefresh(params?: any) {
	Crud.value?.refresh(params);
}

// 组件挂载时加载品牌列表
onMounted(async () => {
	try {
		// 加载品牌列表
		brandList.value = await service.brand.brand.list();

		// 设置搜索组件的品牌选项
		let brandOptions = brandList.value.map(x => ({
			label: x.name,
			value: x.id
		}));

		// 根据用户自身的品牌权限，来设置品牌选项
		const userBrandIds = user.info?.brandIds;
		if (userBrandIds && userBrandIds.length > 0) {
			brandOptions = brandOptions.filter(x => userBrandIds.includes(x.value + ''));
		}

		// 判断用户是否有权限访问所有品牌
		const hasAllBrandsAccess = !userBrandIds || userBrandIds.length === brandList.value.length;

		// 如果用户有权限访问所有品牌，添加"全部品牌"选项
		if (hasAllBrandsAccess) {
			brandOptions.unshift({ label: t('全部品牌'), value: null });
		}

		// 设置品牌选项
		Search.value?.setOptions('brandId', brandOptions);

		// 设置默认选择和触发筛选
		if (brandOptions.length > 0) {
			let defaultValue;
			let refreshParams = {};

			if (hasAllBrandsAccess) {
				// 有全部品牌权限时，默认选择"全部品牌"
				defaultValue = '';
				refreshParams = {}; // 不传 brandId 参数，显示所有数据
			} else {
				// 只有部分品牌权限时，选择第一个可用品牌
				defaultValue = brandOptions[0].value;
				refreshParams = { brandId: defaultValue };
			}

			// 设置搜索表单的默认值
			Search.value?.setForm('brandId', defaultValue);
			// 立即触发筛选
			Crud.value?.refresh(refreshParams);
		}
	} catch (error) {
		console.error('加载品牌列表失败:', error);
	}
});
</script>
