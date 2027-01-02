<template>
	<cl-crud ref="Crud">
		<cl-row>
			<!-- 刷新按钮 -->
			<cl-refresh-btn />
				<!-- 新增按钮 -->
				<!-- <cl-add-btn /> -->
			<!-- 导入按钮 -->
			<cl-import-btn
	ref="importRef" template="/美容师导入模板.xlsx" :on-config="onImportConfig"
				:on-submit="onImportSubmit" />
			<!-- 导出按钮 -->
			<cl-export-btn :columns="Table?.columns" />
			<!-- 同步经销商ID按钮 -->
			<el-button type="warning" @click="syncDealerId" :loading="syncLoading">
				<cl-icon name="el-icon-refresh" />
				同步经销商ID
			</el-button>
			<cl-flex1 />
			<!-- 条件搜索 -->
			<cl-search ref="Search" />
		</cl-row>

		<cl-row>
			<!-- 数据表格 -->
			<cl-table ref="Table">
				<template #column-dealerId="{ scope }">
					<el-tag :type="scope.row.dealerId ? 'success' : 'warning'" size="small">
						{{ scope.row.dealerId ? '已同步' : '未同步' }}
					</el-tag>
				</template>
				<template #column-boundUserId="{ scope }">
					<el-tag :type="scope.row.boundUserId ? 'success' : 'info'" size="small">
						{{ scope.row.boundUserId ? '已关联' : '未关联' }}
					</el-tag>
				</template>
				<template #column-storeTitle="{ scope }">
				<el-tag v-if="scope.row.storeTitle" type="success" size="small">
					{{ scope.row.storeTitle }}
				</el-tag>
				<el-tag v-else type="info" size="small">待指认</el-tag>
			</template>
			<template #column-adminUsername="{ scope }">
					<template v-if="scope.row.adminUsername">
						<el-tag type="success" size="small">{{ scope.row.adminUsername }}</el-tag>
						<span v-if="scope.row.adminName" class="admin-name-text">{{ scope.row.adminName }}</span>
					</template>
					<el-tag v-else type="info" size="small">未关联</el-tag>
				</template>
			</cl-table>
		</cl-row>

		<cl-row>
			<cl-flex1 />
			<!-- 分页控件 -->
			<cl-pagination />
		</cl-row>

		<!-- 新增、编辑 -->
		<cl-upsert ref="Upsert" />

		<!-- 指认员工端账号：列出同手机号的启用管理员账号 -->
		<el-dialog v-model="bindDialogVisible" :title="`指认员工端账号（${bindRow?.name || ''} / ${bindRow?.phone || ''}）`" width="560px">
			<el-empty v-if="bindCandidates.length === 0" description="该手机号暂无管理员账号，可让员工直接登录员工端自动建号" />
			<template v-else>
				<div v-for="item in bindCandidates" :key="item.id" class="bind-candidate-row">
					<div class="bind-candidate-info">
						<div class="bind-candidate-name">{{ item.name || item.username }}</div>
						<div class="bind-candidate-sub">{{ item.dealerName || '未挂经销商' }}（{{ item.username }}）</div>
					</div>
					<el-tag v-if="item.bound" type="success" size="small">当前关联</el-tag>
					<el-button v-else type="primary" size="small" @click="doBind(item)">指认</el-button>
				</div>
			</template>
		</el-dialog>

		<!-- 门店归属变更历史 -->
		<el-dialog v-model="storeHistoryDlg.visible" :title="`门店归属历史（${storeHistoryDlg.expertName}）`" width="780px">
			<el-table :data="storeHistoryDlg.list" v-loading="storeHistoryDlg.loading" size="small" max-height="420">
				<el-table-column label="时间" prop="createdAt" min-width="160" />
				<el-table-column label="动作" prop="action" min-width="110">
					<template #default="{ row }">{{ storeHistoryActionText(row.action) }}</template>
				</el-table-column>
				<el-table-column label="变更前门店" min-width="150">
					<template #default="{ row }">{{ row.fromStoreName || (row.fromStoreId ? `#${row.fromStoreId}` : '-') }}</template>
				</el-table-column>
				<el-table-column label="变更后门店" min-width="150">
					<template #default="{ row }">{{ row.toStoreName || (row.toStoreId ? `#${row.toStoreId}` : '-') }}</template>
				</el-table-column>
				<el-table-column label="操作人" min-width="110">
					<template #default="{ row }">{{ row.operatorName || row.operatorId || '-' }}</template>
				</el-table-column>
			</el-table>
		</el-dialog>
	</cl-crud>
