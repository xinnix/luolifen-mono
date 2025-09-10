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
						:loading="dealerSearchLoading" placeholder="请输入经销商名称搜索" clearable style="width: 100%"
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
					<div class="scanned-list" style="
							height: 45vh;
							overflow-y: auto;
							border: 1px solid #eee;
							padding: 10px;
						">
						<el-collapse v-model="activeCollapseItems">
							<div v-for="(item, index) in scannedItems" :key="item.code" class="scanned-item">
								<el-collapse-item v-if="item.type === 'box'"
									:title="`箱码${item.code}: ${item.productName || '未知产品'}${item.source === 'miduo' ? ' [米多]' : ''} (${item.productCodes.length}件) ${item.status === 1 ? '整包' : '拆包'}`"
									:name="item.code">
									<div class="box-actions" style="margin-bottom: 5px">
										<el-button type="danger" size="small"
											@click="removeItem(index)">移除此箱</el-button>
									</div>
									<ul style="padding-left: 20px; margin: 0">
										<li v-for="(code, pIndex) in item.productCodes" :key="code" style="
												display: flex;
												justify-content: space-between;
												align-items: center;
												padding: 2px 0;
											">
											<span>产品码: {{ code }} </span>
											<el-button type="danger" link size="small"
												@click="removeProductFromBox(index, pIndex)">删除</el-button>
										</li>
									</ul>
								</el-collapse-item>
								<div v-else class="single-product-item" style="
										display: flex;
										justify-content: space-between;
										align-items: center;
										padding: 10px;
										border-bottom: 1px solid #f0f0f0;
									">
									<span>产品码: {{ item.code }} ({{ item.productName || '未知产品'
									}}{{ item.source === 'miduo' ? ' [米多]' : '' }})</span>
									<el-button type="danger" link size="small" @click="removeItem(index)">删除</el-button>
								</div>
							</div>
						</el-collapse>
						<el-empty v-if="scannedItems.length === 0" description="请选择目标经销商后开始扫码"></el-empty>
					</div>
				</el-col>

				<!-- 右侧：统计信息 -->
				<el-col :span="10">
					<div class="stats-panel" style="border: 1px solid #eee; padding: 10px; height: calc(45vh + 52px)">
						<h3>扫码统计</h3>
						<p>目标经销商: {{ selectedDealerName || '未选择' }}</p>
						<hr />
						<h4>按产品统计:</h4>
						<template v-if="statistics.products.length > 0">
							<div v-for="product in statistics.products" :key="product.productId" class="product-stats">
								<h5>{{ product.productName }}</h5>
								<ul style="list-style: none; padding-left: 10px">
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

	<!-- 流转单详情面板组件 -->
	<transfer-detail-panel v-model:visible="detailDrawerVisible" :transfer-data="currentTransfer" :is-inbound="true"
		@confirmed="handleConfirmed" />

	<!-- 添加物流信息弹窗 -->
	<el-dialog v-model="logisticsDialogVisible" title="物流信息" width="900px" :close-on-click-modal="false">
		<div class="logistics-dialog-container">
			<!-- 上半部分：物流信息表单 -->
			<div class="logistics-form-section">
				<el-card class="form-card" shadow="never">
					<template #header>
						<div class="card-header">
							<span>物流信息</span>
						</div>
					</template>
					<el-form :model="logisticsForm" label-width="100px" @submit.prevent>
						<el-form-item label="物流单号" required>
							<el-input 
								v-model="logisticsForm.logisticsNo" 
								placeholder="物流单号（入库时不可修改）" 
								clearable
								disabled>
								<template #append>
									<el-button @click="queryLogisticsTracking" type="primary" :loading="isQuerying">
										<search-icon-btn class="w-4 h-4" />
										查询
									</el-button>
								</template>
							</el-input>
						</el-form-item>
						<el-form-item label="物流公司">
							<el-input 
								v-model="logisticsForm.logisticsCompany" 
								placeholder="系统自动识别物流公司" 
								clearable
								disabled>
							</el-input>
						</el-form-item>
					</el-form>
				</el-card>
			</div>

			<!-- 下半部分：物流轨迹 -->
			<div class="logistics-tracking-section" v-if="logisticsForm.logisticsNo">
				<el-card class="tracking-card" shadow="never">
					<template #header>
						<div class="card-header">
							<span>物流轨迹</span>
							<el-tag v-if="logisticsTracking.length > 0" type="success" size="small">
								共 {{ logisticsTracking.length }} 条记录
							</el-tag>
						</div>
					</template>
					
					<div class="tracking-content">
						<!-- 加载状态 -->
						<div v-if="isQuerying" class="loading-state">
							<loading class="loading-icon" />
							<span>正在查询物流轨迹...</span>
						</div>
						
						<!-- 无数据状态 -->
						<div v-else-if="logisticsTracking.length === 0 && !isQuerying" class="empty-state">
							<el-empty description="暂无物流轨迹信息" :image-size="60">
								<el-button type="primary" @click="queryLogisticsTracking">查询物流轨迹</el-button>
							</el-empty>
						</div>
						
						<!-- 轨迹时间线 -->
						<el-timeline v-else class="tracking-timeline">
							<el-timeline-item 
								v-for="(item, index) in logisticsTracking" 
								:key="index" 
								:timestamp="item.time" 
								:type="index === 0 ? 'primary' : 'info'"
								:color="index === 0 ? '#409EFF' : '#909399'"
								:size="index === 0 ? 'large' : 'normal'">
								<template #dot v-if="index === 0">
									<location class="timeline-icon" />
								</template>
								<div class="timeline-content">
									<div class="timeline-desc">{{ item.content }}</div>
									<div v-if="item.location" class="timeline-location">{{ item.location }}</div>
								</div>
							</el-timeline-item>
						</el-timeline>
					</div>
				</el-card>
			</div>
		</div>

		<template #footer>
			<span class="dialog-footer">
				<el-button @click="logisticsDialogVisible = false">关闭</el-button>
			</span>
		</template>
	</el-dialog>
</template>

<script lang="ts" setup>
defineOptions({
	name: 'inventory-transfer'
});

import { useCrud, useTable, useUpsert, useSearch } from '@cool-vue/crud';
import { useCool } from '/@/cool';
import { useI18n } from 'vue-i18n';
import { ref, reactive, computed } from 'vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import {
	Search as SearchIcon,
	Document,
	Box,
	Tickets,
	DataLine,
	Camera,
	Close,
	Check,
	Warning,
	Download,
	Search as SearchIconBtn,
	Loading,
	Location
} from '@element-plus/icons-vue';
import { useUserStore } from '../../base/store/user';
import * as XLSX from 'xlsx';
import TransferDetailPanel from '../components/TransferDetailPanel.vue';

