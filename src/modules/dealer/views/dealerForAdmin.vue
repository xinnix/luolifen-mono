<template>
	<cl-crud ref="Crud">
		<cl-row>
			<!-- 刷新按钮 -->
			<cl-refresh-btn />
			<!-- 新增按钮 -->
			<!-- <cl-add-btn /> -->
			<!-- 删除按钮 -->
			<!-- <cl-multi-delete-btn /> -->

			<!-- 导入按钮 -->
			<el-dropdown @command="handleImportCommand">
				<el-button type="primary">
					{{ t('导入数据') }}
					<el-icon class="el-icon--right"><arrow-down /></el-icon>
				</el-button>
				<template #dropdown>
					<el-dropdown-menu>
						<el-dropdown-item command="dealer">{{ t('导入经销商') }}</el-dropdown-item>
						<el-dropdown-item command="store">{{ t('导入门店') }}</el-dropdown-item>
					</el-dropdown-menu>
				</template>
			</el-dropdown>

			<!-- 导出按钮 -->
			<cl-export-btn :columns="exportColumns" :data="onExportData" />

			<cl-flex1 />
			<!-- 条件搜索 -->
			<cl-search ref="Search" />
		</cl-row>

		<cl-row>
			<!-- 数据表格 -->
			<cl-table ref="Table">
				<template #column-brandIds="{ scope }">
					<div class="flex gap-1">
						<el-tag v-for="brand in getBrandIds(scope.row.brandIds)" :key="brand" size="small"
							effect="light">
							{{ getBrandName(brand) }}
						</el-tag>
					</div>
				</template>
			</cl-table>
		</cl-row>

		<!-- 新增、编辑 -->
		<cl-upsert ref="Upsert" />
		<view v-show="false">

			<!-- 经销商导入组件 -->
			<cl-import-btn ref="dealerImportRef" template="/经销商导入模板.xlsx" :on-config="onDealerImportConfig"
				:on-submit="onDealerImport" />

			<!-- 门店导入组件 -->
			<cl-import-btn ref="storeImportRef" template="/门店导入模板.xlsx" :on-config="onDealerImportConfig"
				:on-submit="onStoreImport" />
		</view>

	</cl-crud>
</template>

<script lang="ts" setup>
defineOptions({
	name: "dealer-dealer",
});

import { useCrud, useTable, useUpsert, useSearch } from "@cool-vue/crud";
import { useCool } from "/@/cool";
import { useI18n } from "vue-i18n";
import { Plugins } from "/#/crud";
import { computed, onMounted, reactive, ref } from "vue";
import { useUserStore } from "/@/modules/base/store/user";
import { ElMessage, ElMessageBox } from 'element-plus';
import { ArrowDown } from '@element-plus/icons-vue';
const { service } = useCool();
const { t } = useI18n();
const brandList = ref<any[]>([]);
const curUserDealer = ref();
const user = useUserStore();

// 导入相关
const dealerImportRef = ref();
const storeImportRef = ref();
// 选项
const options = reactive({
	level: [
		{ label: t("总部"), value: 0 },
		{ label: t("地区"), value: 1 },
		{ label: t("门店"), value: 2 },
		// { label: t("三级"), value: 3 },
	],
	status: [
		{ label: t("禁用"), value: 0, type: "danger" },
		{ label: t("启用"), value: 1, type: "success" },
	],
});

const exportColumns = computed(() => {
	return [...(Table.value?.columns || []), {
		label: t('上级'),
		prop: 'parentId',
		minWidth: 140,
	}]
})

async function onExportData(data: any) {
	return await service.dealer.dealer.list({
		brandIds: Crud.value?.params?.brandId,
		level: Crud.value?.params?.level,
		status: Crud.value?.params?.status,
		keyWord: Crud.value?.params?.keyWord,
	})
}

