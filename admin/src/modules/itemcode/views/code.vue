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

		<!-- 二维码弹窗 -->
		<el-dialog v-model="qrDialogVisible" title="二维码" width="400px" :destroy-on-close="true" align-center>
			<div class="qr-dialog-content" style="text-align: center;">
				<el-image
					v-if="qrDataUrl"
					:src="qrDataUrl"
					fit="contain"
					style="width: 280px; height: 280px;"
				/>
				<el-skeleton v-else :rows="1" animated style="width: 280px; height: 280px; margin: 0 auto;" />
				<div style="margin-top: 12px; color: #666; font-size: 14px;">
					{{ t('码值') }}：{{ qrCodeValue }}
				</div>
			</div>
			<template #footer>
				<el-button @click="qrDialogVisible = false">关闭</el-button>
				<el-button type="primary" @click="downloadQrCode">下载二维码</el-button>
			</template>
		</el-dialog>
	</cl-crud>
</template>

<script lang="ts" setup>
defineOptions({
	name: 'itemcode-code'
});

import { useCrud, useTable, useUpsert, useSearch } from '@cool-vue/crud';
import { useCool } from '/@/cool';
import { useI18n } from 'vue-i18n';
import { reactive, ref, onMounted, h } from 'vue';
import { useUserStore } from '../../base/store/user';
import { ElTag } from 'element-plus';
import QRCode from 'qrcode';

const { service } = useCool();
const { t } = useI18n();
const user = useUserStore();
// 非超管（仅服务部分品牌）不允许清空品牌筛选
const brandClearable = !user.info?.brandIds?.length;

// 当前选中的品牌（默认第一个服务品牌）
const selectedBrand = ref<number | undefined>(undefined);

// 品牌列表
const brandList = ref<any[]>([]);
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

// 二维码相关状态
const qrDialogVisible = ref(false);
const qrDataUrl = ref('');
const qrCodeValue = ref('');

/**
 * 显示二维码
 */
async function showQrCode(row: any) {
	qrCodeValue.value = row.codeValue;
	qrDataUrl.value = '';
	qrDialogVisible.value = true;

	try {
		// 调用后端获取二维码 URL
		const url: string = await service.itemcode.code.getQrUrl({
			code: row.codeValue
		});
		// 生成二维码图片
		qrDataUrl.value = await QRCode.toDataURL(url, {
			width: 280,
			margin: 2,
			color: {
				dark: '#333333',
				light: '#ffffff'
			}
		});
	} catch (error) {
		console.error('生成二维码失败:', error);
	}
}

/**
 * 下载二维码图片
 */
function downloadQrCode() {
	if (!qrDataUrl.value) return;
	const link = document.createElement('a');
	link.href = qrDataUrl.value;
	link.download = `二维码_${qrCodeValue.value}.png`;
	document.body.appendChild(link);
	link.click();
	document.body.removeChild(link);
}

// 选项
const options = reactive({
	type: [
		{ label: t('产品码'), value: 'product', type: 'success' },
		{ label: t('套盒码'), value: 'kit', type: 'warning' },
		{ label: t('米多码'), value: 'miduo', type: 'primary' }
	],
	status: [
		{ label: t('未使用'), value: 0, type: 'danger' },
		{ label: t('已绑定'), value: 1, type: 'success' },
		{ label: t('已装套盒'), value: 2, type: 'warning' }
	],
	transferStatus: [
		{ label: t('在仓库'), value: 0, type: 'success' },
		{ label: t('在途'), value: 1, type: 'warning' }
	],
	packStatus: [
		{ label: t('未收箱'), value: 0, type: 'danger' },
		{ label: t('已收箱'), value: 1, type: 'success' },
		{ label: t('已拆箱'), value: 2, type: 'warning' }
	],
	isInStore: [
		{ label: t('未到门店'), value: 0, type: 'danger' },
		{ label: t('已到门店'), value: 1, type: 'success' }
	],
	isSold: [
		{ label: t('未售出'), value: 0, type: 'danger' },
		{ label: t('已售出'), value: 1, type: 'success' }
	],
	isQualityIssue: [
		{ label: t('正常'), value: 0, type: 'success' },
		{ label: t('质量问题'), value: 1, type: 'danger' }
	]
});

