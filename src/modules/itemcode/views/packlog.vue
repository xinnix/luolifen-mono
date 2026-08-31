<template>
	<cl-crud ref="Crud">
		<cl-row>
			<!-- 刷新按钮 -->
			<cl-refresh-btn />
			<!-- 新增按钮 -->
			<!-- <cl-add-btn /> -->
			<!-- 批量确认按钮 -->
			<!-- <el-button type="success" @click="confirmSelected" :disabled="!Table?.selection.length">
				批量确认入库
			</el-button> -->
			<cl-flex1 />
			<!-- 条件搜索 -->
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

		<!-- 查看产品码列表对话框 -->
		<el-dialog v-model="productCodesVisible" title="产品码列表" width="50%">
			<el-descriptions :column="1" border>
				<el-descriptions-item label="箱码">{{
					currentBoxInfo?.boxCode
				}}</el-descriptions-item>
				<el-descriptions-item label="产品">{{
					currentBoxInfo?.productName || `产品 ${currentBoxInfo?.productId}`
				}}</el-descriptions-item>
				<el-descriptions-item label="数量">{{
					currentBoxInfo?.productQuantity
				}}</el-descriptions-item>
				<el-descriptions-item label="收箱时间">
					{{ currentBoxInfo?.packTime || '未封箱' }}
				</el-descriptions-item>
			</el-descriptions>

			<div class="mt-5">
				<el-table :data="currentProductCodes" border>
					<el-table-column label="序号" type="index" width="80" />
					<el-table-column label="产品码" prop="code" />
					<el-table-column label="状态" width="100">
						<template #default="{ row }">
							<el-tag :type="row.status === 1 ? 'success' : 'warning'">
								{{ row.status === 1 ? '已确认' : '待确认' }}
							</el-tag>
						</template>
					</el-table-column>
				</el-table>
			</div>
		</el-dialog>
	</cl-crud>
</template>

<script lang="ts" setup>
defineOptions({
	name: 'itemcode-packlog'
});

import { useCrud, useTable, useUpsert, useSearch } from '@cool-vue/crud';
import { useCool } from '/@/cool';
import { useI18n } from 'vue-i18n';
import { ref, computed, h, onMounted } from 'vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import { useUserStore } from '../../base/store/user';

const { service } = useCool();
const { t } = useI18n();
const user = useUserStore();
// 非超管（仅服务部分品牌）不允许清空品牌筛选
const brandClearable = !user.info?.brandIds?.length;

const brandList = ref<any[]>([]);

// 当前选中的品牌（默认第一个服务品牌）
const selectedBrand = ref<number | undefined>(undefined);

// 品牌筛选是否因选择“收箱错误”被自动清空（切回其他状态时恢复）
let brandClearedByStatus3 = false;
// 选择“收箱错误”前的品牌值（用于切回其他状态时还原）
let brandBeforeStatus3: number | undefined = undefined;

// 品牌列表加载
async function loadBrandList() {
	try {
		const res = await service.brand.brand.list({ status: 1 });
		brandList.value = res || [];
	} catch (error) {
		console.error('加载品牌列表失败:', error);
	}
}

// 按当前管理员可管理品牌过滤下拉选项（超管 / 未配置品牌 → 全部品牌）
function buildBrandOptions() {
	const userBrandIds = user.info?.brandIds;
	let opts = brandList.value.map((x: any) => ({
		label: x.name,
		value: x.id
	}));
	if (userBrandIds && userBrandIds.length > 0) {
		opts = opts.filter((x: any) => userBrandIds.includes(String(x.value)));
	}
	return opts;
}

// 产品码列表展示
const productCodesVisible = ref(false);
const currentProductCodes = ref<{ code: string }[]>([]);
const currentBoxInfo = ref<any>(null);

// 查看产品码列表
function viewProductCodes(row) {
	if (!row.productCodes) {
		ElMessage.warning('产品码列表为空');
		return;
	}

	const codeArray =
		typeof row.productCodes === 'string' ? row.productCodes.split(',').filter(Boolean) : [];

	if (codeArray.length === 0) {
		ElMessage.warning('产品码列表为空');
		return;
	}

	currentBoxInfo.value = row;
	currentProductCodes.value = codeArray.map(code => ({
		code: code.trim(),
		status: row.status
	}));
	productCodesVisible.value = true;
}

