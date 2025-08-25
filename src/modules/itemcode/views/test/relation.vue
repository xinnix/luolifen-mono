<template>
	<div class="page-container">
		<el-card shadow="never" class="relation-test-container">
			<template #header>
				<div class="card-header">
					<span>生产线码关联测试工具</span>
				</div>
			</template>

			<el-form ref="form1" :model="form" label-width="120px" class="form-container">
				<!-- 模式选择 -->
				<el-form-item label="数据生成模式">
					<el-radio-group v-model="form.mode" @change="onModeChange">
						<el-radio label="random">随机生成模式</el-radio>
						<el-radio label="excel">Excel导入模式</el-radio>
					</el-radio-group>
					<div class="form-tip">
						<span v-if="form.mode === 'random'">后台随机生成产品码和箱码进行关联</span>
						<span v-if="form.mode === 'excel'">通过导入Excel文件生成模拟数据</span>
					</div>
				</el-form-item>

				<!-- Excel导入模式相关字段 -->
				<template v-if="form.mode === 'excel'">
					<el-form-item label="Excel文件">
						<el-upload ref="uploadRef" :auto-upload="false" :show-file-list="true" :limit="1"
							accept=".xlsx,.xls" :on-change="handleFileChange" :on-remove="handleFileRemove">
							<el-button type="primary">选择文件</el-button>
							<template #tip>
								<div class="el-upload__tip">
									<el-button type="text" @click="downloadTemplate">下载Excel模板</el-button>
									<span>支持 .xlsx, .xls 格式，文件大小不超过10MB</span>
								</div>
							</template>
						</el-upload>
					</el-form-item>

					<el-form-item label="数据预览" v-if="excelData.length > 0">
						<el-table :data="excelData.slice(0, 5)" border size="small" max-height="200">
							<el-table-column prop="productCode" label="产品码" width="120" />
							<el-table-column prop="boxCode" label="箱码" width="120" />
							<el-table-column prop="quantity" label="数量" width="80" />
							<el-table-column prop="remark" label="备注" />
						</el-table>
						<div class="data-preview-tip">
							显示前5条数据，共 {{ excelData.length }} 条记录
						</div>
					</el-form-item>
				</template>

				<!-- 随机生成模式相关字段 -->
				<template v-if="form.mode === 'random'">
					<el-form-item label="仓库编号">
						<el-input v-model="form.warehouseNo" />
					</el-form-item>

					<el-form-item label="批次号">
						<el-input v-model="form.storageNo">
							<template #append>
								<el-button @click="generateTimeStamp">生成时间戳</el-button>
							</template>
						</el-input>
					</el-form-item>

					<el-form-item label="打包产品">
						<el-select v-model="form.productNo" prop="productNo" placeholder="请选择产品编号" clearable>
							<el-option v-for="item in options.products" :key="item.value" :label="item.label"
								:value="item.value" />
						</el-select>
					</el-form-item>

					<el-form-item label="收箱数量">
						<el-input-number v-model="form.boxCount" :min="1" :max="300" />
					</el-form-item>

					<el-form-item label="装箱总产品数">
						<el-input-number v-model="form.count" :min="1" :max="20000" />
					</el-form-item>
				</template>

				<el-form-item label="API地址">
					<el-input v-model="form.apiUrl" placeholder="不填写则只生成数据，不发送请求" />
				</el-form-item>

				<el-form-item label="混入错误数据" v-if="form.mode === 'random'">
					<el-switch v-model="form.includeErrorData" />
					<div class="form-tip">
						开启后将混入已存在的箱码、已使用的产品码、不存在的产品编号等错误数据用于测试
					</div>
				</el-form-item>

				<el-form-item label="混入米多码" v-if="form.mode === 'random'">
					<el-switch v-model="form.includeMiduoCode" />
					<div class="form-tip">开启后将混入米多码（已使用的产品码）用于测试</div>
				</el-form-item>

				<el-form-item>
					<el-button type="primary" @click="onSubmit" :loading="loading" :disabled="!canSubmit">
						{{ form.mode === 'excel' ? '解析Excel并生成数据' : '生成测试数据' }}
					</el-button>
				</el-form-item>
			</el-form>

			<div v-if="result" class="result-section">
				<el-divider>测试结果</el-divider>

				<div class="result-container">
					<p>消息: {{ result?.message || '' }}</p>
					<p>状态: {{ result?.success ? '成功' : '失败' }}</p>

					<el-divider>请求数据</el-divider>
					<el-collapse @change="handleCollapseChange">
						<el-collapse-item title="查看请求数据" name="1">
							<pre>{{ JSON.stringify(result?.requestData || {}, null, 2) }}</pre>
						</el-collapse-item>
					</el-collapse>

					<div v-if="result?.apiResponse">
						<el-divider>API响应</el-divider>
						<el-collapse @change="handleCollapseChange">
							<el-collapse-item title="查看API响应" name="2">
								<pre>{{ JSON.stringify(result?.apiResponse || {}, null, 2) }}</pre>
							</el-collapse-item>
						</el-collapse>
					</div>
				</div>
			</div>
		</el-card>
	</div>