// cl-upsert
const Upsert = useUpsert({
	items: [
		{
			label: t('码值'),
			prop: 'codeValue',
			component: { name: 'el-input', props: { clearable: true } },
			span: 12,
			required: true
		},
		{
			label: t('类型'),
			prop: 'type',
			component: { name: 'el-radio-group', options: options.type },
			value: 0,
			required: true
		},
		{
			label: t('状态'),
			prop: 'status',
			component: { name: 'el-radio-group', options: options.status },
			value: 0,
			required: true
		},
		{
			label: t('选择生成批次'),
			prop: 'batchId',
			component: { name: 'el-input', props: { clearable: true } },
			span: 12,
			required: true
		},
		{
			label: t('选择关联产品'),
			prop: 'productId',
			component: { name: 'el-input', props: { clearable: true } },
			span: 12
		},
		{
			label: t('关联产品名称'),
			prop: 'productName',
			component: { name: 'el-input', props: { clearable: true } },
			span: 12
		},
		{
			label: t('选择关联品牌'),
			prop: 'brandId',
			component: { name: 'el-input', props: { clearable: true } },
			span: 12,
			required: true
		},
		{
			label: t('关联品牌名称'),
			prop: 'brandName',
			component: { name: 'el-input', props: { clearable: true } },
			span: 12
		},
		{
			label: t('关联箱码'),
			prop: 'relatedBoxCode',
			component: { name: 'el-input', props: { clearable: true } },
			span: 12
		},
		// {
		// 	label: t('所含产品数量'),
		// 	prop: 'productQuantity',
		// 	component: { name: 'el-input', props: { clearable: true } },
		// 	span: 12,
		// 	required: true
		// },
		{
			label: t('元数据'),
			prop: 'metadata',
			component: { name: 'el-input', props: { clearable: true } },
			span: 12
		},
		{
			label: t('选择所在经销商'),
			prop: 'currentDealerId',
			component: { name: 'el-input', props: { clearable: true } },
			span: 12
		},
		{
			label: t('所在经销商名称'),
			prop: 'currentDealerName',
			component: { name: 'el-input', props: { clearable: true } },
			span: 12
		},
		{
			label: t('流转状态0在仓库'),
			prop: 'transferStatus',
			component: { name: 'el-input', props: { clearable: true } },
			span: 12,
			required: true
		},
		{
			label: t('打包状态0未打包'),
			prop: 'packStatus',
			component: { name: 'el-input', props: { clearable: true } },
			span: 12,
			required: true
		},
		{
			label: t('是否在门店'),
			prop: 'isInStore',
			component: { name: 'el-input', props: { clearable: true } },
			span: 12,
			required: true
		},
		{
			label: t('选择推荐人'),
			prop: 'recommenderId',
			component: { name: 'el-input', props: { clearable: true } },
			span: 12,
			required: true
		},
		{
			label: t('是否已售出'),
			prop: 'isSold',
			component: { name: 'el-input', props: { clearable: true } },
			span: 12,
			required: true
		}
	]
});

