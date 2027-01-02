<template>
	<cl-crud ref="Crud">
		<cl-row>
			<!-- 刷新按钮 -->
			<cl-refresh-btn />
			<!-- 新增按钮 -->
			<cl-add-btn />
			<!-- 删除按钮 -->
			<cl-multi-delete-btn />
			<!-- 导入按钮 -->
			<cl-import-btn
	ref="importRef" template="/美导导入模板.xlsx" :on-config="onImportConfig"
				:on-submit="onImportSubmit" />
			<!-- 导出按钮 -->
			<cl-export-btn :columns="Table?.columns" />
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
				<!-- 微信关联三态：绿=美导身份已挂上；黄=手机号已注册但身份未挂（断链信号，常见于先绑手机后导入）；灰=未注册 -->
				<template #column-boundUserId="{ scope }">
					<el-tag v-if="scope.row.boundUserId" type="success" size="small">
						已关联
					</el-tag>
					<el-tag v-else-if="scope.row.phoneRegistered" type="warning" size="small">
						已注册未关联
					</el-tag>
					<el-tag v-else type="info" size="small">
						未注册
					</el-tag>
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
	</cl-crud>
</template>

<script lang="ts" setup>
defineOptions({
	name: "user-guide",
});

import { useCrud, useTable, useUpsert, useSearch } from "@cool-vue/crud";
import { useCool } from "/@/cool";
import { useI18n } from "vue-i18n";
import { ElMessage } from 'element-plus';
import { ref, onMounted } from 'vue';
import * as XLSX from 'xlsx';
import { useUserStore } from '/@/modules/base/store/user';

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

// ===== 指认员工端账号 =====
const bindDialogVisible = ref(false);
const bindRow = ref<any>(null);
const bindCandidates = ref<any[]>([]);

async function openBindDialog(row: any) {
	bindRow.value = row;
	bindCandidates.value = [];
	bindDialogVisible.value = true;
	try {
		bindCandidates.value = (await service.user.guide.bindCandidates({ id: row.id })) || [];
	} catch (error: any) {
		ElMessage.error(`查询可指认账号失败: ${error.message || "请稍后重试"}`);
	}
}

async function doBind(item: any) {
	try {
		await service.user.guide.bindAdminUser({ id: bindRow.value.id, adminUserId: item.id });
		ElMessage.success("已指认，员工下次登录即生效");
		bindDialogVisible.value = false;
		refresh();
	} catch (error: any) {
		ElMessage.error(error.message || "指认失败");
	}
}

// cl-upsert
const Upsert = useUpsert({
	items: [

		{
			label: t("美导姓名"),
			prop: "name",
			component: { name: "el-input", props: { clearable: true, placeholder: "请输入美导姓名" } },
			span: 12,
			required: true,
		},
		{
			label: t("手机号"),
			prop: "phone",
			component: { name: "el-input", props: { clearable: true } },
			span: 12,
			required: true,
		}
	],
});

// cl-table
const Table = useTable({
	columns: [
		{ type: "selection" },
		{ label: t("业务员编号"), prop: "guideCode", minWidth: 120 },
		{ label: t("业务员姓名"), prop: "name", minWidth: 120 },
		{ label: t("手机号"), prop: "phone", minWidth: 120 },
		{ label: t("所属经销商"), prop: "dealerName", minWidth: 120 },
		{ label: t("归属品牌"), prop: "brandName", minWidth: 100 },
		{ label: t("微信关联"),
			prop: "boundUserId",
			minWidth: 110,
			// 导出用 formatter（显示走下方插槽）：已关联附小程序昵称
			formatter(row: any) {
				if (row.boundUserId) {
					return row.boundUserNickName
						? `已关联（${row.boundUserNickName}）`
						: "已关联";
				}
				return row.phoneRegistered ? "已注册未关联" : "未注册";
			}
		},
		{
			label: t("员工端账号"),
			prop: "adminUsername",
			minWidth: 140,
			// 导出用 formatter（显示走插槽）：已关联附账号名
			formatter(row: any) {
				if (row.adminUsername) {
					return row.adminName ? `${row.adminUsername}（${row.adminName}）` : row.adminUsername;
				}
				return "未关联";
			}
		},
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
					label: "指认账号",
					onClick: ({ scope }: any) => openBindDialog(scope.row)
				},
				"edit",
				"delete"
			]
		},
	],
});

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
		}
	]
});

