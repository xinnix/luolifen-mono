<template>
	<cl-crud ref="Crud">
		<cl-row>
			<!-- 刷新按钮 -->
			<cl-refresh-btn />
			<!-- 新增按钮 -->
			<cl-add-btn />
			<!-- 批量删除按钮 -->
			<cl-multi-delete-btn />
			<!-- 导出按钮 -->
			<el-button type="success" @click="exportUserExcel" :loading="exportLoading">
				<el-icon style="margin-right: 4px">
					<download />
				</el-icon>
				导出账号信息
			</el-button>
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
			<cl-search ref="Search" />
		</cl-row>

		<cl-row>
			<cl-table ref="Table">
				<template #column-brandIds="{ scope }">
					<div class="flex flex-wrap gap-1">
						<el-tag
v-for="brand in getUserBrands(scope.row.brandIds)" :key="brand.id" size="small"
							effect="light" type="primary">
							{{ brand.name }}
						</el-tag>
						<span
v-if="
							!scope.row.brandIds ||
							getUserBrands(scope.row.brandIds).length === 0
						" class="text-gray-400">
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
			<!-- 更多操作(重置密码) -->
			<template #slot-more="{ scope }">
				<op-more :scope="scope" :items="passwordMoreItems(scope.row)" />
			</template>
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

import { useTable, useUpsert, useCrud, useSearch } from '@cool-vue/crud';
import { useCool } from '/@/cool';
import DeptList from '../components/dept-list.vue';
import UserMove from '../components/user-move.vue';
import { useViewGroup } from '/@/plugins/view';
import { useI18n } from 'vue-i18n';
import { Plugins } from '/#/crud';
import { ElMessage, ElMessageBox } from 'element-plus';
import { Download } from '@element-plus/icons-vue';
import { onMounted, ref } from 'vue';
import * as XLSX from 'xlsx';

const { service, refs, setRefs } = useCool();
const { t } = useI18n();
const brandList = ref<any[]>([]);
// 导出加载状态
const exportLoading = ref(false);
// 经销商树懒加载缓存（供 el-tree-select 展示选中节点名称）
const dealerTreeCacheData = ref<any[]>([]);
// 经销商树加载状态
const parentDealerLoading = ref(false);

// const { ViewGroup } = useViewGroup({
// 	title: t('用户列表')
// });

// 挂载时加载品牌数据
onMounted(async () => {
	try {
		brandList.value = await service.brand.brand.list();
	} catch (error) {
		console.error('加载品牌列表失败:', error);
	}
});

