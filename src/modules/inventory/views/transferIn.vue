<template>
	<cl-crud ref="Crud">
		<cl-row>
			<!-- 刷新按钮 -->
			<cl-refresh-btn />
			<!-- 新增按钮 -->
			<!-- <cl-add-btn /> -->
			<!-- 删除按钮 -->
			<!-- <cl-multi-delete-btn /> -->
			<!-- 出库按钮 -->
			<cl-flex1 />
			<!-- 条件搜索 -->
			<cl-search ref="Search" />
			<!-- 关键字搜索 -->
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

		<!-- 出库弹窗 -->
		<el-dialog v-model="outboundDialogVisible" title="出库操作" width="70%" :close-on-click-modal="false">
			<!-- 步骤1：选择目标经销商 -->
			<el-form label-width="120px" class="mb-4">
				<el-form-item label="目标经销商" required>
					<el-select v-model="selectedDealerId" filterable remote :remote-method="remoteDealerSearch"
						:loading="dealerSearchLoading" placeholder="请输入经销商名称搜索" clearable style="width: 100%;"
						@change="handleDealerSelectChange">
						<el-option v-for="dealer in dealerOptions" :key="dealer.id" :label="dealer.name"
							:value="dealer.id" />
					</el-select>
				</el-form-item>
			</el-form>

			<el-divider />

			<!-- 步骤2：扫码出库 -->
			<el-row :gutter="20">
				<!-- 左侧：扫码列表 -->
				<el-col :span="14">
					<div class="scan-input mb-[10px]">
						<el-input v-model="scanInput" placeholder="请扫描或输入箱码/产品码" clearable @keyup.enter="handleScan"
							:disabled="!selectedDealerId">
							<template #append>
								<el-button @click="handleScan" :disabled="!selectedDealerId">添加</el-button>
							</template>
						</el-input>
					</div>
					<div class="scanned-list"
						style="height: 45vh; overflow-y: auto; border: 1px solid #eee; padding: 10px;">
						<el-collapse v-model="activeCollapseItems">
							<div v-for="(item, index) in scannedItems" :key="item.code" class="scanned-item">
								<el-collapse-item v-if="item.type === 'box'"
									:title="`箱码${item.code}: ${item.productName} (${item.productCodes.length}件) ${item.status === 1 ? '整包' : '拆包'}`"
									:name="item.code">
									<div class="box-actions" style="margin-bottom: 5px;">
										<el-button type="danger" size="small"
											@click="removeItem(index)">移除此箱</el-button>
									</div>
									<ul style="padding-left: 20px; margin: 0;">
										<li v-for="(code, pIndex) in item.productCodes" :key="code"
											style="display: flex; justify-content: space-between; align-items: center; padding: 2px 0;">
											<span>产品码: {{ code }} </span>
											<el-button type="danger" link size="small"
												@click="removeProductFromBox(index, pIndex)">删除</el-button>
										</li>
									</ul>
								</el-collapse-item>
								<div v-else class="single-product-item"
									style="display: flex; justify-content: space-between; align-items: center; padding: 10px; border-bottom: 1px solid #f0f0f0;">
									<span>产品码: {{ item.code }} ({{ item.name || '未知产品' }})</span>
									<el-button type="danger" link size="small" @click="removeItem(index)">删除</el-button>
								</div>
							</div>
						</el-collapse>
						<el-empty v-if="scannedItems.length === 0" description="请选择目标经销商后开始扫码"></el-empty>
					</div>
				</el-col>

				<!-- 右侧：统计信息 -->
				<el-col :span="10">
					<div class="stats-panel" style="border: 1px solid #eee; padding: 10px; height: calc(45vh + 52px);">
						<h3>扫码统计</h3>
						<p>目标经销商: {{ selectedDealerName || '未选择' }}</p>
						<hr>
						<h4>按产品统计:</h4>
						<template v-if="statistics.products.length > 0">
							<div v-for="product in statistics.products" :key="product.productId" class="product-stats">
								<h5>{{ product.productName }}</h5>
								<ul style="list-style: none; padding-left: 10px;">
									<li>整箱数量: {{ product.packedBoxCount }} 箱</li>
									<li>散件数量: {{ product.unpackedProductCount }} 件</li>
									<li>产品总数: {{ product.totalProductCount }} 件</li>
								</ul>
							</div>
						</template>
						<el-empty v-else description="无统计数据" :image-size="50"></el-empty>
					</div>
				</el-col>
			</el-row>

			<template #footer>
				<span class="dialog-footer">
					<el-button @click="outboundDialogVisible = false">取消</el-button>
					<el-button type="primary" @click="confirmOutbound"
						:disabled="!selectedDealerId || scannedItems.length === 0">确认出库</el-button>
				</span>
			</template>
		</el-dialog>
	</cl-crud>

	<!-- 添加侧边栏组件 -->
	<el-drawer v-model="detailDrawerVisible" title="流转单明细" size="60%" :destroy-on-close="true">
		<template #default>
			<div class="p-4">
				<el-row :gutter="20">
					<!-- 左侧：基本信息和产品明细 -->
					<el-col :span="12">
						<div class="mb-4">
							<h4 class="mb-2">基本信息</h4>
							<el-descriptions :column="1" border>
								<el-descriptions-item label="流转单号">
									{{ currentTransfer?.transferOrderNumber }}
								</el-descriptions-item>
								<el-descriptions-item label="发货经销商">
									{{ currentTransfer?.fromDealerName }}
								</el-descriptions-item>
								<el-descriptions-item label="目标经销商">
									{{ currentTransfer?.toDealerName }}
								</el-descriptions-item>
								<el-descriptions-item label="发货时间">
									{{ currentTransfer?.transferStartTime }}
								</el-descriptions-item>
							</el-descriptions>
						</div>

						<div class="product-details">
							<h4 class="mb-2">产品明细</h4>
							<template v-if="productDetails.length > 0">
								<div v-for="(product, index) in productDetails" :key="index" class="mb-3">
									<el-card shadow="never" class="box-card">
										<template #header>
											<div class="flex justify-between items-center">
												<span>{{ product.productName }}</span>
											</div>
										</template>
										<div class="text-sm">
											<p>整箱数量: {{ product.packedBoxCount }} 箱</p>
											<p>散件数量: {{ product.unpackedProductCount }} 件</p>
											<p>产品总数: {{ product.totalProductCount }} 件</p>
										</div>
									</el-card>
								</div>
							</template>
							<el-empty v-else description="暂无产品明细数据" :image-size="60"></el-empty>
						</div>
					</el-col>

					<!-- 右侧：一物一码明细 -->
					<el-col :span="12">
						<div class="code-details">
							<h4 class="mb-2">一物一码明细</h4>
							<div class="mb-3">
								<el-input v-model="codeSearchQuery" placeholder="输入箱码或产品码搜索" clearable
									@input="handleCodeSearch">
									<template #prefix>
										<el-icon>
											<search />
										</el-icon>
									</template>
								</el-input>
							</div>

							<div class="code-list" style="height: calc(100vh - 250px); overflow-y: auto;">
								<el-collapse v-model="activeCodeItems">
									<template v-if="filteredCodes.length > 0">
										<template v-for="item in filteredCodes" :key="item.code">
											<!-- 箱码使用折叠面板 -->
											<el-collapse-item v-if="item.type === 'box'"
												:title="`箱码: ${item.code} (${item.productName})${item.status === 1 ? ' - 整包' : ' - 拆包'}`"
												:name="item.code">
												<div class="code-item-details">
													<p>产品名称: {{ item.productName }}</p>
													<p>箱状态: {{ item.status === 1 ? '整包' : '拆包' }}</p>
													<p>箱内产品数量: {{ item.productCodes?.length || 0 }}</p>
													<div v-if="item.productCodes?.length" class="mt-2">
														<p class="font-bold">箱内产品码:</p>
														<ul class="list-disc pl-4">
															<li v-for="code in item.productCodes" :key="code"
																class="text-sm">
																<span
																	v-if="codeSearchQuery && code.toLowerCase().includes(codeSearchQuery.toLowerCase())"
																	class="bg-yellow-200 px-1 rounded">{{ code }}</span>
																<span v-else>{{ code }}</span>
															</li>
														</ul>
													</div>
												</div>
											</el-collapse-item>
											<!-- 产品码直接显示 -->
											<div v-else class="single-product-item p-3 border-b border-gray-200">
												<div class="flex justify-between items-center">
													<div class="text-sm">
														<span class="font-medium">产品码: </span>
														<span
															v-if="codeSearchQuery && item.code.toLowerCase().includes(codeSearchQuery.toLowerCase())"
															class="bg-yellow-200 px-1 rounded">{{ item.code }}</span>
														<span v-else>{{ item.code }}</span>
														<span class="ml-2 text-gray-500">({{ item.productName }})</span>
													</div>
												</div>
											</div>
										</template>
									</template>
									<el-empty v-else description="未找到相关码值" :image-size="60"></el-empty>
								</el-collapse>
							</div>
						</div>
					</el-col>
				</el-row>
			</div>
		</template>
	</el-drawer>

	<!-- 添加物流信息弹窗 -->
	<el-dialog v-model="logisticsDialogVisible" title="物流信息" width="800px" :close-on-click-modal="false">
		<template v-if="logisticsForm.logisticsNo">

			<!-- <div class="logistics-tracking" v-if="logisticsTracking.length > 0">
				<h4 class="mb-2">物流轨迹</h4>
				<el-timeline>
					<el-timeline-item v-for="(track, index) in logisticsTracking" :key="index" :timestamp="track.time"
						:type="index === 0 ? 'primary' : ''">
						{{ track.content }}
					</el-timeline-item>
				</el-timeline>
			</div> -->
			<el-empty description="暂无物流轨迹信息" :image-size="60"></el-empty>
		</template>
		<template v-else>
			<el-form :model="logisticsForm" label-width="100px">
				<el-form-item label="物流单号" required>
					<el-input v-model="logisticsForm.logisticsNo" placeholder="请输入物流单号"></el-input>
				</el-form-item>
				<el-form-item label="物流公司" required>
					<el-input v-model="logisticsForm.logisticsCompany" placeholder="系统将自动识别物流公司" disabled></el-input>
				</el-form-item>
			</el-form>
		</template>
		<template #footer>
			<span class="dialog-footer">
				<el-button @click="logisticsDialogVisible = false">关闭</el-button>
				<el-button v-if="!logisticsForm.logisticsNo" type="primary" @click="submitLogisticsInfo">确定</el-button>
			</span>
		</template>
	</el-dialog>



	<!-- 添加确认入库弹窗 -->
	<el-dialog v-model="confirmDialogVisible" title="确认入库" width="70%" :close-on-click-modal="false">
		<template #default>
			<div class="p-4">
				<div class="mb-4">
					<h4 class="mb-2">基本信息</h4>
					<el-descriptions :column="1" border>
						<el-descriptions-item label="流转单号">
							{{ currentConfirmTransfer?.transferOrderNumber }}
						</el-descriptions-item>
						<el-descriptions-item label="发货经销商">
							{{ currentConfirmTransfer?.fromDealerName }}
						</el-descriptions-item>
						<el-descriptions-item label="目标经销商">
							{{ currentConfirmTransfer?.toDealerName }}
						</el-descriptions-item>
						<el-descriptions-item label="发货时间">
							{{ currentConfirmTransfer?.transferStartTime }}
						</el-descriptions-item>
					</el-descriptions>
				</div>

				<div class="product-details">
					<h4 class="mb-2">产品明细</h4>
					<template v-if="confirmProductDetails.length > 0">
						<div v-for="(product, index) in confirmProductDetails" :key="index" class="mb-3">
							<el-card shadow="never" class="box-card">
								<template #header>
									<div class="flex justify-between items-center">
										<span>{{ product.productName }}</span>
									</div>
								</template>
								<div class="text-sm">
									<p>整箱数量: {{ product.packedBoxCount }} 箱</p>
									<p>散件数量: {{ product.unpackedProductCount }} 件</p>
									<p>产品总数: {{ product.totalProductCount }} 件</p>
								</div>
							</el-card>
						</div>
					</template>
					<el-empty v-else description="暂无产品明细数据" :image-size="60"></el-empty>
				</div>
			</div>
		</template>
		<template #footer>
			<span class="dialog-footer">
				<el-button @click="confirmDialogVisible = false">取消</el-button>
				<el-button type="primary" @click="confirmTransfer">确认入库</el-button>
			</span>
		</template>
	</el-dialog>
