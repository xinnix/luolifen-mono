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
				<!-- 服务品牌列自定义显示 -->
				<template #column-brandIds="{ scope }">
					<div class="flex flex-wrap gap-1">
						<el-tag
							v-for="brand in getUserBrands(scope.row.brandIds)"
							:key="brand.id"
							size="small"
							effect="light"
							type="primary"
						>
							{{ brand.name }}
						</el-tag>
						<span
							v-if="
								!scope.row.brandIds ||
								getUserBrands(scope.row.brandIds).length === 0
							"
							class="text-gray-400"
						>
							{{ t('未分配') }}
						</span>
					</div>
				</template>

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
import { useUserStore } from '../../base/store/user';
import { debounce } from 'lodash-es'; // 或自行实现防抖
import { onMounted, ref } from 'vue';

const { service, refs, setRefs } = useCool();
const { t } = useI18n();

const user = useUserStore();
const brandList = ref<any[]>([]);

// const { ViewGroup } = useViewGroup({
// 	title: t('用户列表')
// });

// cl-crud
const Crud = useCrud(
	{
		service: service.base.sys.user
	},
	app => {
		app.refresh({
			dealerId: user.info?.dealerId
		});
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
			label: t('经销商'),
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
			prop: 'phone',
			label: t('手机号码'),
			minWidth: 120
		},
		{
			prop: 'brandIds',
			label: t('服务品牌'),
			minWidth: 200
		},
		{
			prop: 'remark',
			label: t('备注'),
			minWidth: 200,
			showOverflowTooltip: true
		},
		{
			prop: 'createTime',
			label: t('创建时间'),
			sortable: 'desc',
			minWidth: 170
		},
		{
			type: 'op',
			buttons: ['edit', 'delete'],
			width: 270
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
		() => {
			return {
				prop: 'username',
				label: t('用户名'),
				// required: true,
				span: 12,
				component: {
					name: 'el-input',
					props: {
						clearable: true
					}
				},

				rules: [
					{
						required: true,
						message: t('请输入用户名')
					},
					{
						pattern: /^[a-zA-Z0-9_]{3,20}$/,
						message: t('用户名由3-20位字母、数字、下划线组成')
					},
					Upsert.value?.mode == 'add'
						? {
								validator: validateUsername, // 添加500ms防抖
								trigger: 'blur' // 触发时机：失去焦点 + 输入时变化（可添加'change'）
							}
						: {}
				]
			};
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
			prop: 'brandIds',
			label: t('服务品牌'),
			span: 12,
			hook: {
				bind: ['split', 'number'] // 通道流程，分割 -> 转成number -> 绑定值
			},
			component: {
				name: 'el-select',
				options: [],
				props: {
					multiple: true,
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
			dealerId: user.info?.dealerId,
			dealerName: user.info?.dealerName,
			...data
		});
	},

	async onOpen() {
		const res = await service.brand.brand.list();
		const brandOptions = res.filter(item => {
			return user.info?.dealer.brandIds.includes(item.id?.toString() || '');
		});

		Upsert.value?.setOptions(
			'brandIds',
			brandOptions.map(e => {
				return {
					label: e.name || '',
					value: e.id
				};
			})
		);

		if (Upsert.value?.mode == 'add') {
			Upsert.value?.setForm(
				'brandIds',
				brandOptions.map(e => e.id)
			);
		}

		// 设置权限列表
		service.base.sys.role
			.list({
				level: user.info?.dealer?.level
			})
			.then(res => {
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

// 挂载时加载品牌数据
onMounted(async () => {
	try {
		brandList.value = await service.brand.brand.list();
	} catch (error) {
		console.error('加载品牌列表失败:', error);
	}
});

// 刷新列表
function refresh(params?: any) {
	Crud.value?.refresh(params);
}

// 获取用户的服务品牌
function getUserBrands(brandIds: any) {
	if (!brandIds || !brandList.value.length) return [];

	const userBrandIds = Array.isArray(brandIds)
		? brandIds
		: brandIds
				.toString()
				.split(',')
				.filter((id: string) => id.trim());

	return userBrandIds
		.map((brandId: any) => {
			const brand = brandList.value.find(b => b.id === Number(brandId));
			return brand || { id: brandId, name: brandId };
		})
		.filter(brand => brand.name);
}

async function validateUsername(rule, value, callback) {
	if (!value) {
		return callback(new Error('用户名不能为空'));
	}

	try {
		// 实际替换为你的API请求
		const res = await service.base.sys.user.page({
			keyWord: value,
			page: 1,
			size: 1
		});
		const existsUser = res.list.find(user => user.username === value);

		if (!existsUser) {
			callback();
		} else {
			callback(new Error('用户名已被占用'));
		}
	} catch (error) {
		console.error('验证失败:', error);
		callback(new Error('验证服务异常，请稍后重试'));
	}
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
</script>