// cl-crud
const Crud = useCrud(
	{
		service: service.base.sys.user
	},
	app => {
		app.refresh();
	}
);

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
			prop: 'brandIds',
			label: t('服务品牌'),
			minWidth: 200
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
				{ label: t('手动'), value: 0, type: 'success' },
				{ label: t('导入'), value: 1, type: 'danger' }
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
			align: 'left',
			headerAlign: 'left',
			buttons: ['edit', 'delete', 'slot-more']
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
			prop: 'dealerId',
			label: t('所属经销商'),
			span: 12,
			required: true,
			component: {
				name: 'el-tree-select',
				props: {
					lazy: true,
					load: loadDealerTreeLazy,
					nodeKey: 'id',
					props: { isLeaf: 'isLeaf', label: 'label' },
					cacheData: dealerTreeCacheData.value,
					filterable: true,
					checkStrictly: true,
					clearable: true,
					highlightCurrent: true,
					placeholder: t('请选择或搜索经销商'),
					style: 'width: 100%',
					loading: parentDealerLoading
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
					placeholder: t('客服、库管请选择服务品牌，其他角色可忽略')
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
			prop: 'qywxUserId',
			label: t('企业微信用户ID'),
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
		delete data.dealerName;
		next({
			// departmentId: ViewGroup.value?.selected?.id,
			dealerName: dealerTreeCacheData.value.find(i => i.id == data.dealerId)?.label || '',
			...data
		});
	},

	async onOpen(data) {
		service.brand.brand.list().then(res => {
			Upsert.value?.setOptions(
				'brandIds',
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

		// 编辑时预缓存经销商信息，使 el-tree-select 能正确显示名称（见下方 onOpened）
	},

	onOpened(data) {
		// cl-upsert 的 onOpen 调用时未传 data 参数且表单数据尚未绑定，
		// 因此需在 onOpened（表单已绑定）时缓存编辑数据的经销商名称
		if (data?.dealerId) {
			service.dealer.dealer.info({ id: data.dealerId }).then((dealer) => {
				if (dealer && !dealerTreeCacheData.value.some(d => d.id == data.dealerId)) {
					dealerTreeCacheData.value.push({
						id: dealer.id,
						label: dealer.name,
						value: dealer.id
					});
				}
			}).catch(() => {});
		}
	},

	plugins: [Plugins.Form.setFocus('name')]
});

// cl-search
const Search = useSearch({
	items: [
		{
			label: t('用户名/姓名'),
			prop: 'keyWord',
			component: {
				name: 'el-input',
				props: {
					placeholder: t('搜索用户名、姓名'),
					clearable: true,
					onChange(val) {
						if (!val) {
							refresh({
								keyWord: null
							})
						}
					}
				}
			}
		},
		{
			label: t('经销商名称'),
			prop: 'dealerName',
			component: {
				name: 'el-input',
				props: {
					placeholder: t('请输入经销商名称'),
					clearable: true,
					onChange(val) {
						if (!val) {
							refresh({
								dealerName: null
							})
						}
					}
				}
			}
		},
		{
			label: t('状态'),
			prop: 'status',
			component: {
				name: 'el-select',
				props: {
					placeholder: t('请选择状态'),
					clearable: true,
					onChange(val) {
						refresh({
							status: val
						})
					}
				},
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
	]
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

// 更多操作：重置密码
function passwordMoreItems(user: any) {
	return [
		{
			label: '重置密码',
			type: 'warning',
			onClick: () => resetUserPassword(user)
		}
	];
}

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
				type: 'warning'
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

// 导出用户账号信息
async function exportUserExcel() {
	try {
		exportLoading.value = true;
		ElMessage.info('正在获取用户数据...');

		// 获取所有用户数据（不分页）
		const response = await service.base.sys.user.page({
			page: 1,
			size: 10000 // 设置一个很大的数字来获取所有数据
		});

		if (!response.list || response.list.length === 0) {
			ElMessage.warning('没有可导出的用户数据');
			return;
		}

		// 整理导出数据
		const rows = response.list.map((user: any) => ({
			姓名: user.name || '',
			用户名: user.username || '',
			昵称: user.nickName || '',
			手机号码: user.phone || '',
			邮箱: user.email || '',
			角色: user.roleName || '',
			所属经销商: user.dealerName || '',
			服务品牌: user.brandName || '',
			状态: user.status === 1 ? '启用' : '禁用',
			录入方式: user.isImport === 1 ? '导入' : '手动',
			备注: user.remark || '',
			创建时间: user.createTime || ''
		}));

		// 生成 worksheet
		const ws = XLSX.utils.json_to_sheet(rows);

		// 设置列宽
		const colWidths = [
			{ wch: 12 }, // 姓名
			{ wch: 15 }, // 用户名
			{ wch: 12 }, // 昵称
			{ wch: 15 }, // 手机号码
			{ wch: 20 }, // 邮箱
			{ wch: 20 }, // 角色
			{ wch: 15 }, // 所属经销商
			{ wch: 15 }, // 服务品牌
			{ wch: 8 }, // 状态
			{ wch: 10 }, // 录入方式
			{ wch: 30 }, // 备注
			{ wch: 20 } // 创建时间
		];
		ws['!cols'] = colWidths;

		// 生成 workbook
		const wb = XLSX.utils.book_new();
		XLSX.utils.book_append_sheet(wb, ws, '用户账号信息');

		// 生成文件名
		const fileName = `用户账号信息_${new Date().toLocaleDateString()}.xlsx`;

		// 导出文件
		XLSX.writeFile(wb, fileName);

		ElMessage.success(`成功导出 ${rows.length} 条用户账号信息`);
	} catch (error: any) {
		console.error('导出用户账号信息失败:', error);
		ElMessage.error(`导出失败: ${error.message || '请稍后重试'}`);
	} finally {
		exportLoading.value = false;
	}
}

// 经销商树懒加载（el-tree-select 使用）
async function loadDealerTreeLazy(node: any, resolve: (data: any[]) => void) {
	parentDealerLoading.value = true;
	try {
		const params: Record<string, any> = {};
		if (node.level > 0) {
			params.parentId = node.data.id;
		}
		const res = await service.dealer.dealer.list(params);
		let children = (res || []).map((d: any) => ({
			id: d.id,
			label: d.name,
			value: d.id,
			parentId: d.parentId,
			level: d.level,
			isLeaf: d.level >= 2 || d.isStore === 1
		}));
		// 根节点：只保留 level=0 的顶层节点
		if (node.level === 0) {
			children = children.filter(d => d.level === 0);
		}
		// 缓存已加载节点，使 el-tree-select 能正确显示选中节点名称
		children.forEach(c => {
			if (!dealerTreeCacheData.value.some(d => d.id === c.id)) {
				dealerTreeCacheData.value.push(c);
			}
		});
		resolve(children);
	} catch (error) {
		console.error('加载经销商树子节点失败:', error);
		resolve([]);
	} finally {
		parentDealerLoading.value = false;
	}
}
</script>