</template>

<script lang="ts" setup>
defineOptions({
	name: "inventory-transfer",
});

import { useCrud, useTable, useUpsert, useSearch } from "@cool-vue/crud";
import { useCool } from "/@/cool";
import { useI18n } from "vue-i18n";
import { ref, reactive, computed } from "vue";
import { ElMessage, ElMessageBox } from 'element-plus';
import { useUserStore } from "../../base/store/user";

const { service } = useCool();
const { t } = useI18n();
const user = useUserStore();
// --- 出库弹窗相关状态 ---
const outboundDialogVisible = ref(false);
const scanInput = ref("");
const scannedItems = ref<any[]>([]);
const activeCollapseItems = ref<string[]>([]);
const selectedDealerId = ref<number | undefined>(undefined);
const selectedDealerName = ref<string | null>(null);
const dealerSearchLoading = ref(false);
const dealerOptions = ref<{ id: number, name: string }[]>([]);
const selectedStatus = ref<number>(0);
// 打开出库弹窗
function openOutboundDialog() {
	scannedItems.value = [];
	scanInput.value = "";
	activeCollapseItems.value = [];
	selectedDealerId.value = undefined;
	selectedDealerName.value = null;
	dealerOptions.value = [];
	dealerSearchLoading.value = false;
	outboundDialogVisible.value = true;
}

