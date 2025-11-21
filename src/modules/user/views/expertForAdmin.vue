<template>
	<cl-crud ref="Crud">
		<cl-row>
			<!-- 刷新按钮 -->
			<cl-refresh-btn />
			<!-- 导入按钮 -->
			<cl-import-btn ref="importRef" template="/老销售员导入模板.xlsx" :on-config="onImportConfig"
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
			</cl-table>
		</cl-row>

		<cl-row>
			<cl-flex1 />
			<!-- 分页控件 -->
			<cl-pagination />
		</cl-row>

		<!-- 新增、编辑 -->
		<cl-upsert ref="Upsert" />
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
import { ref, onMounted, computed } from 'vue';

const { service } = useCool();
const { t } = useI18n();

// 导入相关
const importRef = ref();

// 同步经销商ID相关
const syncLoading = ref(false);

// 经销商列表
const dealerList = ref<any[]>([]);
const dealerLoading = ref(false);

// cl-upsert
const Upsert = useUpsert({
	items: [
		{
			label: t("编号"),
			prop: "salerCode",
			component: { name: "el-input", props: { clearable: true } },
			span: 12,
		},
		{
			label: t("姓名"),
			prop: "name",
			component: { name: "el-input", props: { clearable: true } },
			span: 12,
		},
		{
			label: t("手机号"),
			prop: "phone",
			component: { name: "el-input", props: { clearable: true } },
			span: 12,
		},
		{
			label: t("地区"),
			prop: "area",
			component: { name: "el-input", props: { clearable: true } },
			span: 12,
		},
		{
			label: t("详细地址"),
			prop: "address",
			component: { name: "el-input", props: { clearable: true } },
			span: 12,
		},
		{
			label: t("所属门店"),
			prop: "storeName",
			component: { name: "el-input", props: { clearable: true } },
			span: 12,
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
		{ type: "op", buttons: ["delete"] },
	],
});
const dealerOptions = computed(() => dealerList.value.map(d => ({ label: d.name, value: d.id })));
// cl-search
const Search = useSearch({
	items: [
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
					title: "请按照模板格式填写老销售员数据，确保必填字段不为空"
				}
			}
		}
	];
}

// 导入数据处理
async function onImportSubmit(data: any, { done, close }) {
	console.log('老销售员导入数据:', data);

	try {
		// 数据验证和处理
		const processedData = data.list.map((item: any, index: number) => {
			const processed = {
				openid: (item['openid'] || item.openid || '').toString().trim(),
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
				money: parseFloat(item['零钱余额'] || item.money || '0'),
				createType: (item['创建方式'] || item.createType || '导入').toString().trim(),
				createBy: (item['创建人/邀请人'] || item.createBy || '系统导入').toString().trim()
			};

			// 基础数据验证
			// if (!processed.name) {
			// 	throw new Error(`第${index + 1}行：姓名不能为空`);
			// }
			// if (!processed.phone) {
			// 	throw new Error(`第${index + 1}行：手机号不能为空`);
			// }

			// 手机号格式验证
			// const phonePattern = /^1[3-9]\d{9}$/;
			// if (!phonePattern.test(processed.phone)) {
			// 	throw new Error(`第${index + 1}行：手机号格式不正确`);
			// }

			// // 处理状态字段
			// if (typeof processed.status === 'string') {
			// 	if (processed.status === '正常' || processed.status === '启用') {
			// 		processed.status = 1;
			// 	} else if (processed.status === '禁用' || processed.status === '停用') {
			// 		processed.status = 0;
			// 	} else {
			// 		processed.status = parseInt(processed.status) || 1;
			// 	}
			// }

			return processed;
		});

		if (!processedData || processedData.length === 0) {
			ElMessage.warning('没有要导入的数据');
			done();
			return;
		}

		ElMessage.info(`正在导入${processedData.length}条老销售员数据...`);

		// 调用后端导入接口
		await service.user.expert.add(processedData);

		ElMessage.success(`成功导入${processedData.length}条老销售员数据！`);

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
</script>