</template>

<script lang="ts" setup>
defineOptions({
	name: "user-old-saler",
});

import { useCrud, useTable, useUpsert, useSearch } from "@cool-vue/crud";
import { useCool } from "/@/cool";
import { useI18n } from "vue-i18n";
import { ElMessage } from 'element-plus';
import { ref, computed, onMounted, reactive } from 'vue';
import * as XLSX from 'xlsx';
import { useUserStore } from '/@/modules/base/store/user';
import StoreSelect from '../components/store-select.vue';

const { service } = useCool();
const { t } = useI18n();
const user = useUserStore();

// 品牌列表
const brandList = ref<any[]>([]);
const selectedBrand = ref<number | undefined>(undefined);

/**
 * 解析当前管理员的品牌权限为数字数组
 * brandIds 可能为 string[]（TypeORM simple-array 已解析）或原始字符串
 */
function getAdminBrandIds(): number[] {
	const raw = user.info?.brandIds;
	if (!raw) return [];
	if (Array.isArray(raw)) {
		return raw.map(Number).filter(id => Number.isFinite(id));
	}
	if (typeof raw === 'string') {
		return raw.split(',').map(s => Number(s.trim())).filter(id => Number.isFinite(id));
	}
	return [];
}

/**
 * 构建品牌下拉选项，按当前管理员品牌权限过滤
 * 超管 / 未配置 brandIds → 全部品牌
 */
function buildBrandOptions() {
	const ids = getAdminBrandIds();
	const opts = brandList.value.map((x: any) => ({
		label: x.name,
		value: x.id
	}));
	if (ids.length === 0) return opts;
	return opts.filter((x: any) => ids.includes(Number(x.value)));
}

// 导入相关
const importRef = ref();

// 同步经销商ID相关
const syncLoading = ref(false);

// ===== 指认员工端账号 =====
const bindDialogVisible = ref(false);
const bindRow = ref<any>(null);
const bindCandidates = ref<any[]>([]);

async function openBindDialog(row: any) {
	bindRow.value = row;
	bindCandidates.value = [];
	bindDialogVisible.value = true;
	try {
		bindCandidates.value = (await service.user.expert.bindCandidates({ id: row.id })) || [];
	} catch (error: any) {
		ElMessage.error(`查询可指认账号失败: ${error.message || "请稍后重试"}`);
	}
}

async function doBind(item: any) {
	try {
		await service.user.expert.bindAdminUser({ id: bindRow.value.id, adminUserId: item.id });
		ElMessage.success("已指认，员工下次登录即生效");
		bindDialogVisible.value = false;
		refresh();
	} catch (error: any) {
		ElMessage.error(error.message || "指认失败");
	}
}

// 经销商列表
const dealerList = ref<any[]>([]);
const dealerLoading = ref(false);

// 门店归属变更历史
const storeHistoryDlg = reactive({
	visible: false,
	loading: false,
	expertName: '',
	list: [] as any[],
});

function storeHistoryActionText(action: string) {
	const map: Record<string, string> = {
		INIT: '建档',
		OFFBOARD_MIGRATE: '离职态迁移',
		REHIRE: '再入职',
	};
	return map[action] || action || '-';
}

async function openStoreHistory(row: any) {
	storeHistoryDlg.visible = true;
	storeHistoryDlg.expertName = row?.name || '';
	storeHistoryDlg.list = [];
	storeHistoryDlg.loading = true;
	try {
		storeHistoryDlg.list =
			(await (service.user.expert as any).storeHistory({ expertId: row?.id })) || [];
	} catch (err: any) {
		ElMessage.error(err?.message || '获取门店历史失败');
	} finally {
		storeHistoryDlg.loading = false;
	}
}