// 远程搜索经销商
async function remoteDealerSearch(query: string) {
	if (query) {
		dealerSearchLoading.value = true;
		try {
			const res = await service.dealer.dealer.page({ dealerName: query, page: 1, size: 50 });
			dealerOptions.value = res.list.map((d: any) => ({ id: d.id, name: d.name }));
			// 设置搜索组件的经销商选项
			Search.value?.setOptions('fromDealerId', dealerOptions.value.map(x => ({
				label: x.name,
				value: x.id
			})));
		} catch (error) {
			console.error("搜索经销商失败:", error);
			dealerOptions.value = [];
			ElMessage.error("搜索经销商失败");
		} finally {
			dealerSearchLoading.value = false;
		}
	} else {
		dealerOptions.value = [];
		Search.value?.setOptions('fromDealerId', []);
	}
}

// 处理经销商选择变化 (当 el-select 值改变时)
function handleDealerSelectChange(selectedId: number | undefined) {
	if (selectedId) {
		console.log("selectedId", selectedId);
		const selectedDealer = dealerOptions.value.find(d => d.id === selectedId);
		console.log("selectedDealer", selectedDealer);
		if (selectedDealer) {
			selectedDealerName.value = selectedDealer.name;
		} else {
			selectedDealerName.value = null;
		}
		scannedItems.value = [];
		activeCollapseItems.value = [];
	} else {
		selectedDealerName.value = null;
		scannedItems.value = [];
		activeCollapseItems.value = [];
	}
}

