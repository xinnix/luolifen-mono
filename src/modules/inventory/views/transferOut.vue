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
			<el-button type="success" @click="openOutboundDialog">出库</el-button>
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

		<!-- 出库弹窗 -->
		<el-dialog v-model="outboundDialogVisible" :title="isEditingDraft ? '编辑暂存出库' : '出库操作'" width="70%"
			:close-on-click-modal="false" :before-close="handleDialogClose">
			<!-- 步骤1：选择目标经销商 -->
			<el-form label-width="120px" class="mb-4">
				<el-form-item label="出库类型" required>
					<el-select v-model="selectedType" style="width: 100%;" @change="handleTypeSelectChange">
						<el-option v-for="type in typeOptions" :key="type.id" :label="type.name" :value="type.id" />
					</el-select>
				</el-form-item>
				<el-form-item label="目标经销商" required>
					<el-select v-model="selectedDealerId" :placeholder="selectedType === 0 ? '请选择下级经销商' : '请选择上级经销商'"
						clearable style="width: 100%;" @change="handleDealerSelectChange" filterable>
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
									<span>产品码: {{ item.code }} ({{ item.productName || '未知产品' }})</span>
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
					<el-button @click="handleDialogClose">关闭</el-button>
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
			<div class="logistics-info mb-4">
				<el-descriptions :column="2" border>
					<el-descriptions-item label="物流单号">
						{{ logisticsForm.logisticsNo }}
						<el-button type="primary" link @click="editLogisticsNo">修改</el-button>
					</el-descriptions-item>
					<el-descriptions-item label="物流公司">
						{{ logisticsForm.logisticsCompany }}
					</el-descriptions-item>
				</el-descriptions>
			</div>
			<div class="logistics-tracking" v-if="logisticsTracking.length > 0">
				<h4 class="mb-2">物流轨迹</h4>
				<el-timeline>
					<el-timeline-item v-for="(track, index) in logisticsTracking" :key="index" :timestamp="track.time"
						:type="index === 0 ? 'primary' : undefined">
						{{ track.content }}
					</el-timeline-item>
				</el-timeline>
			</div>
			<el-empty v-else description="暂无物流轨迹信息" :image-size="60"></el-empty>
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

</template>

<script lang="ts" setup>
import { onMounted } from "vue";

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
const selectedStatus = ref<number>(0);
// --- 出库弹窗相关状态 ---
const outboundDialogVisible = ref(false);
const scanInput = ref("");
const scannedItems = ref<any[]>([]);
const activeCollapseItems = ref<string[]>([]);
const selectedDealerId = ref<number | undefined>(undefined);
const dealerSearchLoading = ref(false);
const dealerOptions = ref<{ id: number, name: string }[]>([]);

const user = useUserStore();
const currentDealer = ref<Eps.DealerDealerEntity | null>(null);

// 打开出库弹窗
function openOutboundDialog() {
	resetForm();
	dealerSearchLoading.value = false;
	outboundDialogVisible.value = true;
	handleTypeSelectChange(0);

}

const typeOptions = ref<{ id: number, name: string }[]>([{ id: 0, name: '正常出库' }, { id: 1, name: '退货' }]);
const selectedType = ref<number>(0);

// 处理出库类型选择变化
async function handleTypeSelectChange(typeId: number) {
	// 清空已选择的经销商
	selectedDealerId.value = undefined;

	dealerOptions.value = [];

	// 根据类型设置不同的搜索逻辑
	if (typeId === 0) { // 正常出库
		// 使用现有的搜索逻辑,只搜索下级经销商
		console.log("正常出库");
		dealerSearchLoading.value = true;
		try {
			const res = await service.dealer.dealer.list({
				parentId: user.info?.dealerId // 只获取下级代理商
			});
			selectedDealerId.value = res[0].id!;
			dealerOptions.value = res.map((d: any) => ({ id: d.id, name: d.name }));
			console.log("dealerOptions", dealerOptions.value);
		} catch (error) {
			console.error("搜索经销商失败:", error);
			dealerOptions.value = [];
			ElMessage.error("搜索经销商失败");
		} finally {
			dealerSearchLoading.value = false;
		}
	} else { // 退货
		// 修改搜索逻辑,只搜索上级经销商
		try {
			const res = await service.dealer.dealer.list({
				id: currentDealer.value?.parentId
			});
			selectedDealerId.value = res[0].id!;
			dealerOptions.value = res.map((d: any) => ({ id: d.id, name: d.name }));
		} catch (error) {
			console.error("搜索经销商失败:", error);
			dealerOptions.value = [];
			ElMessage.error("搜索经销商失败");
		} finally {
			dealerSearchLoading.value = false;
		}
	}
}


