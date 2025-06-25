<template>

	<cl-crud ref="Crud">
		<cl-row>
			<!-- 刷新按钮 -->
			<cl-refresh-btn />
			<!-- 新增按钮 -->
			<cl-add-btn />
			<!-- 批量删除按钮 -->
			<cl-multi-delete-btn />
			<!-- 用户转移 -->
			<!-- <el-button
						v-permission="service.base.sys.user.permission.move"
						type="success"
						:disabled="Table?.selection.length == 0"
						@click="toMove()"
					>
						{{ $t('转移') }}
					</el-button> -->
			<cl-flex1 />
			<cl-search-key :placeholder="$t('搜索用户名、姓名')" />
		</cl-row>

		<cl-row>
			<cl-table ref="Table">
				<!-- 单个转移 -->
				<!-- <template #slot-btn="{ scope }">
							<el-button
								v-permission="service.base.sys.user.permission.move"
								text
								@click="toMove(scope.row)"
							>
								{{ $t('转移') }}
							</el-button>
						</template> -->
			</cl-table>
		</cl-row>

		<cl-row>
			<cl-flex1 />
			<cl-pagination />
		</cl-row>

		<!-- 新增、编辑 -->
		<cl-upsert ref="Upsert" />

		<!-- 移动 -->
		<!-- <user-move :ref="setRefs('userMove')" /> -->
	</cl-crud>


</template>

<script lang="ts" setup>
defineOptions({
	name: 'sys-user'
});

import { useTable, useUpsert, useCrud } from '@cool-vue/crud';
import { useCool } from '/@/cool';
import DeptList from '../components/dept-list.vue';
import UserMove from '../components/user-move.vue';
import { useViewGroup } from '/@/plugins/view';
import { useI18n } from 'vue-i18n';
import { Plugins } from '/#/crud';
import { ElMessage, ElMessageBox } from 'element-plus';

const { service, refs, setRefs } = useCool();
const { t } = useI18n();

// const { ViewGroup } = useViewGroup({
// 	title: t('用户列表')
// });

// cl-crud
const Crud = useCrud(
	{
		service: service.base.sys.user,
	},
	(app) => {
		app.refresh();
	}
);

// cl-table
const Table = useTable({
	columns: [
		{
			type: 'selection',
			width: 60
		},
		{
			prop: 'headImg',
			label: t('头像'),
			component: {
				name: 'cl-avatar',
				props: {
					size: 32
				}
			}
		},
		{
			prop: 'username',
			label: t('用户名'),
			minWidth: 150
		},

		{
			prop: 'name',
			label: t('姓名'),
			minWidth: 120
		},
		{
			prop: 'phone',
			label: t('手机号码'),
			minWidth: 120
		},
		{
			prop: 'nickName',
			label: t('昵称'),
			minWidth: 120
		},
		// {
		// 	prop: 'departmentName',
		// 	label: t('部门名称'),
		// 	minWidth: 120
		// },
		{
			prop: 'dealerName',
			label: t('所属经销商'),
			minWidth: 120
		},
		{
			prop: 'roleName',
			label: t('角色'),
			headerAlign: 'center',
			minWidth: 160,
			dict: [],
			formatter(row) {
				return row.roleName?.split(',');
			}
		},
		{
			prop: 'status',
			label: t('状态'),
			minWidth: 100,
			component: {
				name: 'cl-switch'
			}
		},

		{
			prop: 'remark',
			label: t('备注'),
			minWidth: 200,
			showOverflowTooltip: true
		},
		{
			prop: 'isImport',
			label: t('录入方式'),
			minWidth: 100,
			dict: [
				{ label: t('手动'), value: 0, type: "success" },
				{ label: t('导入'), value: 1, type: "danger" },
			]
		},
		{
			prop: 'createTime',
			label: t('创建时间'),
			sortable: 'desc',
			minWidth: 170
		},
		{
			type: 'op',
			buttons: [
				'edit',
				{
					label: '重置密码',
					type: 'warning',
					onClick: ({ scope }) => {
						resetUserPassword(scope.row);
					},
				}
			],
			width: 300
		}
	]
});