// 生成校验码
function generateCheckDigit(code: string): string {
	// 采用加权和模11的方法
	const weights = [3, 5, 7, 9, 11, 13];
	let sum = 0;

	// 对每个字符进行加权
	for (let i = 0; i < code.length; i++) {
		// 将字符转为数字，对于字母使用ASCII码值减55（A=10, B=11...）
		let charValue = 0;
		const char = code.charAt(i);
		if (/[0-9]/.test(char)) {
			charValue = parseInt(char);
		} else if (/[A-Z]/.test(char)) {
			charValue = char.charCodeAt(0) - 55;
		}

		// 加权求和
		sum += charValue * weights[i % weights.length];
	}

	// 计算校验位
	const checkDigit = (sum % 10).toString();
	return checkDigit;
}

// 模拟扫码处理
async function handleScan() {
	if (!selectedDealerId.value) {
		ElMessage.warning("请先选择目标经销商");
		return;
	}

	const code = scanInput.value.trim();
	if (!code) {
		ElMessage.warning("请输入或扫描码值");
		return;
	}

	// 检查是否已扫描过
	if (scannedItems.value.some(item => item.code === code)) {
		ElMessage.warning(`码 ${code} 已扫描`);
		scanInput.value = "";
		return;
	}

	// 检查是否在已扫描的箱子中
	const isInBox = scannedItems.value.some(item => {
		// 如果是箱码，检查其下的产品码
		if (item.type === 'box' && item.products) {
			return item.products.some(product => product.code === code);
		}
		return false;
	});

	if (isInBox) {
		ElMessage.warning(`码 ${code} 已在箱内`);
		scanInput.value = "";
		return;
	}

	// 检查码格式
	const productCodePattern = /^[A-Z]\d{11}$/;  // 产品码：1位字母 + 11位数字
	const boxCodePattern = /^X\d{6}[A-Z]{2}\d{4}$/;  // 箱码：X + 年月日(6位) + 字母(2位) + 序列号(4位)

	let isValidFormat = false;
	let codeType = '';

	if (productCodePattern.test(code)) {
		// 产品码校验
		const codeWithoutCheck = code.slice(0, -1);  // 去掉最后一位校验码
		const providedCheck = code.slice(-1);        // 最后一位校验码
		const calculatedCheck = generateCheckDigit(codeWithoutCheck);

		if (providedCheck !== calculatedCheck) {
			ElMessage.warning(`产品码 ${code} 校验失败，请检查输入是否正确`);
			scanInput.value = "";
			return;
		}

		isValidFormat = true;
		codeType = 'product';
	} else if (boxCodePattern.test(code)) {
		// 箱码格式校验
		const dateStr = code.substring(1, 7);  // 获取年月日部分
		const year = '20' + dateStr.substring(0, 2);
		const month = dateStr.substring(2, 4);
		const day = dateStr.substring(4, 6);

		// 验证日期是否有效
		const date = new Date(parseInt(year), parseInt(month) - 1, parseInt(day));
		if (date.toString() === 'Invalid Date' ||
			date.getFullYear() !== parseInt(year) ||
			date.getMonth() !== parseInt(month) - 1 ||
			date.getDate() !== parseInt(day)) {
			ElMessage.warning(`箱码 ${code} 中的日期无效`);
			scanInput.value = "";
			return;
		}

		isValidFormat = true;
		codeType = 'box';
	}

	if (!isValidFormat) {
		ElMessage.warning("无效的码格式，产品码格式为：字母(1位)+数字(13位)，箱码格式为：X+年月日(6位)+字母(2位)+序列号(4位)，如：X241210AC0125");
		scanInput.value = "";
		return;
	}

	try {
		// 调用后端接口获取码信息
		if (codeType === 'box') {
			// 如果是箱码，获取箱内产品列表
			const packlog = await service.itemcode.packlog.getInfoByBoxCode({ boxCode: code });
			if (!packlog || !packlog.productCodes?.length) {
				throw new Error('该箱码未关联任何产品');
			}
			if (packlog.status === 0) {
				throw new Error('该箱码未未确认入库');
			} else if (packlog.status === 2) {
				throw new Error('该箱码已拆包');
			}

			scannedItems.value.push({
				code: code,
				type: 'box',
				packlogId: packlog.id,
				status: packlog.status,
				productName: packlog.productName || '未命名箱码',
				productId: packlog.productId,
				productCodes: packlog.productCodes
			});
			activeCollapseItems.value.push(code);
		} else if (codeType === 'product') {
			const codeInfo = await service.itemcode.code.getInfoByCode({ code });
			if (!codeInfo) {
				throw new Error('未找到该码信息');
			}
			// 如果是产品码，直接添加产品信息
			scannedItems.value.push({
				code: code,
				type: 'product',
				productName: codeInfo.productName,
				productId: codeInfo.productId,
			});
		} else {
			throw new Error('无效的码类型');
		}
		ElMessage.success(`码 ${code} 添加成功`);
	} catch (error: any) {
		console.error("扫码处理失败:", error);
		ElMessage.error(`处理码 ${code} 失败: ${error.message || '请稍后重试'}`);
	} finally {
		scanInput.value = "";
	}
}