// 处理经销商选择变化 (当 el-select 值改变时)
function handleDealerSelectChange(selectedId: number | undefined) {
	if (selectedId) {
		console.log("selectedId", selectedId);
		const selectedDealer = dealerOptions.value.find(d => d.id === selectedId);
		console.log("selectedDealer", selectedDealer);
		if (selectedDealer) {
		} else {

		}
		scannedItems.value = [];
		activeCollapseItems.value = [];
	} else {

		scannedItems.value = [];
		activeCollapseItems.value = [];
	}
}
const selectedDealerName = computed(() => {
	return dealerOptions.value.find(d => d.id === selectedDealerId.value)?.name || null;
});

// 音效提示功能
const successAudio = new Audio();
const errorAudio = new Audio();

// 初始化音效（使用Web Audio API生成简单的提示音）
function initAudioEffects() {
	// 创建成功提示音（高音调）
	const successAudioContext = new (window.AudioContext || (window as any).webkitAudioContext)();
	const successBuffer = successAudioContext.createBuffer(1, 22050, 22050);
	const successData = successBuffer.getChannelData(0);

	for (let i = 0; i < 22050; i++) {
		successData[i] = Math.sin(2 * Math.PI * 800 * i / 22050) * 0.3 * Math.exp(-i / 5000);
	}

	const successBlob = bufferToWave(successBuffer, 22050);
	successAudio.src = URL.createObjectURL(successBlob);

	// 创建错误提示音（低音调）
	const errorAudioContext = new (window.AudioContext || (window as any).webkitAudioContext)();
	const errorBuffer = errorAudioContext.createBuffer(1, 22050, 22050);
	const errorData = errorBuffer.getChannelData(0);

	for (let i = 0; i < 22050; i++) {
		errorData[i] = Math.sin(2 * Math.PI * 300 * i / 22050) * 0.3 * Math.exp(-i / 3000);
	}

	const errorBlob = bufferToWave(errorBuffer, 22050);
	errorAudio.src = URL.createObjectURL(errorBlob);
}

// 将AudioBuffer转换为WAV格式
function bufferToWave(abuffer: AudioBuffer, len: number) {
	const numOfChan = abuffer.numberOfChannels;
	const length = len * numOfChan * 2 + 44;
	const buffer = new ArrayBuffer(length);
	const view = new DataView(buffer);
	const channels = [];
	let sample;
	let offset = 0;
	let pos = 0;

	// write WAVE header
	setUint32(0x46464952); // "RIFF"
	setUint32(length - 8); // file length - 8
	setUint32(0x45564157); // "WAVE"
	setUint32(0x20746d66); // "fmt " chunk
	setUint32(16); // length = 16
	setUint16(1); // PCM (uncompressed)
	setUint16(numOfChan);
	setUint32(abuffer.sampleRate);
	setUint32(abuffer.sampleRate * 2 * numOfChan); // avg. bytes/sec
	setUint16(numOfChan * 2); // block-align
	setUint16(16); // 16-bit (hardcoded in this demo)
	setUint32(0x61746164); // "data" - chunk
	setUint32(length - pos - 4); // chunk length

	// write interleaved data
	for (let i = 0; i < abuffer.numberOfChannels; i++)
		channels.push(abuffer.getChannelData(i));

	while (pos < length) {
		for (let i = 0; i < numOfChan; i++) {
			sample = Math.max(-1, Math.min(1, channels[i][offset])); // clamp
			sample = (0.5 + sample < 0 ? sample * 32768 : sample * 32767) | 0; // scale to 16-bit signed int
			view.setInt16(pos, sample, true); // write 16-bit sample
			pos += 2;
		}
		offset++; // next source sample
	}

	function setUint16(data: number) {
		view.setUint16(pos, data, true);
		pos += 2;
	}

	function setUint32(data: number) {
		view.setUint32(pos, data, true);
		pos += 4;
	}

	return new Blob([buffer], { type: 'audio/wav' });
}

