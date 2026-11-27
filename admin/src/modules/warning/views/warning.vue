<template>
	<cl-crud ref="Crud">
		<cl-row>
			<!-- 刷新按钮 -->
			<cl-refresh-btn />
			<!-- 新增按钮 -->
			<!-- <cl-add-btn /> -->
			<!-- 删除按钮 -->
			<!-- <cl-multi-delete-btn /> -->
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

		<!-- 处理预警弹窗 -->
		<el-dialog v-model="handleDialogVisible" title="处理预警" width="600px" :close-on-click-modal="false">
			<el-form ref="handleFormRef" :model="handleForm" label-width="80px">
				<el-form-item label="预警类型">
					<el-input :value="getWarningTypeText(handleForm.warningType)" disabled />
				</el-form-item>

				<!-- 收货异常详细信息 -->
				<template v-if="handleForm.warningType === 'RECEIPT_EXCEPTION' && handleForm.meta">
					<div class="exception-header">
						<el-divider content-position="left">收货异常详情</el-divider>
						<el-button 
							type="success" 
							size="small" 
							:icon="Download" 
							@click="exportExceptionDetail"
							:loading="exportLoading"
						>
							导出Excel
						</el-button>
					</div>

					<el-form-item label="流转单号">
						<el-input :value="handleForm.meta.transferOrderNumber" disabled />
					</el-form-item>

					<el-form-item label="上报人">
						<el-input :value="handleForm.meta.reporterName" disabled />
					</el-form-item>

					<el-form-item label="上报时间">
						<el-input :value="formatDateTime(handleForm.meta.reportTime)" disabled />
					</el-form-item>

					<!-- 未扫到的码 -->
					<el-form-item v-if="handleForm.meta.underScannedCount > 0" label="未扫到">
						<div class="exception-codes-section">
							<div class="codes-header">
								<span class="codes-count">共 {{ handleForm.meta.underScannedCount }} 个</span>
							</div>
							<div class="codes-list">
								<el-tag
v-for="code in handleForm.meta.underScannedCodes" :key="code" type="warning"
									class="code-tag">
									{{ code }}
								</el-tag>
							</div>
						</div>
					</el-form-item>

					<!-- 额外扫到的码 -->
					<el-form-item v-if="handleForm.meta.extraCodesCount > 0" label="未包含在转移单">
						<div class="exception-codes-section">
							<div class="codes-header">
								<span class="codes-count">共 {{ handleForm.meta.extraCodesCount }} 个</span>
							</div>
							<div class="codes-list">
								<el-tag
v-for="code in handleForm.meta.extraCodes" :key="code" type="danger"
									class="code-tag">
									{{ code }}
								</el-tag>
							</div>
						</div>
					</el-form-item>
				</template>

				<el-form-item label="处理备注">
					<el-input
v-model="handleForm.remark" type="textarea" :rows="4" placeholder="请输入处理备注（选填）"
						maxlength="500" show-word-limit />
				</el-form-item>
			</el-form>
			<template #footer>
				<span class="dialog-footer">
					<el-button @click="handleDialogVisible = false">取消</el-button>
					<el-button type="primary" @click="submitHandle" :loading="isSubmitting">
						确认处理
					</el-button>
				</span>
			</template>
		</el-dialog>

		<!-- 预警详情弹窗 -->
		<el-dialog v-model="detailDialogVisible" title="预警处理详情" width="500px" :close-on-click-modal="false">
			<el-form :model="detailInfo" label-width="100px">
				<el-form-item label="预警类型">
					<el-input v-model="detailInfo.warningType" disabled />
				</el-form-item>
				<el-form-item label="责任经销商">
					<el-input v-model="detailInfo.dealerName" disabled />
				</el-form-item>
				<el-form-item label="处理人员">
					<el-input v-model="detailInfo.handlerName" disabled />
				</el-form-item>
				<el-form-item label="处理时间">
					<el-input v-model="detailInfo.handleTime" disabled />
				</el-form-item>
				<el-form-item label="处理备注">
					<el-input v-model="detailInfo.remark" type="textarea" :rows="4" disabled />
				</el-form-item>
			</el-form>
			<template #footer>
				<span class="dialog-footer">
					<el-button @click="detailDialogVisible = false">关闭</el-button>
				</span>
			</template>
		</el-dialog>
	</cl-crud>
