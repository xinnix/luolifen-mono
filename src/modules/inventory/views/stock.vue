<template>
	<cl-crud ref="Crud">
		<cl-row>
			<!-- 刷新按钮 -->
			<cl-refresh-btn />
			<cl-flex1 />
			<!-- 高级搜索按钮 -->
			<!-- <cl-adv-btn /> -->
			<cl-search ref="Search" />
		</cl-row>

		<cl-row>
			<!-- 数据表格 -->
			<cl-table ref="Table">
				<template #column-minimumStockWarningValue="{ scope }">
					<div>{{ scope.row.minimumStockWarningValue }}</div>
					<el-button text type="primary" @click="openWarningAdjust(scope.row)">设置</el-button>
				</template>
			</cl-table>
		</cl-row>

		<cl-row>
			<cl-flex1 />
			<!-- 分页控件 -->
			<cl-pagination />
		</cl-row>

		<!-- 库存调整 -->
		<cl-dialog v-model="adjustVisible" title="库存调整" width="500px">
			<el-form ref="adjustForm" :model="adjustData" label-width="100px">
				<el-form-item label="产品名称">
					<span>{{ adjustData.productName }}</span>
				</el-form-item>
				<el-form-item label="当前库存">
					<span>{{ adjustData.currentStockQuantity }}</span>
				</el-form-item>
				<el-form-item label="调整后库存">
					<span>{{ adjustData.currentStockQuantity + adjustData.adjustQuantity }}</span>
				</el-form-item>
				<el-form-item label="调整数量" prop="adjustQuantity" :rules="[{ required: true, message: '请输入调整数量' }]">
					<el-input-number
v-model="adjustData.adjustQuantity" :min="-adjustData.currentStockQuantity"
						controls-position="right" placeholder="正数为入库，负数为出库" />
				</el-form-item>
				<el-form-item label="调整原因" prop="reason" :rules="[{ required: true, message: '请输入调整原因' }]">
					<el-input v-model="adjustData.reason" type="textarea" :rows="3" placeholder="请输入库存调整原因，便于后期追溯" />
				</el-form-item>
			</el-form>
			<template #footer>
				<el-button @click="adjustVisible = false">取消</el-button>
				<el-button type="primary" @click="onAdjustSubmit">确认</el-button>
			</template>
		</cl-dialog>

		<!-- 库存预警值调整 -->
		<cl-dialog v-model="warningAdjustVisible" title="调整库存预警值" width="500px">
			<el-form ref="warningAdjustForm" :model="warningAdjustData" label-width="120px">
				<el-form-item label="产品名称">
					<span>{{ warningAdjustData.productName }}</span>
				</el-form-item>
				<el-form-item label="当前预警值">
					<span>{{ warningAdjustData.currentWarningValue }}</span>
				</el-form-item>
				<el-form-item label="新预警值" prop="newWarningValue" :rules="[{ required: true, message: '请输入新的预警值' }]">
					<el-input-number
