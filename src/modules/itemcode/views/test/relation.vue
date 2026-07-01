<template>
	<div class="page-container">
		<el-card shadow="never" class="relation-test-container">
			<template #header>
				<div class="card-header">
					<span>生产线码关联测试工具</span>
				</div>
			</template>

			<!-- 步骤导航 -->
			<el-steps :active="currentStep" align-center class="steps-container">
				<el-step title="数据生成" description="选择模式并生成测试数据包" />
				<el-step title="接口发送" description="将生成的数据包发送到关联接口" />
			</el-steps>

			<!-- 第一步：数据生成 -->
			<div v-if="currentStep === 0" class="step-content">
				<el-form ref="form1" :model="form" label-width="120px" class="form-container">
					<el-divider>
						<el-icon><tools /></el-icon>
						数据生成配置
					</el-divider>

					<!-- 模式选择 -->
					<el-form-item label="数据生成模式">
						<el-radio-group v-model="form.mode" @change="onModeChange">
							<el-radio label="random">
								<el-icon><refresh /></el-icon>
								随机生成模式
							</el-radio>
							<el-radio label="excel">
								<el-icon><document /></el-icon>
								Excel导入模式
							</el-radio>
						</el-radio-group>
						<div class="form-tip">
							<span v-if="form.mode === 'random'"
								>通过配置参数，调用后端接口生成模拟的产品码和箱码数据包</span
							>
							<span v-if="form.mode === 'excel'"
								>通过导入Excel文件解析生成收箱协议数据包，Excel需包含箱码、产品正品码和产品编号</span
							>
						</div>
					</el-form-item>

					<!-- Excel导入模式相关字段 -->
					<template v-if="form.mode === 'excel'">
						<el-form-item label="Excel文件">
							<el-upload
								ref="uploadRef"
								:auto-upload="false"
								:show-file-list="true"
								:limit="1"
								accept=".xlsx,.xls"
								:on-change="handleFileChange"
								:on-remove="handleFileRemove"
							>
								<el-button type="primary">
									<el-icon><upload /></el-icon>
									选择文件
								</el-button>
								<template #tip>
									<div class="el-upload__tip">
										<el-button type="text" @click="downloadTemplate">
											<el-icon><download /></el-icon>
											下载Excel模板
										</el-button>
										<span>支持 .xlsx, .xls 格式，文件大小不超过10MB</span>
									</div>
								</template>
							</el-upload>
						</el-form-item>

						<el-form-item label="数据预览" v-if="excelData.length > 0">
							<el-table
								:data="excelData.slice(0, 5)"
								border
								size="small"
								max-height="200"
							>
								<el-table-column prop="boxCode" label="箱码" width="150" />
								<el-table-column
									prop="productCode"
									label="产品正品码"
									width="150"
								/>
								<el-table-column prop="productNo" label="产品编号" width="120" />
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
							<el-select
								v-model="form.productNo"
								prop="productNo"
								placeholder="请选择或输入产品编号"
								clearable
								filterable
								remote
								:remote-method="filterProducts"
								:loading="loading"
								default-first-option
								style="width: 100%"
							>
								<el-option
									v-for="item in options.filteredProducts"
									:key="item.value"
									:label="item.label"
									:value="item.value"
								/>
							</el-select>
						</el-form-item>

						<el-form-item label="收箱数量">
							<el-input-number v-model="form.boxCount" :min="1" :max="300" />
						</el-form-item>

						<el-form-item label="装箱总产品数">
							<el-input-number v-model="form.count" :min="1" :max="20000" />
						</el-form-item>

						<el-form-item label="混入错误数据">
							<el-switch v-model="form.includeErrorData" />
							<div class="form-tip">
								开启后将混入已存在的箱码、已使用的产品码、不存在的产品编号等错误数据用于测试
							</div>
						</el-form-item>

						<el-form-item label="混入米多码">
							<el-switch v-model="form.includeMiduoCode" />
							<div class="form-tip">开启后将混入米多码（已使用的产品码）用于测试</div>
						</el-form-item>
					</template>

					<!-- 第一步按钮 -->
					<el-form-item>
						<el-button
							type="primary"
							@click="generateDataPackages"
							:loading="loading"
							:disabled="!canGenerate"
							size="large"
						>
							<el-icon><star /></el-icon>
							{{ form.mode === 'excel' ? '解析Excel生成数据包' : '生成模拟数据包' }}
						</el-button>
						<el-button @click="resetForm" :disabled="loading">
							<el-icon><refresh-left /></el-icon>
							重置配置
						</el-button>
					</el-form-item>
				</el-form>

				<!-- 生成结果预览 -->
				<div v-if="generatedDataPackages.length > 0" class="generated-data-section">
					<el-divider>
						<el-icon><check /></el-icon>
						数据包生成结果
					</el-divider>
					<el-alert
						:title="`成功生成 ${generatedDataPackages.length} 个数据包`"
						type="success"
						:closable="false"
						show-icon
					>
						<template #default>
							<p>数据包已准备就绪，可以进入下一步进行接口发送操作</p>
						</template>
					</el-alert>

					<div class="package-summary">
						<el-collapse>
							<el-collapse-item
								v-for="(dataPackage, index) in generatedDataPackages"
								:key="index"
								:title="`数据包 ${index + 1} - 箱码: ${dataPackage.coderelation?.[0]?.bigserialnumber || dataPackage.warehouseno} | 产品: ${dataPackage.productno}`"
								:name="`package-${index}`"
							>
								<pre>{{ JSON.stringify(dataPackage, null, 2) }}</pre>
							</el-collapse-item>
						</el-collapse>
					</div>

					<div class="step-actions">
						<el-button type="primary" @click="nextStep" size="large">
							<el-icon><right /></el-icon>
							进入下一步：接口发送
						</el-button>
					</div>
				</div>
			</div>

			<!-- 第二步：接口发送 -->
			<div v-if="currentStep === 1" class="step-content">
				<el-form ref="form2" :model="form" label-width="120px" class="form-container">
					<el-divider>
						<el-icon><connection /></el-icon>
						接口发送配置
					</el-divider>

					<el-form-item label="数据包数量">
						<el-tag type="info" size="large">
							共 {{ generatedDataPackages.length }} 个数据包待发送
						</el-tag>
					</el-form-item>

					<el-form-item label="API地址" required>
						<el-input
							v-model="form.apiUrl"
							placeholder="请输入关联接口地址"
							:prefix-icon="Link"
						/>
						<div class="form-tip">
							请确保API地址正确，数据包将逐个发送到此接口进行处理
						</div>
					</el-form-item>

					<el-form-item label="发送配置">
						<el-checkbox v-model="form.sendWithDelay" label="启用发送间隔" />
						<el-input-number
							v-if="form.sendWithDelay"
							v-model="form.delayTime"
							:min="100"
							:max="10000"
							:step="100"
							style="margin-left: 10px; width: 150px"
						/>
						<span v-if="form.sendWithDelay" style="margin-left: 5px">毫秒</span>
						<div class="form-tip">
							启用间隔可以避免对服务器造成过大压力，建议保持默认设置
						</div>
					</el-form-item>

					<!-- 第二步按钮 -->
					<el-form-item>
						<el-button
							type="primary"
							@click="sendDataPackages"
							:loading="sending"
							:disabled="!form.apiUrl || generatedDataPackages.length === 0"
							size="large"
						>
							<el-icon><promotion /></el-icon>
							发送数据包到关联接口
						</el-button>
						<el-button @click="prevStep" :disabled="sending">
							<el-icon><arrow-left /></el-icon>
							返回上一步
						</el-button>
					</el-form-item>
				</el-form>

				<!-- 发送结果 -->
				<div v-if="sendResults.length > 0" class="send-results-section">
					<el-divider>
						<el-icon><document-checked /></el-icon>
						发送结果
					</el-divider>

					<div class="results-summary">
						<el-row :gutter="20">
							<el-col :span="8">
								<el-statistic
									title="总数据包"
									:value="sendResults.length"
									suffix="个"
								/>
							</el-col>
							<el-col :span="8">
								<el-statistic
									title="发送成功"
									:value="sendResults.filter(r => r.success !== false).length"
									suffix="个"
									:value-style="{ color: '#67c23a' }"
								/>
							</el-col>
							<el-col :span="8">
								<el-statistic
									title="发送失败"
									:value="sendResults.filter(r => r.success === false).length"
									suffix="个"
									:value-style="{ color: '#f56c6c' }"
								/>
							</el-col>
						</el-row>
					</div>

					<el-collapse>
						<el-collapse-item
							v-for="(result, index) in sendResults"
							:key="index"
							:title="`${index + 1}. ${result.success !== false ? '✅ 成功' : '❌ 失败'} - ${result.warehouseno || '未知'} | ${result.productno || '未知'}`"
						>
							<pre>{{ JSON.stringify(result, null, 2) }}</pre>
						</el-collapse-item>
					</el-collapse>

					<div class="step-actions">
						<el-button @click="resetAll" type="info">
							<el-icon><refresh-left /></el-icon>
							重新开始测试
						</el-button>
						<el-button @click="exportResults" type="success">
							<el-icon><download /></el-icon>
							导出测试结果
						</el-button>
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
import {
	Tools,
	Refresh,
	Document,
	Upload,
	Download,
	Star,
	RefreshLeft,
	Check,
	Right,
	Connection,
	Link,
	Promotion,
	ArrowLeft,
	View,
	DocumentChecked
} from '@element-plus/icons-vue';
import { config } from '/@/config';