// cl-crud
const Crud = useCrud(
	{
		service: service.user.guide,
	},
	(app) => {
		app.refresh();
	},
);

// 刷新
function refresh(params?: any) {
	Crud.value?.refresh(params);
}

// 导入配置
function onImportConfig(Form: ClForm.Ref) {
	return [
		{
			label: "所属品牌",
			prop: "brandId",
			required: true,
			component: {
				name: "el-select",
				props: {
					filterable: true,
					placeholder: "请选择导入美导归属的品牌"
				},
				// 品牌选项按当前管理员品牌权限过滤（与列表筛选同口径）
				options: buildBrandOptions()
			},
			// 默认带出当前列表筛选的品牌
			value: selectedBrand.value
		},
		{
			label: "导入说明",
			component: {
				name: "el-alert",
				props: {
					type: "info",
					showIcon: true,
					closable: false,
					title: "请先选择所属品牌，再按模板格式填写美导数据；本批导入的美导将统一归属该品牌"
				}
			}
		}
	];
}

// 导入数据处理
async function onImportSubmit(data: any, { done, close }) {
	console.log('美导导入数据:', data);

	// 归属品牌必选：整批导入的美导统一归属该品牌（后端兜底校验）
	const brandId = Number(data.brandId);
	if (!Number.isFinite(brandId) || brandId <= 0) {
		ElMessage.warning('请选择导入美导归属的品牌');
		done();
		return;
	}

	try {
		// 数据验证和处理（rowNo = Excel 行号，首行为表头）
		// 美导均归属总部，导入无需填经销商列，后端统一指定 dealerId=1
		const processedData = data.list.map((item: any, index: number) => {
			const processed = {
				rowNo: index + 2,
				guideCode: (item['业务员编号'] || item.guideCode || '').toString().trim(),
				name: (item['业务员姓名'] || item.name || '').toString().trim(),
				phone: (item['手机号'] || item.phone || '').toString().trim(),
				status: (item['帐号状态'] === '启用' || item.status === '启用') ? 1 : 0,
				createType: (item['创建方式'] || item.createType || '导入').toString().trim(),
				createBy: (item['创建人'] || item.createBy || '系统导入').toString().trim()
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
			const { rowNo, name, phone, guideCode } = item;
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
			if (seenPhones.has(phone)) {
				failList.push({ row: rowNo, name, phone, reason: `手机号与第${seenPhones.get(phone)}行重复` });
				continue;
			}
			if (guideCode && seenCodes.has(guideCode)) {
				failList.push({ row: rowNo, name, phone, reason: `编号与第${seenCodes.get(guideCode)}行重复` });
				continue;
			}
			seenPhones.set(phone, rowNo);
			if (guideCode) seenCodes.set(guideCode, rowNo);
			validRows.push(item);
		}

		// ===== 分批提交后端（行级校验 + 编号匹配更新品牌 / 库内冲突拦截，20 条/批） =====
		let successCount = 0;
		let updatedCount = 0;
		const BATCH_SIZE = 20;
		for (let i = 0; i < validRows.length; i += BATCH_SIZE) {
			const batch = validRows.slice(i, i + BATCH_SIZE);
			try {
				const res = await service.user.guide.importGuides({ list: batch, brandId });
				successCount += res.successCount || 0;
				updatedCount += res.updatedCount || 0;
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
			if (successCount > 0 || updatedCount > 0) {
				ElMessage.warning(`导入完成：新增 ${successCount} 条，按编号更新品牌 ${updatedCount} 条，失败 ${failList.length} 条，失败清单已下载`);
			} else {
				ElMessage.error(`导入失败：共 ${failList.length} 条未通过校验，失败清单已下载`);
			}
		} else {
			ElMessage.success(`成功导入 ${successCount} 条美导数据，按编号更新品牌 ${updatedCount} 条！`);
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
	const fileName = `美导导入失败清单_${new Date().toISOString().split('T')[0]}.xlsx`;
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