v-model="warningAdjustData.newWarningValue" :min="0" controls-position="right"
						placeholder="请输入新的库存预警值" />
				</el-form-item>
			</el-form>
			<template #footer>
				<el-button @click="warningAdjustVisible = false">取消</el-button>
				<el-button type="primary" @click="onWarningAdjustSubmit">确认</el-button>
			</template>
		</cl-dialog>

		<!-- 当前库存详情 -->
		<cl-dialog v-model="productCodesVisible" :title="'当前库存详情 - ' + productCodesData.productName" width="900px">
			<el-tabs v-model="activeTab" @tab-change="handleTabChange">
				<!-- 整箱标签页 -->
				<el-tab-pane label="整箱" name="boxed">
					<!-- 新增：搜索区域 -->
					<div style="margin-bottom: 16px;">
						<el-form :inline="true">
							<el-form-item>
								<el-input
									v-model="boxedFilter.boxCode"
									@keyup.enter="searchBoxedList"
									@clear="searchBoxedList"
									placeholder="输入箱码搜索"
									clearable
									style="width: 200px;"
								/>
							</el-form-item>
							<el-form-item>
								<el-button type="primary" @click="searchBoxedList">搜索</el-button>
								<el-button @click="resetBoxedFilter">重置</el-button>
							</el-form-item>
						</el-form>
					</div>

					<!-- 现有的左右布局内容 -->
					<div style="display: flex; height: 450px; gap: 16px;">
						<!-- 左侧箱码列表 -->
						<div style="flex: 1; overflow: auto; border: 1px solid #dcdfe6; border-radius: 4px;">
							<el-table
								:data="boxedList"
								v-loading="boxedLoading"
								border
								highlight-current-row
								@current-change="handleBoxSelect"
								row-key="id"
								style="height: 100%"
							>
								<el-table-column label="箱码" prop="boxCode" width="180" />
								<el-table-column label="产品数量" prop="productQuantity" width="100" align="center" />
								<el-table-column label="封箱时间" prop="packTime" min-width="160">
									<template #default="{ row }">
										{{ formatPackTime(row.packTime) }}
									</template>
								</el-table-column>
							</el-table>
						</div>

						<!-- 右侧产品码列表 -->
						<div style="flex: 1; display: flex; flex-direction: column;">
							<div style="margin-bottom: 8px; font-weight: bold; color: #409EFF;">
								{{ selectedBox ? `箱码: ${selectedBox.boxCode} - 箱内产品码` : '请选择左侧箱码查看产品码' }}
							</div>
							<div style="flex: 1; overflow: auto; border: 1px solid #dcdfe6; border-radius: 4px;">
								<el-table
									:data="selectedBoxProductCodes"
									v-loading="selectedBoxCodesLoading"
									border
									size="small"
									style="height: 100%"
								>
									<el-table-column label="产品码" prop="codeValue" width="150" />
									<el-table-column label="类型" prop="type" width="100" align="center">
										<template #default="{ row }">
											<el-tag :type="row.type === 'product' ? 'primary' : 'warning'" size="small">
												{{ row.type === 'product' ? '产品码' : row.type === 'kit' ? '套盒码' : row.type }}
											</el-tag>
										</template>
									</el-table-column>
									<el-table-column label="数量" prop="productQuantity" width="100" align="center" />
								</el-table>
							</div>
						</div>
					</div>
					<div style="margin-top: 16px; display: flex; justify-content: flex-end;">
						<el-pagination
							v-model:current-page="boxedPagination.page"
							v-model:page-size="boxedPagination.size"
							:total="boxedPagination.total"
							:page-sizes="[20, 50, 100, 200]"
							layout="total, sizes, prev, pager, next, jumper"
							@size-change="searchBoxedList"
							@current-change="searchBoxedList"
						/>
					</div>
				</el-tab-pane>

				<!-- 散件标签页 -->
				<el-tab-pane label="散件" name="unboxed">
					<div style="margin-bottom: 16px;">
						<el-form :inline="true">
							<el-form-item>
								<el-input
									v-model="unboxedFilter.codeValue"
									@keyup.enter="searchUnboxedCodes"
									@clear="searchUnboxedCodes"
									placeholder="输入产品码搜索"
									clearable
									style="width: 200px;"
								/>
							</el-form-item>
							<el-form-item>
								<el-button type="primary" @click="searchUnboxedCodes">搜索</el-button>
								<el-button @click="resetUnboxedFilter">重置</el-button>
							</el-form-item>
						</el-form>
					</div>
					<el-table :data="unboxedList" border v-loading="unboxedLoading" height="400">
						<el-table-column label="产品码" prop="codeValue" width="150" />
						<el-table-column label="类型" prop="type" width="100" align="center">
							<template #default="{ row }">
								<el-tag :type="row.type === 'product' ? 'primary' : 'warning'">
									{{ row.type === 'product' ? '产品码' : row.type === 'kit' ? '套盒码' : row.type }}
								</el-tag>
							</template>
						</el-table-column>
						<el-table-column label="数量" prop="productQuantity" width="100" align="center" />
					</el-table>
					<div style="margin-top: 16px; display: flex; justify-content: flex-end;">
						<el-pagination
							v-model:current-page="unboxedPagination.page"
							v-model:page-size="unboxedPagination.size"
							:total="unboxedPagination.total"
							:page-sizes="[20, 50, 100, 200]"
							layout="total, sizes, prev, pager, next, jumper"
							@size-change="searchUnboxedCodes"
							@current-change="searchUnboxedCodes"
						/>
					</div>
				</el-tab-pane>
			</el-tabs>
			<template #footer>
				<el-button @click="productCodesVisible = false">关闭</el-button>
			</template>
		</cl-dialog>

		<!-- 调整记录 -->
		<cl-dialog v-model="logVisible" :title="'库存调整记录 - ' + logData.productName" width="1000px">
			<el-table :data="logData.records" border v-loading="logLoading">
				<el-table-column label="调整前" prop="beforeStockQuantity" align="center" />
				<el-table-column label="调整数量" prop="adjustQuantity" align="center">
					<template #default="{ row }">
						<span :style="{ color: row.adjustType == 1 ? '#67C23A' : '#F56C6C' }">
							{{ row.adjustType == 1 ? '+' : '-' }}{{ row.adjustQuantity }}
						</span>
					</template>
				</el-table-column>
				<el-table-column label="调整后" prop="afterStockQuantity" align="center" />
				<el-table-column label="原因" prop="reason" min-width="200" show-overflow-tooltip />
				<!-- <el-table-column label="操作人" prop="operatorName" align="center" /> -->
				<el-table-column label="时间" prop="createTime" align="center" width="160">
				</el-table-column>
			</el-table>
			<div style="margin-top: 16px; text-align: right;">
				<el-pagination
					v-model:current-page="logPagination.page"
					v-model:page-size="logPagination.size"
					:total="logPagination.total"
					:page-sizes="[20, 50, 100, 200]"
					layout="total, sizes, prev, pager, next, jumper"
					@size-change="fetchLogRecords"
					@current-change="fetchLogRecords"
				/>
			</div>
			<template #footer>
				<el-button @click="logVisible = false">关闭</el-button>
			</template>
		</cl-dialog>

		<!-- 高级搜索 -->
		<cl-adv-search ref="AdvSearch" />
	</cl-crud>