</template>

<script lang="ts" setup>
defineOptions({
	name: "warning-warning",
});

import { useCrud, useTable, useUpsert, useSearch } from "@cool-vue/crud";
import { useCool } from "/@/cool";
import { useI18n } from "vue-i18n";
import { ref, reactive, computed } from "vue";
import { ElMessage } from "element-plus";
import { Download } from "@element-plus/icons-vue";
import { useUserStore } from "../../base/store/user";

const { service } = useCool();
const { t } = useI18n();

const user = useUserStore();

// 处理预警相关变量
const handleDialogVisible = ref(false);
const isSubmitting = ref(false);
const exportLoading = ref(false);
const handleFormRef = ref();
const handleForm = reactive({
	id: null,
	warningType: '',
	dealerName: '',
	remark: '',
	meta: null as any
});

// 详情弹窗相关变量
const detailDialogVisible = ref(false);
const detailInfo = reactive({
	warningType: '',
	dealerName: '',
	handlerName: '',
	handleTime: '',
	remark: ''
});
function getWarningTypeText(warningType) {
	if (warningType == 'CROSS_AREA') {
		return '窜货预警'
	}
	if (warningType == 'STOCK_LOW') {
		return '低库存'
	}
	if (warningType == 'STOCK_HIGH') {
		return '高库存'
	}
	if (warningType == 'RECEIPT_EXCEPTION') {
		return '收货异常'
	}
	return '其他'
}
// cl-upsert
const Upsert = useUpsert({
	items: [
		{
			label: t("选择经销商"),
			prop: "dealerId",
			component: { name: "el-input", props: { clearable: true } },
			span: 12,
			required: true,
		},
		{
			label: t("经销商名称"),
			prop: "dealerName",
			component: { name: "el-input", props: { clearable: true } },
			span: 12,
		},
		{
			label: t("报警类型"),
			prop: "warningType",
			component: { name: "el-input", props: { clearable: true } },
			span: 12,
			required: true,
		},
		{
			label: t("状态"),
			prop: "status",
			component: { name: "el-input", props: { clearable: true } },
			span: 12,
			required: true,
		},
		{
			label: t("触发时间"),
			prop: "triggerTime",
			component: {
				name: "el-date-picker",
				props: { type: "datetime", valueFormat: "YYYY-MM-DD HH:mm:ss" },
			},
			span: 12,
			required: true,
		},
		{
			label: t("选择处理人"),
			prop: "handlerId",
			component: { name: "el-input", props: { clearable: true } },
			span: 12,
		},
		{
			label: t("处理人名称"),
			prop: "handlerName",
			component: { name: "el-input", props: { clearable: true } },
			span: 12,
		},
		{
			label: t("处理时间"),
			prop: "handleTime",
			component: {
				name: "el-date-picker",
				props: { type: "datetime", valueFormat: "YYYY-MM-DD HH:mm:ss" },
			},
			span: 12,
		},
		{
			label: t("备注"),
			prop: "remark",
			component: { name: "el-input", props: { clearable: true } },
			span: 12,
		},
	],
});