// cl-upsert
const Upsert = useUpsert({
	dialog: {
		width: '800px'
	},

	items: [
		{
			prop: 'headImg',
			label: t('头像'),
			component: {
				name: 'cl-upload',
				props: {
					text: t('选择头像')
				}
			}
		},
		{
			prop: 'name',
			label: t('姓名'),
			span: 12,
			required: true,
			component: {
				name: 'el-input'
			}
		},
		{
			prop: 'nickName',
			label: t('昵称'),
			required: true,
			span: 12,
			component: {
				name: 'el-input'
			}
		},
		{
			prop: 'username',
			label: t('用户名'),
			required: true,
			span: 12,
			component: {
				name: 'el-input'
			}
		},
		() => {
			return {
				prop: 'password',
				label: t('密码'),
				span: 12,
				required: Upsert.value?.mode == 'add',
				component: {
					name: 'el-input',
					props: {
						type: 'password',
						showPassword: true,
						autocomplete: 'new-password'
					}
				},
				rules: [
					{
						min: 6,
						max: 16,
						message: t('密码长度在 6 到 16 个字符')
					}
				]
			};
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
			prop: 'brandId',
			label: t('服务品牌'),
			span: 12,
			component: {
				name: 'el-select',
				options: [],
				props: {
					placeholder: t('客服请选择服务品牌，其他角色可忽略')
				}
			}
		},
		{
			prop: 'phone',
			label: t('手机号码'),
			span: 12,
			component: {
				name: 'el-input'
			}
		},
		{
			prop: 'email',
			label: t('邮箱'),
			span: 12,
			component: {
				name: 'el-input'
			}
		},
		{
			prop: 'remark',
			label: t('备注'),
			component: {
				name: 'el-input',
				props: {
					type: 'textarea',
					rows: 4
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
					{
						label: t('启用'),
						value: 1
					},
					{
						label: t('禁用'),
						value: 0
					}
				]
			}
		}
	],

	onSubmit(data, { next }) {
		next({
			// departmentId: ViewGroup.value?.selected?.id,
			...data
		});
	},

	async onOpen() {
		service.brand.brand.list().then(res => {
			Upsert.value?.setOptions(
				'brandId',
				res.map(e => {
					return {
						label: e.name || '',
						value: e.id
					};
				})
			);
		});

		// 设置权限列表
		service.base.sys.role.list().then(res => {
			Upsert.value?.setOptions(
				'roleIdList',
				res.map(e => {
					return {
						label: e.name || '',
						value: e.id
					};
				})
			);
		});
	},

	plugins: [Plugins.Form.setFocus('name')]
});

// 刷新列表
function refresh(params?: any) {
	Crud.value?.refresh(params);
}

// 新增成员
// function onUserAdd({ id }: Eps.BaseSysDepartmentEntity) {
// 	Crud.value?.rowAppend({
// 		departmentId: id
// 	});
// }

// 移动成员
// async function toMove(item?: Eps.BaseSysDepartmentEntity) {
// 	let ids: number[] = [];

// 	if (item) {
// 		ids = [item.id!];
// 	} else {
// 		ids = Table.value?.selection.map(e => e.id) || [];
// 	}

// 	refs.userMove.open(ids);
// }

// 重置用户密码
async function resetUserPassword(user: any) {
	if (!user.phone) {
		ElMessage.warning('该用户未设置手机号，无法重置密码');
		return;
	}

	// 验证手机号格式
	const phonePattern = /^1[3-9]\d{9}$/;
	if (!phonePattern.test(user.phone)) {
		ElMessage.warning('手机号格式不正确，无法重置密码');
		return;
	}

	// 获取手机号后六位作为新密码
	const newPassword = user.phone.slice(-6);

	try {
		await ElMessageBox.confirm(
			`确定要重置用户 "${user.name}" 的密码吗？\n新密码将设置为手机号后六位：${newPassword}`,
			'确认重置密码',
			{
				confirmButtonText: '确定重置',
				cancelButtonText: '取消',
				type: 'warning',
			}
		);

		ElMessage.info('正在重置密码...');

		// 调用更新用户密码的接口
		await service.base.sys.user.update({
			id: user.id,
			password: newPassword
		});

		ElMessage.success(`用户 "${user.name}" 的密码重置成功！新密码为：${newPassword}`);

	} catch (error: any) {
		if (error === 'cancel') {
			ElMessage.info('已取消重置密码');
		} else {
			console.error('重置密码失败:', error);
			ElMessage.error(`重置密码失败: ${error.message || '请稍后重试'}`);
		}
	}
}
</script>