</template>

<script lang="ts" setup>
import { useCrud, useTable, useAdvSearch, useSearch } from '@cool-vue/crud';
import { useCool } from '/@/cool';
import { useI18n } from 'vue-i18n';
import { computed, ref, reactive, h, onMounted, nextTick } from 'vue';
import { ElMessage, FormInstance } from 'element-plus';
import { useUserStore } from '../../base/store/user';

const { service } = useCool();
const { t } = useI18n();
const user = useUserStore();
// 非超管（仅服务部分品牌）不允许清空品牌筛选
const brandClearable = !user.info?.brandIds?.length;

// 品牌列表
const brandList = ref<any[]>([]);
// 库存调整数据
const adjustVisible = ref(false);
const adjustForm = ref<FormInstance>();
const adjustData = reactive({
	id: null,
	currentStockQuantity: 0,
	adjustQuantity: 0,
	reason: '',
	dealerId: user.info?.dealerId,
	productId: null,
	productName: ''
});

// 库存预警值调整数据
const warningAdjustVisible = ref(false);
const warningAdjustData = reactive({
	id: null,
	productName: '',
	currentWarningValue: 0,
	newWarningValue: 0
});

// 一物一码列表数据
const productCodesVisible = ref(false);
const productCodesLoading = ref(false);
const productCodesData = reactive<{
	productName: string;
	productId: number;
	dealerId: number;
}>({
	productName: '',
	productId: 0,
	dealerId: 0
});

// 标签页激活状态
const activeTab = ref('boxed');

