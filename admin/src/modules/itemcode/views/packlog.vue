<template>
	<cl-crud ref="Crud">
		<cl-row>
			<!-- 刷新按钮 -->
			<cl-refresh-btn />
			<!-- 绑定产品批次（批量：勾选箱码后统一绑定） -->
			<el-button type="warning" :disabled="!Table?.selection.length" @click="openBatchBind">
				绑定批次
			</el-button>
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
			<cl-table ref="Table">
				<!-- 产品批次：批次号 + 报告数量标记（核对用） -->
				<template #column-batchNo="{ scope }">
					<span v-if="!scope.row.batchNo" class="batch-empty">未绑定</span>
					<span v-else class="batch-cell">
						<el-tag type="primary" effect="light" size="small">{{ scope.row.batchNo }}</el-tag>
						<el-tag
							v-if="Number(scope.row.reportCount) > 0"
							type="success"
							effect="light"
							size="small"
							style="margin-left: 6px"
						>
							报告 {{ Number(scope.row.reportCount) }}
						</el-tag>
					</span>
				</template>
			</cl-table>
		</cl-row>

		<cl-row>
			<cl-flex1 />
			<!-- 分页控件 -->
			<cl-pagination />
		</cl-row>

		<!-- 新增、编辑 -->
		<cl-upsert ref="Upsert" />

		<!-- 箱码详情对话框 -->
		<el-dialog v-model="detailVisible" title="箱码详情" width="720px" :close-on-click-modal="false">
			<div v-loading="detailLoading" class="box-detail">
				<!-- 收箱信息 -->
				<el-descriptions title="收箱信息" :column="2" border>
					<el-descriptions-item label="箱码">
						<el-tag type="warning" size="small">{{ detailInfo?.boxCode }}</el-tag>
					</el-descriptions-item>
					<el-descriptions-item label="收箱状态">
						<el-tag :type="statusTagType" size="small">{{ statusText }}</el-tag>
					</el-descriptions-item>
					<el-descriptions-item label="仓库号">{{ detailInfo?.warehouseNo || '--' }}</el-descriptions-item>
					<el-descriptions-item label="批次号">{{ detailInfo?.storageNo || '--' }}</el-descriptions-item>
					<el-descriptions-item label="产品名称">{{ detailInfo?.productName || '--' }}</el-descriptions-item>
					<el-descriptions-item label="产品货号">{{ detailInfo?.catNumber || '--' }}</el-descriptions-item>
					<el-descriptions-item label="品牌名称">{{ detailInfo?.brandName || '--' }}</el-descriptions-item>
					<el-descriptions-item label="产品码数量">{{ detailInfo?.productQuantity ?? '--' }}</el-descriptions-item>
					<el-descriptions-item label="封箱时间">{{ fmtTime(detailInfo?.packTime) }}</el-descriptions-item>
					<el-descriptions-item label="确认时间">{{ fmtTime(detailInfo?.confirmTime) }}</el-descriptions-item>
					<el-descriptions-item label="来源">{{ sourceText }}</el-descriptions-item>
				</el-descriptions>

				<!-- 装箱与位置 -->
				<el-descriptions title="装箱与位置" :column="2" border class="mt-5">
					<el-descriptions-item label="装箱状态">
						<el-tag :type="packStatusTagType" size="small">{{ packStatusText }}</el-tag>
					</el-descriptions-item>
					<el-descriptions-item :label="isUnpacked ? '拆箱所在位置' : '当前位置'">{{
						detailInfo?.currentDealerName || '--'
					}}</el-descriptions-item>
					<el-descriptions-item label="转运状态">{{ transferStatusText }}</el-descriptions-item>
					<el-descriptions-item label="核对类型">{{ reconcileText }}</el-descriptions-item>
					<template v-if="isUnpacked">
						<el-descriptions-item label="拆箱时间">{{ fmtTime(detailInfo?.unpackTime) }}</el-descriptions-item>
						<el-descriptions-item label="拆箱人">{{ detailInfo?.unpackOperatorName || '--' }}</el-descriptions-item>
					</template>
				</el-descriptions>

				<!-- 异常状态 -->
				<div class="mt-5">
					<el-alert
						v-for="(alert, i) in exceptionAlerts"
						:key="i"
						:type="alert.type"
						:title="alert.title"
						:description="alert.description"
						:closable="false"
						show-icon
					/>
				</div>

				<!-- 箱内产品码 -->
				<div class="mt-5">
					<div class="detail-subtitle">
						箱内产品码（{{ codeCount }}）
						<el-tag v-if="departedCount > 0" size="small" type="info" effect="plain">
							已提前出库 {{ departedCount }} 个
						</el-tag>
					</div>
					<el-table :data="codeRows" border size="small" max-height="260">
						<el-table-column type="index" label="序号" width="70" />
						<el-table-column label="产品码" prop="code" />
					</el-table>
				</div>
			</div>
		</el-dialog>

		<!-- 绑定产品批次 -->
		<el-dialog
			v-model="bindBatchVisible"
			title="绑定产品批次"
			width="520px"
			:close-on-click-modal="false"
		>
			<div class="bind-batch">
				<div class="bind-batch__tip">
					已选 <b>{{ bindBatchBoxCodes.length }}</b> 箱
					<span class="ml-2">产品：{{ bindBatchProductName || '--' }}。仅可绑定与该产品货号一致的批次。</span>
				</div>
				<div class="bind-batch__picker">
					<el-select
						v-model="bindBatchId"
						:loading="bindBatchLoadingOptions"
						placeholder="点击选择要绑定的产品批次"
						clearable
						filterable
						style="width: 100%"
					>
						<el-option
							v-for="opt in bindBatchOptions"
							:key="opt.value"
							:label="opt.label"
							:value="opt.value"
						/>
					</el-select>
					<div v-if="!bindBatchLoadingOptions && bindBatchOptions.length === 0" class="bind-batch__empty">
						该箱所属产品暂无可绑定的批次，请先到「产品批次」页新建。
					</div>
				</div>
			</div>
			<template #footer>
				<el-button @click="bindBatchVisible = false">取消</el-button>
				<el-button type="primary" :loading="bindBatchLoading" @click="submitBindBatch">
					确定绑定
				</el-button>
			</template>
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
import { ref, computed, onMounted } from 'vue';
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