// cl-upsert
const Upsert = useUpsert({
	items: [
		{
			label: t("姓名"),
			prop: "name",
			component: { name: "el-input", props: { clearable: true, placeholder: "请输入美容师姓名" } },
			span: 12,
			required: true,
		},
		{
			label: t("手机号"),
			prop: "phone",
			component: { name: "el-input", props: { clearable: true, placeholder: "请输入手机号" } },
			span: 12,
			required: true,
			rules: [
				{ required: true, message: "手机号不能为空" },
				{ pattern: /^1[3-9]\d{9}$/, message: "手机号格式不正确" }
			]
		},
		{
			label: t("所属门店"),
			prop: "dealerId",
			component: { vm: StoreSelect },
			span: 24,
			required: true,
		},
		{
			// 门店归属确认:按门店查美容师的权威口径(design §6);
			// 回填 SQL 同名多匹配不中的行在此人工指认
			label: t("归属门店"),
			prop: "storeId",
			component: { vm: StoreSelect },
			span: 24,
		}
	],
});

// cl-table
const Table = useTable({
	columns: [
		{ type: "selection" },
		{ label: t("编号"), prop: "salerCode", minWidth: 120 },
		{ label: t("姓名"), prop: "name", minWidth: 120 },
		{ label: t("手机号"), prop: "phone", minWidth: 120 },
		{ label: t("地区"), prop: "area", minWidth: 120 },
		{ label: t("详细地址"), prop: "address", minWidth: 120 },
		{ label: t("所属门店"), prop: "storeName", minWidth: 120 },
		{ label: t("归属门店"), prop: "storeTitle", minWidth: 130 },
		{ label: t("微信关联"), prop: "boundUserId", minWidth: 110 },
		{ label: t("员工端账号"), prop: "adminUsername", minWidth: 140 },
		{
			label: t("同步状态"),
			prop: "dealerId",
			minWidth: 100
		},
		{ label: t("帐号状态"), prop: "status", minWidth: 120, component: { name: "cl-switch" } },
		{ label: t("创建方式"), prop: "createType", minWidth: 120 },
		{ label: t("创建人"), prop: "createBy", minWidth: 120 },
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
			align: "left",
			headerAlign: "left",
			buttons: [
				{
					label: "门店历史",
					onClick: ({ scope }: any) => openStoreHistory(scope.row)
				},
				{
					label: "指认账号",
					onClick: ({ scope }: any) => openBindDialog(scope.row)
				},
				"delete"
			]
		},
	],
});
const dealerOptions = computed(() => dealerList.value.map(d => ({ label: d.name, value: d.id })));
// cl-search
const Search = useSearch({
	items: [
		{
			label: t("同步状态"),
			prop: "syncStatus",
			component: {
				name: "el-select",
				props: {
					clearable: true,
					placeholder: "同步状态",
					onChange(val: any) {
						refresh({ syncStatus: val || undefined });
					}
				},
				options: [
					{ label: "全部", value: "" },
					{ label: "已同步", value: "synced" },
					{ label: "未同步", value: "unsynced" }
				]
			}
		},
		{
			label: t("品牌"),
			prop: "brandId",
			value: selectedBrand,
			component: {
				name: "el-select",
				props: {
					clearable: true,
					filterable: true,
					placeholder: "请选择品牌",
					onChange(val: any) {
						selectedBrand.value = val || undefined;
						refresh({ brandId: val || undefined });
					}
				},
				options: []
			}
		},
		{
			label: t("姓名"),
			prop: "name",
			component: {
				name: "el-input", props: {
					clearable: true, placeholder: "请输入姓名", onChange(value) {
						if (!value)
							Crud.value?.refresh({ name: null });
					},
				}
			}
		},
		{
			label: t("手机号"),
			prop: "phone",
			component: {
				name: "el-input", props: {
					clearable: true, placeholder: "请输入手机号", onChange(value) {
						if (!value)
							Crud.value?.refresh({ phone: null });
					}
				}
			}
		},
		{
			label: t("经销商"),
			prop: "keyWord",
			component: {
				name: "el-input", props: {
					clearable: true, placeholder: "请输入经销商名称", onChange(value) {
						if (!value)
							Crud.value?.refresh({ keyWord: null });
					}
				}
			}
		},
		{
			// 归属门店过滤:storeId 精确匹配(回填/指认后的按门店查美容师)
			label: t("归属门店"),
			prop: "storeId",
			component: { vm: StoreSelect },
		}
	]
});