function onDealerImportConfig(Form: ClForm.Ref) {
	return [
		{
			label: "选择品牌",
			prop: "brandId",
			required: true,
			component: {
				name: "el-select",
				options: brandList.value.map((item: any) => {
					return {
						label: item.name,
						value: item.id
					}
				})
			},
		},
	]

}
// cl-upsert
const Upsert = useUpsert({
	items: [
		{
			label: t("名称"),
			prop: "name",
			component: { name: "el-input", props: { clearable: true } },
			span: 12,
			required: true,
		},
		{
			label: t("级别"),
			prop: "level",
			hook: "number",
			component: {
				name: "el-radio-group",
				props: { min: 1 },
				options: options.level.filter((x) => x.value !== 0),
			},
			value: 0,
			required: true,
		},
		{
			label: t("状态"),
			prop: "status",
			component: { name: "el-radio-group", options: options.status },
			value: 1,
			required: true,
		},
		{
			label: t("地址"),
			prop: "address",
			component: { name: "el-input", props: { clearable: true } },
			span: 12,
		},

		// {
		// 	label: t("邮箱"),
		// 	prop: "email",
		// 	component: { name: "el-input", props: { clearable: true } },
		// 	span: 12,
		// },
		{
			label: t("联系人"),
			prop: "contact",
			component: { name: "el-input", props: { clearable: true } },
			span: 12,
		},
		{
			label: t("电话"),
			prop: "phone",
			component: { name: "el-input", props: { clearable: true } },
			span: 12,
		},

		// {
		// 	label: t("营业执照"),
		// 	prop: "businessLicense",
		// 	component: {
		// 		name: "cl-upload",
		// 		props: {
		// 			limit: 1,
		// 			listType: "picture-card"
		// 		}
		// 	},
		// 	span: 12,
		// },

		{
			label: t("选择上级"),
			prop: "parentId",
			component: {
				name: "cl-select",
				props: {
					tree: true,
					current: true,
					labelKey: "name",
					valueKey: "id",

				}
			},
			span: 12,
			required: true
		},
		{
			label: t("代理品牌"),
			prop: "brandIds",
			component: {
				name: "el-select",
				props: {
					multiple: true,
					clearable: true,
				},
				options: [],

			},
			span: 12,
		}
	],
	async onOpened(data) {
		//从后端拿到 brands
		brandList.value = await service.brand.brand.list({
			status: 1
		});
		Upsert.value.setOptions("brandIds", brandList.value.map(x => {
			return { label: x.name, value: x.id + '' }
		}));
	},
});

// cl-table
const Table = useTable({
	columns: [
		{ type: "selection" },
		{ label: t("名称"), prop: "name", minWidth: 240, align: "left" },
		// { label: t("上级"), prop: "parentName", minWidth: 140 },
		{ label: t("级别"), prop: "level", minWidth: 100, dict: options.level },
		{ label: t("联系人"), prop: "contact", minWidth: 100 },
		{ label: t("电话"), prop: "phone", minWidth: 120 },
		{
			label: t("状态"), prop: "status", minWidth: 80, component: {
				name: "cl-switch"
			}
		},
		{
			label: t("代理品牌"),
			prop: "brandIds",
			minWidth: 220,
			// formatter(row) {
			// 	if (row.brandIds) {
			// 		const brandIds = row.brandIds.split(",");
			// 		return brandList.value.filter((x: any) => brandIds.includes(x.id + "")).map((x: any) => x.name).join(",");
			// 	}
			// 	return "";
			// },

		},
		{
			label: t("创建时间"),
			prop: "createTime",
			minWidth: 170,
			sortable: "desc",
			component: { name: "cl-date-text" },
		},
		{
			label: t("更新时间"),
			prop: "updateTime",
			minWidth: 170,
			sortable: "custom",
			component: { name: "cl-date-text" },
		},
		{
			type: "op",
			width: 150,
			buttons: [
				{
					label: "重置密码",
					type: "warning",
					onClick: ({ scope }) => {
						resetDealerPassword(scope.row);
					},
				},
			],
		},
	],
	plugins: [Plugins.Table.toTree()],
});

