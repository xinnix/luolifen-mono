<template>
	<cl-crud ref="Crud">
		<cl-row>
			<!-- 刷新按钮 -->
			<cl-refresh-btn />
			<!-- 新增按钮 -->
			<!-- <cl-add-btn /> -->
			<!-- 删除按钮 -->
			<cl-multi-delete-btn />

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
	name: 'dealer-dealer'
});

import { useCrud, useTable, useUpsert, useSearch } from '@cool-vue/crud';
import { useCool } from '/@/cool';
import { useI18n } from 'vue-i18n';
import { Plugins } from '/#/crud';
import { computed, onMounted, reactive, ref } from 'vue';
import { useUserStore } from '/@/modules/base/store/user';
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
		{ label: t('总部'), value: 0, type: 'success' },
		{ label: t('区域'), value: 1, type: 'primary' },
		{ label: t('门店'), value: 2, type: 'warning' }
		// { label: t("三级"), value: 3 },
	],
	status: [
		{ label: t('禁用'), value: 0, type: 'danger' },
		{ label: t('启用'), value: 1, type: 'success' }
	]
});

const exportColumns = computed(() => {
	return [
		...(Table.value?.columns || []),
		{
			label: t('上级'),
			prop: 'parentName',
			minWidth: 140
		},
		{
			label: t('代理品牌'),
			prop: 'brandNames',
			minWidth: 140
		}
	];
});

async function onExportData(data: any) {
	const res = await service.dealer.dealer.list({
		brandIds: Crud.value?.params?.brandId,
		level: Crud.value?.params?.level,
		status: Crud.value?.params?.status,
		keyWord: Crud.value?.params?.keyWord
	});
	const levelNames = ['总部', '一级经销商', '二级经销商', '三级经销商', '四级经销商', '五级经销商'];
	return res.map((item: any) => {
		return {
			...item,
			level: levelNames[item.level] || `${item.level}级经销商`,
			isStore: item.isStore === 1 ? '是' : '否',
			status: item.status === 1 ? t('启用') : t('禁用'),
			brandNames: item.brandIds
				.split(',')
				.map((brandId: string) => {
					return brandList.value.find((brand: any) => brand.id === Number(brandId))?.name;
				})
				.join(','),
			parentName: res.find((t: any) => t.id === item.parentId)?.name
		};
	});
}

function onDealerImportConfig(Form: ClForm.Ref) {
	return [
		{
			label: '选择品牌',
			prop: 'brandId',
			required: true,
			component: {
				name: 'el-select',
				options: brandList.value.map((item: any) => {
					return {
						label: item.name,
						value: item.id
					};
				})
			}
		}
	];
}
// cl-upsert
const Upsert = useUpsert({
	items: [
		{
			label: t('名称'),
			prop: 'name',
			component: { name: 'el-input', props: { clearable: true } },
			span: 12,
			required: true
		},
		{
			label: t('是否为门店'),
			prop: 'isStore',
			component: {
				name: 'el-radio-group',
				options: [
					{ label: '否', value: 0 },
					{ label: '是', value: 1 }
				]
			},
			value: 0,
			span: 12,
			required: true,
		},
		{
			label: t('状态'),
			prop: 'status',
			component: { name: 'el-radio-group', options: options.status },
			value: 1,
			required: true
		},
		{
			label: t('地址'),
			prop: 'address',
			component: { name: 'el-input', props: { clearable: true } },
			span: 12
		},

		// {
		// 	label: t("邮箱"),
		// 	prop: "email",
		// 	component: { name: "el-input", props: { clearable: true } },
		// 	span: 12,
		// },
		{
			label: t('联系人'),
			prop: 'contact',
			component: { name: 'el-input', props: { clearable: true } },
			span: 12
		},
		{
			label: t('电话'),
			prop: 'phone',
			component: { name: 'el-input', props: { clearable: true } },
			span: 12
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
			label: t('选择上级'),
			prop: 'parentId',
			hidden: ({ scope }) => scope.level === 0,
			component: {
				name: 'cl-select',
				props: {
					tree: true,
					current: true,
					labelKey: 'name',
					valueKey: 'id',
					checkStrictly: true
				}
			},
			span: 12,
			required: true
		},
		{
			label: t('代理品牌'),
			prop: 'brandIds',
			component: {
				name: 'el-select',
				props: {
					multiple: true,
					clearable: true
				},
				options: []
			},
			span: 12
		}
	],
	async onOpened(data) {
		// 从后端拿到 brands
		brandList.value = await service.brand.brand.list({
			status: 1
		});

		// 设置品牌选项
		Upsert.value.setOptions(
			'brandIds',
			brandList.value.map(x => {
				return { label: x.name, value: x.id + '' };
			})
		);

	},
	async onSubmit(data, { next, close, done }) {
		console.log('=== onSubmit 调用 ===');
		console.log('data:', data);
		console.log('回调函数对象:', { next, close, done });

		// 提交前处理brandIds格式
		if (data.brandIds && Array.isArray(data.brandIds)) {
			console.log('brandIds 原始值:', data.brandIds);
			// 将数组转换为逗号分隔的字符串
			data.brandIds = data.brandIds.join(',');
			console.log('brandIds 转换后:', data.brandIds);
		}

		console.log('调用 next(data)');
		try {
			const result = await next(data);
			console.log('next 返回结果:', result);
			return result;
		} catch (error) {
			console.error('next 调用错误:', error);
			throw error;
		}
	},
	submitClose: false
});