function removeItem(index: number) {
	scannedItems.value.splice(index, 1);
}

function removeProductFromBox(boxIndex: number, productIndex: number) {
	const box = scannedItems.value[boxIndex];
	if (box && box.type === 'box' && box.productCodes) {
		box.productCodes.splice(productIndex, 1);
		box.status = 2; // 拆包
	}
}

const statistics = computed(() => {
	// 产品统计对象，key 为 productId
	const productStats: Record<string, {
		productName: string;
		packedBoxCount: number;
		unpackedProductCount: number;
		totalProductCount: number;
	}> = {};

	// 遍历所有扫描项
	scannedItems.value.forEach(item => {
		if (item.type === 'box') {
			// 箱码处理
			const productId = item.productId?.toString() || 'unknown';
			const productName = item.productName || '未知产品';

			// 初始化该产品的统计数据
			if (!productStats[productId]) {
				productStats[productId] = {
					productName,
					packedBoxCount: 0,
					unpackedProductCount: 0,
					totalProductCount: 0
				};
			}

			if (item.status === 1) {
				// 整箱
				productStats[productId].packedBoxCount += 1;
				// 计算总数量
				const boxProductCount = item.productCodes?.length || 0;
				productStats[productId].totalProductCount += boxProductCount;
			} else if (item.status === 2) {
				// 拆箱 - 这种情况下产品已经计入散货
				productStats[productId].unpackedProductCount += item.productCodes?.length || 0;
				productStats[productId].totalProductCount += item.productCodes?.length || 0;
			}
		} else if (item.type === 'product') {
			// 散货产品处理
			const productId = item.productId?.toString() || 'unknown';
			const productName = item.productName || '未知产品';

			// 初始化该产品的统计数据
			if (!productStats[productId]) {
				productStats[productId] = {
					productName,
					packedBoxCount: 0,
					unpackedProductCount: 0,
					totalProductCount: 0
				};
			}

			// 增加散货计数
			productStats[productId].unpackedProductCount += 1;
			productStats[productId].totalProductCount += 1;
		}
	});

	// 转换为数组格式返回
	const products = Object.entries(productStats).map(([productId, stats]) => ({
		productId,
		...stats
	}));

	return {
		products,
		// 计算总计数据
		totalBoxes: products.reduce((sum, p) => sum + p.packedBoxCount, 0),
		totalProducts: products.reduce((sum, p) => sum + p.totalProductCount, 0)
	};
});