// cl-search
const Search = useSearch({
	items: [

		{
			label: t('级别'),
			prop: 'level',
			component: {
				name: 'el-select',
				props: {
					placeholder: t('请选择级别'),
					clearable: true,
					onChange: (value) => {
						Crud.value?.refresh({ level: value });
					}
				},
				options: options.level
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
					onChange: (value) => {
						Crud.value?.refresh({ status: value });
					}
				},
				options: options.status
			}
		},
		{
			label: t('代理品牌'),
			prop: 'brandId',
			component: {
				name: 'el-select',
				props: {
					placeholder: t('请选择品牌'),
					clearable: false, // 不允许清空
					onChange: (value) => {
						// 如果选择"全部品牌"（空值），则不传筛选参数
						if (value === '' || value === null || value === undefined) {
							Crud.value?.refresh({ brandIds: null });
						} else {
							// 选择具体品牌时进行筛选
							Crud.value?.refresh({ brandIds: [value] });
						}
					}
				},
				options: []
			}
		},
		{
			label: t('名称'),
			prop: 'keyWord',
			component: {
				name: 'el-input',
				props: {
					placeholder: t('请输入经销商名称'),
					clearable: true
				}
			}
		},
	],
	onSearch(data, { next }) {
		// 处理品牌筛选逻辑
		const params = { ...data };

		// 品牌筛选条件
		if (params.brandId && params.brandId !== '') {
			// 选择了具体品牌
			params.brandIds = [params.brandId];
		}
		// 如果选择"全部品牌"（空值）或没有选择，则不添加 brandIds 参数

		// 清理参数
		delete params.brandId;

		next(params);
	}
});

// cl-crud
const Crud = useCrud(
	{
		service: service.dealer.dealer,

		// 在刷新时处理品牌筛选
		// async onRefresh(params, { next }) {
		// 	const result = await next(params);

		// 	// 如果有品牌筛选条件，进行前端过滤
		// 	if (params.brandIdFilter && result?.list) {
		// 		result.list = result.list.filter(dealer => {
		// 			// 检查经销商的brandIds是否包含指定品牌
		// 			if (dealer.brandIds && Array.isArray(dealer.brandIds)) {
		// 				return dealer.brandIds.includes(params.brandIdFilter.toString());
		// 			} else if (dealer.brandIds && typeof dealer.brandIds === 'string') {
		// 				// 如果brandIds是字符串格式（逗号分隔）
		// 				return dealer.brandIds.split(',').includes(params.brandIdFilter.toString());
		// 			}
		// 			return false;
		// 		});

		// 		// 更新分页信息
		// 		if (result.pagination) {
		// 			result.pagination.total = result.list.length;
		// 		}
		// 	}

		// 	return result;
		// }
	},
	(app) => {
		app.refresh({});
	},
);
onMounted(async () => {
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
			refreshParams = {}; // 不传 brandIds 参数，显示所有数据
		} else {
			// 只有部分品牌权限时，选择第一个可用品牌
			defaultValue = brandOptions[0].value;
			refreshParams = { brandIds: [defaultValue] };
			console.log(refreshParams);
		}

		// 设置搜索表单的默认值
		Search.value?.setForm('brandId', defaultValue);
		// 立即触发筛选
		Crud.value?.refresh(refreshParams);
	}
});

// 刷新
function refresh(params?: any) {
	Crud.value?.refresh(params);
}

// 获取品牌ID数组
function getBrandIds(brandIds: string | string[]) {
	if (!brandIds) return [];
	if (Array.isArray(brandIds)) {
		return brandIds;
	}
	return brandIds.split(',').filter(id => id.trim());
}

// 根据品牌ID获取品牌名称
function getBrandName(brandId: string | number) {
	const brand = brandList.value.find(x => x.id === Number(brandId));
	return brand?.name || brandId;
}

// 处理导入命令
function handleImportCommand(command: string) {
	if (command === 'dealer') {
		dealerImportRef.value?.open();
	} else if (command === 'store') {
		storeImportRef.value?.open();
	}
}

// 经销商导入成功回调
async function onDealerImport(data: any, { done, close }) {
	console.log('经销商导入数据:', data);

	// 数据验证和处理
	const processedData = data.list.map((item, index) => {
		const processed = {
			name: item['经销商名称'].trim(),
			level: 1, // 经销商级别设为1（地区）
			status: parseInt(item['帐号状态'] == '正常' ? '1' : '0'),
			address: item.address || item['详细地址'].trim() || '',
			contact: item.contact || item['负责人'].trim() || '',
			phone: item.phone || item['电话'].trim() || '',
			dealerCode: item['经销商编号'].trim() || '',
			parentId: 1, // 总部
			brandIds: data.brandId || '',
		};

		// 数据验证
		if (!processed.name) {
			throw new Error(`第${index + 1}行：经销商名称不能为空`);
		}

		// 处理品牌ID
		if (processed.brandIds && typeof processed.brandIds === 'string') {
			processed.brandIds = processed.brandIds.split(',').map(id => id.trim()).filter(id => id);
		}

		return processed;
	});

	// 批量导入
	try {
		await importBatchData(processedData, 'dealer');
		done();
		close();
	} catch (error: any) {
		ElMessage.error(error.message);
		done();
	}
}