// 整箱数据
const boxedList = ref<any[]>([]);
const boxedLoading = ref(false);
const boxedPagination = reactive({
	page: 1,
	size: 20,
	total: 0
});

// 选中的箱码及其产品码
const selectedBox = ref<any>(null);
const selectedBoxProductCodes = ref<any[]>([]);
const selectedBoxCodesLoading = ref(false);

// 散件数据
const unboxedList = ref<any[]>([]);
const unboxedLoading = ref(false);
const unboxedPagination = reactive({
	page: 1,
	size: 20,
	total: 0
});

// 散件搜索条件
const unboxedFilter = reactive({
	codeValue: ''
});

// 整箱搜索条件
const boxedFilter = reactive({
	boxCode: '' // 箱码搜索
});

// 搜索条件
const productCodesFilter = reactive({
	codeValue: '' // 产品码搜索
});

// 产品码列表和分页
const productCodesList = ref<any[]>([]);
const productCodesPagination = reactive({
	page: 1,
	size: 20,
	total: 0
});
const logVisible = ref(false);
const logData = reactive<{
	productName: string;
	records: any[];
}>({
	productName: '',
	records: []
});

// 调整记录分页与查询状态
const logLoading = ref(false);
const logPagination = reactive({
	page: 1,
	size: 20,
	total: 0
});
const logQuery = reactive({
	productId: 0,
	dealerId: 0
});

// cl-table
const Table = useTable({
	// 默认按照库存预警状态排序

	columns: [
		// {
		// 	label: t("经销商"),
		// 	prop: "dealerName",
		// 	minWidth: 120,
		// 	sortable: "custom"
		// },
		{
			label: t('品牌名'),
			prop: 'brandName',
			minWidth: 120,
			sortable: 'custom'
		},
		{
			label: t('产品名称'),
			prop: 'productName',
			minWidth: 140,
			sortable: 'custom'
		},
		{
			label: t("货号"),
			prop: "catNumber",
			minWidth: 120
		},
		// {
		// 	label: t('库存状态'),
		// 	prop: 'warningStatus',
		// 	minWidth: 100,

		// 	sortable: 'custom',
		// 	formatter(row) {
		// 		const status = row.currentStockQuantity <= row.minimumStockWarningValue;
		// 		return h(
		// 			'el-tag',
		// 			{
		// 				type: status ? 'danger' : 'success',
		// 				style: {
		// 					color: status ? '#F56C6C' : '#67C23A',
		// 					backgroundColor: status ? '#FEF0F0' : '#F0F9EB',
		// 					borderColor: status ? '#FBC4C4' : '#E1F3D8'
		// 				}
		// 			},
		// 			status ? '库存不足' : '库存正常'
		// 		);
		// 	}
		// },
		{
			label: t('当前库存量'),
			prop: 'currentStockQuantity',
			minWidth: 120,
			sortable: 'custom',
			formatter(row) {
				return h('el-button', {
					type: 'text',
					style: { color: '#409EFF', fontWeight: 'bold', padding: '0' },
					onClick: () => openProductCodes(row)
				}, row.currentStockQuantity);
			}
		},
		{
			label: t('单价(元)'),
			prop: 'price',
			minWidth: 100,
			sortable: 'custom',
			formatter(row) {
				return (row.price / 100).toFixed(2);
			}
		},
		{
			label: t('库存价值(元)'),
			prop: 'totalPrice',
			minWidth: 100,
			formatter(row) {
				return (row.currentStockQuantity * row.price / 100).toFixed(2);
			}

		},
		// {
		// 	label: t('最低库存预警值'),
		// 	prop: 'minimumStockWarningValue',
		// 	minWidth: 100
		// },
		{
			label: t('更新时间'),
			prop: 'updateTime',
			minWidth: 140,
			sortable: 'custom',
			component: { name: 'cl-date-text' }
		},
		{
			type: 'op',
			width: 280,
			buttons: [
				// {
				// 	label: '调整',
				// 	onClick: ({ scope }) => {
				// 		openAdjust(scope.row);
				// 	},
				// 	type: 'primary'
				// },

				{
					label: '变动记录',
					onClick: ({ scope }) => {
						openLog(scope.row);
					}
				}
			]
		}
	]
});