</template>

<script lang="ts" setup>
import { ElMessage } from 'element-plus';
import { useCool } from '/@/cool';
import { reactive, ref, onMounted, computed } from 'vue';
import { CollapseModelValue } from 'element-plus';
import * as XLSX from 'xlsx';

const { service } = useCool();

// 定义结果类型
interface TestResult {
	message?: string;
	success: boolean;
	requestData?: any;
	apiResponse?: any;
}

// 表单数据
const form = reactive({
	warehouseNo: '001',
	storageNo: generateTimestamp(),
	productNo: '',
	boxCount: 2,
	count: 10,
	apiUrl: `http://localhost:8001/open/itemcode/packlog/bind`,
	includeErrorData: false,
	includeMiduoCode: false,
	mode: 'random', // 新增模式字段
	sendRequest: false // 添加缺失的字段
});

// 选项
const options = reactive({
	products: [] as Array<{ label: string; value: string }>
});

// 加载状态
const loading = ref(false);

// 结果数据
const result = ref<TestResult | null>(null);

// 文件上传相关
const uploadRef = ref<any>(null);
const excelData = ref<any[]>([]);

// 页面加载
onMounted(() => {
	loadProducts();
});

// 加载产品列表
async function loadProducts() {
	try {
		const res = await service.product.product.page({
			page: 1,
			size: 100
		});

		if (res?.list) {
			options.products = res.list.map((item: any) => ({
				label: item.brandName + '-' + item.name,
				value: item.productno
			}));
		}
	} catch (err) {
		console.error('加载产品失败:', err);
	}
}

// 生成时间戳
function generateTimestamp() {
	const now = new Date();
	return (
		now.getFullYear().toString() +
		padZero(now.getMonth() + 1) +
		padZero(now.getDate()) +
		padZero(now.getHours()) +
		padZero(now.getMinutes()) +
		padZero(now.getSeconds())
	);
}

// 生成时间戳按钮事件
function generateTimeStamp() {
	form.storageNo = generateTimestamp();
}

// 补零
function padZero(num: number) {
	return num < 10 ? '0' + num : num.toString();
}

// 模式切换
function onModeChange() {
	excelData.value = []; // 清空预览数据
	uploadRef.value?.clearFiles(); // 清空上传文件列表
}

// 处理文件选择
async function handleFileChange(file: any) {
	if (file.raw) {
		const reader = new FileReader();
		reader.onload = (event) => {
			try {
				const workbook = XLSX.read(event.target?.result, { type: 'array' });
				const sheetName = workbook.SheetNames[0];
				const worksheet = workbook.Sheets[sheetName];
				const data = XLSX.utils.sheet_to_json(worksheet);
				excelData.value = data;
			} catch (error) {
				console.error('解析Excel失败:', error);
				ElMessage.error('解析Excel失败，请检查文件格式或内容');
				uploadRef.value?.clearFiles();
			}
		};
		reader.readAsArrayBuffer(file.raw);
	}
}

// 处理文件移除
function handleFileRemove() {
	excelData.value = [];
}

