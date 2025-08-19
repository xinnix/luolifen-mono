<template>
	<div class="page-container">
		<el-card shadow="never" class="relation-test-container">
			<template #header>
				<div class="card-header">
					<span>生产线码关联测试工具</span>
				</div>
			</template>

			<el-form ref="form1" :model="form" label-width="120px" class="form-container">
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
						placeholder="请选择产品编号"
						clearable
					>
						<el-option
							v-for="item in options.products"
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

				<el-form-item label="API地址">
					<el-input v-model="form.apiUrl" placeholder="不填写则只生成数据，不发送请求" />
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

				<el-form-item>
					<el-button type="primary" @click="onSubmit" :loading="loading"
						>生成测试数据</el-button
					>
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
import { reactive, ref, onMounted } from 'vue';
import { CollapseModelValue } from 'element-plus';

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
	includeMiduoCode: false
});

// 选项
const options = reactive({
	products: [] as Array<{ label: string; value: string }>
});

// 加载状态
const loading = ref(false);

// 结果数据
const result = ref<TestResult | null>(null);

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

// 提交表单
async function onSubmit() {
	if (!form.productNo) {
		ElMessage.warning('请选择产品编号');
		return;
	}

	loading.value = true;

	try {
		// 调用模拟数据生成接口
		const res = await service.itemcode.packlog.mockProductionData({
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
}

:deep(.el-card__body) {
	height: auto;
}

:deep(.el-collapse-item__wrap) {
	overflow: visible;
}
</style>