// // 高级搜索
// const AdvSearch = useAdvSearch({
// 	items: [
// 		{
// 			label: t("经销商"),
// 			prop: "dealerName",
// 			component: {
// 				name: "el-input",
// 				props: {
// 					clearable: true,
// 					placeholder: "请输入经销商名称"
// 				}
// 			}
// 		},
// 		{
// 			label: t("产品"),
// 			prop: "productName",
// 			component: {
// 				name: "el-input",
// 				props: {
// 					clearable: true,
// 					placeholder: "请输入产品名称"
// 				}
// 			}
// 		},
// 		{
// 			label: t("仓库"),
// 			prop: "warehouseName",
// 			component: {
// 				name: "el-input",
// 				props: {
// 					clearable: true,
// 					placeholder: "请输入仓库名称"
// 				}
// 			}
// 		},
// 		{
// 			label: t("库存状态"),
// 			prop: "warningStatus",
// 			component: {
// 				name: "el-select",
// 				props: {
// 					clearable: true,
// 					options: [
// 						{ label: "库存不足", value: 1 },
// 						{ label: "库存正常", value: 0 }
// 					]
// 				}
// 			}
// 		}
// 	]
// });

const Search = useSearch({
	items: [
		{
			label: '品牌',
			prop: 'brandId',
			component: {
				name: 'el-select',
				props: {
					clearable: brandClearable,
					placeholder: '请选择品牌',
					onChange: (value: any) => {
						// 添加延迟确保组件状态稳定
						nextTick(() => {
							refresh({
								brandId: value
							});
						});
					}
				}
			}
		},
		{
			label: '产品名称',
			prop: 'productName',
			component: {
				name: 'el-input',
				props: {
					clearable: true,
					placeholder: '请输入产品名称',
					onChange: (value: any) => {
						// 添加延迟确保组件状态稳定
						nextTick(() => {
							refresh({
								productName: value
							});
						});
					}
				}
			}
		},
		{
			label: '货号',
			prop: 'catNumber',
			component: {
				name: 'el-input',
				props: {
					clearable: true,
					placeholder: '请输入货号',
					onChange: (value: any) => {
						// 添加延迟确保组件状态稳定
						nextTick(() => {
							refresh({
								catNumber: value
							});
						});
					}
				}
			}
		}
	],
	onSearch: params => {
		console.log('search', params);
		const searchParams: any = {
			dealerId: user.info?.dealerId,
			...params
		};

		// 如果有产品名称搜索，设置 keyWord 参数
		if (params.productName) {
			searchParams.keyWord = params.productName;
		}

		// 如果选择了品牌，添加品牌过滤
		if (params.brandId) {
			searchParams.brandId = params.brandId;
		}

		// 如果有货号搜索，添加货号过滤
		if (params.catNumber) {
			searchParams.catNumber = params.catNumber;
		}

		refresh(searchParams);
	},
});

// cl-crud
const Crud = useCrud(
	{
		service: service.inventory.stock
	},
	app => {
		app.refresh({
			dealerId: user.info?.dealerId
		});
	}
);

// 打开库存调整
function openAdjust(row) {
	adjustData.id = row.id;
	adjustData.currentStockQuantity = row.currentStockQuantity;
	adjustData.adjustQuantity = 0;
	adjustData.reason = '';
	adjustData.productId = row.productId;
	adjustData.productName = row.productName;
	adjustData.dealerId = row.dealerId;
	adjustVisible.value = true;
}