// cl-table
const Table = useTable({
	columns: [
		{ label: t("ID"), prop: "id", minWidth: 80 },
		// { label: t("责任经销商"), prop: "dealerName", minWidth: 120 },
		{
			label: t("报警类型"), prop: "warningType", minWidth: 120,
			dict: [{
				label: '窜货预警',
				value: 'CROSS_AREA',
				type: 'danger',
			},
			{
				label: '低库存',
				value: 'STOCK_LOW',
				type: 'default',
			},
			{
				label: '高库存',
				value: 'STOCK_HIGH',
				type: 'default',
			},
			{
				label: '收货异常',
				value: 'RECEIPT_EXCEPTION',
				type: 'warning',
			}]

		},
		{
			label: t("预警等级"), prop: "level", minWidth: 120,
			dict: [{
				label: '高',
				value: 1,
				type: 'danger',
			},
			{
				label: '中',
				value: 2,
				type: 'warning',
			},
			{
				label: '低',
				value: 3,
				type: 'success',
			}]

		},
		{ label: t("详情"), prop: "detail", minWidth: 120 },
		{
			label: t("状态"),
			prop: "status",
			minWidth: 120,
			dict: [{
				label: '未处理',
				value: 0
			},
			{
				label: '已处理',
				value: 1,
				type: 'success'
			}]
		},
		{
			label: t("触发时间"),
			prop: "triggerTime",
			minWidth: 170,
			sortable: "custom",
			component: { name: "cl-date-text" },
		},
		// { label: t("处理人ID"), prop: "handlerId", minWidth: 120 },
		// { label: t("处理人名称"), prop: "handlerName", minWidth: 120 },
		// {
		// 	label: t("处理时间"),
		// 	prop: "handleTime",
		// 	minWidth: 170,
		// 	sortable: "custom",
		// 	component: { name: "cl-date-text" },
		// },

		// {
		// 	label: t("创建时间"),
		// 	prop: "createTime",
		// 	minWidth: 170,
		// 	sortable: "desc",
		// 	component: { name: "cl-date-text" },
		// },
		// {
		// 	label: t("更新时间"),
		// 	prop: "updateTime",
		// 	minWidth: 170,
		// 	sortable: "custom",
		// 	component: { name: "cl-date-text" },
		// },
		{
			type: "op",
			align: "left",
			headerAlign: "left",
			buttons({ scope }) {
				return [
					{
						label: t("去处理"),
						type: "warning",
						hidden: scope.row.status == 1,
						onClick: ({ scope }: any) => openHandleDialog(scope.row),
					},
					{
						label: t("详情"),
						type: "primary",
						hidden: scope.row.status == 0,
						onClick: ({ scope }: any) => openDetailDialog(scope.row),
					}
				]
			}
		},
	],
});

// cl-search
const Search = useSearch({
	items: [
		{
			label: t("状态"),
			prop: "status",
			value: 0, // 默认值：未处理
			component: {
				name: "el-select",
				props: {
					clearable: true,
					placeholder: "请选择状态",
					onChange(value) {
						Crud.value.refresh({ status: value })
					},
				},
				options: [
					{ label: "未处理", value: 0 },
					{ label: "已处理", value: 1 }
				]
			}
		},
		{
			label: t("预警类型"),
			prop: "warningType",
			component: {
				name: "el-select",
				props: {
					clearable: true,
					placeholder: "请选择预警类型",
					onChange(value) {
						Crud.value.refresh({ warningType: value })
					},
				},
				options: [
					{ label: "窜货预警", value: 'CROSS_AREA' },
					{ label: "低库存", value: 'STOCK_LOW' },
					{ label: "高库存", value: 'STOCK_HIGH' },
					{ label: "收货异常", value: 'RECEIPT_EXCEPTION' },

				]
			}
		},
		{
			label: t("预警等级"),
			prop: "level",
			component: {
				name: "el-select",
				props: {
					clearable: true,
					placeholder: "请选择预警等级",
					onChange(value) {
						Crud.value.refresh({ level: value })
					},
				},
				options: [
					{ label: "高", value: 1 },
					{ label: "中", value: 2 },
					{ label: "低", value: 3 },
				]
			}
		},
		{
			label: t("经销商名称"),
			prop: "dealerName",
			component: {
				name: "el-input",
				props: {
					clearable: true,
					placeholder: "请输入经销商名称"
				}
			}
		}
	]
});

// cl-crud
const Crud = useCrud(
	{
		service: service.warning.warning,
	},
	(app) => {
		app.refresh({
			status: 0,
			dealerId: user.info?.dealerId,
		});
	},
);

// 刷新
function refresh(params?: any) {
	Crud.value?.refresh(params);
}

// 打开处理预警弹窗
function openHandleDialog(row: any) {
	console.log('row', row)
	handleForm.id = row.id;
	handleForm.warningType = row.warningType;
	handleForm.dealerName = row.dealerName;
	handleForm.remark = '';
	handleForm.meta = JSON.parse(row.meta) || null;
	handleDialogVisible.value = true;
}

// 格式化时间
function formatDateTime(dateTime: string) {
	if (!dateTime) return '';
	const date = new Date(dateTime);
	return date.toLocaleString('zh-CN', {
		year: 'numeric',
		month: '2-digit',
		day: '2-digit',
		hour: '2-digit',
		minute: '2-digit',
		second: '2-digit'
	});
}