// 确认选中的记录
async function confirmSelected() {
	if (!Table.value?.selection.length) {
		ElMessage.warning('请选择需要确认的记录');
		return;
	}

	try {
		await ElMessageBox.confirm(
			`确认要入库这 ${Table.value.selection.length} 条记录吗？`,
			'确认提示'
		);

		const ids = Table.value.selection.map(item => item.id);
		const params = {
			ids,
			confirmerId: 0, // 这里可以从登录用户中获取
			confirmerName: '管理员' // 这里可以从登录用户中获取
		};

		await service.itemcode.packlog.confirmPackLog(params);
		ElMessage.success('确认入库成功');
		refresh();
	} catch (error: any) {
		console.error(error);
		if (error !== 'cancel') {
			ElMessage.error('操作失败：' + (error.message || '未知错误'));
		}
	}
}

// 确认单个记录
async function confirmOne(row) {
	try {
		await ElMessageBox.confirm(`确认要入库「${row.boxCode}」吗？`, '确认提示');

		const params = {
			ids: [row.id],
			confirmerId: 0, // 这里可以从登录用户中获取
			confirmerName: '管理员' // 这里可以从登录用户中获取
		};

		await service.itemcode.packlog.confirmPackLog(params);
		ElMessage.success('确认入库成功');
		refresh();
	} catch (error: any) {
		console.error(error);
		if (error !== 'cancel') {
			ElMessage.error('操作失败：' + (error.message || '未知错误'));
		}
	}
}

// 添加退回功能
async function rejectOne(row) {
	try {
		await ElMessageBox.confirm(`确认要退回「${row.boxCode}」吗？`, '确认提示', {
			type: 'warning',
			confirmButtonText: '确认退回',
			confirmButtonClass: 'el-button--danger'
		});

		await service.itemcode.packlog.update({
			id: row.id,
			status: 2 // 设置为已取消状态
		});

		ElMessage.success('退回成功');
		refresh();
	} catch (error: any) {
		if (error !== 'cancel') {
			ElMessage.error('操作失败：' + (error.message || '未知错误'));
		}
	}
}

// 撤销收包功能
async function revertPackLog(row) {
	try {
		await ElMessageBox.confirm(
			`确认要撤销「${row.boxCode}」的收包操作吗？撤销后将重置产品码状态并回退库存增量。`,
			'确认撤销',
			{
				type: 'warning',
				confirmButtonText: '确认撤销',
				confirmButtonClass: 'el-button--danger'
			}
		);

		const params = {
			packLogId: row.id,
			operatorId: 0, // 这里可以从登录用户中获取
			operatorName: '管理员' // 这里可以从登录用户中获取
		};

		await service.itemcode.packlog.revertPackLog(params);
		ElMessage.success('撤销收包成功');
		refresh();
	} catch (error: any) {
		if (error !== 'cancel') {
			ElMessage.error('操作失败：' + (error.message || '未知错误'));
		}
	}
}

// cl-upsert
const Upsert = useUpsert({
	items: [
		{
			label: t('仓库号'),
			prop: 'warehouseNo',
			component: { name: 'el-input', props: { clearable: true } },
			span: 12,
			required: true
		},
		{
			label: t('批次号'),
			prop: 'storageNo',
			component: { name: 'el-input', props: { clearable: true } },
			span: 12,
			required: true
		},
		{
			label: t('产品编号'),
			prop: 'productNo',
			component: { name: 'el-input', props: { clearable: true } },
			span: 12,
			required: true
		},
		{
			label: t('箱码'),
			prop: 'boxCode',
			component: { name: 'el-input', props: { clearable: true } },
			span: 12,
			required: true
		},
		{
			label: t('选择产品'),
			prop: 'productId',
			component: {
				name: 'cl-select-table',
				props: {
					service: service.base.sys.department,
					columns: [
						{ label: '产品名称', prop: 'name' },
						{ label: '产品编号', prop: 'departmentName' }
					]
				}
			},
			span: 12
		},
		{
			label: t('选择品牌'),
			prop: 'brandId',
			component: {
				name: 'cl-select-table',
				props: {
					service: service.base.sys.department,
					columns: [
						{ label: '品牌名称', prop: 'name' },
						{ label: '品牌编号', prop: 'departmentName' }
					]
				}
			},
			span: 12
		},
		{
			label: t('产品码列表'),
			prop: 'productCodes',
			component: {
				name: 'el-input',
				props: {
					type: 'textarea',
					rows: 5,
					placeholder: '请输入产品码，多个产品码用逗号分隔'
				}
			},
			span: 24,
			required: true
		},
		{
			label: t('产品数量'),
			prop: 'productQuantity',
			component: { name: 'el-input-number', props: { min: 1 } },
			span: 12,
			required: true
		},
		{
			label: t('收箱时间'),
			prop: 'packTime',
			component: {
				name: 'el-date-picker',
				props: { type: 'datetime', valueFormat: 'YYYY-MM-DD HH:mm:ss' }
			},
			span: 12,
			required: true
		},
		{
			label: t('状态'),
			prop: 'status',
			component: {
				name: 'el-select',
				options: [
					{ label: '待确认', value: 0 },
					{ label: '已确认', value: 1 },
					{ label: '已取消', value: 2 }
				]
			},
			span: 12,
			required: true
		},
		{
			label: t('备注'),
			prop: 'remark',
			component: { name: 'el-input', props: { type: 'textarea', rows: 3 } },
			span: 24
		}
	]
});