// 提交库存调整
async function onAdjustSubmit() {
	if (!adjustForm.value) {
		ElMessage.error('表单未初始化');
		return;
	}

	adjustForm.value.validate(async valid => {
		if (valid) {
			try {
				await service.inventory.stock.adjust({
					id: adjustData.id,
					adjustQuantity: adjustData.adjustQuantity,
					productId: adjustData.productId,
					dealerId: adjustData.dealerId,
					beforeStockQuantity: adjustData.currentStockQuantity,
					afterStockQuantity: adjustData.currentStockQuantity + adjustData.adjustQuantity,
					operatorId: user.info?.id,
					operatorName: user.info?.name,
					reason: adjustData.reason
				});
				ElMessage.success('库存调整成功');
				adjustVisible.value = false;
				refresh();
			} catch (err: any) {
				ElMessage.error(err.message || '调整失败');
			}
		}
	});
}

// 打开库存预警值调整
function openWarningAdjust(row) {
	warningAdjustData.id = row.id;
	warningAdjustData.productName = row.productName;
	warningAdjustData.currentWarningValue = row.minimumStockWarningValue;
	warningAdjustData.newWarningValue = row.minimumStockWarningValue;
	warningAdjustVisible.value = true;
}

// 提交库存预警值调整
async function onWarningAdjustSubmit() {
	try {
		await service.inventory.stock.update({
			id: warningAdjustData.id,
			minimumStockWarningValue: warningAdjustData.newWarningValue
		});
		ElMessage.success('库存预警值调整成功');
		warningAdjustVisible.value = false;
		refresh();
	} catch (err: any) {
		ElMessage.error(err.message || '调整失败');
	}
}

// 打开一物一码列表
async function openProductCodes(row: any) {
	productCodesData.productName = row.productName;
	productCodesData.productId = row.productId;
	productCodesData.dealerId = row.dealerId;

	// 重置所有状态
	resetAllFilters();

	// 默认显示整箱标签页
	activeTab.value = 'boxed';

	productCodesVisible.value = true;

	// 首次打开立即请求整箱数据，避免首次打开时整箱列表空白
	await searchBoxedList();
}

// 重置所有筛选条件
function resetAllFilters() {
	// 重置整箱
	boxedFilter.boxCode = '';
	boxedPagination.page = 1;
	boxedPagination.size = 20;
	boxedList.value = [];
	selectedBox.value = null;
	selectedBoxProductCodes.value = [];

	// 重置散件
	unboxedFilter.codeValue = '';
	unboxedPagination.page = 1;
	unboxedPagination.size = 20;
	unboxedList.value = [];

	// 重置原有产品码筛选
	productCodesFilter.codeValue = '';
	productCodesPagination.page = 1;
	productCodesPagination.size = 20;
	productCodesList.value = [];
}

// 标签页切换处理
async function handleTabChange(tabName: string) {
	if (tabName === 'boxed' && boxedList.value.length === 0) {
		await searchBoxedList();
	} else if (tabName === 'unboxed' && unboxedList.value.length === 0) {
		await searchUnboxedCodes();
	}
}

// 搜索整箱列表
async function searchBoxedList() {
	try {
		boxedLoading.value = true;

		const params: any = {
			productId: productCodesData.productId,
			currentDealerId: productCodesData.dealerId,
			packStatus: 1, // 已打包
			transferStatus: 0, // 未流转
			page: boxedPagination.page,
			size: boxedPagination.size
		};

		// 添加箱码搜索条件
		if (boxedFilter.boxCode) {
			params.boxCode = boxedFilter.boxCode;
		}

		const response = await service.itemcode.packlog.page(params);

		// 处理返回的数据，为每个箱码添加产品码列表的状态
		boxedList.value = (response.list || []).map(item => ({
			...item,
			productCodesList: null, // 懒加载的产品码列表
			codesLoading: false // 产品码加载状态
		}));

		boxedPagination.total = response.pagination?.total || 0;

		// 重置选中状态
		selectedBox.value = null;
		selectedBoxProductCodes.value = [];
	} catch (err: any) {
		ElMessage.error(err.message || '获取整箱列表失败');
	} finally {
		boxedLoading.value = false;
	}
}

