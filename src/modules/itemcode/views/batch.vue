<template>
	<cl-crud ref="Crud">
		<cl-row>
			<!-- 刷新按钮 -->
			<cl-refresh-btn />
			<!-- 新增按钮 -->
			<cl-add-btn />
			<!-- 删除按钮 -->
			<cl-flex1 />

			<!-- 条件搜索 -->
			<cl-search ref="Search" />
		</cl-row>

		<cl-row>
			<!-- 数据表格 -->
			<cl-table ref="Table">
				<!-- 移除自定义下载列，因为我们要隐藏直接下载链接 -->
			</cl-table>
		</cl-row>

		<cl-row>
			<cl-flex1 />
			<!-- 分页控件 -->
			<cl-pagination />
		</cl-row>

		<!-- 新增、编辑 -->
		<cl-upsert ref="Upsert" />

		<!-- 下载弹窗 -->
		<el-dialog v-model="downloadDialogVisible" title="下载码包" width="500px" :destroy-on-close="true">
			<div class="download-content">
				<div class="download-info">
					<el-descriptions :column="1" border>
						<el-descriptions-item label="批次ID">{{
							currentDownload?.id
						}}</el-descriptions-item>
						<el-descriptions-item label="品牌">{{
							currentDownload?.brandName
						}}</el-descriptions-item>
						<el-descriptions-item label="生成数量">{{
							currentDownload?.generateQuantity
						}}</el-descriptions-item>
						<el-descriptions-item label="文件密码">
							<div class="password-section">
								<el-input :value="currentDownload?.password || ''" readonly>
									<template #append>
										<el-button @click="copyPassword" type="primary">复制密码</el-button>
									</template>
								</el-input>
							</div>
						</el-descriptions-item>
					</el-descriptions>
				</div>

				<div class="download-actions">
					<el-alert
title="下载提示" type="info" :closable="false" description="请先复制密码，然后点击下载按钮。下载的压缩包需要使用密码解压。"
						show-icon>
					</el-alert>
					<div class="download-buttons">
						<a class="download-button" :href="currentDownload.excelPath" target="_blank" download>
							📦 下载码包
						</a>
					</div>
				</div>
			</div>
		</el-dialog>
	</cl-crud>
</template>

<script lang="ts" setup>
defineOptions({
	name: 'item-code-batch'
});

import { useCrud, useTable, useUpsert, useSearch } from '@cool-vue/crud';
import { useCool } from '/@/cool';
import { useI18n } from 'vue-i18n';
import { ElMessage, ElLoading, ElMessageBox } from 'element-plus';
import { ref, onMounted } from 'vue';
import dayjs from 'dayjs';
import { useUserStore } from '../../base/store/user';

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

// 添加进度状态变量
const generating = ref(false);
const generateProgress = ref(0);

// 下载相关状态变量
const downloadDialogVisible = ref(false);
const downloading = ref(false);
const currentDownload = ref<any>(null);