// cl-table
const Table = useTable({
	columns: [
		{ type: 'selection' },
		{ label: t('仓库号'), prop: 'warehouseNo', minWidth: 100 },
		{ label: t('批次号'), prop: 'storageNo', minWidth: 140 },
		{ label: t('产品编号'), prop: 'productNo', minWidth: 100 },
		{ label: t('箱码'), prop: 'boxCode', minWidth: 140 },
		{
			label: t('产品名称'),
			prop: 'productName',
			minWidth: 120,
			// 实际应该从后端返回产品名称，这里暂时用产品ID代替
			formatter(row) {
				return row.productName || `--`;
			}
		},
		{
			label: t('品牌名称'),
			prop: 'brandName',
			minWidth: 120,
			// 实际应该从后端返回品牌名称，这里暂时用品牌ID代替
			formatter(row) {
				return row.brandName || `--`;
			}
		},
		{
			label: t('来源'),
			prop: 'source',
			minWidth: 90,
			dict: [
				{ label: '普通', value: 'normal', type: 'info' },
				{ label: '米多', value: 'miduo', type: 'warning' }
			]
		},
		{
			label: t('产品码'),
			prop: 'productCodes',
			minWidth: 120,
			formatter(row) {
				return h(
					'el-button',
					{
						type: 'primary',
						size: 'small',
						style: {
							display: 'flex',
							alignItems: 'center',
							justifyContent: 'center',
							color: 'blue',
							cursor: 'pointer'
						},
						onClick: () => viewProductCodes(row)
					},
					'详情'
				);
			}
		},
		{ label: t('产品数量'), prop: 'productQuantity', minWidth: 100 },
		{
			label: t('收箱时间'),
			prop: 'packTime',
			minWidth: 170,
			sortable: 'custom',
			component: { name: 'cl-date-text' }
		},
		{
			label: t('状态'),
			prop: 'status',
			minWidth: 100,
			dict: [
				{ label: '待确认', value: 0, type: 'warning' },
				{ label: '已收箱', value: 1, type: 'success' },
				{ label: '已撤销', value: 2, type: 'info' },
				{ label: '收箱错误', value: 3, type: 'danger' }
			]
		},
		{
			label: t('错误原因'),
			prop: 'errorMessage',
			minWidth: 100,
			showOverflowTooltip: true,
			formatter(row) {
				return row.errorMessage || '--';
			}
		},
		{
			label: t('创建时间'),
			prop: 'createTime',
			minWidth: 170,
			sortable: 'desc',
			component: { name: 'cl-date-text' }
		},
		{
			type: 'op',
			align: 'left',
			headerAlign: 'left',
			buttons({ scope }) {
				if (scope?.row?.status === 0) {
					return [
						{
							label: '确认入库',
							type: 'success',
							onClick: ({ scope }) => {
								confirmOne(scope.row);
							}
						}
					];
				} else if (scope?.row?.status === 1) {
					return [
						{
							label: '撤销',
							type: 'danger',
							onClick: ({ scope }) => {
								revertPackLog(scope.row);
							}
						}
					];
				} else {
					return [];
				}
			}
		}
	]
});