// cl-table
const Table = useTable({
	columns: [
		// { type: "selection" },
		{ label: t('码值'), prop: 'codeValue', minWidth: 120 },
		{ label: t('类型'), prop: 'type', minWidth: 120, dict: options.type },
		{
			label: t('状态'),
			prop: 'status',
			minWidth: 120,
			dict: options.status
		},
		{
			label: t('生成批次ID'),
			prop: 'batchId',
			minWidth: 120,
			formatter: row => row.batchId || '-'
		},
		{
			label: t('产品批次'),
			prop: 'batchNo',
			minWidth: 160,
			render(row: any) {
				if (!row.batchNo) {
					return '-';
				}
				const children = [h('span', {}, row.batchNo)];
				// 报告数量标记（0/空不展示）
				const cnt = Number(row.reportCount) || 0;
				if (cnt > 0) {
					children.push(
						h(
							ElTag,
							{ type: 'success', effect: 'light', size: 'small', style: 'margin-left:6px' },
							() => `${t('报告')} ${cnt}`
						)
					);
				}
				return h('div', { style: 'display:flex;align-items:center;' }, children);
			}
		},
		// { label: t("关联产品ID"), prop: "productId", minWidth: 120 },
		{
			label: t('品牌'),
			prop: 'brandName',
			minWidth: 120,
			formatter: row => row.brandName || '-'
		},
		{
			label: t('绑定产品'),
			prop: 'productName',
			minWidth: 120,
			formatter: row => row.productName || '-'
		},
		// { label: t("关联品牌ID"), prop: "brandId", minWidth: 120 },

		{
			label: t('关联箱码'),
			prop: 'relatedBoxCode',
			minWidth: 120,
			formatter: row => row.relatedBoxCode || '-'
		},
		// {
		// 	label: t('含产品数量'),
		// 	prop: 'productQuantity',
		// 	minWidth: 120,
		// 	formatter: row => row.productQuantity || '-'
		// },
		{
			label: t('所属套盒'),
			prop: 'parentCodeValue',
			minWidth: 120,
			formatter: row => row.parentCodeValue || '-'
		},
		{
			label: t('包含产品'),
			prop: 'attachmentCodeValues',
			minWidth: 120,
			formatter: row => row.attachmentCodeValues || '-'
		},
		// { label: t("元数据"), prop: "metadata", minWidth: 120 },
		// { label: t("所在经销商ID"), prop: "currentDealerId", minWidth: 120 },
		{
			label: t('当前位置'),
			prop: 'currentDealerName',
			minWidth: 120,
			formatter: row => row.currentDealerName || '-'
		},
		{
			label: t('流转状态'),
			prop: 'transferStatus',
			minWidth: 120,
			dict: options.transferStatus
		},
		{ label: t('是否到店'), prop: 'isInStore', minWidth: 120, dict: options.isInStore },
		// { label: t("推荐人ID"), prop: "recommenderId", minWidth: 120 },
		{ label: t('是否售出'), prop: 'isSold', minWidth: 120, dict: options.isSold },
		{
			label: t('是否质量问题'),
			prop: 'isQualityIssue',
			minWidth: 120,
			dict: options.isQualityIssue
		},
		{
			label: t('销毁状态'),
			prop: 'isDestroyed',
			minWidth: 110,
			render(row: any) {
				if (row.isDestroyed) {
					return h(ElTag, { type: 'danger', effect: 'plain', size: 'small' }, () =>
						t('已销毁')
					);
				}
				return '-';
			}
		},
		{
			label: t('销毁时间'),
			prop: 'destroyedTime',
			minWidth: 170,
			formatter: (row: any) => row.destroyedTime || '-'
		},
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
			align: 'left',
			headerAlign: 'left',
			buttons: [
				{
					label: t('二维码'),
					type: 'primary',
					size: 'small',
					onClick({ scope }) {
						showQrCode(scope.row);
					}
				}
			]
		}
	]
});