// 播放成功音效
function playSuccessSound() {
	try {
		successAudio.currentTime = 0;
		successAudio.play().catch(e => console.log('播放成功音效失败:', e));
	} catch (error) {
		console.log('播放成功音效失败:', error);
	}
}

// 播放错误音效
function playErrorSound() {
	try {
		errorAudio.currentTime = 0;
		errorAudio.play().catch(e => console.log('播放错误音效失败:', e));
	} catch (error) {
		console.log('播放错误音效失败:', error);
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
		playErrorSound(); // 播放错误音效
		scanInput.value = "";
		return;
	}

	// 检查是否在已扫描的箱子中
	const isInBox = scannedItems.value.some(item => {
		// 如果是箱码，检查其下的产品码
		if (item.type === 'box' && item.productCodes) {
			console.log("item.productCodes", item.productCodes);
			console.log("code", code);
			return item.productCodes.some(product => product === code);
		}
		return false;
	});

	if (isInBox) {
		ElMessage.warning(`码 ${code} 已在箱内`);
		playErrorSound(); // 播放错误音效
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
			playErrorSound(); // 播放错误音效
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
			playErrorSound(); // 播放错误音效
			scanInput.value = "";
			return;
		}

		isValidFormat = true;
		codeType = 'box';
	}

	if (!isValidFormat) {
		ElMessage.warning("无效的码格式，产品码格式为：字母(1位)+数字(13位)，箱码格式为：X+年月日(6位)+字母(2位)+序列号(4位)，如：X241210AC0125");
		playErrorSound(); // 播放错误音效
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
				throw new Error('该箱码已拆包,无法整箱添加');
			}

			// todo 有可能添加的箱码中包含之前添加的散件。尽管这个可能性比较小，但是还是需要处理一下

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
			if (codeInfo.isSold) {
				throw new Error('该产品码已售出，无法添加');
			}
			if (codeInfo.transferStatus === 1) {
				throw new Error('该产品码在流转中，无法添加');
			}
			if (codeInfo.currentDealerId !== user.info?.dealerId) {
				throw new Error('该产品码不在本经销商，无法添加');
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
		playSuccessSound(); // 播放成功音效
	} catch (error: any) {
		console.error("扫码处理失败:", error);
		ElMessage.error(`处理码 ${code} 失败: ${error.message || '请稍后重试'}`);
		playErrorSound(); // 播放错误音效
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
	if (!selectedDealerId.value) {
		ElMessage.warning("请先选择目标经销商");
		return;
	}

	// 添加类型检查
	if (selectedType.value === 0 && !dealerOptions.value.some(d => d.id === selectedDealerId.value)) {
		ElMessage.warning("正常出库只能选择下级经销商");
		return;
	}
	if (selectedType.value === 1 && !dealerOptions.value.some(d => d.id === selectedDealerId.value)) {
		ElMessage.warning("退货只能选择上级经销商");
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
			id: isEditingDraft.value ? currentDraftId.value : undefined, // 如果是编辑模式，传入ID
			toDealerId: selectedDealerId.value,
			toDealerName: selectedDealerName.value,
			scannedItems: scannedItems.value,
			status: 0 // 设置为正常出库状态
		};
		ElMessage.info("正在提交出库请求...");
		try {
			if (isEditingDraft.value && currentDraftId.value) {
				// 更新暂存单为正式出库
				await service.inventory.transfer.update({
					...outboundData,
					status: 0 // 修改状态为流转中
				});
			} else {
				// 新建出库单
				await service.inventory.transfer.outBound(outboundData);
			}
			ElMessage.success("出库成功!");
			resetForm();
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
		{
			label: t("物流公司"),
			prop: "logisticsCompany",
			component: { name: "el-input", props: { clearable: true } },
			span: 12,
		},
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
		// { type: "selection" },
		{ label: t("流转单号"), prop: "transferOrderNumber", minWidth: 120 },
		{ label: t("发货经销商"), prop: "fromDealerName", minWidth: 120 },
		{ label: t("发货人"), prop: "senderName", minWidth: 120 },
		{
			label: t("出库时间"),
			prop: "transferStartTime",
			minWidth: 170,
			sortable: "custom",
			component: { name: "cl-date-text" },
		},
		{
			label: t("状态"), prop: "status", minWidth: 120, dict: [{
				label: "流转中",
				value: 0,
				color: '#FF9900'
			}, {
				label: "已完成",
				value: 1,
				color: "#009900"
			}, {
				label: "暂存",
				value: 2,
				color: "#909399"
			}]
		},


		{ label: t("目标经销商"), prop: "toDealerName", minWidth: 120 },

		{ label: t("收货人"), prop: "receiverName", minWidth: 120 },
		{
			label: t("入库时间"),
			prop: "transferConfirmTime",
			minWidth: 170,
			sortable: "custom",
			component: { name: "cl-date-text" },
		},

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
			width: 280,
			buttons({ scope }) {
				const baseButtons = [

				];

				// 根据状态动态添加按钮
				if (scope.row.status === 2) {
					// 暂存状态：显示继续编辑和删除按钮
					baseButtons.push(
						{
							label: "继续编辑",
							type: "success",
							onClick() {
								editDraft(scope.row);
							}
						},
						{
							label: "删除",
							type: "danger",
							onClick() {
								deleteDraft(scope.row);
							}
						}
					);
				} else {
					// 非暂存状态：显示物流信息按钮
					baseButtons.push({
						label: "货物明细",
						type: "primary",
						onClick() {
							showDetail(scope.row);
						}
					}, {
						label: "物流信息",
						type: "warning",
						onClick() {
							openLogisticsDialog(scope.row);
						}
					});
				}

				return baseButtons;
			}
		},
	],
});