const { service } = useCool();

// 根据环境获取默认API地址
function getDefaultApiUrl() {
	const isDev = import.meta.env.DEV;
	if (isDev) {
		// 开发环境
		return 'http://localhost:9000/dev/open/itemcode/packlog/bind';
	} else {
		// 生产环境
		return 'https://yima.luolifen.cn/api/open/itemcode/packlog/bind';
	}
}

// 步骤控制
const currentStep = ref(0);

// 数据包相关
const generatedDataPackages = ref<any[]>([]);
const sendResults = ref<any[]>([]);

// 表单数据
const form = reactive({
	warehouseNo: '001',
	storageNo: generateTimestamp(),
	productNo: '',
	boxCount: 2,
	count: 10,
	apiUrl: getDefaultApiUrl(),
	includeErrorData: false,
	includeMiduoCode: false,
	mode: 'random',
	sendRequest: false,
	sendWithDelay: true,
	delayTime: 1000
});

// 选项
const options = reactive({
	products: [] as Array<{ label: string; value: string }>,
	filteredProducts: [] as Array<{ label: string; value: string }>
});

// 搜索关键字
const searchKeyword = ref('');

// 加载状态
const loading = ref(false);
const sending = ref(false);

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
			size: 1000 // 增加获取数量以支持更好的搜索
		});

		if (res?.list) {
			const products = res.list.map((item: any) => ({
				label: `${item.brandName}-${item.name} (${item.catNumber})`,
				value: item.catNumber,
				brandName: item.brandName,
				name: item.name,
				productno: item.productno,
				catNumber: item.catNumber
			}));
			
			options.products = products;
			options.filteredProducts = products;
		}
	} catch (err) {
		console.error('加载产品失败:', err);
	}
}