// cl-upsert
const Upsert = useUpsert({
	items: [
		{
			label: t('关联品牌'),
			prop: 'brandId',
			component: {
				name: 'el-select',
				props: {
					clearable: true,
					placeholder: t('请选择品牌'),
					filterable: true,
					remote: true,
					remoteMethod: (keyword: string) => {
						// 远程搜索方法
						service.brand.brand
							.page({
								page: 1,
								size: 10,
								...(keyword ? { name: keyword } : {})
							})
							.then((res: any) => {
								// 设置选项
								if (res?.list) {
									Upsert.value?.setOptions(
										'brandId',
										res.list.map((item: any) => ({
											label: item.name,
											value: item.id
										}))
									);
								}
							});
					}
				},
				options: []
			},
			required: true,
			rules: [{ required: true, message: t('请选择关联品牌'), trigger: 'change' }]
		},
		// {
		// 	label: t("码类型"),
		// 	prop: "type",
		// 	component: {
		// 		name: "el-radio-group",
		// 		props: {
		// 			onChange(val: string) {
		// 				// 根据选择的类型更新示意文本
		// 				let description = "";
		// 				if (val === 'product') {
		// 					description = "产品码示例：A2410000000019 (品牌1位+年周4位+序列号6位+校验码1位)";
		// 				}
		// 				// 更新示意文本字段
		// 				Upsert.value?.setForm("typeDescription", description);
		// 			}
		// 		},
		// 		options: [
		// 			{ label: t("产品码"), value: 'product' },
		// 			// { label: t("套盒码"), value: 'kit' },
		// 			// { label: t("箱码"), value: 'box' },
		// 		],
		// 		value: 'product'
		// 	},
		// 	value: 'product', // 默认选择产品码
		// 	required: true,
		// },
		{
			label: t('生码数量(1-99999)'),
			prop: 'generateQuantity',
			component: {
				name: 'el-input-number',
				props: {
					min: 1,
					max: 99999,
					step: 100,
					stepStrictly: false,
					placeholder: t('请输入生码数量(1-99999)')
				}
			},
			value: 100, // 设置默认值
			rules: [
				{
					validator: (rule: any, value: number, callback: any) => {
						if (value < 1) {
							callback(new Error(t('生码数量不能小于1')));
						} else if (value > 99999) {
							callback(new Error(t('生码数量不能超过99999')));
						} else {
							callback();
						}
					},
					trigger: 'change'
				}
			]
		},
		{
			label: t('示意文本'),
			prop: 'typeDescription',
			component: {
				name: 'el-input',
				props: {
					type: 'text',
					rows: 3,
					readonly: true,
					placeholder: '示例：G000001K (品牌1位+序列号6位+校验码1位)'
				}
			},
			value: '示例：G000001K (品牌1位+序列号6位+校验码1位)' // 默认值
		},
		// 添加进度条组件（仅在生成过程中显示）
		{
			label: t('生成进度'),
			prop: 'progress',
			component: {
				name: 'el-progress',
				props: {
					percentage: generateProgress,
					striped: true,
					stripedFlow: true,
					textInside: true
				}
			},
			hidden() {
				return !generating.value;
			}
		}
	],
	onOpen() {
		// 重置进度状态
		generating.value = false;
		generateProgress.value = 0;
	},
	onSubmit(data, { done, next }) {
		console.log(data);
		// 拦截默认表单提交
		return new Promise((resolve, reject) => {
			if (data.generateQuantity > 99999) {
				ElMessage.warning('为了保证系统稳定，单次生码数量不能超过99999');
				reject('生码数量不能超过99999');
				return;
			}

			// 弹出确认框
			ElMessageBox.confirm(
				`确定要生成${data.generateQuantity}个码吗？生成后批次数据不可更改。`,
				'确认生成',
				{
					confirmButtonText: '确认生成',
					cancelButtonText: '取消',
					type: 'warning'
				}
			)
				.then(() => {
					// 调用服务创建批次
					service.itemcode.batch
						.add(data)
						.then(res => {
							ElMessage.success('批次创建成功，系统将在后台生成码包');
							// 关闭表单并刷新列表
							resolve(res);
							Upsert.value?.close();
							refresh();
						})
						.catch(err => {
							reject(err);
						});
				})
				.catch(() => {
					// 用户取消操作
					done();
					reject('用户取消操作');
				});
		});
	}
});

// cl-table
const Table = useTable({
	contextMenu: [],
	columns: [
		{ type: 'selection' },
		{ label: t('批次'), prop: 'id', minWidth: 120 },
		{ label: t('操作人'), prop: 'operatorName', minWidth: 120 },
		{ label: t('品牌'), prop: 'brandName', minWidth: 120 },
		// {
		// 	label: t("码类型"),
		// 	prop: "type",
		// 	minWidth: 120,
		// 	dict: [{ label: t("产品码"), value: "product" }, { label: t("套盒"), value: "kit" }, { label: t("箱码"), value: "box" }]
		// },
		{ label: t('生码数量'), prop: 'generateQuantity', minWidth: 120 },
		{ label: t('未收箱码数'), prop: 'unusedCount', minWidth: 120 },
		{ label: t('已装套盒码数'), prop: 'attachedCount', minWidth: 120 },
		{ label: t('已收箱码数'), prop: 'usedCount', minWidth: 120 },
		{
			label: t('状态'),
			prop: 'status',
			minWidth: 100,
			dict: [
				{ label: t('生成中'), value: 0, type: 'warning' },
				{ label: t('已完成'), value: 1, type: 'success' },
				{ label: t('生成失败'), value: 2, type: 'danger' }
			]
		},
		{
			label: t('使用率'),
			prop: 'useRate',
			minWidth: 120,
			formatter(row) {
				if (row.generateQuantity > 0) {
					const rate = (
						(row.usedCount / (row.generateQuantity - row.attachedCount)) *
						100
					).toFixed(2);
					return `${rate}%`;
				}
				return '0%';
			}
		},
		{
			label: t('生成时间'),
			prop: 'generateTime',
			minWidth: 170,
			sortable: 'custom',
			component: { name: 'cl-date-text' }
		},
		{
			label: t('最近下载'),
			prop: 'downloadTime',
			minWidth: 170,

			formatter(row) {
				return row.downloadTime
					? dayjs(row.downloadTime).format('YYYY-MM-DD HH:mm:ss')
					: '未下载';
			}
		},
		{
			type: 'op',
			align: 'left',
			headerAlign: 'left',
			buttons({ scope }) {
				return [
					{
						label: t('下载码包'),
						type: 'primary',
						props: {
							disabled: scope.row.status !== 1
						},
						onClick({ scope }) {
							openDownloadDialog(scope.row);
						}
					}
					// {
					// 	label: t("复制密码"),
					// 	type: "primary",
					// 	props: {
					// 		disabled: scope.row.status !== 1,
					// 	},
					// 	onClick({ scope }) {
					// 		navigator.clipboard.writeText(scope.row.password);
					// 		ElMessage.success(t("复制密码成功"));
					// 	}
					// }
				];
			}
		}
	]
});