// 箱码详情展示
const detailVisible = ref(false);
const detailLoading = ref(false);
const detailInfo = ref<any>(null);

// 绑定产品批次（批量指派：勾选多箱统一绑定，扇出到各箱内所有未销毁码）
const bindBatchVisible = ref(false);
const bindBatchLoading = ref(false);
const bindBatchLoadingOptions = ref(false);
const bindBatchBoxCodes = ref<string[]>([]);
const bindBatchProductId = ref<number | undefined>(undefined);
const bindBatchProductName = ref('');
const bindBatchId = ref<number | undefined>(undefined);
const bindBatchOptions = ref<{ label: string; value: number }[]>([]);

async function openBatchBind() {
	const selection: any[] = Table.value?.selection || [];
	if (!selection.length) {
		ElMessage.warning('请先勾选要绑定批次的箱');
		return;
	}
	// 仅「已收箱」的箱可绑定（与原行内按钮口径一致）
	if (selection.some(r => r.status !== 1)) {
		ElMessage.warning('仅「已收箱」的箱可绑定批次，请调整勾选');
		return;
	}
	// 批次挂在产品（货号）下，跨产品无法共用一个批次
	const productIds = Array.from(
		new Set(selection.map(r => Number(r.productId)).filter(Boolean))
	);
	if (productIds.length === 0) {
		ElMessage.warning('所选箱缺少产品信息，无法绑定批次');
		return;
	}
	if (productIds.length > 1) {
		ElMessage.warning('所选箱包含多个产品，请按产品分别绑定');
		return;
	}
	bindBatchBoxCodes.value = selection.map(r => r.boxCode);
	bindBatchProductId.value = productIds[0];
	bindBatchProductName.value = selection[0]?.productName || '';
	bindBatchId.value = undefined;
	bindBatchOptions.value = [];
	bindBatchVisible.value = true;
	// 仅列与该产品货号一致的批次（后端仍会硬校验）
	bindBatchLoadingOptions.value = true;
	try {
		const list: any = await service.itemcode.productbatch.list({
			productId: bindBatchProductId.value,
			status: 1
		});
		bindBatchOptions.value = (Array.isArray(list) ? list : []).map((b: any) => ({
			label: `${b.batchNo}（货号 ${b.catNumber || '--'}）`,
			value: b.id
		}));
	} catch (e) {
		console.error('加载可选批次失败:', e);
	} finally {
		bindBatchLoadingOptions.value = false;
	}
}