// 产品搜索过滤
function filterProducts(query: string) {
	searchKeyword.value = query;
	if (!query) {
		options.filteredProducts = options.products;
		return;
	}
	
	const keyword = query.toLowerCase();
	options.filteredProducts = options.products.filter((item: any) => {
		return (
			item.label.toLowerCase().includes(keyword) ||
			item.brandName?.toLowerCase().includes(keyword) ||
			item.name?.toLowerCase().includes(keyword) ||
			item.productno?.toLowerCase().includes(keyword) ||
			item.catNumber?.toLowerCase().includes(keyword)
		);
	});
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
		reader.onload = event => {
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
			{
				boxCode: 'X220305EA0021',
				productCode: 'G00005KL',
				productNo: 'ZKY1304',
				quantity: 1,
				remark: '测试数据'
			},
			{
				boxCode: 'X220305EA0021',
				productCode: 'G00005J4',
				productNo: 'ZKY1304',
				quantity: 1,
				remark: '测试数据'
			},
			{
				boxCode: 'X220305EA0022',
				productCode: 'G00005IN',
				productNo: 'ZKY1304',
				quantity: 1,
				remark: '测试数据'
			},
			{
				boxCode: 'X220305EA0023',
				productCode: 'G00005H6',
				productNo: 'ZKY1304',
				quantity: 1,
				remark: '测试数据'
			}
		]);
		XLSX.utils.book_append_sheet(workbook, worksheet, 'Sheet1');
		XLSX.writeFile(workbook, 'itemcode_template.xlsx');
	} catch (error) {
		console.error('下载模板失败:', error);
		ElMessage.error('下载模板失败');
	}
}