const { service } = useCool();
const { t } = useI18n();
const user = useUserStore();
// --- 出库弹窗相关状态 ---
const outboundDialogVisible = ref(false);
const scanInput = ref('');
const scannedItems = ref<any[]>([]);
const activeCollapseItems = ref<string[]>([]);
const selectedDealerId = ref<number | undefined>(undefined);
const selectedDealerName = ref<string | null>(null);
const dealerSearchLoading = ref(false);
const dealerOptions = ref<{ id: number; name: string }[]>([]);
const selectedStatus = ref<number>(0);

// 搜索关键词
const keyword = ref<string>('');
// 打开出库弹窗
function openOutboundDialog() {
	scannedItems.value = [];
	scanInput.value = '';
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
			Search.value?.setOptions(
				'fromDealerId',
				dealerOptions.value.map(x => ({
					label: x.name,
					value: x.id
				}))
			);
		} catch (error) {
			console.error('搜索经销商失败:', error);
			dealerOptions.value = [];
			ElMessage.error('搜索经销商失败');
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
		console.log('selectedId', selectedId);
		const selectedDealer = dealerOptions.value.find(d => d.id === selectedId);
		console.log('selectedDealer', selectedDealer);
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
		ElMessage.warning('请先选择目标经销商');
		return;
	}

	const code = scanInput.value.trim();
	if (!code) {
		ElMessage.warning('请输入或扫描码值');
		return;
	}

	// 检查是否已扫描过
	if (scannedItems.value.some(item => item.code === code)) {
		ElMessage.warning(`码 ${code} 已扫描`);
		scanInput.value = '';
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
		scanInput.value = '';
		return;
	}

	// 检查码格式
	const productCodePattern = /^[A-Z][0-9A-Z]{7}$/; // 产品码：1位字母 + 7位数字字母
	const boxCodePattern = /^X\d{6}[A-Z]{2}\d{4}$/; // 箱码：X + 年月日(6位) + 字母(2位) + 序列号(4位)
	const miduoCodePattern = /^[0-9]{8}$/; // 米多码：8位数字

	let isValidFormat = false;
	let codeType = '';

	if (productCodePattern.test(code)) {
		// 产品码校验
		const codeWithoutCheck = code.slice(0, -1); // 去掉最后一位校验码
		const providedCheck = code.slice(-1); // 最后一位校验码
		const calculatedCheck = generateCheckDigit(codeWithoutCheck);

		if (providedCheck !== calculatedCheck) {
			ElMessage.warning(`产品码 ${code} 校验失败，请检查输入是否正确`);
			scanInput.value = '';
			return;
		}

		isValidFormat = true;
		codeType = 'product';
	} else if (boxCodePattern.test(code)) {
		// 箱码格式校验
		const dateStr = code.substring(1, 7); // 获取年月日部分
		const year = '20' + dateStr.substring(0, 2);
		const month = dateStr.substring(2, 4);
		const day = dateStr.substring(4, 6);

		// 验证日期是否有效
		const date = new Date(parseInt(year), parseInt(month) - 1, parseInt(day));
		if (
			date.toString() === 'Invalid Date' ||
			date.getFullYear() !== parseInt(year) ||
			date.getMonth() !== parseInt(month) - 1 ||
			date.getDate() !== parseInt(day)
		) {
			ElMessage.warning(`箱码 ${code} 中的日期无效`);
			scanInput.value = '';
			return;
		}

		isValidFormat = true;
		codeType = 'box';
	} else if (miduoCodePattern.test(code)) {
		// 米多码格式校验
		isValidFormat = true;
		codeType = 'product'; // 米多码作为产品码处理
	}

	if (!isValidFormat) {
		ElMessage.warning(
			'无效的码格式，产品码格式为：字母(1位)+数字字母(7位)，箱码格式为：X+年月日(6位)+字母(2位)+序列号(4位)，米多码格式为：8位数字'
		);
		scanInput.value = '';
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
				productName: packlog.productName || '未知产品',
				productId: packlog.productId,
				productCodes: packlog.productCodes,
				source: packlog.source || 'normal' // 标识来源
			});
			activeCollapseItems.value.push(code);
		} else if (codeType === 'product') {
			// 检查是否是米多码
			if (miduoCodePattern.test(code)) {
				// 米多码处理
				scannedItems.value.push({
					code: code,
					type: 'product',
					productName: '未知产品',
					productId: undefined,
					source: 'miduo' // 标识来源为米多
				});
			} else {
				// 普通产品码处理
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
					source: 'normal' // 标识来源为系统
				});
			}
		} else {
			throw new Error('无效的码类型');
		}
		ElMessage.success(`码 ${code} 添加成功`);
	} catch (error: any) {
		console.error('扫码处理失败:', error);
		ElMessage.error(`处理码 ${code} 失败: ${error.message || '请稍后重试'}`);
	} finally {
		scanInput.value = '';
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
	const productStats: Record<
		string,
		{
			productName: string;
			packedBoxCount: number;
			unpackedProductCount: number;
			totalProductCount: number;
		}
	> = {};

	// 遍历所有扫描项
	scannedItems.value.forEach(item => {
		if (item.type === 'box') {
			// 箱码处理
			const productId = item.productId?.toString() || 'unknown';
			const productName = item.productName || '未知产品';
			const isMiduo = item.source === 'miduo';

			// 初始化该产品的统计数据
			if (!productStats[productId]) {
				productStats[productId] = {
					productName: productName + (isMiduo ? ' [米多]' : ''),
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
			const isMiduo = item.source === 'miduo';

			// 初始化该产品的统计数据
			if (!productStats[productId]) {
				productStats[productId] = {
					productName: productName + (isMiduo ? ' [米多]' : ''),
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
		ElMessage.warning('请先选择目标经销商');
		return;
	}
	if (scannedItems.value.length === 0) {
		ElMessage.warning('请先扫描需要出库的产品或箱码');
		return;
	}

	ElMessageBox.confirm(`请仔细核对产品信息和出库数量后点击确认`, '确认出库', {
		confirmButtonText: '确认',
		cancelButtonText: '取消',
		type: 'warning'
	})
		.then(async () => {
			const outboundData = {
				toDealerId: selectedDealerId.value,
				toDealerName: selectedDealerName.value,
				scannedItems: scannedItems.value
			};
			ElMessage.info('正在提交出库请求...');
			try {
				await service.inventory.transfer.outBound(outboundData);
				ElMessage.success('出库成功!');
				outboundDialogVisible.value = false;
				Crud.value?.refresh();
			} catch (error: any) {
				console.error('出库失败:', error);
				ElMessage.error(`出库失败: ${error.message || '请稍后重试'}`);
			}
		})
		.catch(() => {
			ElMessage.info('已取消出库');
		});
}

// cl-upsert
const Upsert = useUpsert({
	items: [
		{
			label: t('流转单号'),
			prop: 'transferOrderNumber',
			component: { name: 'el-input', props: { clearable: true } },
			span: 12,
			required: true
		},
		{
			label: t('发货经销商'),
			prop: 'fromDealerName',
			component: { name: 'el-input', props: { clearable: true } },
			span: 12,
			required: true
		},
		{
			label: t('目标经销商'),
			prop: 'toDealerName',
			component: { name: 'el-input', props: { clearable: true } },
			span: 12,
			required: true
		},
		{
			label: t('发货时间'),
			prop: 'transferStartTime',
			component: {
				name: 'el-date-picker',
				props: { type: 'datetime', valueFormat: 'YYYY-MM-DD HH:mm:ss' }
			},
			span: 12,
			required: true
		},
		{
			label: t('入库时间'),
			prop: 'transferConfirmTime',
			component: {
				name: 'el-date-picker',
				props: { type: 'datetime', valueFormat: 'YYYY-MM-DD HH:mm:ss' }
			},
			span: 12
		},
		{
			label: t('备注'),
			prop: 'remark',
			component: { name: 'el-input', props: { clearable: true } },
			span: 12
		},
		{
			label: t('状态'),
			prop: 'status',
			component: { name: 'el-input', props: { clearable: true } },
			span: 12,
			required: true
		},
		{
			label: t('选择发货人'),
			prop: 'senderId',
			component: { name: 'el-input', props: { clearable: true } },
			span: 12,
			required: true
		},
		{
			label: t('发货人名称'),
			prop: 'senderName',
			component: { name: 'el-input', props: { clearable: true } },
			span: 12,
			required: true
		},
		{
			label: t('选择确认人'),
			prop: 'confirmerId',
			component: { name: 'el-input', props: { clearable: true } },
			span: 12
		},
		{
			label: t('确认人名称'),
			prop: 'confirmerName',
			component: { name: 'el-input', props: { clearable: true } },
			span: 12
		},
		{
			label: t('物流单号'),
			prop: 'logisticsNo',
			component: { name: 'el-input', props: { clearable: true } },
			span: 12
		},
		// {
		// 	label: t("物流公司"),
		// 	prop: "logisticsCompany",
		// 	component: { name: "el-input", props: { clearable: true } },
		// 	span: 12,
		// },
		{
			label: t('产品明细'),
			prop: 'productMetadata',
			component: { name: 'el-input', props: { clearable: true } },
			span: 12
		},
		{
			label: t('打包明细'),
			prop: 'packedMetadata',
			component: { name: 'el-input', props: { clearable: true } },
			span: 12
		}
	]
});

// cl-table
const Table = useTable({
	columns: [
		{ type: 'selection' },
		{ label: t('流转单号'), prop: 'transferOrderNumber', minWidth: 120 },
		{
			label: t('流转类型'),
			prop: 'type',
			minWidth: 120,
			dict: [
				{
					label: t('普通'),
					value: 0,
					type: 'success'
				},
				{
					label: t('退货'),
					value: 1,
					type: 'danger'
				},
				{
					label: t('调拨'),
					value: 2,
					type: 'warning'
				}
			]
		},
		{ label: t('发货经销商'), prop: 'fromDealerName', minWidth: 120 },
		{ label: t('目标经销商'), prop: 'toDealerName', minWidth: 120 },
		{
			label: t('出库时间'),
			prop: 'transferStartTime',
			minWidth: 170,
			sortable: 'custom',
			component: { name: 'cl-date-text' }
		},

		{ label: t('发货人'), prop: 'senderName', minWidth: 120 },

		{
			label: t('状态'),
			prop: 'status',
			minWidth: 120,
			dict: [
				{
					label: '流转中',
					value: 0
				},
				{
					label: '已完成',
					value: 1
				}
			]
		},
		{
			label: t('入库时间'),
			prop: 'transferConfirmTime',
			minWidth: 170,
			sortable: 'custom',
			component: { name: 'cl-date-text' }
		},
		{ label: t('收货人'), prop: 'receiverName', minWidth: 120 },
		{ label: t('物流单号'), prop: 'logisticsNo', minWidth: 120 },
		// { label: t("物流公司"), prop: "logisticsCompany", minWidth: 120 },
		{ label: t('备注'), prop: 'remark', minWidth: 120 },
		{
			label: t('创建时间'),
			prop: 'createTime',
			minWidth: 170,
			sortable: 'desc',
			component: { name: 'cl-date-text' }
		},
		{
			label: t('更新时间'),
			prop: 'updateTime',
			minWidth: 170,
			sortable: 'custom',
			component: { name: 'cl-date-text' }
		},
		{
			type: 'op',
			width: 280,
			buttons({ scope }) {
				return [
					{
						label: '查看详情',
						type: 'primary',
						onClick({ scope }) {
							showDetail(scope.row);
						}
					},
					{
						label: '物流信息',
						type: 'info',
						onClick({ scope }) {
							openLogisticsDialog(scope.row);
						}
					}
				];
			}
		}
	]
});

// 筛选相关响应式变量
const selectedType = ref<number>();
const dateRange = ref<[string, string] | null>(null);

// cl-search
const Search = useSearch({
	items: [
		{
			label: t('状态'),
			prop: 'status',
			value: selectedStatus,
			component: {
				name: 'el-select',
				props: {
					onChange(val: number) {
						selectedStatus.value = val;
						Crud.value?.refresh({
							status: selectedStatus.value
						});
					}
				},
				options: [
					{
						label: '流转中',
						value: 0
					},
					{
						label: '已完成',
						value: 1
					}
				]
			}
		},
		{
			label: t('发货时间'),
			prop: 'dateRange',
			value: dateRange,
			component: {
				name: 'el-date-picker',
				props: {
					type: 'datetimerange',
					rangeSeparator: '至',
					startPlaceholder: '开始时间',
					endPlaceholder: '结束时间',
					valueFormat: 'YYYY-MM-DD',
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
			label: t('关键字'),
			prop: 'keyword',
			value: keyword,
			component: {
				name: 'el-input',
				props: {
					clearable: true,
					placeholder: '经销商名称/流转单号',
					onChange(val: string) {
						keyword.value = val;
						if (val) {
							Crud.value?.refresh({
								keyWord: val
							});
						} else {
							Crud.value?.refresh({ keyWord: null });
						}
					}
				}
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
		service: service.inventory.transfer
	},
	app => {
		app.refresh({
			toDealerId: user.info?.dealerId,
			status: selectedStatus.value
		});
	}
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
		console.error('解析明细数据失败:', error);
		ElMessage.error('解析明细数据失败');
		productDetails.value = [];
		allCodes.value = [];
		filteredCodes.value = [];
	}
}

// 处理确认收货后的事件
function handleConfirmed() {
	// 刷新列表
	Crud.value?.refresh();
}

// 添加物流信息弹窗相关的响应式变量
const logisticsDialogVisible = ref(false);
const logisticsForm = reactive({
	id: null as number | null,
	logisticsNo: '',
	logisticsCompany: ''
});
const logisticsTracking = ref<any[]>([]);
const isQuerying = ref(false);

// 打开补充物流信息弹窗
function openLogisticsDialog(row: any) {
	logisticsForm.id = row.id;
	logisticsForm.logisticsNo = row.logisticsNo || '';
	logisticsForm.logisticsCompany = row.logisticsCompany || '';
	logisticsTracking.value = [];
	isQuerying.value = false;
	logisticsDialogVisible.value = true;
	
	// 如果有物流单号，自动查询物流轨迹
	if (logisticsForm.logisticsNo) {
		queryLogisticsTracking();
	}
}

// 查询物流轨迹
async function queryLogisticsTracking() {
	if (!logisticsForm.logisticsNo) {
		ElMessage.warning('请先输入物流单号');
		return;
	}
	
	try {
		isQuerying.value = true;
		// 模拟物流轨迹数据（实际项目中应调用真实的物流查询接口）
		await new Promise(resolve => setTimeout(resolve, 1500)); // 模拟网络延迟
		
		logisticsTracking.value = [
			{
				time: '2024-01-15 14:30:00',
				content: '快件已签收，签收人：张三',
				location: '北京市朝阳区'
			},
			{
				time: '2024-01-15 09:15:00',
				content: '快件正在派送中，派送员：李四 13800138000',
				location: '北京市朝阳区营业部'
			},
			{
				time: '2024-01-14 22:30:00',
				content: '快件已到达北京市朝阳区营业部',
				location: '北京市朝阳区营业部'
			},
			{
				time: '2024-01-14 18:45:00',
				content: '快件已从上海转运中心发出',
				location: '上海转运中心'
			},
			{
				time: '2024-01-13 15:20:00',
				content: '快件已收寄',
				location: '上海市浦东新区营业部'
			}
		];
		
		ElMessage.success('物流轨迹查询成功');
	} catch (error: any) {
		console.error('查询物流轨迹失败:', error);
		ElMessage.error('查询物流轨迹失败，请稍后重试');
		logisticsTracking.value = [];
	} finally {
		isQuerying.value = false;
	}
}

// 入库时物流信息为只读，不提供修改功能

// 在 script 部分添加相关变量和方法
const codeSearchQuery = ref('');
const activeCodeItems = ref<string[]>([]);
const allCodes = ref<any[]>([]);
const filteredCodes = ref<any[]>([]);

// 核验模式相关状态
const isCheckMode = ref(false);
const scanCodeInput = ref('');
const scannedCodes = ref<Set<string>>(new Set());
const lastScanResult = ref<{ type: 'success' | 'error'; message: string } | null>(null);

// 计算属性 - 码值统计信息
const codeStatistics = computed(() => {
	const codes = allCodes.value;
	let boxCount = 0;
	let singleCount = 0;
	let totalProductCount = 0;

	codes.forEach(item => {
		if (item.type === 'box') {
			boxCount++;
			totalProductCount += item.productCodes?.length || 0;
		} else {
			singleCount++;
			totalProductCount++;
		}
	});

	return {
		boxCount,
		singleCount,
		totalCount: totalProductCount
	};
});

// 计算属性 - 扫码统计（计算实际扫描的产品数量）
const scannedCount = computed(() => {
	let count = 0;
	scannedCodes.value.forEach(code => {
		// 查找这个码对应的条目
		const item = allCodes.value.find(item => item.code === code);
		if (item) {
			if (item.type === 'box') {
				// 如果是箱码，计算箱内产品数量
				count += item.productCodes?.length || 0;
			} else {
				// 如果是单独产品码，计算为1
				count += 1;
			}
		} else {
			// 如果是箱内产品码，计算为1
			let foundInBox = false;
			for (const boxItem of allCodes.value) {
				if (
					boxItem.type === 'box' &&
					boxItem.productCodes &&
					boxItem.productCodes.includes(code)
				) {
					foundInBox = true;
					count += 1;
					break;
				}
			}
			if (!foundInBox) {
				// 如果不在任何箱子里，可能是独立的产品码
				count += 1;
			}
		}
	});
	return count;
});

const totalCodesCount = computed(() => {
	let total = 0;
	allCodes.value.forEach(item => {
		if (item.type === 'box') {
			total += item.productCodes?.length || 0;
		} else {
			total++;
		}
	});
	return total;
});

// 计算已扫的散件数量（实际产品数量）
const scannedSingleCount = computed(() => {
	let count = 0;

	// 统计直接扫描的散件
	allCodes.value.forEach(item => {
		if (item.type !== 'box' && scannedCodes.value.has(item.code)) {
			count++;
		}
	});

	// 统计箱内被单独扫描的产品码
	scannedCodes.value.forEach(code => {
		// 检查是否是箱内产品码
		for (const boxItem of allCodes.value) {
			if (
				boxItem.type === 'box' &&
				boxItem.productCodes &&
				boxItem.productCodes.includes(code)
			) {
				// 只有当箱码本身没有被扫描时，才计算箱内单独扫描的产品码
				if (!scannedCodes.value.has(boxItem.code)) {
					count++;
				}
				break;
			}
		}
	});

	return count;
});

// 计算已扫的整箱数量（实际产品数量）
const scannedBoxCount = computed(() => {
	let count = 0;
	allCodes.value.forEach(item => {
		if (item.type === 'box' && scannedCodes.value.has(item.code)) {
			// 如果箱码被扫描，计算箱内所有产品数量
			count += item.productCodes?.length || 0;
		}
	});
	return count;
});

// 计算是否所有码都已扫描
const isAllScanned = computed(() => {
	return scannedCount.value >= totalCodesCount.value && totalCodesCount.value > 0;
});

// 计算核验是否完成（用于确认收货按钮的禁用状态）
const isCheckComplete = computed(() => {
	return scannedCount.value >= totalCodesCount.value && totalCodesCount.value > 0;
});

// 计算进度百分比
const progressPercentage = computed(() => {
	if (totalCodesCount.value === 0) return 0;
	return Math.round((scannedCount.value / totalCodesCount.value) * 100);
});

// 进度条颜色
const progressColor = computed(() => {
	if (progressPercentage.value < 30) return '#f56c6c';
	if (progressPercentage.value < 70) return '#e6a23c';
	return '#67c23a';
});

// 处理码值搜索
function handleCodeSearch() {
	if (!codeSearchQuery.value) {
		filteredCodes.value = allCodes.value;
		activeCodeItems.value = []; // 清空展开状态
		return;
	}

	const query = codeSearchQuery.value.toLowerCase();
	const matchedBoxCodes: string[] = []; // 存储需要展开的箱码

	filteredCodes.value = allCodes.value.filter(item => {
		// 检查箱码本身是否匹配
		const codeMatches = item.code.toLowerCase().includes(query);

		// 检查产品名称是否匹配
		const nameMatches = item.productName && item.productName.toLowerCase().includes(query);

		// 检查箱内产品码是否匹配
		const productCodeMatches =
			item.productCodes &&
			item.productCodes.some((code: string) => code.toLowerCase().includes(query));

		// 如果箱内产品码匹配，记录这个箱码需要展开
		if (productCodeMatches && item.type === 'box') {
			matchedBoxCodes.push(item.code);
		}

		return codeMatches || nameMatches || productCodeMatches;
	});

	// 自动展开包含匹配产品码的箱码
	activeCodeItems.value = matchedBoxCodes;
}

// 音效播放函数
function playSuccessSound() {
	try {
		// 创建音频上下文
		const audioContext = new (window.AudioContext || (window as any).webkitAudioContext)();

		// 成功音效：高音调的双音调
		const oscillator1 = audioContext.createOscillator();
		const oscillator2 = audioContext.createOscillator();
		const gainNode = audioContext.createGain();

		oscillator1.connect(gainNode);
		oscillator2.connect(gainNode);
		gainNode.connect(audioContext.destination);

		// 设置频率
		oscillator1.frequency.setValueAtTime(800, audioContext.currentTime);
		oscillator1.frequency.setValueAtTime(1000, audioContext.currentTime + 0.1);

		oscillator2.frequency.setValueAtTime(600, audioContext.currentTime);
		oscillator2.frequency.setValueAtTime(800, audioContext.currentTime + 0.1);

		// 设置音量
		gainNode.gain.setValueAtTime(0.1, audioContext.currentTime);
		gainNode.gain.exponentialRampToValueAtTime(0.01, audioContext.currentTime + 0.2);

		// 播放
		oscillator1.start(audioContext.currentTime);
		oscillator1.stop(audioContext.currentTime + 0.2);
		oscillator2.start(audioContext.currentTime);
		oscillator2.stop(audioContext.currentTime + 0.2);
	} catch (error) {
		console.warn('播放成功音效失败:', error);
	}
}

function playErrorSound() {
	try {
		// 创建音频上下文
		const audioContext = new (window.AudioContext || (window as any).webkitAudioContext)();

		// 错误音效：低音调的单音调
		const oscillator = audioContext.createOscillator();
		const gainNode = audioContext.createGain();

		oscillator.connect(gainNode);
		gainNode.connect(audioContext.destination);

		// 设置频率（低音调）
		oscillator.frequency.setValueAtTime(300, audioContext.currentTime);
		oscillator.frequency.setValueAtTime(200, audioContext.currentTime + 0.15);

		// 设置音量
		gainNode.gain.setValueAtTime(0.1, audioContext.currentTime);
		gainNode.gain.exponentialRampToValueAtTime(0.01, audioContext.currentTime + 0.3);

		// 播放
		oscillator.start(audioContext.currentTime);
		oscillator.stop(audioContext.currentTime + 0.3);
	} catch (error) {
		console.warn('播放错误音效失败:', error);
	}
}

// 核验模式相关方法
function enterCheckMode() {
	isCheckMode.value = true;
	codeSearchQuery.value = '';
	filteredCodes.value = allCodes.value;
	ElMessage.success('已进入核验模式，请使用扫码枪扫描条码');
}

function exitCheckMode() {
	isCheckMode.value = false;
	lastScanResult.value = null;
	// 清空已扫描的记录
	scannedCodes.value.clear();
	ElMessage.info('已退出核验模式');
}

// 扫码处理
function handleScanCode() {
	if (!scanCodeInput.value.trim()) {
		ElMessage.warning('请输入条码');
		return;
	}

	handleScanResult(scanCodeInput.value.trim());
	scanCodeInput.value = '';
}

function handleScanResult(code: string) {
	// 检查是否已经扫过
	if (isCodeScanned(code)) {
		lastScanResult.value = {
			type: 'error',
			message: `条码 ${code} 已经核验过了`
		};
		playErrorSound();
		return;
	}

	// 检查条码是否在列表中
	let found = false;
	let scanMessage = '';

	// 检查是否是箱码
	for (const item of allCodes.value) {
		if (item.code === code && item.type === 'box') {
			found = true;
			const productCount = item.productCodes?.length || 0;
			scanMessage = `箱码 ${code} 核验成功，包含 ${productCount} 个产品`;
			break;
		}
	}

	// 如果不是箱码，检查是否是产品码
	if (!found) {
		for (const item of allCodes.value) {
			// 检查独立产品码
			if (item.code === code && item.type !== 'box') {
				found = true;
				scanMessage = `产品码 ${code} 核验成功`;
				break;
			}

			// 检查箱内产品码
			if (item.type === 'box' && item.productCodes && item.productCodes.includes(code)) {
				// 检查箱码是否已被扫描
				if (scannedCodes.value.has(item.code)) {
					lastScanResult.value = {
						type: 'error',
						message: `产品码 ${code} 所在箱码已核验，无需重复扫描`
					};
					playErrorSound();
					return;
				}
				found = true;
				scanMessage = `产品码 ${code} 核验成功`;
				break;
			}
		}
	}

	if (found) {
		scannedCodes.value.add(code);
		lastScanResult.value = {
			type: 'success',
			message: scanMessage
		};
		playSuccessSound();

		// 自动清除结果提示
		setTimeout(() => {
			lastScanResult.value = null;
		}, 3000);
	} else {
		lastScanResult.value = {
			type: 'error',
			message: `条码 ${code} 不在当前转运单中`
		};
		playErrorSound();
	}
}

function isCodeScanned(code: string): boolean {
	// 只检查直接扫描，不检查箱码间接扫描
	return scannedCodes.value.has(code);
}

// 异常上报
async function reportException() {
	try {
		const { value: reason } = await ElMessageBox.prompt('请描述遇到的异常情况', '异常上报', {
			confirmButtonText: '提交',
			cancelButtonText: '取消',
			inputPlaceholder: '请详细描述异常情况...',
			inputType: 'textarea',
			inputValidator: (value: string) => {
				if (!value || value.trim().length === 0) {
					return '异常描述不能为空';
				}
				if (value.trim().length < 5) {
					return '异常描述至少需要5个字符';
				}
				return true;
			}
		});

		if (reason) {
			ElMessage.info('正在提交异常上报...');

			// TODO: 调用异常上报API
			// await service.inventory.transfer.reportException({
			// 	transferId: currentTransfer.value?.id,
			// 	reason: reason.trim(),
			// 	reporterId: user.info?.id,
			// 	reporterName: user.info?.name,
			// 	scannedCodes: Array.from(scannedCodes.value)
			// });

			ElMessage.success('异常上报提交成功，我们会尽快处理');
		}
	} catch (error: any) {
		if (error !== 'cancel') {
			console.error('异常上报失败:', error);
			ElMessage.error(`异常上报失败: ${error.message || '请稍后重试'}`);
		}
	}
}

// 确认收货
async function confirmReceipt() {
	try {
		// 根据当前模式显示不同的确认信息
		const confirmMessage = isCheckMode.value
			? '所有条码已核验完成，是否确认收货？'
			: '是否确认收货？（未进行核验）';

		const result = await ElMessageBox.confirm(confirmMessage, '确认收货', {
			confirmButtonText: '确认收货',
			cancelButtonText: '取消',
			type: 'success'
		});

		if (result) {
			ElMessage.info('正在确认收货...');
			// 调用确认收货的API
			await service.inventory.transfer.confirmTransfer({
				id: currentTransfer.value?.id,
				scannedCodes: Array.from(scannedCodes.value),
				confirmerId: user.info?.id,
				confirmerName: user.info?.name,
				isVerified: isCheckMode.value && isCheckComplete.value
			});

			ElMessage.success('收货确认成功');

			// 关闭面板并刷新列表
			detailDrawerVisible.value = false;
			if (isCheckMode.value) {
				exitCheckMode();
			}
			Crud.value?.refresh();
		}
	} catch (error: any) {
		if (error !== 'cancel') {
			console.error('确认收货失败:', error);
			ElMessage.error(`确认收货失败: ${error.message || '请稍后重试'}`);
		}
	}
}

function exportTransferDetailExcel() {
	// 整理导出数据
	const rows: any[] = [];
	// 获取流转单基本信息
	const transferInfo = {
		流转单号: currentTransfer.value?.transferOrderNumber || '',
		原经销商: currentTransfer.value?.fromDealerName || '',
		目标经销商: currentTransfer.value?.toDealerName || ''
	};
	// 导出箱码和单独的产品码
	filteredCodes.value.forEach(item => {
		if (item.type === 'box') {
			// 箱码
			let productCount = 0;
			if (item.status === 1) {
				// 整包
				productCount = item.productCodes?.length || 0;
			} else {
				productCount = item.productCodes?.length || 0;
			}
			rows.push({
				...transferInfo,
				类型: '箱码',
				码值: item.code,
				产品名称: item.productName || '未知产品',
				来源: item.source === 'miduo' ? '米多' : '系统',
				箱状态: item.status === 1 ? '整包' : '拆包',
				产品数量: productCount
			});
		} else {
			// 单独的产品码
			rows.push({
				...transferInfo,
				类型: '产品码',
				码值: item.code,
				产品名称: item.productName || '未知产品',
				来源: item.source === 'miduo' ? '米多' : '系统',
				箱状态: '',
				产品数量: 1
			});
		}
	});
	if (rows.length === 0) {
		ElMessage.warning('没有可导出的扫码明细');
		return;
	}
	// 生成 worksheet
	const ws = XLSX.utils.json_to_sheet(rows);
	// 生成 workbook
	const wb = XLSX.utils.book_new();
	XLSX.utils.book_append_sheet(wb, ws, '扫码明细');
	// 文件名
	const fileName = `流转单扫码明细_${currentTransfer.value?.transferOrderNumber || ''}_${new Date().toLocaleDateString()}.xlsx`;
	XLSX.writeFile(wb, fileName);
	ElMessage.success('扫码明细已导出');
}
</script>

<style scoped>
/* ===== 核验模式样式 ===== */
.mode-switch-container {
	background: #ffffff;
	border: 1px solid #e5e7eb;
	border-radius: 12px;
	margin-bottom: 20px;
	overflow: hidden;
	box-shadow: 0 2px 8px rgba(0, 0, 0, 0.06);
}

.mode-switch-header {
	background: linear-gradient(135deg, #6366f1 0%, #8b5cf6 100%);
	color: white;
	padding: 16px 20px;
	display: flex;
	align-items: center;
	justify-content: space-between;
}

.mode-info {
	display: flex;
	align-items: center;
	gap: 12px;
}

.mode-icon {
	font-size: 18px;
	opacity: 0.9;
}

.mode-title {
	font-size: 16px;
	font-weight: 600;
}

.mode-tag {
	background: rgba(255, 255, 255, 0.2);
	border: 1px solid rgba(255, 255, 255, 0.3);
	color: white;
	font-weight: 500;
}

.mode-actions .el-button {
	border-color: rgba(255, 255, 255, 0.3);
	background: rgba(255, 255, 255, 0.1);
	color: white;
}

.mode-actions .el-button:hover {
	background: rgba(255, 255, 255, 0.2);
	border-color: rgba(255, 255, 255, 0.5);
}

/* 核验扫码区域 */
.check-scan-container {
	background: #f8fafc;
	border: 1px solid #e5e7eb;
	border-radius: 12px;
	padding: 20px;
	margin-bottom: 20px;
	box-shadow: 0 2px 8px rgba(0, 0, 0, 0.06);
}

.scan-input-section {
	margin-bottom: 20px;
}

.scan-input-wrapper {
	margin-bottom: 12px;
}

.scan-input {
	box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1);
}

.scan-input :deep(.el-input__wrapper) {
	border: 2px solid #e5e7eb;
	border-radius: 8px;
	transition: all 0.3s ease;
}

.scan-input :deep(.el-input__wrapper:hover) {
	border-color: #3b82f6;
}

.scan-input :deep(.el-input__wrapper.is-focus) {
	border-color: #3b82f6;
	box-shadow: 0 0 0 3px rgba(59, 130, 246, 0.1);
}

.scan-result {
	display: flex;
	align-items: center;
	gap: 8px;
	padding: 12px 16px;
	border-radius: 8px;
	font-size: 14px;
	font-weight: 500;
	transition: all 0.3s ease;
}

.scan-result.success {
	background: #f0f9ff;
	border: 1px solid #0ea5e9;
	color: #0c4a6e;
}

.scan-result.error {
	background: #fef2f2;
	border: 1px solid #f87171;
	color: #991b1b;
}

.result-text {
	flex: 1;
}

/* 核验进度区域 */
.check-progress-section {
	background: white;
	border: 1px solid #e5e7eb;
	border-radius: 8px;
	padding: 16px;
}

.progress-header {
	display: flex;
	align-items: center;
	justify-content: space-between;
	margin-bottom: 12px;
}

.progress-title {
	display: flex;
	align-items: center;
	gap: 8px;
	font-weight: 600;
	color: #374151;
}

.progress-summary {
	font-size: 14px;
	color: #6b7280;
	font-weight: 500;
}

.progress-bar-container {
	margin-bottom: 16px;
}

.stats-grid {
	display: grid;
	grid-template-columns: repeat(3, 1fr);
	gap: 16px;
}

.stat-item {
	text-align: center;
	padding: 12px;
	background: #f8fafc;
	border-radius: 8px;
	border: 1px solid #e5e7eb;
}

.stat-label {
	display: block;
	font-size: 12px;
	color: #6b7280;
	margin-bottom: 4px;
	font-weight: 500;
}

.stat-value {
	display: block;
	font-size: 16px;
	font-weight: 600;
}

.stat-value.single-count {
	color: #3b82f6;
}

.stat-value.box-count {
	color: #059669;
}

.stat-value.total-count {
	color: #dc2626;
}

/* 操作按钮区域 */
.progress-actions {
	margin-top: 16px;
	padding-top: 16px;
	border-top: 1px solid #e5e7eb;
	display: flex;
	gap: 12px;
	justify-content: center;
}

.progress-actions .el-button {
	flex: 1;
	font-weight: 600;
	border-radius: 8px;
	box-shadow: 0 2px 4px rgba(0, 0, 0, 0.1);
	transition: all 0.3s ease;
}

.progress-actions .el-button:hover {
	transform: translateY(-1px);
	box-shadow: 0 4px 8px rgba(0, 0, 0, 0.15);
}

/* 已核验状态样式 */
.verified-item {
	background: #f0fdf4 !important;
	border-color: #22c55e !important;
}

.verified-item :deep(.el-collapse-item__header) {
	background: #f0fdf4 !important;
	border-color: #22c55e !important;
}

.verified-code {
	color: #059669 !important;
	font-weight: 600 !important;
}

.verified-icon {
	color: #22c55e;
	font-size: 16px;
	margin-left: 8px;
}

.verified-code-item {
	background: #f0fdf4 !important;
	border-color: #22c55e !important;
}

.code-verified-icon {
	color: #22c55e;
	font-size: 12px;
	margin-left: 4px;
}

/* 底部操作按钮区域 */
.bottom-actions {
	position: sticky;
	bottom: 0;
	background: linear-gradient(135deg, #f8fafc 0%, #ffffff 100%);
	border: 1px solid #e5e7eb;
	border-radius: 12px;
	padding: 16px 20px;
	margin-top: 20px;
	display: flex;
	align-items: center;
	justify-content: space-between;
	box-shadow: 0 -2px 8px rgba(0, 0, 0, 0.1);
	backdrop-filter: blur(10px);
}

.action-info {
	flex: 1;
}

.progress-info {
	display: flex;
	align-items: center;
	gap: 12px;
}

.progress-text {
	font-size: 14px;
	color: #374151;
	font-weight: 500;
	white-space: nowrap;
}

.mini-progress {
	flex: 1;
	max-width: 200px;
}

.action-buttons {
	display: flex;
	gap: 12px;
}

.action-buttons .el-button {
	font-size: 16px;
	padding: 12px 24px;
	border-radius: 8px;
	font-weight: 600;
	box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1);
	transition: all 0.3s ease;
}

.action-buttons .el-button:hover {
	transform: translateY(-1px);
	box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
}

/* 详情面板样式 - 参考transferOut.vue */
.detail-drawer-content {
	padding: 20px;
	background: #f8fafc;
	min-height: 100%;
}

/* 信息卡片通用样式 */
.detail-drawer-content .info-card {
	background: #ffffff;
	border: 1px solid #e5e7eb;
	border-radius: 12px;
	overflow: hidden;
	box-shadow: 0 2px 8px rgba(0, 0, 0, 0.06);
	margin-bottom: 20px;
	transition: all 0.3s ease;
}

.detail-drawer-content .info-card:hover {
	box-shadow: 0 4px 16px rgba(0, 0, 0, 0.1);
	transform: translateY(-1px);
}

/* 卡片头部样式 */
.detail-drawer-content .card-header {
	background: linear-gradient(135deg, #4f46e5 0%, #7c3aed 100%);
	color: white;
	padding: 16px 20px;
	display: flex;
	align-items: center;
	justify-content: space-between;
	font-weight: 600;
	border-bottom: none;
}

.detail-drawer-content .header-icon {
	margin-right: 10px;
	font-size: 18px;
	opacity: 0.9;
}

.detail-drawer-content .header-title {
	font-size: 16px;
	font-weight: 600;
	flex: 1;
}

.detail-drawer-content .count-tag {
	margin-left: 12px;
	background: rgba(255, 255, 255, 0.2);
	border: 1px solid rgba(255, 255, 255, 0.3);
	color: white;
	font-weight: 500;
}

/* 卡片内容样式 */
.detail-drawer-content .card-content {
	padding: 20px;
}

/* 描述列表样式 */
.detail-drawer-content :deep(.el-descriptions__label) {
	font-weight: 600;
	color: #374151;
	font-size: 14px;
}

.detail-drawer-content .desc-value {
	color: #1f2937;
	font-size: 14px;
	font-weight: 500;
}

/* 表格容器样式 */
.table-container {
	border-radius: 8px;
	overflow: hidden;
	border: 1px solid #e5e7eb;
}

/* 表格内容样式 */
.detail-drawer-content .product-id {
	font-family: 'Monaco', 'Menlo', 'Ubuntu Mono', monospace;
	font-size: 13px;
	color: #6366f1;
	font-weight: 600;
	background: #f0f9ff;
	padding: 2px 6px;
	border-radius: 4px;
}

.detail-drawer-content .product-name {
	color: #374151;
	font-size: 14px;
	font-weight: 500;
}

/* 搜索容器样式 */
.search-container {
	margin-bottom: 16px;
}

.search-container :deep(.el-input) {
	border-radius: 8px;
}

.search-container :deep(.el-input__wrapper) {
	box-shadow: 0 1px 3px rgba(0, 0, 0, 0.1);
	border: 1px solid #e5e7eb;
	transition: all 0.2s ease;
}

.search-container :deep(.el-input__wrapper:hover) {
	border-color: #d1d5db;
	box-shadow: 0 2px 6px rgba(0, 0, 0, 0.1);
}

/* 码值列表容器样式 */
.code-list-container {
	overflow-y: auto;
	border-radius: 8px;
	border: 1px solid #e5e7eb;
	background: #fafbfc;
}

/* 折叠面板样式 */
.code-collapse {
	border: none;
	background: transparent;
}

.code-collapse :deep(.el-collapse-item) {
	margin: 8px;
	border-radius: 8px;
	overflow: hidden;
	background: white;
	border: 1px solid #e5e7eb;
}

.code-collapse :deep(.el-collapse-item__header) {
	background: #f8fafc;
	border: none;
	padding: 12px 16px;
	font-size: 14px;
	font-weight: 500;
	transition: all 0.2s ease;
}

.code-collapse :deep(.el-collapse-item__header:hover) {
	background: #f1f5f9;
}

.code-collapse :deep(.el-collapse-item__content) {
	padding: 16px;
	border: none;
	background: white;
}

/* 折叠标题样式 */
.collapse-title {
	display: flex;
	align-items: center;
	gap: 8px;
	width: 100%;
}

.status-tag {
	flex-shrink: 0;
	font-weight: 600;
}

.code-text {
	font-family: 'Monaco', 'Menlo', 'Ubuntu Mono', monospace;
	font-size: 13px;
	color: #1f2937;
	font-weight: 600;
	background: #f0f9ff;
	padding: 2px 6px;
	border-radius: 4px;
	flex-shrink: 0;
}

.product-name-text {
	color: #6b7280;
	font-size: 13px;
	flex: 1;
	margin-left: 8px;
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
	text-align: left;
}

.count-text {
	color: #059669;
	font-size: 12px;
	font-weight: 600;
	background: #d1fae5;
	padding: 2px 6px;
	border-radius: 4px;
	flex-shrink: 0;
	margin-left: 8px;
}

/* 折叠内容样式 */
.collapse-content {
	padding: 0;
}

.product-info {
	margin-bottom: 16px;
}

.product-codes {
	background: #f8fafc;
	padding: 12px;
	border-radius: 6px;
	border: 1px solid #e5e7eb;
}

.codes-title {
	margin: 0 0 12px 0;
	font-size: 14px;
	font-weight: 600;
	color: #374151;
}

.codes-grid {
	display: grid;
	grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
	gap: 8px;
}

.code-item {
	background: white;
	padding: 8px 12px;
	border-radius: 6px;
	border: 1px solid #e5e7eb;
	transition: all 0.2s ease;
	display: flex;
	align-items: center;
	justify-content: space-between;
}

.code-item:hover {
	border-color: #d1d5db;
	box-shadow: 0 1px 3px rgba(0, 0, 0, 0.1);
}

.normal-code {
	font-family: 'Monaco', 'Menlo', 'Ubuntu Mono', monospace;
	font-size: 12px;
	color: #374151;
	font-weight: 500;
}

.highlighted-code {
	font-family: 'Monaco', 'Menlo', 'Ubuntu Mono', monospace;
	font-size: 12px;
	color: #dc2626;
	font-weight: 600;
	background: #fef3c7;
	padding: 2px 4px;
	border-radius: 3px;
}

/* 单独产品码样式 */
.single-codes {
	margin-top: 12px;
}

.single-code-item {
	background: white;
	margin: 8px;
	border-radius: 8px;
	border: 1px solid #e5e7eb;
	transition: all 0.2s ease;
	overflow: hidden;
}

.single-code-item:hover {
	border-color: #d1d5db;
	box-shadow: 0 2px 6px rgba(0, 0, 0, 0.1);
}

.single-code-header {
	background: #f8fafc;
	padding: 12px 16px;
	border: none;
	font-size: 14px;
	font-weight: 500;
	transition: all 0.2s ease;
}

.single-code-header:hover {
	background: #f1f5f9;
}

/* 自定义滚动条 */
.code-list-container::-webkit-scrollbar {
	width: 6px;
}

.code-list-container::-webkit-scrollbar-track {
	background: #f1f5f9;
	border-radius: 3px;
}

.code-list-container::-webkit-scrollbar-thumb {
	background: #cbd5e1;
	border-radius: 3px;
	transition: background 0.2s ease;
}

.code-list-container::-webkit-scrollbar-thumb:hover {
	background: #94a3b8;
}

/* 物流信息弹窗样式 */
.logistics-dialog-container {
	display: flex;
	flex-direction: column;
	gap: 20px;
	max-height: 70vh;
}

.logistics-form-section {
	flex-shrink: 0;
}

.logistics-tracking-section {
	flex: 1;
	min-height: 0;
}

.form-card,
.tracking-card {
	border: 1px solid #e4e7ed;
	border-radius: 8px;
}

.card-header {
	display: flex;
	justify-content: space-between;
	align-items: center;
	font-weight: 600;
	color: #303133;
}

.form-actions {
	display: flex;
	gap: 12px;
	justify-content: flex-end;
	margin-top: 16px;
}

.tracking-content {
	max-height: 400px;
	overflow-y: auto;
}

.loading-state {
	display: flex;
	align-items: center;
	justify-content: center;
	gap: 8px;
	padding: 40px 20px;
	color: #909399;
}

.loading-icon {
	width: 16px;
	height: 16px;
	animation: rotate 2s linear infinite;
}

@keyframes rotate {
	from {
		transform: rotate(0deg);
	}
	to {
		transform: rotate(360deg);
	}
}

.empty-state {
	padding: 20px;
}

.tracking-timeline {
	padding: 16px 0;
}

.timeline-icon {
	width: 14px;
	height: 14px;
	color: #409eff;
}

.timeline-content {
	padding-left: 8px;
}

.timeline-desc {
	font-size: 14px;
	color: #303133;
	line-height: 1.5;
	margin-bottom: 4px;
}

.timeline-location {
	font-size: 12px;
	color: #909399;
}

/* Element Plus 时间线样式覆盖 */
.el-timeline-item__timestamp {
	font-size: 12px !important;
	color: #909399 !important;
}

.el-timeline-item__wrapper {
	padding-left: 28px !important;
}

.el-timeline-item__tail {
	left: 6px !important;
}

.el-timeline-item__node {
	left: 2px !important;
}

/* 响应式设计 */
@media (max-width: 1400px) {
	.detail-drawer-content {
		padding: 16px;
	}

	.detail-drawer-content .card-content {
		padding: 16px;
	}

	.codes-grid {
		grid-template-columns: repeat(auto-fill, minmax(180px, 1fr));
	}

	.stats-grid {
		grid-template-columns: repeat(3, 1fr);
		gap: 12px;
	}

	.check-scan-container {
		padding: 16px;
	}

	.bottom-actions {
		flex-direction: column;
		gap: 12px;
		text-align: center;
	}

	.action-info {
		width: 100%;
	}

	.progress-info {
		justify-content: center;
	}

	.logistics-dialog-container {
		max-height: 60vh;
	}

	.tracking-content {
		max-height: 300px;
	}
}
</style>