// 打开详情弹窗
function openDetailDialog(row: any) {
	detailInfo.warningType = row.warningType;
	detailInfo.dealerName = row.dealerName;
	detailInfo.handlerName = row.handlerName || '未知';
	detailInfo.handleTime = row.handleTime || '';
	detailInfo.remark = row.remark || '无备注';
	detailDialogVisible.value = true;
}

// 提交处理
async function submitHandle() {
	if (!handleForm.id) {
		ElMessage.error('缺少预警ID');
		return;
	}

	try {
		isSubmitting.value = true;

		// 调用处理预警接口
		await service.warning.warning.request({
			url: '/handle',
			method: 'POST',
			data: {
				id: handleForm.id,
				remark: handleForm.remark || ''
			}
		});

		ElMessage.success('预警处理成功');
		handleDialogVisible.value = false;
		Crud.value?.refresh(); // 刷新列表
	} catch (error: any) {
		console.error('处理预警失败:', error);
		ElMessage.error(`处理预警失败: ${error.message || '请稍后重试'}`);
	} finally {
		isSubmitting.value = false;
	}
}

// 导出收货异常详情
async function exportExceptionDetail() {
	if (!handleForm.meta) {
		ElMessage.error('没有异常详情数据');
		return;
	}

	try {
		exportLoading.value = true;

		// 动态导入xlsx库
		const XLSX = await import('xlsx');
		
		// 准备导出数据
		const exportData: any[][] = [];
		
		// 基本信息
		exportData.push(['收货异常详情报告']);
		exportData.push([]);
		exportData.push(['流转单号', handleForm.meta.transferOrderNumber || '']);
		exportData.push(['上报人', handleForm.meta.reporterName || '']);
		exportData.push(['上报时间', formatDateTime(handleForm.meta.reportTime) || '']);
		exportData.push([]);
		
		// 未扫到的码
		if (handleForm.meta.underScannedCount > 0) {
			exportData.push(['未扫到的码', `共 ${handleForm.meta.underScannedCount} 个`]);
			handleForm.meta.underScannedCodes?.forEach((code: string, index: number) => {
				exportData.push([index === 0 ? '码列表' : '', code]);
			});
			exportData.push([]);
		}
		
		// 额外扫到的码
		if (handleForm.meta.extraCodesCount > 0) {
			exportData.push(['额外扫到的码', `共 ${handleForm.meta.extraCodesCount} 个`]);
			handleForm.meta.extraCodes?.forEach((code: string, index: number) => {
				exportData.push([index === 0 ? '码列表' : '', code]);
			});
		}

		// 创建工作簿和工作表
		const wb = XLSX.utils.book_new();
		const ws = XLSX.utils.aoa_to_sheet(exportData);
		
		// 设置列宽
		ws['!cols'] = [
			{ wch: 15 }, // 第一列
			{ wch: 30 }  // 第二列
		];
		
		// 添加工作表到工作簿
		XLSX.utils.book_append_sheet(wb, ws, '收货异常详情');
		
		// 生成文件名
		const fileName = `收货异常详情_${handleForm.meta.transferOrderNumber || 'unknown'}_${new Date().toISOString().slice(0, 10)}.xlsx`;
		
		// 导出文件
		XLSX.writeFile(wb, fileName);
		
		ElMessage.success('导出成功');
	} catch (error: any) {
		console.error('导出失败:', error);
		ElMessage.error(`导出失败: ${error.message || '请稍后重试'}`);
	} finally {
		exportLoading.value = false;
	}
}
</script>

<style scoped>
.exception-header {
	display: flex;
	justify-content: space-between;
	align-items: center;
	margin-bottom: 16px;
}

.exception-header .el-divider {
	margin: 0;
	flex: 1;
}

.exception-codes-section {
	border: 1px solid #e4e7ed;
	border-radius: 6px;
	padding: 12px;
	background-color: #fafafa;
}

.codes-header {
	margin-bottom: 8px;
}

.codes-count {
	font-size: 12px;
	color: #909399;
	font-weight: 500;
}

.codes-list {
	display: flex;
	flex-wrap: wrap;
	gap: 6px;
}

.code-tag {
	font-family: 'Monaco', 'Menlo', 'Ubuntu Mono', monospace;
	font-size: 12px;
	border-radius: 4px;
	padding: 4px 8px;
}
</style>