// 判断是否可以生成数据包
const canGenerate = computed(() => {
	if (form.mode === 'excel') {
		return excelData.value.length > 0;
	}
	return form.productNo && form.boxCount > 0 && form.count > 0;
});

// 第一步：生成数据包
async function generateDataPackages() {
	if (!canGenerate.value) {
		ElMessage.warning('请先选择文件或填写相关信息');
		return;
	}

	loading.value = true;

	try {
		if (form.mode === 'excel') {
			// Excel模式：直接生成数据包
			const dataPackages = generateDataPackageFromExcel();
			generatedDataPackages.value = dataPackages;
			ElMessage.success(`成功生成 ${dataPackages.length} 个数据包`);
		} else {
			// 随机模式：调用后端生成数据包
			const res = await service.itemcode.packlog.mockProductionData({
				warehouseNo: form.warehouseNo,
				storageNo: form.storageNo,
				productNo: form.productNo,
				boxCount: form.boxCount,
				count: form.count,
				sendRequest: false, // 只生成数据，不发送
				apiUrl: '',
				includeErrorData: form.includeErrorData,
				includeMiduoCode: form.includeMiduoCode
			});

			if (res.success && res.requestData) {
				generatedDataPackages.value = res.requestData;
				ElMessage.success(`成功生成 ${res.requestData.length} 个数据包`);
			} else {
				throw new Error(res.message || '生成数据包失败');
			}
		}
	} catch (err: any) {
		console.error(err);
		ElMessage.error('生成数据包失败: ' + (err.message || '未知错误'));
	} finally {
		loading.value = false;
	}
}

// 第二步：发送数据包
async function sendDataPackages() {
	if (!form.apiUrl || generatedDataPackages.value.length === 0) {
		ElMessage.warning('请先配置API地址并生成数据包');
		return;
	}

	sending.value = true;
	sendResults.value = [];

	try {
		ElMessage.info(
			`开始发送 ${generatedDataPackages.value.length} 个数据包到关联接口${form.sendWithDelay ? `，间隔${form.delayTime}毫秒` : ''}...`
		);

		const results = await sendDataPackagesToAPI(generatedDataPackages.value, form.apiUrl);
		sendResults.value = results;

		const successCount = results.filter(r => r.success !== false).length;
		const failCount = results.length - successCount;

		if (failCount === 0) {
			ElMessage.success(`所有数据包发送成功！共 ${successCount} 个`);
		} else if (successCount === 0) {
			ElMessage.error(`所有数据包发送失败！共 ${failCount} 个`);
		} else {
			ElMessage.warning(`数据包发送完成：成功 ${successCount} 个，失败 ${failCount} 个`);
		}
	} catch (err: any) {
		console.error(err);
		ElMessage.error('发送数据包失败: ' + (err.message || '未知错误'));
	} finally {
		sending.value = false;
	}
}

// 从Excel数据生成收箱协议数据包
function generateDataPackageFromExcel() {
	// 按箱码和产品编号分组
	const packageGroups = new Map();

	excelData.value.forEach((item: any) => {
		const boxCode = item.boxCode;
		const productNo = item.productNo;
		const productCode = item.productCode;

		// 创建分组键：箱码+产品编号
		const groupKey = `${boxCode}_${productNo}`;

		if (!packageGroups.has(groupKey)) {
			packageGroups.set(groupKey, {
				boxCode: boxCode,
				productNo: productNo,
				productCodes: []
			});
		}

		packageGroups.get(groupKey).productCodes.push({
			bigserialnumber: boxCode,
			mediumserialnumber: '',
			smallserialnumber: productCode
		});
	});

	// 生成多个数据包
	const dataPackages = Array.from(packageGroups.values()).map(group => ({
		warehouseno: '001', // 仓库编号固定为001
		storageno: generateTimestamp(), // 自动生成时间戳作为上传批次号
		productno: group.productNo, // 使用Excel中的产品编号
		coderelation: group.productCodes
	}));

	return dataPackages;
}