// 下载Excel模板
async function downloadTemplate() {
	try {
		const workbook = XLSX.utils.book_new();
		const worksheet = XLSX.utils.json_to_sheet([
			{ productCode: 'P001', boxCode: 'B001', quantity: 10, remark: '测试数据' },
			{ productCode: 'P002', boxCode: 'B002', quantity: 5, remark: '测试数据' }
		]);
		XLSX.utils.book_append_sheet(workbook, worksheet, 'Sheet1');
		XLSX.writeFile(workbook, 'itemcode_template.xlsx');
	} catch (error) {
		console.error('下载模板失败:', error);
		ElMessage.error('下载模板失败');
	}
}

// 判断是否可以提交
const canSubmit = computed(() => {
	if (form.mode === 'excel') {
		return excelData.value.length > 0;
	}
	return form.productNo && form.boxCount > 0 && form.count > 0;
});

// 提交表单
async function onSubmit() {
	if (!canSubmit.value) {
		ElMessage.warning('请先选择文件或填写相关信息');
		return;
	}

	loading.value = true;

	try {
		let res: any;
		if (form.mode === 'excel') {
			// 模拟Excel导入生成数据
			res = await service.itemcode.packlog.mockProductionData({
				warehouseNo: form.warehouseNo,
				storageNo: form.storageNo,
				productNo: form.productNo,
				boxCount: form.boxCount,
				count: form.count,
				sendRequest: form.sendRequest,
				apiUrl: form.sendRequest ? form.apiUrl : '',
				includeErrorData: form.includeErrorData,
				includeMiduoCode: form.includeMiduoCode,
				excelData: excelData.value
			});
		} else {
			// 调用模拟数据生成接口
			res = await service.itemcode.packlog.mockProductionData({
				warehouseNo: form.warehouseNo,
				storageNo: form.storageNo,
				productNo: form.productNo,
				boxCount: form.boxCount,
				count: form.count,
				sendRequest: form.sendRequest,
				apiUrl: form.sendRequest ? form.apiUrl : '',
				includeErrorData: form.includeErrorData,
				includeMiduoCode: form.includeMiduoCode
			});
		}

		result.value = res as TestResult;

		if (res.success) {
			ElMessage.success('测试数据生成成功');
		} else {
			ElMessage.error(res.message || '测试数据生成失败');
		}
	} catch (err: any) {
		console.error(err);
		ElMessage.error('操作失败: ' + (err.message || '未知错误'));
	} finally {
		loading.value = false;
	}
}

// 处理折叠面板展开事件
function handleCollapseChange(activeNames: CollapseModelValue) {
	if (activeNames) {
		// 等待DOM更新后滚动
		setTimeout(() => {
			const resultSection = document.querySelector('.result-section');
			if (resultSection) {
				resultSection.scrollIntoView({ behavior: 'smooth', block: 'center' });
			}
		}, 300);
	}
}
</script>

<style lang="scss" scoped>
.page-container {
	height: 100%;
	padding: 16px;
	box-sizing: border-box;
	overflow-y: auto;
}

.relation-test-container {
	height: auto;
	margin-bottom: 20px;

	.card-header {
		display: flex;
		justify-content: space-between;
		align-items: center;
	}

	.form-container {
		max-width: 800px;
	}

	.form-tip {
		font-size: 12px;
		color: #909399;
		margin-top: 4px;
		line-height: 1.4;
	}

	.result-section {
		margin-top: 20px;
	}

	.result-container {
		padding: 15px;
		background-color: #f9f9f9;
		border-radius: 5px;

		pre {
			background-color: #f5f5f5;
			padding: 10px;
			border-radius: 5px;
			overflow-x: auto;
		}
	}

	.data-preview-tip {
		font-size: 12px;
		color: #909399;
		margin-top: 8px;
		text-align: center;
	}

	:deep(.el-upload__tip) {
		display: flex;
		align-items: center;
		gap: 8px;
		margin-top: 8px;
	}
}

:deep(.el-card__body) {
	height: auto;
}

:deep(.el-collapse-item__wrap) {
	overflow: visible;
}
</style>