// cl-crud
const Crud = useCrud(
	{
		service: service.user.expert,
	},
	(app) => {
		app.refresh();
	},
);

// 刷新
function refresh(params?: any) {
	Crud.value?.refresh(params);
}

// 同步经销商ID
async function syncDealerId() {
	try {
		syncLoading.value = true;
		ElMessage.info('正在同步经销商ID...');

		const res = await service.user.expert.syncDealerId()

		if (res.successCount > 0) {
			ElMessage.success(res.message);
			refresh(); // 刷新列表
		} else {
			ElMessage.warning(res.message);
		}

		// 如果有失败的记录，显示详细信息
		if (res.failList && res.failList.length > 0) {
			console.warn('同步失败的记录:', res.failList);
		}

	} catch (error: any) {
		console.error('同步经销商ID失败:', error);
		ElMessage.error(`同步失败: ${error.message || '请检查网络连接'}`);
	} finally {
		syncLoading.value = false;
	}
}

// 导入配置
function onImportConfig(Form: ClForm.Ref) {
	return [
		{
			label: "导入说明",
			component: {
				name: "el-alert",
				props: {
					type: "info",
					showIcon: true,
					closable: false,
					title: "请按照模板格式填写美容师数据，确保必填字段不为空；所属门店须为\"门店名称-门店编号\"格式（如\"美诺-D-HuB-012\"），否则无法匹配门店"
				}
			}
		}
	];
}

// 导入数据处理
async function onImportSubmit(data: any, { done, close }) {
	console.log('老销售员导入数据:', data);

	try {
		// 数据验证和处理（rowNo = Excel 行号，首行为表头）
		const processedData = data.list.map((item: any, index: number) => {
			const processed = {
				rowNo: index + 2,
				salerCode: (item['编号ID'] || item.salerCode || '').toString().trim(),
				name: (item['姓名'] || item.name || '').toString().trim(),
				nickName: (item['微信昵称'] || item.nickName || '').toString().trim(),
				phone: (item['手机号'] || item.phone || '').toString().trim(),
				area: (item['地区'] || item.area || '').toString().trim(),
				address: (item['详细地址'] || item.address || '').toString().trim(),
				dealerName: (item['所属经销商'] || item.dealerName || '').toString().trim(),
				storeName: (item['所属门店'] || item.storeName || '').toString().trim(),
				status: (item['帐号状态'] === '正常' || item.status === '正常') ? 1 : 0,
				applyTime: (item['申请时间'] || item.applyTime || '').toString().trim(),
				auditTime: (item['审核时间'] || item.auditTime || '').toString().trim(),
				points: parseInt(item['导购积分'] || item.points || '0'),
				createType: (item['创建方式'] || item.createType || '导入').toString().trim(),
				createBy: (item['创建人/邀请人'] || item.createBy || '系统导入').toString().trim()
			};

			return processed;
		});

		if (!processedData || processedData.length === 0) {
			ElMessage.warning('没有要导入的数据');
			done();
			return;
		}

		// ===== 前端预校验：格式类错误直接进失败清单，不发请求 =====
		const failList: { row: number; name: string; phone: string; reason: string }[] = [];
		const seenPhones = new Map<string, number>();
		const seenCodes = new Map<string, number>();
		const validRows: any[] = [];
		for (let i = 0; i < processedData.length; i++) {
			const item = processedData[i];
			const { rowNo, name, phone, salerCode, storeName } = item;
			if (!name) {
				failList.push({ row: rowNo, name, phone, reason: '姓名不能为空' });
				continue;
			}
			if (!phone) {
				failList.push({ row: rowNo, name, phone, reason: '手机号不能为空' });
				continue;
			}
			if (!/^1[3-9]\d{9}$/.test(phone)) {
				failList.push({ row: rowNo, name, phone, reason: `手机号格式不正确（${phone}）` });
				continue;
			}
			// 所属门店须为"门店名称-门店编号"格式，否则后端无法精确匹配门店
			if (!storeName) {
				failList.push({ row: rowNo, name, phone, reason: '所属门店不能为空' });
				continue;
			}
			if (!storeName.includes('-')) {
				failList.push({ row: rowNo, name, phone, reason: `所属门店格式不正确（${storeName}），须为"门店名称-门店编号"，如"美诺-D-HuB-012"` });
				continue;
			}
			if (seenPhones.has(phone)) {
				failList.push({ row: rowNo, name, phone, reason: `手机号与第${seenPhones.get(phone)}行重复` });
				continue;
			}
			if (salerCode && seenCodes.has(salerCode)) {
				failList.push({ row: rowNo, name, phone, reason: `编号与第${seenCodes.get(salerCode)}行重复` });
				continue;
			}
			seenPhones.set(phone, rowNo);
			if (salerCode) seenCodes.set(salerCode, rowNo);
			validRows.push(item);
		}

		// ===== 分批提交后端（行级校验 + 库内冲突拦截，与经销商导入同款 20 条/批） =====
		let successCount = 0;
		const BATCH_SIZE = 20;
		for (let i = 0; i < validRows.length; i += BATCH_SIZE) {
			const batch = validRows.slice(i, i + BATCH_SIZE);
			try {
				const res = await service.user.expert.importExperts({ list: batch });
				successCount += res.successCount || 0;
				if (res.failList?.length) failList.push(...res.failList);
			} catch (error: any) {
				console.error('导入批次失败:', error);
				batch.forEach((r: any) =>
					failList.push({ row: r.rowNo, name: r.name, phone: r.phone, reason: error.message || '服务异常' })
				);
			}
		}

		// ===== 结果处理：失败清单导出 Excel 下载（与经销商导入失败清单同款） =====
		if (failList.length > 0) {
			downloadFailReport(failList);
			if (successCount > 0) {
				ElMessage.warning(`导入完成：成功 ${successCount} 条，失败 ${failList.length} 条，失败清单已下载`);
			} else {
				ElMessage.error(`导入失败：共 ${failList.length} 条未通过校验，失败清单已下载`);
			}
		} else {
			ElMessage.success(`成功导入 ${successCount} 条美容师数据！`);
		}

		// 刷新列表
		refresh();
		done();
		close();

	} catch (error: any) {
		console.error('导入失败:', error);
		ElMessage.error(`导入失败: ${error.message || '请检查数据格式'}`);
		done();
	}
}