// 搜索散件产品码
async function searchUnboxedCodes() {
	try {
		unboxedLoading.value = true;

		const params: any = {
			productId: productCodesData.productId,
			currentDealerId: productCodesData.dealerId,
			transferStatus: 0,
			page: unboxedPagination.page,
			size: unboxedPagination.size
		};

		// 添加码值搜索条件
		if (unboxedFilter.codeValue) {
			params.codeValue = unboxedFilter.codeValue;
		}

		// 调用新的接口，查询散件产品码
		const response = await service.itemcode.code.pageUnboxed(params);

		unboxedList.value = response.list || [];
		unboxedPagination.total = response.pagination?.total || 0;
	} catch (err: any) {
		ElMessage.error(err.message || '获取散件列表失败');
	} finally {
		unboxedLoading.value = false;
	}
}

// 重置散件筛选
function resetUnboxedFilter() {
	unboxedFilter.codeValue = '';
	unboxedPagination.page = 1;
	unboxedPagination.size = 20;

	// 如果面板已打开，则重新搜索
	if (productCodesVisible.value) {
		searchUnboxedCodes();
	}
}

// 重置整箱筛选
function resetBoxedFilter() {
	boxedFilter.boxCode = '';
	boxedPagination.page = 1;
	boxedPagination.size = 20;

	// 如果面板已打开，则重新搜索
	if (productCodesVisible.value) {
		searchBoxedList();
	}
}

// 格式化封箱时间
function formatPackTime(time: string | Date | null | undefined) {
	if (!time) return '-';
	const date = new Date(time);
	const year = date.getFullYear();
	const month = String(date.getMonth() + 1).padStart(2, '0');
	const day = String(date.getDate()).padStart(2, '0');
	const hours = String(date.getHours()).padStart(2, '0');
	const minutes = String(date.getMinutes()).padStart(2, '0');
	const seconds = String(date.getSeconds()).padStart(2, '0');
	return `${year}-${month}-${day} ${hours}:${minutes}:${seconds}`;
}

// 处理箱码选择
async function handleBoxSelect(row: any) {
	// 如果翻页导致清空选择，重置右侧显示
	if (!row) {
		selectedBox.value = null;
		selectedBoxProductCodes.value = [];
		return;
	}

	selectedBox.value = row;
	await loadBoxProductCodes(row);
}

// 加载箱内产品码
async function loadBoxProductCodes(boxRow: any) {
	try {
		selectedBoxCodesLoading.value = true;

		// 参数校验
		if (!boxRow) {
			console.warn('loadBoxProductCodes: boxRow is undefined or null');
			selectedBoxProductCodes.value = [];
			return;
		}

		// 从packlog的productCodes数组中获取码值列表
		// 注意：productCodes可能是一个字符串数组，也可能是字符串
		let codeValues: string[] = [];

		if (Array.isArray(boxRow.productCodes)) {
			codeValues = boxRow.productCodes;
		} else if (typeof boxRow.productCodes === 'string') {
			// 如果是字符串，尝试解析（可能是JSON字符串）
			try {
				const parsed = JSON.parse(boxRow.productCodes);
				codeValues = Array.isArray(parsed) ? parsed : [];
			} catch (e) {
				// 如果解析失败，可能是逗号分隔的字符串
				codeValues = boxRow.productCodes.split(',').map((s: string) => s.trim()).filter((s: string) => s);
			}
		} else {
			// productCodes 不存在或类型不对
			console.warn('productCodes field is missing or invalid:', boxRow);
			selectedBoxProductCodes.value = [];
			return;
		}

		if (codeValues.length === 0) {
			selectedBoxProductCodes.value = [];
			return;
		}

		// 如果码值数量较少（<=10），逐个查询详细信息
		if (codeValues.length <= 10) {
			const promises = codeValues.map(async (codeValue: string) => {
				try {
					const response = await service.itemcode.code.page({
						codeValue: codeValue,
						isSold: 0,
						page: 1,
						size: 1
					});

					if (response.list && response.list.length > 0) {
						return response.list[0];
					} else {
						return {
							codeValue: codeValue,
							type: 'product',
							productQuantity: 1
						};
					}
				} catch (error) {
					return {
						codeValue: codeValue,
						type: 'product',
						productQuantity: 1
					};
				}
			});

			selectedBoxProductCodes.value = await Promise.all(promises);
		} else {
			// 如果码值数量较多，直接构建基本数据
			selectedBoxProductCodes.value = codeValues.map((codeValue: string) => ({
				codeValue: codeValue,
				type: 'product',
				productQuantity: 1
			}));
		}
	} catch (err: any) {
		console.error('加载产品码失败:', err);
		ElMessage.error('加载产品码失败: ' + (err.message || '未知错误'));
		selectedBoxProductCodes.value = [];
	} finally {
		selectedBoxCodesLoading.value = false;
	}
}