// 发送数据包到API
async function sendDataPackagesToAPI(dataPackages: any[], apiUrl: string) {
	const apiResponses: any[] = [];
	for (let i = 0; i < dataPackages.length; i++) {
		const dataPackage = dataPackages[i];
		try {
			// 添加延迟，避免同时发送多个请求
			if (i > 0 && form.sendWithDelay) {
				await new Promise(resolve => setTimeout(resolve, form.delayTime));
			}

			// 显示发送进度
			ElMessage.info(`正在发送第 ${i + 1}/${dataPackages.length} 个数据包...`);

			// 直接使用fetch发送HTTP请求
			const response = await fetch(apiUrl, {
				method: 'POST',
				headers: {
					'Content-Type': 'application/json'
				},
				body: JSON.stringify(dataPackage)
			});

			const responseData = await response.json();

			// 添加额外的状态信息
			const resultData = {
				responseData,
				warehouseno: dataPackage.warehouseno,
				storageno: dataPackage.storageno,
				productno: dataPackage.productno,
				httpStatus: response.status,
				timestamp: new Date().toISOString()
			};

			apiResponses.push(resultData);
		} catch (error: any) {
			apiResponses.push({
				warehouseno: dataPackage.warehouseno,
				storageno: dataPackage.storageno,
				productno: dataPackage.productno,
				success: false,
				message: error.message || '发送失败',
				error: error.toString(),
				timestamp: new Date().toISOString()
			});
		}
	}
	return apiResponses;
}

// 步骤控制
function nextStep() {
	currentStep.value = 1;
}

function prevStep() {
	currentStep.value = 0;
}

// 重置功能
function resetForm() {
	excelData.value = [];
	uploadRef.value?.clearFiles();
	form.storageNo = generateTimestamp();
	generatedDataPackages.value = [];
	sendResults.value = [];
}

function resetAll() {
	currentStep.value = 0;
	resetForm();
}

// 预览数据包
function previewDataPackages() {
	ElMessage.info('数据包预览功能开发中...');
}

// 导出结果
function exportResults() {
	try {
		const data = {
			generatedPackages: generatedDataPackages.value,
			sendResults: sendResults.value,
			summary: {
				totalPackages: sendResults.value.length,
				successCount: sendResults.value.filter(r => r.success !== false).length,
				failCount: sendResults.value.filter(r => r.success === false).length,
				exportTime: new Date().toISOString()
			}
		};

		const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
		const url = URL.createObjectURL(blob);
		const a = document.createElement('a');
		a.href = url;
		a.download = `test-results-${Date.now()}.json`;
		a.click();
		URL.revokeObjectURL(url);

		ElMessage.success('测试结果已导出');
	} catch (error) {
		ElMessage.error('导出失败');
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

	.steps-container {
		margin: 20px 0 30px 0;
	}

	.step-content {
		min-height: 400px;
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

	.generated-data-section {
		margin-top: 30px;
		padding: 20px;
		background-color: #f8f9fa;
		border-radius: 8px;
		border: 1px solid #e9ecef;
	}

	.send-results-section {
		margin-top: 30px;
		padding: 20px;
		background-color: #f8f9fa;
		border-radius: 8px;
		border: 1px solid #e9ecef;
	}

	.results-summary {
		margin: 20px 0;
		padding: 15px;
		background-color: white;
		border-radius: 6px;
		box-shadow: 0 1px 3px rgba(0, 0, 0, 0.1);
	}

	.step-actions {
		margin-top: 20px;
		text-align: center;

		.el-button {
			margin: 0 8px;
		}
	}

	.data-preview-tip {
		font-size: 12px;
		color: #909399;
		margin-top: 8px;
		text-align: center;
	}

	.package-summary {
		margin: 15px 0;

		.el-collapse {
			border-radius: 6px;
			overflow: hidden;
		}

		pre {
			background-color: #f5f5f5;
			padding: 10px;
			border-radius: 5px;
			overflow-x: auto;
			max-height: 300px;
			overflow-y: auto;
		}
	}

	:deep(.el-upload__tip) {
		display: flex;
		align-items: center;
		gap: 8px;
		margin-top: 8px;
	}

	:deep(.el-steps) {
		.el-step__title {
			font-weight: 600;
		}
	}

	:deep(.el-divider) {
		.el-divider__text {
			background-color: transparent;
			font-weight: 600;

			.el-icon {
				margin-right: 6px;
			}
		}
	}
}

:deep(.el-card__body) {
	height: auto;
}

:deep(.el-collapse-item__wrap) {
	overflow: visible;
}
</style>
