<template>
	<cl-dialog :model-value="visible" @update:model-value="$emit('update:visible', $event)" :title="'管理账号 - ' + dealerName" width="80%">
		<cl-crud ref="Crud">
			<cl-row>
				<cl-refresh-btn />
				<cl-add-btn />
				<cl-multi-delete-btn />
				<cl-flex1 />
				<cl-search-key :placeholder="$t('搜索用户名、姓名')" />
			</cl-row>

			<cl-row>
				<cl-table ref="Table">
					<template #column-roleName="{ scope }">
						<el-tag v-for="role in (scope.row.roleName?.split(',') || [])" :key="role" size="small" style="margin-right: 4px;">
							{{ role }}
						</el-tag>
					</template>
				</cl-table>
			</cl-row>

			<cl-row>
				<cl-flex1 />
				<cl-pagination />
			</cl-row>

			<cl-upsert ref="Upsert" />
		</cl-crud>
	</cl-dialog>
</template>

<script lang="ts" setup>
defineOptions({
	name: 'dealer-user-manager'
});

import { useCrud, useTable, useUpsert } from '@cool-vue/crud';
import { useCool } from '/@/cool';
import { useI18n } from 'vue-i18n';
import { Plugins } from '/#/crud';
import { ElMessageBox } from 'element-plus';
import { watch } from 'vue';

const props = defineProps({
	visible: { type: Boolean, default: false },
	dealerId: { type: Number, required: true },
	dealerName: { type: String, default: '' },
	dealerBrandIds: { type: Array as () => string[], default: () => [] }
});

const emit = defineEmits(['update:visible']);

const { service } = useCool();
const { t } = useI18n();

console.log('[DealerUserManager] 组件初始化', {
	dealerId: props.dealerId,
	dealerName: props.dealerName,
	hasService: !!service,
	hasSysUser: !!service?.base?.sys?.user,
	hasPageMethod: typeof service?.base?.sys?.user?.page === 'function',
	serviceKeys: service?.base?.sys?.user ? Object.keys(service.base.sys.user) : []
});

// cl-crud — 第二个回调在 cl-crud 挂载后触发（弹窗每次打开会重建，因为 cl-dialog 的 cacheKey 机制）
const Crud = useCrud(
	{
		service: service.base.sys.user,
		onDelete(selection, { next }) {
			ElMessageBox.confirm(
				t('确定删除选中的登录账号？'),
				t('提示'),
				{ type: 'warning' }
			)
				.then(() => {
					next({ ids: selection.map(e => e.id) });
				})
				.catch(() => null);
		},
		onRefresh(params: any, { next }) {
			console.log('[DealerUserManager] onRefresh', { params, dealerId: props.dealerId });
			// 始终按当前经销商标识过滤用户
			next({ ...params, dealerId: props.dealerId }).then(res => {
			console.log('[DealerUserManager] API response', JSON.parse(JSON.stringify(res)).list?.length || 'no list', res);
		}).catch(err => {
			console.error('[DealerUserManager] API error', err);
		});
		}
	},
	(app) => {
		console.log('[DealerUserManager] useCrud callback', { crud: !!app, dealerId: props.dealerId });
		app.refresh();
	}
);

// cl-table
const Table = useTable({
	autoHeight: false,
	columns: [
		{ type: 'selection', width: 60 },
		{ prop: 'username', label: t('用户名'), minWidth: 150 },
		{ prop: 'name', label: t('姓名'), minWidth: 120 },
		{ prop: 'phone', label: t('手机号码'), minWidth: 120 },
		{
			prop: 'status',
			label: t('状态'),
			minWidth: 100,
			component: { name: 'cl-switch' }
		},
		{
			prop: 'roleName',
			label: t('角色'),
			minWidth: 160
		},
		{
			prop: 'createTime',
			label: t('创建时间'),
			sortable: 'desc',
			minWidth: 170,
			component: { name: 'cl-date-text' }
		},
		{ type: 'op', align: 'left', headerAlign: 'left', buttons: ['edit', 'delete'] }
	]
});

// cl-upsert
const Upsert = useUpsert({
	dialog: {
		width: '700px'
	},

	items: [
		{
			prop: 'username',
			label: t('用户名'),
			span: 12,
			required: true,
			component: { name: 'el-input' }
		},
		{
			prop: 'name',
			label: t('姓名'),
			span: 12,
			required: true,
			component: { name: 'el-input' }
		},
		() => {
			return {
				prop: 'password',
				label: t('密码'),
				span: 12,
				required: Upsert.value?.mode === 'add',
				component: {
					name: 'el-input',
					props: {
						type: 'password',
						showPassword: true,
						autocomplete: 'new-password'
					}
				},
				rules: [
					{ min: 6, max: 16, message: t('密码长度在 6 到 16 个字符') }
				]
			};
		},
		{
			prop: 'phone',
			label: t('手机号码'),
			span: 12,
			component: { name: 'el-input' }
		},
		{
			prop: 'roleIdList',
			label: t('角色'),
			value: [],
			required: true,
			component: {
				name: 'el-select',
				options: [],
				props: {
					multiple: true,
					'multiple-limit': 3
				}
			}
		},
		{
			prop: 'status',
			label: t('状态'),
			value: 1,
			component: {
				name: 'el-radio-group',
				options: [
					{ label: t('启用'), value: 1 },
					{ label: t('禁用'), value: 0 }
				]
			}
		}
	],

	onSubmit(data: any, { next }) {
		// 自动关联当前经销商
		data.dealerId = props.dealerId;
		data.dealerName = props.dealerName;
		data.brandIds = props.dealerBrandIds;

		if (!data.nickName) {
			data.nickName = data.name;
		}
		if (!data.departmentId) {
			data.departmentId = 1;
		}

		next(data);
	},

	async onOpen() {
		// 只展示与当前经销商 level 一致的角色（0 总部 / 1 地区 / 2 门店），并排除超级管理员角色（id=1）
		const [roles, dealer] = await Promise.all([
			service.base.sys.role.list(),
			service.dealer.dealer.info({ id: props.dealerId })
		]);

		const level = dealer?.level;
		Upsert.value?.setOptions(
			'roleIdList',
			(roles || [])
				.filter(e => e.id !== 1 && (level === undefined || e.level === level))
				.map(e => ({
					label: e.name || '',
					value: e.id
				}))
		);
	},

	plugins: [Plugins.Form.setFocus('username')]
});

// 监听弹窗可见性变化，在显示时强制刷新数据
watch(() => props.visible, (val) => {
	console.log('[DealerUserManager] visible changed', { newVal: val, dealerId: props.dealerId, crudExists: !!Crud?.value });
});
</script>