// cl-search
const Search = useSearch({
	items: [
		{
			label: t('选择品牌'),
			prop: 'brandId',
			component: {
				name: 'el-select',
				props: {
					clearable: brandClearable,
					placeholder: t('请选择品牌'),
					filterable: true,
					onChange(value) {
						selectedBrand.value = value;
						// 用户手动改品牌，视为主动选择，重置“收箱错误自动清空”标记
						brandClearedByStatus3 = false;
						Crud.value?.refresh({ brandId: value, page: 1 });
					}
				}
			},
			value: selectedBrand,
			options: []
		},
		{
			label: t('产品名称'),
			prop: 'productName',
			component: {
				name: 'el-input',
				props: {
					clearable: true,
					onChange(value) {
						Crud.value?.refresh({ productName: value, page: 1 });
					}
				}
			}
		},
		{
			label: t('箱码'),
			prop: 'boxCode',
			component: {
				name: 'el-input',
				props: {
					clearable: true,
					onChange(value) {
						Crud.value?.refresh({ boxCode: value, page: 1 });
					}
				}
			}
		},
		{
			label: t('收箱时间'),
			prop: 'packTime',
			component: {
				name: 'el-date-picker',
				props: {
					type: 'datetimerange',
					valueFormat: 'YYYY-MM-DD HH:mm:ss',
					rangeSeparator: '至',
					startPlaceholder: '开始时间',
					endPlaceholder: '结束时间',
					clearable: true,
					onChange(value) {
						if (value) {
							Crud.value?.refresh({
								packTimeStart: value[0],
								packTimeEnd: value[1],
								page: 1
							});
						} else {
							Crud.value?.refresh({
								packTimeStart: undefined,
								packTimeEnd: undefined,
								page: 1
							});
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
					clearable: true,
					onChange(value) {
						if (value === 3) {
							// 收箱错误：错误收箱可能未绑定品牌，自动切换到无品牌筛选
							brandClearedByStatus3 = true;
							brandBeforeStatus3 = selectedBrand.value;
							selectedBrand.value = undefined;
							Search.value?.setForm('brandId', undefined);
							Crud.value?.refresh({
								status: value,
								brandId: undefined,
								page: 1
							});
						} else {
							// 切回其他状态时，若品牌曾被自动清空则恢复之前的品牌（无则用默认品牌）
							if (brandClearedByStatus3) {
								brandClearedByStatus3 = false;
								const opts = buildBrandOptions();
								const restoreBrand =
									brandBeforeStatus3 ?? opts[0]?.value;
								if (restoreBrand !== undefined) {
									selectedBrand.value = restoreBrand;
									Search.value?.setForm('brandId', restoreBrand);
								}
							}
							Crud.value?.refresh({ status: value, page: 1 });
						}
					}
				},
				options: [
					{ label: '待确认', value: 0 },
					{ label: '已收箱', value: 1 },
					{ label: '已撤销', value: 2 },
					{ label: '收箱错误', value: 3 }
				]
			}
		},
		{
			label: t('来源'),
			prop: 'source',
			component: {
				name: 'el-select',
				props: {
					clearable: true,
					onChange(value) {
						Crud.value?.refresh({ source: value, page: 1 });
					}
				},
				options: [
					{ label: '普通', value: 'normal' },
					{ label: '米多', value: 'miduo' }
				]
			}
		}
	],
	async onLoad(data) {
		await loadBrandList();
		// 搜索栏品牌下拉限定在本人可管理品牌范围内
		Search.value?.setOptions('brandId', buildBrandOptions());
	}
});

// cl-crud
const Crud = useCrud(
	{
		service: service.itemcode.packlog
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
	await loadBrandList();
	// 搜索栏品牌下拉限定在本人可管理品牌范围内，并默认选中第一个
	const brandOptions = buildBrandOptions();
	Search.value?.setOptions('brandId', brandOptions);
	// 可选品牌 ≤1 → 隐藏品牌筛选（用户不感知多品牌，数据固定该品牌）
	if (brandOptions.length <= 1) {
		Search.value?.hideItem('brandId');
	}
	if (brandOptions.length > 0) {
		selectedBrand.value = brandOptions[0].value;
		Search.value?.setForm('brandId', brandOptions[0].value);
	}
	// 首次加载按默认品牌过滤
	refresh({ brandId: selectedBrand.value, page: 1 });
});
</script>