// 搜索产品码列表
async function searchProductCodes() {
	try {
		productCodesLoading.value = true;

		// 构建查询参数
		const params: any = {
			productId: productCodesData.productId,
			currentDealerId: productCodesData.dealerId,
			transferStatus: 0, // 未流转
			page: productCodesPagination.page,
			size: productCodesPagination.size
		};

		// 添加码值搜索条件
		if (productCodesFilter.codeValue) {
			params.codeValue = productCodesFilter.codeValue;
		}

		// 调用后端接口
		const response = await service.itemcode.code.page(params);

		productCodesList.value = response.list || [];
		productCodesPagination.total = response.pagination?.total || 0;
	} catch (err: any) {
		ElMessage.error(err.message || '获取一物一码列表失败');
	} finally {
		productCodesLoading.value = false;
	}
}

// 重置搜索条件
function resetProductCodesFilter() {
	productCodesFilter.codeValue = '';
	productCodesPagination.page = 1;
	productCodesPagination.size = 20;

	// 如果面板已打开，则重新搜索
	if (productCodesVisible.value) {
		searchProductCodes();
	}
}

// 打开调整记录（分页）
async function openLog(row) {
    try {
        logData.productName = row.productName;
        logQuery.productId = row.productId;
        logQuery.dealerId = row.dealerId;
        logPagination.page = 1;
        logPagination.size = 20;
        logVisible.value = true;
        await fetchLogRecords();
    } catch (err: any) {
        ElMessage.error(err.message || '获取记录失败');
    }
}

// 分页获取调整记录
async function fetchLogRecords() {
    try {
        logLoading.value = true;
        const res = await service.inventory.adjust.page({
            productId: logQuery.productId,
            dealerId: logQuery.dealerId,
            page: logPagination.page,
            size: logPagination.size
        });
        logData.records = res.list || [];
        logPagination.total = res.pagination?.total || 0;
    } catch (err: any) {
        ElMessage.error(err.message || '获取记录失败');
    } finally {
        logLoading.value = false;
    }
}

// 刷新
function refresh(params?: any) {
	if (Crud.value) {
		Crud.value.refresh(params);
	}
}

// 组件挂载时加载品牌列表
onMounted(async () => {
	await nextTick(); // 确保DOM完全渲染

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

		// 设置品牌选项 - 添加延迟确保Search组件已初始化
		await nextTick();
		if (Search.value) {
			Search.value.setOptions('brandId', brandOptions);
			// 默认选中第一个服务品牌，并按其过滤列表
			if (brandOptions.length > 0) {
				Search.value.setForm('brandId', brandOptions[0].value);
				refresh({
					dealerId: user.info?.dealerId,
					brandId: brandOptions[0].value
				});
			}
		}
	} catch (error) {
		console.error('加载品牌列表失败:', error);
	}
});
</script>

<style lang="scss" scoped>
:deep(.el-table) {
	.warning-row {
		--el-table-tr-bg-color: var(--el-color-danger-light-9);
	}
}
</style>
