<template>
	<div class="page-container">
		<el-card shadow="never" class="kit-test-container">
			<template #header>
				<div class="card-header">
					<span>套盒绑定测试工具</span>
				</div>
			</template>

			<el-form ref="form1" :model="form" label-width="120px" class="form-container">
				<el-form-item label="主码产品">
					<el-select
						v-model="form.mainProductNo"
						prop="mainProductNo"
						placeholder="请选择或输入主码产品编号"
						clearable
						filterable
						remote
						:remote-method="filterMainProducts"
						:loading="loading"
						default-first-option
						style="width: 100%"
					>
						<el-option
							v-for="item in options.filteredMainProducts"
							:key="item.value"
							:label="item.label"
							:value="item.value"
						/>
					</el-select>
				</el-form-item>

				<el-form-item label="下挂产品">
					<el-select
						v-model="form.subProductNo"
						prop="subProductNo"
						placeholder="请选择或输入下挂产品编号"
						clearable
						filterable
						remote
						:remote-method="filterSubProducts"
						:loading="loading"
						default-first-option
						style="width: 100%"
					>
						<el-option
							v-for="item in options.filteredSubProducts"
							:key="item.value"
							:label="item.label"
							:value="item.value"
						/>
					</el-select>
				</el-form-item>

				<el-form-item label="绑定套数">
					<el-input-number v-model="form.kitCount" :min="1" :max="100" />
				</el-form-item>

				<el-form-item label="每套下挂数量">
					<el-input-number v-model="form.childrenCount" :min="1" :max="20" />
				</el-form-item>

				<el-form-item label="产线标识">
					<el-input v-model="form.line" placeholder="如：A、B、C" />
				</el-form-item>

				<el-form-item label="API地址">
					<el-input v-model="form.apiUrl" placeholder="不填写则只生成数据，不发送请求" />
				</el-form-item>

				<el-form-item label="混入错误数据">
					<el-switch v-model="form.includeErrorData" />
					<div class="form-tip">
						开启后将混入已存在的套盒码、已使用的产品码、不存在的产品编号等错误数据用于测试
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

// 根据环境获取默认API地址
function getDefaultApiUrl() {
	const isDev = import.meta.env.DEV;
	if (isDev) {
		// 开发环境
		return 'http://localhost:8001/open/itemcode/kit/bind';
	} else {
		// 生产环境
		return 'https://yima.luolifen.cn/api/open/itemcode/kit/bind';
	}
}

// 定义结果类型
interface TestResult {
	message?: string;
	success: boolean;
	requestData?: any;
	apiResponse?: any;
}

// 表单数据
const form = reactive({
	mainProductNo: '',
	subProductNo: '',
	kitCount: 5,
	childrenCount: 3,
	line: 'A',
	apiUrl: getDefaultApiUrl(),
	includeErrorData: false,
	includeMiduoCode: false
});

// 选项
const options = reactive({
	products: [] as Array<{ label: string; value: string }>,
	filteredMainProducts: [] as Array<{ label: string; value: string }>,
	filteredSubProducts: [] as Array<{ label: string; value: string }>
});

// 搜索关键字
const searchKeywords = reactive({
	mainProduct: '',
	subProduct: ''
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
			options.filteredMainProducts = products;
			options.filteredSubProducts = products;
		}
	} catch (err) {
		console.error('加载产品失败:', err);
	}
}

// 主码产品搜索过滤
function filterMainProducts(query: string) {
	searchKeywords.mainProduct = query;
	if (!query) {
		options.filteredMainProducts = options.products;
		return;
	}
	
	const keyword = query.toLowerCase();
	options.filteredMainProducts = options.products.filter((item: any) => {
		return (
			item.label.toLowerCase().includes(keyword) ||
			item.brandName?.toLowerCase().includes(keyword) ||
			item.name?.toLowerCase().includes(keyword) ||
			item.productno?.toLowerCase().includes(keyword) ||
				item.catNumber?.toLowerCase().includes(keyword)
		);
	});
}

// 下挂产品搜索过滤
function filterSubProducts(query: string) {
	searchKeywords.subProduct = query;
	if (!query) {
		options.filteredSubProducts = options.products;
		return;
	}
	
	const keyword = query.toLowerCase();
	options.filteredSubProducts = options.products.filter((item: any) => {
		return (
			item.label.toLowerCase().includes(keyword) ||
			item.brandName?.toLowerCase().includes(keyword) ||
			item.name?.toLowerCase().includes(keyword) ||
			item.productno?.toLowerCase().includes(keyword) ||
				item.catNumber?.toLowerCase().includes(keyword)
		);
	});
}

// 提交表单
async function onSubmit() {
	if (!form.mainProductNo) {
		ElMessage.warning('请选择主码产品编号');
		return;
	}

	if (!form.subProductNo) {
		ElMessage.warning('请选择下挂产品编号');
		return;
	}

	loading.value = true;

	try {
		// 调用模拟数据生成接口
		const res = await service.itemcode.kitlog.mockKitBindData({
			mainProductNo: form.mainProductNo,
			subProductNo: form.subProductNo,
			kitCount: form.kitCount,
			childrenCount: form.childrenCount,
			line: form.line,
			apiUrl: form.apiUrl,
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

.kit-test-container {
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