async function confirmOutbound() {
	if (!selectedDealerId.value || !selectedDealerName.value) {
		ElMessage.warning("请先选择目标经销商");
		return;
	}
	if (scannedItems.value.length === 0) {
		ElMessage.warning("请先扫描需要出库的产品或箱码");
		return;
	}

	ElMessageBox.confirm(
		`请仔细核对产品信息和出库数量后点击确认`,
		'确认出库',
		{
			confirmButtonText: '确认',
			cancelButtonText: '取消',
			type: 'warning',
		}
	).then(async () => {
		const outboundData = {
			toDealerId: selectedDealerId.value,
			toDealerName: selectedDealerName.value,
			scannedItems: scannedItems.value
		};
		ElMessage.info("正在提交出库请求...");
		try {
			await service.inventory.transfer.outBound(outboundData);
			ElMessage.success("出库成功!");
			outboundDialogVisible.value = false;
			Crud.value?.refresh();
		} catch (error: any) {
			console.error("出库失败:", error);
			ElMessage.error(`出库失败: ${error.message || '请稍后重试'}`);
		}
	}).catch(() => {
		ElMessage.info('已取消出库');
	});
}

// cl-upsert
const Upsert = useUpsert({
	items: [
		{
			label: t("流转单号"),
			prop: "transferOrderNumber",
			component: { name: "el-input", props: { clearable: true } },
			span: 12,
			required: true,
		},
		{
			label: t("发货经销商"),
			prop: "fromDealerName",
			component: { name: "el-input", props: { clearable: true } },
			span: 12,
			required: true,
		},
		{
			label: t("目标经销商"),
			prop: "toDealerName",
			component: { name: "el-input", props: { clearable: true } },
			span: 12,
			required: true,
		},
		{
			label: t("发货时间"),
			prop: "transferStartTime",
			component: {
				name: "el-date-picker",
				props: { type: "datetime", valueFormat: "YYYY-MM-DD HH:mm:ss" },
			},
			span: 12,
			required: true,
		},
		{
			label: t("入库时间"),
			prop: "transferConfirmTime",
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
		{
			label: t("状态"),
			prop: "status",
			component: { name: "el-input", props: { clearable: true } },
			span: 12,
			required: true,
		},
		{
			label: t("选择发货人"),
			prop: "senderId",
			component: { name: "el-input", props: { clearable: true } },
			span: 12,
			required: true,
		},
		{
			label: t("发货人名称"),
			prop: "senderName",
			component: { name: "el-input", props: { clearable: true } },
			span: 12,
			required: true,
		},
		{
			label: t("选择确认人"),
			prop: "confirmerId",
			component: { name: "el-input", props: { clearable: true } },
			span: 12,
		},
		{
			label: t("确认人名称"),
			prop: "confirmerName",
			component: { name: "el-input", props: { clearable: true } },
			span: 12,
		},
		{
			label: t("物流单号"),
			prop: "logisticsNo",
			component: { name: "el-input", props: { clearable: true } },
			span: 12,
		},
		// {
		// 	label: t("物流公司"),
		// 	prop: "logisticsCompany",
		// 	component: { name: "el-input", props: { clearable: true } },
		// 	span: 12,
		// },
		{
			label: t("产品明细"),
			prop: "productMetadata",
			component: { name: "el-input", props: { clearable: true } },
			span: 12,
		},
		{
			label: t("打包明细"),
			prop: "packedMetadata",
			component: { name: "el-input", props: { clearable: true } },
			span: 12,
		},
	],
});

// cl-table
const Table = useTable({
	columns: [
		{ type: "selection" },
		{ label: t("流转单号"), prop: "transferOrderNumber", minWidth: 120 },
		{ label: t("发货经销商"), prop: "fromDealerName", minWidth: 120 },
		{ label: t("目标经销商"), prop: "toDealerName", minWidth: 120 },
		{
			label: t("出库时间"),
			prop: "transferStartTime",
			minWidth: 170,
			sortable: "custom",
			component: { name: "cl-date-text" },
		},

		{ label: t("发货人"), prop: "senderName", minWidth: 120 },

		{
			label: t("状态"), prop: "status", minWidth: 120, dict: [{
				label: "流转中",
				value: 0,
			}, {
				label: "已完成",
				value: 1,
			}]
		},
		{
			label: t("入库时间"),
			prop: "transferConfirmTime",
			minWidth: 170,
			sortable: "custom",
			component: { name: "cl-date-text" },
		},
		{ label: t("收货人"), prop: "receiverName", minWidth: 120 },
		{ label: t("物流单号"), prop: "logisticsNo", minWidth: 120 },
		// { label: t("物流公司"), prop: "logisticsCompany", minWidth: 120 },
		{ label: t("备注"), prop: "remark", minWidth: 120 },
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
			width: 220,
			buttons({ scope }) {
				return [{
					label: "货物明细",
					type: "primary",
					onClick({ scope }) {
						showDetail(scope.row);
					}
				}, {
					label: "物流信息",
					type: "primary",
					onClick({ scope }) {
						openLogisticsDialog(scope.row);
					}
				}, scope.row.status === 0 ? {
					label: "确认入库",
					type: "success",
					onClick({ scope }) {
						openConfirmDialog(scope.row);
					}
				} : '', {
					label: "异常",
					type: "primary",
					onClick({ scope }) {
						openExceptionDialog(scope.row);
					}
				}]
			}
		},
	],
});