// 添加时间范围筛选的响应式变量
const dateRange = ref<[string, string] | null>(null);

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
				}, options: [{
					label: "流转中",
					value: 0,
				}, {
					label: "已完成",
					value: 1,
				}, {
					label: "暂存",
					value: 2,
				}]

			},

		},
		{
			label: t("出库类型"),
			prop: "type",
			value: selectedType,
			component: {
				name: "el-select",
				props: {
					clearable: true,
					onChange(val: number) {
						selectedType.value = val;
						Crud.value?.refresh({
							type: selectedType.value
						});
					}
				}, options: [{
					label: "正常出库",
					value: 0,
				}, {
					label: "退货",
					value: 1,
				}]

			},
		},
		{
			label: t("出库时间"),
			prop: "dateRange",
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
						if (val && val.length === 2) {
							Crud.value?.refresh({
								startTime: val[0],
								endTime: val[1]
							});
						} else {
							// 清空时间筛选
							Crud.value?.refresh({
								startTime: null,
								endTime: null
							});
						}
					}
				}
			}
		},
		{
			label: t("目标经销商"),
			prop: "toDealerName",
			value: selectedDealerName,
			component: {
				name: "el-input",
				props: {
					clearable: true,
					onChange(val: string) {
						if (val) {
							Crud.value?.refresh({
								toDealerName: val
							});
						} else {
							Crud.value?.refresh({ toDealerName: null });
						}
					}
				}
			}
		}
	]
});