async function submitBindBatch() {
	if (!bindBatchId.value) {
		ElMessage.warning('请选择要绑定的产品批次');
		return;
	}
	bindBatchLoading.value = true;
	try {
		const res: any = await service.itemcode.productbatch.assignBatch({
			productBatchId: bindBatchId.value,
			boxCodes: bindBatchBoxCodes.value
		});
		ElMessage.success(
			`绑定成功，${bindBatchBoxCodes.value.length} 箱共影响 ${res?.affected ?? 0} 个产品码`
		);
		bindBatchVisible.value = false;
		// 列表「产品批次」列派生自箱内码，刷新以即时反映
		refresh();
	} catch (e: any) {
		ElMessage.error(e?.message || '绑定失败');
	} finally {
		bindBatchLoading.value = false;
	}
}

// 打开箱码详情
async function openDetail(row) {
	detailVisible.value = true;
	detailLoading.value = true;
	try {
		// 优先拉取最新数据（拆箱/位置/异常可能在列表加载后发生变化），失败时退回行内数据
		const fresh = await service.itemcode.packlog.info({ id: row.id });
		detailInfo.value = fresh || row;
	} catch (error) {
		console.error('获取箱码详情失败:', error);
		detailInfo.value = row;
	}
	detailLoading.value = false;
}

// 收箱状态
const statusTextMap = { 0: '待确认', 1: '已收箱', 2: '已撤销', 3: '收箱错误' };
const statusTagMap = { 0: 'warning', 1: 'success', 2: 'info', 3: 'danger' };
const statusText = computed(() => statusTextMap[detailInfo.value?.status] || '--');
const statusTagType = computed(() => statusTagMap[detailInfo.value?.status] || 'info');

// 装箱状态（0-未打包 1-已打包未拆 2-已拆箱）
const packStatusTextMap = { 0: '未打包', 1: '整箱未拆', 2: '已拆箱' };
const packStatusTagMap = { 0: 'info', 1: 'success', 2: 'danger' };
const packStatusText = computed(() => packStatusTextMap[detailInfo.value?.packStatus] ?? '--');
const packStatusTagType = computed(() => packStatusTagMap[detailInfo.value?.packStatus] ?? 'info');
const isUnpacked = computed(() => detailInfo.value?.packStatus === 2);

// 转运状态（0-在库 1-在途）
const transferStatusText = computed(() => {
	const map = { 0: '在库', 1: '在途' };
	return map[detailInfo.value?.transferStatus] ?? '--';
});

// 核对类型
const reconcileText = computed(() =>
	detailInfo.value?.reconcileType === 1 ? '延迟收包' : '正常收包'
);

// 来源
const sourceText = computed(() => (detailInfo.value?.source === 'miduo' ? '米多' : '产线'));

// 异常类型文案
const exceptionTypeText = computed(() => {
	const map = { missing: '缺货', extra: '多货' };
	return map[detailInfo.value?.exceptionType] || '--';
});

// 箱内码列表
const codeRows = computed(() => {
	const raw = detailInfo.value?.productCodes;
	const codes = Array.isArray(raw)
		? raw
		: typeof raw === 'string'
		? raw.split(',').filter(Boolean)
		: [];
	return codes.map(code => ({ code: String(code).trim() }));
});
const codeCount = computed(() => codeRows.value.length);