// cl-search
const Search = useSearch({
	items: [
		{
			label: t('品牌'),
			prop: 'brandId',
			component: {
				name: 'el-select',
				props: {
					clearable: brandClearable,
					placeholder: t('请选择品牌'),
					onChange(value) {
						selectedBrand.value = value;
						Crud.value?.refresh({ brandId: value });
					},
				},
				options: []
			},
			value: selectedBrand
		},
		{
			label: t('状态'),
			prop: 'status',
			component: {
				name: 'el-select',
				props: {
					clearable: true,
					placeholder: t('请选择状态'),
					onChange(value) {
						Crud.value?.refresh({ status: value });
					},
				},
				options: [
					{ label: t('生成中'), value: 0 },
					{ label: t('已完成'), value: 1 },
					{ label: t('生成失败'), value: 2 }
				]
			}
		},
		{
			label: t('时间'),
			prop: 'generateTime',
			component: {
				name: 'el-date-picker',
				props: {
					type: 'daterange',
					rangeSeparator: '至',
					startPlaceholder: t('开始日期'),
					endPlaceholder: t('结束日期'),
					format: 'YYYY-MM-DD',
					valueFormat: 'YYYY-MM-DD',
					onChange(value) {
						if (!value) {
							Crud.value?.refresh({ generateTime: null });;
						}

					},
				}
			}
		}
	],
});

// cl-crud
const Crud = useCrud(
	{
		service: service.itemcode.batch,
		permission: {
			update: false // 禁用更新权限
		},
		dict: {
			label: {
				add: '生码'
			}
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

// 复制密码
const copyPassword = () => {
	if (currentDownload.value?.password) {
		navigator.clipboard.writeText(currentDownload.value.password);
		ElMessage.success('密码复制成功');
	}
};

// 打开下载弹窗
const openDownloadDialog = async (row: any) => {
	try {
		// 调用后端记录下载行为
		await service.itemcode.batch.download({
			id: row.id
		});

		// 设置当前下载信息
		currentDownload.value = row;

		// 显示下载弹窗
		downloadDialogVisible.value = true;

		ElMessage.success('下载记录已保存');
	} catch (error: any) {
		ElMessage.error(error.message || '记录下载失败');
	}
};

// 实际下载文件
const actualDownload = () => {
	if (currentDownload.value?.excelUrl) {
		downloading.value = true;

		// 创建下载链接
		const link = document.createElement('a');
		link.href = currentDownload.value.excelUrl;
		link.download = `码包_${currentDownload.value.brandName}_${currentDownload.value.id}.zip`;
		link.target = '_blank';

		// 触发下载
		document.body.appendChild(link);
		link.click();
		document.body.removeChild(link);

		// 延迟重置下载状态
		setTimeout(() => {
			downloading.value = false;
			downloadDialogVisible.value = false;
		}, 1000);

		ElMessage.success('下载已开始');
	}
};
</script>

<style lang="scss" scoped>
.download-content {
	.download-info {
		margin-bottom: 20px;
	}

	.password-section {
		.el-input {
			font-family: 'Courier New', monospace;
		}
	}

	.download-actions {
		.el-alert {
			margin-bottom: 20px;
		}

		.download-buttons {
			text-align: center;

			.download-button {
				color: #409eff;
				text-decoration: none;
				font-size: 16px;
				font-weight: bold;
				cursor: pointer;

				&:hover {
					color: #366eff;
				}
			}
		}
	}
}
</style>