// cl-search
const Search = useSearch({
	items: [
		{
			label: t('所属品牌'),
			prop: 'brandId',
			component: {
				name: 'el-select',
				props: {
					clearable: brandClearable,
					filterable: true,
					placeholder: t('请选择品牌'),
					onChange(val: any) {
						selectedBrand.value = val;
						// 切换品牌后已选批次不再属于新品牌，清掉批次筛选
						Search.value?.setForm('productBatchId', undefined);
						// 与产品列表页一致：切换品牌后回到第 1 页，避免停留超出数据范围的页码
						refresh({ brandId: val, page: 1 });
					}
				},
				options: []
			},
			value: selectedBrand
		},
		{
			label: t('产品批次'),
			prop: 'productBatchId',
			component: {
				name: 'cl-select-table',
				props: {
					title: t('选择产品批次'),
					service: service.itemcode.productbatch,
					// 固定查询参数（函数形式：每次刷新取当前品牌），批次列表限定当前品牌下
					params: () => (selectedBrand.value ? { brandId: selectedBrand.value } : {}),
					columns: [
						{ label: t('批次号'), prop: 'batchNo', minWidth: 120 },
						{ label: t('产品名称'), prop: 'productName', minWidth: 140 },
						{ label: t('货号'), prop: 'catNumber', minWidth: 120 }
					],
					dict: { text: 'batchNo' },
					multiple: false,
					pickerType: 'text',
					placeholder: t('按产品批次筛选'),
					onChange() {
						// 选中/清空批次后按当前筛选刷新
						Crud.value?.refresh();
					}
				}
			}
		},
		{
			label: t('码值'),
			prop: 'codeValue',
			component: {
				name: 'el-input',
				props: {
					placeholder: t('请输入或扫码查询'),
					clearable: true,
					onChange(value) {
						if (value == '') {
							Crud.value?.refresh({
								codeValue: null
							});
						}
					}
				}
			}
		},
		{
			label: t('码类型'),
			prop: 'type',
			component: {
				name: 'cl-select',

				props: {
					placeholder: t('请选择码类型'),
					clearable: true,
					options: options.type
				}
			}
		},
		{
			label: t('销毁状态'),
			prop: 'isDestroyed',
			value: 'all',
			component: {
				name: 'cl-select',
				props: {
					placeholder: t('全部'),
					clearable: true,
					options: [
						{ label: t('全部'), value: 'all' },
						{ label: t('未销毁'), value: 0 },
						{ label: t('已销毁'), value: 1 }
					]
				}
			}
		}
	]
});

// cl-crud
const Crud = useCrud(
	{
		service: service.itemcode.code,

		// 当码装在套盒里时，流转状态、是否到店、是否售出、当前位置、关联箱码继承自套盒码
		onRefresh(params, { render, done }) {
			// 销毁状态筛选：'all'/为空 → 展示全部(含已销毁)；0 → 未销毁；1 → 已销毁
			const destroyed = params.isDestroyed;
			delete params.isDestroyed;
			if (destroyed === 0 || destroyed === 1) {
				params.isDestroyed = destroyed;
			} else {
				params.includeDestroyed = true;
			}

			service.itemcode.code.page(params).then((res: any) => {
				const list: any[] = Array.isArray(res) ? res : res.list || [];
				const pagination = Array.isArray(res) ? undefined : res.pagination;

				// 收集当前页所有不重复的父级套盒码
				const parentCodes = [
					...new Set(list.map((r) => r.parentCodeValue).filter(Boolean))
				] as string[];

				if (parentCodes.length > 0) {
					// 并行查询父级套盒码信息
					Promise.all(
						parentCodes.map((code) =>
							service.itemcode.code.getInfoByCode({ code }).catch(() => null)
						)
					).then((parentInfos) => {
						const parentMap: Record<string, any> = {};

						parentCodes.forEach((code, i) => {
							if (parentInfos[i]) {
								parentMap[code] = parentInfos[i];
							}
						});

						// 用父级数据覆盖子码的关联字段
						list.forEach((row: any) => {
							const parent = row.parentCodeValue
								? parentMap[row.parentCodeValue]
								: null;

							if (parent) {
								row.transferStatus = parent.transferStatus;
								row.isInStore = parent.isInStore;
								row.isSold = parent.isSold;
								row.currentDealerName = parent.currentDealerName;
								row.relatedBoxCode = parent.relatedBoxCode;
							}
						});

						render({ list, pagination });
						done();
					});
				} else {
					if (Array.isArray(res)) {
						render(list);
					} else {
						render(res);
					}

					done();
				}
			}).catch((err: any) => {
				console.error('加载码列表失败:', err);
				done();
			});
		}
	},
	(app) => {
		// 首次刷新延迟到 onMounted：先加载品牌列表并设置默认品牌，避免首屏不带 brandId 拉全量数据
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
	refresh({ brandId: selectedBrand.value });
});
</script>