// cl-table
const Table = useTable({
	columns: [
		{ type: 'selection' },
		{ label: t('名称'), prop: 'name', minWidth: 340, align: 'left' },
		{ label: t('编号'), prop: 'dealerCode', minWidth: 240, align: 'left' },
		// { label: t("上级"), prop: "parentName", minWidth: 140 },
		// 是否门店显示
		{
			label: t('是否门店'),
			prop: 'isStore',
			minWidth: 100,
			formatter(row: any) {
				return row.isStore === 1 ? '是' : '否';
			}
		},
		{ label: t('联系人'), prop: 'contact', minWidth: 100 },
		{ label: t('电话'), prop: 'phone', minWidth: 120 },
		{
			label: t('状态'),
			prop: 'status',
			minWidth: 80,
			component: {
				name: 'cl-switch'
			}
		},
		{
			label: t('代理品牌'),
			prop: 'brandIds',
			minWidth: 220
			// formatter(row) {
			// 	if (row.brandIds) {
			// 		const brandIds = row.brandIds.split(",");
			// 		return brandList.value.filter((x: any) => brandIds.includes(x.id + "")).map((x: any) => x.name).join(",");
			// 	}
			// 	return "";
			// },
		},
		{
			label: t('录入方式'),
			prop: 'isImport',
			minWidth: 80,
			dict: [
				{ label: t('手动'), value: 0, type: 'success' },
				{ label: t('导入'), value: 1, type: 'danger' }
			]
		},
		{
			label: t('创建时间'),
			prop: 'createTime',
			minWidth: 170,
			sortable: 'desc',
			component: { name: 'cl-date-text' }
		},
		{
			label: t('更新时间'),
			prop: 'updateTime',
			minWidth: 170,
			sortable: 'custom',
			component: { name: 'cl-date-text' }
		},
		{
			type: 'op',
			width: 220,
			buttons: ['edit', 'delete']
		}
	],
	plugins: [Plugins.Table.toTree()]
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
					onChange: value => {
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
					onChange: value => {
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
					clearable: true, // 允许清空，清空时显示全部
					onChange: value => {
						// 清空时显示全部数据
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
					placeholder: t('请输入经销商名称或编号'),
					clearable: true
				}
			}
		}
	],
	onSearch(data, { next }) {
		// 处理品牌筛选逻辑
		const params = { ...data };

		// 品牌筛选条件：只有选择了具体品牌时才添加brandIds参数
		if (params.brandId && params.brandId !== '') {
			// 选择了具体品牌
			params.brandIds = [params.brandId];
		} else {
			// 选择"全部品牌"或未选择，不添加brandIds参数，显示所有数据
			delete params.brandIds;
		}

		// 清理参数
		delete params.brandId;

		next(params);
	}
});

// cl-crud
const Crud = useCrud(
	{
		service: service.dealer.dealer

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
	app => {
		app.refresh({});
	}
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

	// 添加"全部品牌"选项到列表顶部
	brandOptions.unshift({ label: t('全部品牌'), value: '' });

	// 设置品牌选项
	Search.value?.setOptions('brandId', brandOptions);

	// 设置默认选择"全部品牌"并显示所有数据
	Search.value?.setForm('brandId', '');
	Crud.value?.refresh({});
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
			level: 1, // 经销商级别设为1（地区）- 已废弃，改用isStore
			isStore: 0, // 经销商默认不是门店
			status: item['帐号状态'].trim() == '正常' ? 1 : 0,
			address: item.address || item['详细地址'].trim() || '',
			contact: item.contact || item['负责人'].trim() || '',
			phone: item.phone || item['手机号'].trim() || '',
			dealerCode: item['经销商编号'].trim() || '',
			province: item['经销商地址'].split(' ')[0] || '',
			city: item['经销商地址'].split(' ')[1] || '',
			district: item['经销商地址'].split(' ')[2] || '',
			parentId: 1, // 总部
			brandIds: data.brandId || ''
		};

		// 数据验证
		if (!processed.name) {
			throw new Error(`第${index + 1}行：经销商名称不能为空`);
		}

		// 处理品牌ID
		if (processed.brandIds && typeof processed.brandIds === 'string') {
			processed.brandIds = processed.brandIds
				.split(',')
				.map(id => id.trim())
				.filter(id => id);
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
			level: 2, // 门店级别设为2 - 已废弃，改用isStore
			isStore: 1, // 门店默认是门店
			status: item['帐号状态'].trim() == '启用' ? 1 : 0,
			address: item.address || item['详细地址'].trim() || '',
			contact: item.contact || item['负责人'].trim() || '',
			coordinates: item.coordinates || item['经纬度'].trim() || '',
			dealerCode: item['门店编号'].trim() || '',
			province: item.province || item['省'].trim() || '',
			city: item.city || item['市'].trim() || '',
			district: item.district || item['区'].trim() || '',
			phone: item.phone || item['联系手机'].trim() || '',
			brandIds: data.brandId || '',
			parentName: item['所属上级1'].trim() || ''
		};

		// 数据验证
		if (!processed.name) {
			throw new Error(`第${index + 1}行：门店名称不能为空`);
		}

		// 处理品牌ID
		if (processed.brandIds && typeof processed.brandIds === 'string') {
			processed.brandIds = processed.brandIds
				.split(',')
				.map(id => id.trim())
				.filter(id => id);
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
</script>