// 筛选相关响应式变量
const selectedType = ref<number>();
const dateRange = ref<[string, string] | null>(null);
const selectedFromDealer = ref<number>();

// cl-search
const Search = useSearch({
	items: [
		{
			label: t("状态"),
			prop: "status",
			value: selectedStatus,
			component: {
				name: "el-select",
				props: {
					clearable: true,
					onChange(val: number) {
						selectedStatus.value = val;
						Crud.value?.refresh({
							status: selectedStatus.value
						});
					}
				},
				options: [{
					label: "流转中",
					value: 0,
				}, {
					label: "已完成",
					value: 1,
				}]
			},
		},
		{
			label: t("发货时间"),
			prop: "dateRange",
			value: dateRange,
			component: {
				name: "el-date-picker",
				props: {
					type: "datetimerange",
					rangeSeparator: "至",
					startPlaceholder: "开始时间",
					endPlaceholder: "结束时间",
					valueFormat: "YYYY-MM-DD",
					clearable: true,
					onChange(val: [string, string] | null) {
						dateRange.value = val;
						Crud.value?.refresh({
							startTime: val ? val[0] : null,
							endTime: val ? val[1] : null
						});
					}
				}
			}
		},
		{
			label: t("发货经销商"),
			prop: "fromDealerId",
			value: selectedFromDealer,
			component: {
				name: "el-select",
				props: {
					filterable: true,
					remote: true,
					remoteMethod: remoteDealerSearch,
					loading: dealerSearchLoading,
					placeholder: "请输入经销商名称搜索",
					clearable: true,
					onChange(val: number) {
						selectedFromDealer.value = val;
						Crud.value?.refresh({
							fromDealerId: selectedFromDealer.value
						});
					}
				},
				options: []
			}
		}
	],
	onSearch(data, { next }) {
		// 处理搜索逻辑
		const params = { ...data };

		// 处理时间范围
		if (params.dateRange && Array.isArray(params.dateRange)) {
			params.startTime = params.dateRange[0];
			params.endTime = params.dateRange[1];
		}
		delete params.dateRange;

		next(params);
	}
});

// cl-crud
const Crud = useCrud(
	{
		service: service.inventory.transfer,
	},
	(app) => {
		app.refresh({
			toDealerId: user.info?.dealerId,
			status: selectedStatus.value
		});
	},
);

// 刷新
function refresh(params?: any) {
	Crud.value?.refresh(params);
}

// 添加明细相关的响应式变量
const detailDrawerVisible = ref(false);
const currentTransfer = ref<any>(null);
const productDetails = ref<any[]>([]);