// cl-crud
const Crud = useCrud(
	{
		service: service.inventory.transfer,
	},
	(app) => {
		app.refresh({
			fromDealerId: user.info?.dealerId,
			status: selectedStatus.value
		}
		);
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
const logisticsTracking = ref<any[]>([]);
const isEditingLogisticsNo = ref(false);

// 打开补充物流信息弹窗
async function openLogisticsDialog(row: any) {
	logisticsForm.id = row.id;
	logisticsForm.logisticsNo = row.logisticsNo || '';
	logisticsForm.logisticsCompany = row.logisticsCompany || '';
	logisticsTracking.value = [];
	logisticsDialogVisible.value = true;

	// 如果已有物流单号，获取物流轨迹
	if (logisticsForm.logisticsNo) {
		await fetchLogisticsTracking();
	}
}

// 自动识别物流公司
async function autoDetectLogisticsCompany() {
	// if (!logisticsForm.logisticsNo) return;

	// try {
	// 	ElMessage.info("正在识别物流公司...");
	// 	const res = await service.inventory.transfer.detectLogisticsCompany({
	// 		logisticsNo: logisticsForm.logisticsNo
	// 	});

	// 	if (res?.company) {
	// 		logisticsForm.logisticsCompany = res.company;
	// 	} else {
	// 		ElMessage.warning("未能自动识别物流公司，请手动输入");
	// 	}
	// } catch (error: any) {
	// 	console.error("识别物流公司失败:", error);
	// 	ElMessage.error(`识别物流公司失败: ${error.message || '请稍后重试'}`);
	// }
}

// 获取物流轨迹
async function fetchLogisticsTracking() {
	// if (!logisticsForm.logisticsNo || !logisticsForm.logisticsCompany) return;

	// try {
	// 	ElMessage.info("正在获取物流轨迹...");
	// 	const res = await service.inventory.transfer.getLogisticsTracking({
	// 		logisticsNo: logisticsForm.logisticsNo,
	// 		company: logisticsForm.logisticsCompany
	// 	});

	// 	if (res?.traces) {
	// 		logisticsTracking.value = res.traces;
	// 	} else {
	// 		logisticsTracking.value = [];
	// 	}
	// } catch (error: any) {
	// 	console.error("获取物流轨迹失败:", error);
	// 	ElMessage.error(`获取物流轨迹失败: ${error.message || '请稍后重试'}`);
	// 	logisticsTracking.value = [];
	// }
}

// 修改物流单号
function editLogisticsNo() {
	isEditingLogisticsNo.value = true;
	logisticsForm.logisticsNo = '';
	logisticsForm.logisticsCompany = '';
	logisticsTracking.value = [];
}

// 提交物流信息
async function submitLogisticsInfo() {
	if (!logisticsForm.id) {
		ElMessage.error("缺少流转单ID");
		return;
	}
	if (!logisticsForm.logisticsNo || !logisticsForm.logisticsCompany) {
		ElMessage.warning("请填写物流单号");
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
		await fetchLogisticsTracking(); // 获取物流轨迹
		Crud.value?.refresh(); // 刷新列表
	} catch (error: any) {
		console.error("更新物流信息失败:", error);
		ElMessage.error(`更新物流信息失败: ${error.message || '请稍后重试'}`);
	}
}

// 编辑暂存单
async function editDraft(row: any) {
	try {
		// 设置编辑模式
		isEditingDraft.value = true;
		currentDraftId.value = row.id;

		// 恢复数据到表单
		selectedType.value = row.type || 0;
		selectedDealerId.value = row.toDealerId;

		// 恢复扫描的商品数据
		if (row.scannedMetadata) {
			scannedItems.value = row.scannedMetadata
		} else {
			scannedItems.value = [];
		}

		// 加载对应的经销商选项
		await handleTypeSelectChange(selectedType.value);

		// 打开编辑弹窗
		outboundDialogVisible.value = true;

		ElMessage.success("暂存数据已加载，可以继续编辑");
	} catch (error: any) {
		console.error("加载暂存数据失败:", error);
		ElMessage.error(`加载暂存数据失败: ${error.message || '请稍后重试'}`);
	}
}

// 删除暂存单
function deleteDraft(row: any) {
	ElMessageBox.confirm(
		`确定要删除这个暂存的出库单吗？删除后无法恢复。`,
		'确认删除',
		{
			confirmButtonText: '确定删除',
			cancelButtonText: '取消',
			type: 'warning',
		}
	).then(async () => {
		try {
			await service.inventory.transfer.delete({ ids: [row.id] });
			ElMessage.success("暂存单删除成功");
			Crud.value?.refresh();
		} catch (error: any) {
			console.error("删除失败:", error);
			ElMessage.error(`删除失败: ${error.message || '请稍后重试'}`);
		}
	}).catch(() => {
		ElMessage.info('已取消删除');
	});
}

// 在 setup 中初始化
onMounted(async () => {
	// 默认设置为正常出库的搜索逻辑

	currentDealer.value = await service.dealer.dealer.info({
		id: user.info?.dealerId
	});

	// 初始化音效
	try {
		initAudioEffects();
	} catch (error) {
		console.log('初始化音效失败:', error);
	}
});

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

// 添加暂存相关状态
const isEditingDraft = ref(false);  // 是否正在编辑暂存单
const currentDraftId = ref<number | null>(null);  // 当前编辑的暂存单ID

// 处理弹窗关闭
function handleDialogClose() {
	// 检查是否有数据需要暂存
	const hasData = selectedDealerId.value && scannedItems.value.length > 0;

	if (hasData && !isEditingDraft.value) {
		// 有数据且不是编辑模式，询问是否暂存
		ElMessageBox.confirm(
			'当前有未保存的出库数据，是否要暂存？',
			'确认关闭',
			{
				confirmButtonText: '暂存并关闭',
				cancelButtonText: '直接关闭',
				distinguishCancelAndClose: true,
				type: 'warning',
			}
		).then(() => {
			// 用户选择暂存并关闭
			saveDraft(true);
		}).catch((action: string) => {
			if (action === 'cancel') {
				// 用户选择直接关闭
				resetForm();
				outboundDialogVisible.value = false;
			}
			// 如果是点击x或按ESC，不做任何操作，保持弹窗打开
		});
	} else {
		// 没有数据或正在编辑暂存单，直接关闭
		resetForm();
		outboundDialogVisible.value = false;
	}
}

// 重置表单数据
function resetForm() {
	scannedItems.value = [];
	scanInput.value = "";
	activeCollapseItems.value = [];
	selectedDealerId.value = undefined;

	dealerOptions.value = [];
	selectedType.value = 0;
	isEditingDraft.value = false;
	currentDraftId.value = null;
}

// 暂存功能
async function saveDraft(autoClose = false) {
	if (!selectedDealerId.value || scannedItems.value.length === 0) {
		ElMessage.warning("请先选择目标经销商并添加产品");
		return;
	}

	const draftData = {
		id: currentDraftId.value, // 如果是编辑模式，传入ID
		type: selectedType.value,
		fromDealerId: user.info?.dealerId,
		fromDealerName: user.info?.dealerName,
		toDealerId: selectedDealerId.value,
		toDealerName: selectedDealerName.value,
		scannedMetadata: scannedItems.value,
		status: 2 // 暂存状态
	};
	console.log('draftData', draftData);

	try {
		ElMessage.info("正在保存暂存数据...");

		if (isEditingDraft.value && currentDraftId.value) {
			// 更新暂存单
			await service.inventory.transfer.update(draftData);
			ElMessage.success("暂存数据更新成功");
		} else {
			// 创建新的暂存单 - 使用现有的 outBound API 但设置为暂存状态
			const result = await service.inventory.transfer.add(draftData);
			if (result && result.id) {
				currentDraftId.value = result.id;
			}
			ElMessage.success("数据暂存成功");
		}

		// 刷新列表以显示暂存的数据
		Crud.value?.refresh();

		if (autoClose) {
			resetForm();
			outboundDialogVisible.value = false;
		}
	} catch (error: any) {
		console.error("暂存失败:", error);
		ElMessage.error(`暂存失败: ${error.message || '请稍后重试'}`);
	}
}

</script>