// 已提前出库的码数（延迟收包场景）
const departedCount = computed(() => {
	const departed = detailInfo.value?.alreadyDepartedCodes;
	if (Array.isArray(departed)) return departed.length;
	if (typeof departed === 'string' && departed) {
		return departed.split(',').filter(Boolean).length;
	}
	return 0;
});

// 异常状态列表（可叠加展示，全部满足则全部列出）
const exceptionAlerts = computed(() => {
	const info = detailInfo.value;
	if (!info) return [];
	const alerts: { type: 'success' | 'info' | 'warning' | 'error'; title: string; description?: string }[] = [];

	// 收箱错误
	if (info.status === 3) {
		alerts.push({
			type: 'error',
			title: '收箱错误',
			description: info.errorMessage || '收箱绑定失败'
		});
	}
	// 收货异常挂起
	if (info.exceptionPending === 1) {
		alerts.push({
			type: 'warning',
			title: `收货异常挂起（${exceptionTypeText.value}）`,
			description: `所属转运单 ID：${info.exceptionTransferId ?? '--'}，异常解决前该箱不可发货/售出`
		});
	}
	// 延迟收包（部分码已提前出库）
	if (info.reconcileType === 1) {
		alerts.push({
			type: 'info',
			title: '延迟收包',
			description: `收箱时部分产品码已提前出库（${departedCount.value} 个），整箱按已拆箱处理，已提前出库的码不重复入箱`
		});
	}
	// 无异常
	if (alerts.length === 0) {
		alerts.push({ type: 'success', title: '无异常' });
	}
	return alerts;
});

// 时间格式化
function fmtTime(time: string | Date | null | undefined): string {
	if (!time) return '--';
	const d = new Date(time);
	if (isNaN(d.getTime())) return String(time);
	const pad = (n: number) => String(n).padStart(2, '0');
	return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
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
		{ label: t('产品批次'), prop: 'batchNo', minWidth: 160 },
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
			label: t('产品码'),
			prop: 'productCodes',
			minWidth: 220,
			showOverflowTooltip: true,
			// 默认隐藏，需要时可在表格列设置中勾选显示
			hidden: true,
			formatter(row) {
				const codes: string[] = Array.isArray(row.productCodes) ? row.productCodes : [];
				if (!codes.length) return '--';
				const preview = codes.slice(0, 2).join('、');
				return codes.length > 2 ? `${preview} 等${codes.length}个` : preview;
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
				const btns: any[] = [];
				// 详情恒置首位：查看拆箱/位置/异常状态
				if (scope?.row) {
					btns.push({
						label: '详情',
						type: 'primary',
						onClick: ({ scope }) => {
							openDetail(scope.row);
						}
					});
				}
				if (scope?.row?.status === 0) {
					btns.push({
						label: '确认入库',
						type: 'success',
						onClick: ({ scope }) => {
							confirmOne(scope.row);
						}
					});
				} else if (scope?.row?.status === 1) {
					// 撤销收包：受 revertPackLog 权限控制（op 按钮非模板元素，v-permission 指令不生效，
					// 用 EPS 的 _permission + hidden 等价实现，同 transferOut/transferIn 撤销按钮）
					btns.push({
						label: '撤销',
						type: 'danger',
						hidden: !service.itemcode.packlog._permission.revertPackLog,
						onClick: ({ scope }) => {
							revertPackLog(scope.row);
						}
					});
				}
				return btns;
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

<style lang="scss" scoped>
.box-detail {
	min-height: 200px;
}

.detail-subtitle {
	display: flex;
	align-items: center;
	gap: 8px;
	font-size: 14px;
	font-weight: 500;
	color: #303133;
	margin-bottom: 10px;
}

.bind-batch__tip {
	font-size: 13px;
	color: #606266;
	line-height: 1.6;
	margin-bottom: 16px;
}

.bind-batch__tip .ml-2 {
	margin-left: 8px;
}

.bind-batch__picker {
	min-width: 300px;
}

.bind-batch__empty {
	margin-top: 8px;
	font-size: 12px;
	color: #e6a23c;
}

.batch-cell {
	display: inline-flex;
	align-items: center;
}

.batch-empty {
	color: #c0c4cc;
}
</style>