// 生成导入失败清单 Excel（与经销商导入失败清单同款）
function downloadFailReport(failList: { row: number; name: string; phone: string; reason: string }[]) {
	const headers = ['所在行', '姓名', '手机号', '失败原因'];
	const wsData = [headers, ...failList.map((f) => [f.row, f.name, f.phone, f.reason])];

	const wb = XLSX.utils.book_new();
	const ws = XLSX.utils.aoa_to_sheet(wsData);

	ws['!cols'] = [
		{ wch: 10 },
		{ wch: 15 },
		{ wch: 15 },
		{ wch: 40 },
	];

	XLSX.utils.book_append_sheet(wb, ws, '导入失败清单');
	const fileName = `美容师导入失败清单_${new Date().toISOString().split('T')[0]}.xlsx`;
	XLSX.writeFile(wb, fileName);
}

// 挂载时加载品牌列表
onMounted(async () => {
	try {
		const res = await service.brand.brand.list();
		brandList.value = res || [];
	} catch (error) {
		console.error('加载品牌列表失败:', error);
	}

	// 构建可管理品牌下拉选项
	const brandOptions = buildBrandOptions();
	Search.value?.setOptions('brandId', brandOptions);

	// 默认选中第一个可管理品牌（与 dealerForAdmin 逻辑一致）
	const firstRealBrand = brandOptions.find((x: any) => x.value !== undefined);
	if (firstRealBrand) {
		selectedBrand.value = firstRealBrand.value;
		Search.value?.setForm('brandId', firstRealBrand.value);
		Crud.value?.refresh({ brandId: firstRealBrand.value });
	} else {
		Crud.value?.refresh({});
	}
});
</script>

<style lang="scss" scoped>
.admin-name-text {
	margin-left: 6px;
	color: #909399;
}
.bind-candidate-row {
	display: flex;
	align-items: center;
	justify-content: space-between;
	padding: 10px 4px;
	border-bottom: 1px solid #f0f0f0;

	&:last-child {
		border-bottom: none;
	}
}
.bind-candidate-name {
	font-weight: 500;
}
.bind-candidate-sub {
	font-size: 12px;
	color: #909399;
}
</style>