// 门店导入成功回调
async function onStoreImport(data: any, { done, close }) {
	console.log('门店导入数据:', data);

	// 数据验证和处理
	const processedData = data.list.map((item, index) => {
		const processed = {
			name: item['门店名称'].trim(),
			level: 2, // 门店级别设为2
			status: parseInt(item['帐号状态'] == '正常' ? '1' : '0'),
			address: item.address || item['详细地址'].trim() || '',
			contact: item.contact || item['负责人'].trim() || '',
			coordinates: item.coordinates || item['经纬度'].trim() || '',
			dealerCode: item['门店编号'].trim() || '',
			province: item.province || item['省'].trim() || '',
			city: item.city || item['市'].trim() || '',
			district: item.district || item['区'].trim() || '',
			phone: item.phone || item['联系手机'].trim() || '',
			brandIds: data.brandId || '',
			parentName: item['所属上级1'].trim() || '',
		};

		// 数据验证
		if (!processed.name) {
			throw new Error(`第${index + 1}行：门店名称不能为空`);
		}



		// 处理品牌ID
		if (processed.brandIds && typeof processed.brandIds === 'string') {
			processed.brandIds = processed.brandIds.split(',').map(id => id.trim()).filter(id => id);
		}

		return processed;
	});

	// 批量导入
	try {
		await importBatchData(processedData, 'store');
		done();
		close();
	} catch (error: any) {
		ElMessage.error(error.message);
		done();

	}
}

// 批量导入数据
async function importBatchData(data: any[], type: string) {
	try {
		if (!data || data.length === 0) {
			ElMessage.warning(`没有要导入的${type}数据`);
			return;
		}

		ElMessage.info(`正在导入${data.length}条${type}数据...`);
		await service.dealer.dealer.import({
			data: data,
			type: type
		});
		// 刷新列表
		refresh();

	} catch (error: any) {
		console.error(`批量导入${type}失败:`, error);
		ElMessage.error(`数据验证失败: ${error.message || '请检查数据格式'}`);
	}
}

// 重置经销商密码
async function resetDealerPassword(dealer: any) {
	if (!dealer.phone) {
		ElMessage.warning('该经销商未设置联系人手机号，无法重置密码');
		return;
	}

	// 验证手机号格式
	const phonePattern = /^1[3-9]\d{9}$/;
	if (!phonePattern.test(dealer.phone)) {
		ElMessage.warning('联系人手机号格式不正确，无法重置密码');
		return;
	}

	// 获取手机号后六位作为新密码
	const newPassword = dealer.phone.slice(-6);

	try {
		await ElMessageBox.confirm(
			`确定要重置经销商 "${dealer.name}" 的密码吗？\n新密码将设置为联系人手机号后六位：${newPassword}`,
			'确认重置密码',
			{
				confirmButtonText: '确定重置',
				cancelButtonText: '取消',
				type: 'warning',
			}
		);

		ElMessage.info('正在重置密码...');

		// 先通过手机号查找对应的用户
		const users = await service.base.sys.user.page({
			phone: dealer.phone,
			keyWord: dealer.phone
		});

		if (!users.list || users.list.length === 0) {
			throw new Error('未找到该手机号对应的用户账号');
		}

		// 找到经销商关联的用户账号
		const targetUser = users.list.find((user: any) =>
			user.phone === dealer.phone || user.dealerId === dealer.id
		) || users.list[0]; // 如果没找到精确匹配，使用第一个

		// 调用更新用户密码的接口
		await service.base.sys.user.update({
			id: targetUser.id,
			password: newPassword
		});

		ElMessage.success(`经销商 "${dealer.name}" 的密码重置成功！新密码为：${newPassword}`);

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