// 显示明细的方法
async function showDetail(row: any) {
	currentTransfer.value = row;
	detailDrawerVisible.value = true;

	try {
		// 解析产品明细数据
		if (row.productStats) {
			productDetails.value = Object.values(row.productStats || {});
		} else {
			productDetails.value = [];
		}

		// 获取码值数据
		if (row.scannedMetadata) {
			const metadata = row.scannedMetadata;
			allCodes.value = metadata.map((item: any) => ({
				code: item.code,
				type: item.type,
				productName: item.productName,
				status: item.status,
				productCodes: item.productCodes || [],
				productId: item.productId
			}));
			filteredCodes.value = allCodes.value;
		} else {
			allCodes.value = [];
			filteredCodes.value = [];
		}
	} catch (error) {
		console.error("解析明细数据失败:", error);
		ElMessage.error("解析明细数据失败");
		productDetails.value = [];
		allCodes.value = [];
		filteredCodes.value = [];
	}
}

// 添加物流信息弹窗相关的响应式变量
const logisticsDialogVisible = ref(false);
const logisticsForm = reactive({
	id: null as number | null,
	logisticsNo: '',
	logisticsCompany: ''
});

// 打开补充物流信息弹窗
function openLogisticsDialog(row: any) {
	logisticsForm.id = row.id;
	logisticsForm.logisticsNo = row.logisticsNo || '';
	logisticsForm.logisticsCompany = row.logisticsCompany || '';
	logisticsDialogVisible.value = true;
}

// 提交物流信息
async function submitLogisticsInfo() {
	if (!logisticsForm.id) {
		ElMessage.error("缺少流转单ID");
		return;
	}
	if (!logisticsForm.logisticsNo || !logisticsForm.logisticsCompany) {
		ElMessage.warning("请填写物流单号和物流公司");
		return;
	}

	try {
		ElMessage.info("正在提交物流信息...");
		await service.inventory.transfer.update({
			id: logisticsForm.id,
			logisticsNo: logisticsForm.logisticsNo,
			logisticsCompany: logisticsForm.logisticsCompany
		});
		ElMessage.success("物流信息更新成功");
		logisticsDialogVisible.value = false;
		Crud.value?.refresh(); // 刷新列表
	} catch (error: any) {
		console.error("更新物流信息失败:", error);
		ElMessage.error(`更新物流信息失败: ${error.message || '请稍后重试'}`);
	}
}

// 添加确认入库弹窗相关的响应式变量
const confirmDialogVisible = ref(false);
const currentConfirmTransfer = ref<any>(null);
const confirmProductDetails = ref<any[]>([]);

// 打开确认入库弹窗
async function openConfirmDialog(row: any) {
	currentConfirmTransfer.value = row;
	confirmDialogVisible.value = true;

	try {
		// 解析产品明细数据
		if (row.productStats) {
			confirmProductDetails.value = Object.values(row.productStats || {});
		} else {
			confirmProductDetails.value = [];
		}
	} catch (error) {
		console.error("解析产品明细失败:", error);
		ElMessage.error("解析产品明细数据失败");
		confirmProductDetails.value = [];
	}
}

// 确认入库
async function confirmTransfer() {
	if (!currentConfirmTransfer.value?.id) {
		ElMessage.error("缺少流转单ID");
		return;
	}

	try {
		ElMessage.info("正在提交确认入库请求...");
		await service.inventory.transfer.confirmTransfer({
			id: currentConfirmTransfer.value.id
		});
		ElMessage.success("确认入库成功");
		confirmDialogVisible.value = false;
		Crud.value?.refresh(); // 刷新列表
	} catch (error: any) {
		console.error("确认入库失败:", error);
		ElMessage.error(`确认入库失败: ${error.message || '请稍后重试'}`);
	}
}
function openExceptionDialog(row: any) {
	console.log('打开异常报错的窗口', row);
}

// 在 script 部分添加相关变量和方法
const codeSearchQuery = ref('');
const activeCodeItems = ref<string[]>([]);
const allCodes = ref<any[]>([]);
const filteredCodes = ref<any[]>([]);

// 处理码值搜索
function handleCodeSearch() {
	if (!codeSearchQuery.value) {
		filteredCodes.value = allCodes.value;
		return;
	}

	const query = codeSearchQuery.value.toLowerCase();
	filteredCodes.value = allCodes.value.filter(item =>
		item.code.toLowerCase().includes(query) ||
		(item.productCodes && item.productCodes.some((code: string) => code.toLowerCase().includes(query)))
	);
}
</script>
