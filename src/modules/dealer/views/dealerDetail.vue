<template>
	<div class="dealer-detail">
		<el-scrollbar>
			<div class="detail-body">

		<!-- 顶栏：返回按钮 + 经销商信息 -->
		<div class="detail-header">
			<el-button :icon="ArrowLeft" text @click="goBack">返回</el-button>
			<div v-if="dealerInfo" class="header-info">
				<span class="dealer-name">{{ dealerInfo.name }}</span>
				<el-tag :type="levelTagType" size="small">{{ levelLabel[dealerInfo.level] }}</el-tag>
				<span class="dealer-code">编号: {{ dealerInfo.dealerCode }}</span>
			</div>
		</div>

		<!-- Tab 切换 -->
		<el-tabs v-model="activeTab" @tab-change="handleTabChange">

			<!-- Tab 1: 基本信息 -->
			<el-tab-pane label="基本信息" name="basic">
				<div v-loading="basicLoading" class="tab-content">
					<template v-if="dealerInfo">
						<el-descriptions :column="2" border>
							<el-descriptions-item label="名称">{{ dealerInfo.name }}</el-descriptions-item>
							<el-descriptions-item label="编号">{{ dealerInfo.dealerCode }}</el-descriptions-item>
							<el-descriptions-item label="级别">
								<el-tag :type="levelTagType" size="small">{{ levelLabel[dealerInfo.level] }}</el-tag>
							</el-descriptions-item>
							<el-descriptions-item label="是否门店">{{ dealerInfo.isStore === 1 ? '是' : '否' }}</el-descriptions-item>
							<el-descriptions-item label="状态">
								<el-tag :type="dealerInfo.status === 1 ? 'success' : 'danger'" size="small">{{ dealerInfo.status === 1 ? '启用' : '禁用' }}</el-tag>
							</el-descriptions-item>
							<el-descriptions-item label="上级经销商">{{ dealerInfo.parentName || '-' }}</el-descriptions-item>
							<el-descriptions-item label="联系人">{{ dealerInfo.contact || '-' }}</el-descriptions-item>
							<el-descriptions-item label="联系电话">{{ dealerInfo.phone || '-' }}</el-descriptions-item>
							<el-descriptions-item label="地址" :span="2">{{ fullAddress || '-' }}</el-descriptions-item>
							<el-descriptions-item label="代理品牌" :span="2">
								<template v-if="brandNames.length > 0">
									<el-tag v-for="name in brandNames" :key="name" size="small" style="margin-right: 4px;">{{ name }}</el-tag>
								</template>
								<span v-else>-</span>
							</el-descriptions-item>
							<el-descriptions-item label="录入方式">
								<el-tag :type="dealerInfo.isImport === 1 ? 'danger' : 'success'" size="small">{{ dealerInfo.isImport === 1 ? '导入' : '手动' }}</el-tag>
							</el-descriptions-item>
							<el-descriptions-item label="注册码">{{ dealerInfo.registerCode || '-' }}</el-descriptions-item>
							<el-descriptions-item label="创建时间">{{ dealerInfo.createTime }}</el-descriptions-item>
							<el-descriptions-item label="更新时间">{{ dealerInfo.updateTime }}</el-descriptions-item>
						</el-descriptions>
					</template>
				</div>
			</el-tab-pane>

			<!-- Tab 2: 账号管理 -->
			<el-tab-pane label="账号管理" name="account">
				<div class="tab-content">
					<div class="tab-toolbar">
						<el-button type="primary" size="small" @click="openAccountDialog()">新增</el-button>
						<el-button size="small" @click="fetchAccountList">刷新</el-button>
					</div>
					<el-table :data="accountList" v-loading="accountLoading" border stripe size="small">
						<el-table-column type="selection" width="50" />
						<el-table-column label="头像" width="60" align="center">
							<template #default="{ row }">
								<el-avatar :size="28" :src="row.headImg" />
							</template>
						</el-table-column>
						<el-table-column prop="username" label="用户名" min-width="140" />
						<el-table-column prop="name" label="姓名" min-width="100" />
						<el-table-column prop="dealerName" label="经销商" min-width="120" />
						<el-table-column prop="roleName" label="角色" min-width="150">
							<template #default="{ row }">
								<el-tag v-for="role in (row.roleName?.split(',') || [])" :key="role" size="small" style="margin-right: 4px;">{{ role }}</el-tag>
							</template>
						</el-table-column>
						<el-table-column prop="status" label="状态" width="80" align="center">
							<template #default="{ row }">
								<el-switch :model-value="row.status === 1" @change="toggleAccountStatus(row)" />
							</template>
						</el-table-column>
						<el-table-column prop="phone" label="手机号码" min-width="120" />
						<el-table-column label="服务品牌" min-width="180">
							<template #default="{ row }">
								<template v-if="row.brandIds">
									<el-tag v-for="b in getBrandNames(row.brandIds)" :key="b" size="small" type="primary" effect="light" style="margin-right: 4px;">{{ b }}</el-tag>
								</template>
								<span v-else class="text-gray-400">未分配</span>
							</template>
						</el-table-column>
						<el-table-column prop="createTime" label="创建时间" min-width="160" />
						<el-table-column label="操作" width="160" fixed="right">
							<template #default="{ row }">
								<el-button type="primary" link size="small" @click="openAccountDialog(row)">编辑</el-button>
								<el-button type="danger" link size="small" @click="deleteSysUser(row)">删除</el-button>
							</template>
						</el-table-column>
					</el-table>
					<div class="tab-pagination">
						<el-pagination
							v-model:current-page="accountPage" v-model:page-size="accountSize"
							:total="accountTotal" :page-sizes="[10, 20, 50]"
							layout="total, sizes, prev, pager, next, jumper"
							@size-change="fetchAccountList" @current-change="fetchAccountList"
						/>
					</div>
				</div>
			</el-tab-pane>

			<!-- Tab 3: 美导管理 -->
			<el-tab-pane label="美导管理" name="guide">
				<div class="tab-content">
					<div class="tab-toolbar">
						<el-button type="primary" size="small" @click="openGuideDialog()">新增</el-button>
						<el-button size="small" @click="fetchGuideList">刷新</el-button>
					</div>
					<el-table :data="guideList" v-loading="guideLoading" border stripe size="small">
						<el-table-column prop="guideCode" label="业务员编号" min-width="130" />
						<el-table-column prop="name" label="姓名" min-width="100" />
						<el-table-column prop="phone" label="手机" min-width="120" />
						<el-table-column prop="dealerName" label="所属经销商" min-width="120" />
						<el-table-column prop="status" label="状态" width="80" align="center">
							<template #default="{ row }">
								<el-switch :model-value="row.status === 1" @change="toggleGuideStatus(row)" />
							</template>
						</el-table-column>
						<el-table-column prop="createType" label="创建方式" min-width="90" />
						<el-table-column prop="createTime" label="创建时间" min-width="160" />
						<el-table-column label="操作" width="160" fixed="right">
							<template #default="{ row }">
								<el-button type="primary" link size="small" @click="openGuideDialog(row)">编辑</el-button>
								<el-button type="danger" link size="small" @click="deleteGuide(row)">删除</el-button>
							</template>
						</el-table-column>
					</el-table>
					<div class="tab-pagination">
						<el-pagination
							v-model:current-page="guidePage" v-model:page-size="guideSize"
							:total="guideTotal" :page-sizes="[10, 20, 50]"
							layout="total, sizes, prev, pager, next, jumper"
							@size-change="fetchGuideList" @current-change="fetchGuideList"
						/>
					</div>
				</div>
			</el-tab-pane>

			<!-- Tab 4: 产品专家管理 -->
			<el-tab-pane label="产品专家管理" name="expert">
				<div class="tab-content">
					<div class="tab-toolbar">
						<el-button type="primary" size="small" @click="openExpertDialog()">新增</el-button>
						<el-button size="small" @click="fetchExpertList">刷新</el-button>
					</div>
					<el-table :data="expertList" v-loading="expertLoading" border stripe size="small">
						<el-table-column prop="salerCode" label="编号" min-width="130" />
						<el-table-column prop="name" label="姓名" min-width="100" />
						<el-table-column prop="phone" label="手机" min-width="120" />
						<el-table-column prop="storeName" label="所属门店" min-width="130" />
						<el-table-column prop="dealerName" label="所属经销商" min-width="120" />
						<el-table-column prop="status" label="状态" width="80" align="center">
							<template #default="{ row }">
								<el-switch :model-value="row.status === 1" @change="toggleExpertStatus(row)" />
							</template>
						</el-table-column>
						<el-table-column prop="createTime" label="创建时间" min-width="160" />
						<el-table-column label="操作" width="160" fixed="right">
							<template #default="{ row }">
								<el-button type="primary" link size="small" @click="openExpertDialog(row)">编辑</el-button>
								<el-button type="danger" link size="small" @click="deleteExpert(row)">删除</el-button>
							</template>
						</el-table-column>
					</el-table>
					<div class="tab-pagination">
						<el-pagination
							v-model:current-page="expertPage" v-model:page-size="expertSize"
							:total="expertTotal" :page-sizes="[10, 20, 50]"
							layout="total, sizes, prev, pager, next, jumper"
							@size-change="fetchExpertList" @current-change="fetchExpertList"
						/>
					</div>
				</div>
			</el-tab-pane>
		</el-tabs>

		<!-- ====== 账号管理对话框 ====== -->
		<el-dialog v-model="acctDlg.visible" :title="acctDlg.isEdit ? '编辑' : '新增'" width="800px">
			<el-form ref="acctFormRef" :model="acctDlg.form" label-width="100px">
				<el-form-item label="头像">
					<cl-upload :text="'选择头像'" v-model="acctDlg.form.headImg" />
				</el-form-item>
				<el-row :gutter="20">
					<el-col :span="12">
						<el-form-item label="姓名" prop="name" :rules="[{ required: true, message: '请输入姓名' }]">
							<el-input v-model="acctDlg.form.name" />
						</el-form-item>
					</el-col>
					<el-col :span="12">
						<el-form-item label="昵称" prop="nickName">
							<el-input v-model="acctDlg.form.nickName" />
						</el-form-item>
					</el-col>
				</el-row>
				<el-row :gutter="20">
					<el-col :span="12">
						<el-form-item label="用户名" prop="username" :rules="[
							{ required: true, message: '请输入用户名' },
							{ pattern: /^[a-zA-Z0-9_]{3,20}$/, message: '用户名由3-20位字母、数字、下划线组成' }
						]">
							<el-input v-model="acctDlg.form.username" clearable />
						</el-form-item>
					</el-col>
					<el-col :span="12">
						<el-form-item label="密码" v-if="!acctDlg.isEdit || acctDlg.showPwd" prop="password" :rules="[{ min: 6, max: 16, message: '密码长度在 6 到 16 个字符' }]">
							<el-input v-model="acctDlg.form.password" type="password" show-password autocomplete="new-password" />
						</el-form-item>
					</el-col>
				</el-row>
				<el-row :gutter="20">
					<el-col :span="12">
						<el-form-item label="角色" prop="roleIdList" :rules="[{ required: true, message: '请选择角色' }]">
							<el-select v-model="acctDlg.form.roleIdList" multiple :multiple-limit="3" style="width:100%">
								<el-option v-for="r in roleOptions" :key="r.id" :label="r.name" :value="r.id" />
							</el-select>
						</el-form-item>
					</el-col>
					<el-col :span="12">
						<el-form-item label="服务品牌">
							<el-select v-model="acctDlg.form.brandIds" multiple style="width:100%" placeholder="客服、库管请选择服务品牌，其他角色可忽略">
								<el-option v-for="b in brandList" :key="b.id" :label="b.name" :value="b.id" />
							</el-select>
						</el-form-item>
					</el-col>
				</el-row>
				<el-row :gutter="20">
					<el-col :span="12">
						<el-form-item label="手机号码">
							<el-input v-model="acctDlg.form.phone" />
						</el-form-item>
					</el-col>
					<el-col :span="12">
						<el-form-item label="邮箱">
							<el-input v-model="acctDlg.form.email" />
						</el-form-item>
					</el-col>
				</el-row>
				<el-form-item label="备注">
					<el-input v-model="acctDlg.form.remark" type="textarea" :rows="4" />
				</el-form-item>
				<el-form-item label="状态">
					<el-radio-group v-model="acctDlg.form.status">
						<el-radio :value="1">启用</el-radio>
						<el-radio :value="0">禁用</el-radio>
					</el-radio-group>
				</el-form-item>
			</el-form>
			<template #footer>
				<el-button @click="acctDlg.visible = false">取消</el-button>
				<el-button type="primary" :loading="acctDlg.submitting" @click="submitAccount">确认</el-button>
			</template>
		</el-dialog>

		<!-- ====== 美导对话框 ====== -->
		<el-dialog v-model="guideDlg.visible" :title="guideDlg.isEdit ? '编辑美导' : '新增美导'" width="450px">
			<el-form ref="guideFormRef" :model="guideDlg.form" label-width="100px">
				<el-form-item label="美导姓名" prop="name" :rules="[{ required: true, message: '请输入姓名' }]">
					<el-input v-model="guideDlg.form.name" clearable />
				</el-form-item>
				<el-form-item label="手机号" prop="phone" :rules="[{ required: true, message: '请输入手机号' }]">
					<el-input v-model="guideDlg.form.phone" clearable />
				</el-form-item>
			</el-form>
			<template #footer>
				<el-button @click="guideDlg.visible = false">取消</el-button>
				<el-button type="primary" :loading="guideDlg.submitting" @click="submitGuide">确认</el-button>
			</template>
		</el-dialog>

		<!-- ====== 产品专家对话框 ====== -->
		<el-dialog v-model="expertDlg.visible" :title="expertDlg.isEdit ? '编辑产品专家' : '新增产品专家'" width="450px">
			<el-form ref="expertFormRef" :model="expertDlg.form" label-width="100px">
				<el-form-item label="专家姓名" prop="name" :rules="[{ required: true, message: '请输入姓名' }]">
					<el-input v-model="expertDlg.form.name" clearable />
				</el-form-item>
				<el-form-item label="手机号" prop="phone" :rules="[{ required: true, message: '请输入手机号' }]">
					<el-input v-model="expertDlg.form.phone" clearable />
				</el-form-item>
				<el-form-item label="所属门店">
					<el-input v-model="expertDlg.form.storeName" clearable />
				</el-form-item>
			</el-form>
			<template #footer>
				<el-button @click="expertDlg.visible = false">取消</el-button>
				<el-button type="primary" :loading="expertDlg.submitting" @click="submitExpert">确认</el-button>
			</template>
		</el-dialog>
		</div>
		</el-scrollbar>
	</div>
</template>

<script lang="ts" setup>
import { useCool } from '/@/cool';
import { useRouter } from 'vue-router';
import { useI18n } from 'vue-i18n';
import { computed, onMounted, reactive, ref, nextTick } from 'vue';
import { ElMessage, ElMessageBox, type FormInstance } from 'element-plus';
import { ArrowLeft } from '@element-plus/icons-vue';

const props = defineProps({
	id: { type: String, required: true }
});

const { service } = useCool();
const { t } = useI18n();
const router = useRouter();

const dealerId = computed(() => Number(props.id));
const activeTab = ref('basic');
const basicLoading = ref(false);
const dealerInfo = ref<any>(null);
const brandList = ref<any[]>([]);

// 级别映射
const levelLabel: Record<number, string> = { 0: '总部', 1: '区域', 2: '门店' };
const levelTagType = computed(() => {
	const m: Record<number, 'success' | 'primary' | 'warning'> = { 0: 'success', 1: 'primary', 2: 'warning' };
	return m[dealerInfo.value?.level] || 'info';
});

// 品牌名称解析
function getBrandNames(brandIds: string | string[] | undefined | null): string[] {
	if (!brandIds) return [];
	const ids = typeof brandIds === 'string' ? brandIds.split(',').filter(Boolean)
		: (Array.isArray(brandIds) ? brandIds : []);
	return ids.map(id => brandList.value.find((b: any) => b.id === Number(id))?.name || id);
}

const brandNames = computed(() => getBrandNames(dealerInfo.value?.brandIds));

const fullAddress = computed(() => {
	const info = dealerInfo.value;
	if (!info) return '';
	const parts = [info.province, info.city, info.district, info.detailAddress || info.address].filter(Boolean);
	return parts.join(' ') || info.address || '';
});

function goBack() { router.back(); }

// ============ 基础数据加载 ============
async function loadBrandList() {
	try { brandList.value = await service.brand.brand.list() || []; } catch (_) { brandList.value = []; }
}

async function loadDealerInfo() {
	basicLoading.value = true;
	try {
		const info = await service.dealer.dealer.info({ id: dealerId.value });
		if (info.parentId) {
			try { const p = await service.dealer.dealer.info({ id: info.parentId }); info.parentName = p?.name || '-'; } catch (_) { info.parentName = '-'; }
		}
		dealerInfo.value = info;
	} catch (e) { console.error('加载经销商信息失败:', e); } finally { basicLoading.value = false; }
}

// ============ 账号管理 ============
const accountList = ref<any[]>([]);
const accountLoading = ref(false);
const accountPage = ref(1);
const accountSize = ref(20);
const accountTotal = ref(0);
const acctFormRef = ref<FormInstance>();
const roleOptions = ref<any[]>([]);

const acctDlg = reactive({
	visible: false, isEdit: false, submitting: false, showPwd: false,
	form: { headImg: '', username: '', name: '', nickName: '', password: '', phone: '', email: '', remark: '', roleIdList: [] as any[], brandIds: [] as any[], status: 1, id: null as number | null }
});

async function fetchAccountList() {
	accountLoading.value = true;
	try {
		const r = await service.base.sys.user.page({ dealerId: dealerId.value, page: accountPage.value, size: accountSize.value });
		accountList.value = r.list || [];
		accountTotal.value = r.pagination?.total || 0;
	} catch (err: any) { ElMessage.error(err.message || '获取账号列表失败'); } finally { accountLoading.value = false; }
}

function openAccountDialog(row?: any) {
	if (row) {
		acctDlg.isEdit = true; acctDlg.showPwd = false;
		acctDlg.form = { ...row, password: '', id: row.id };
	} else {
		acctDlg.isEdit = false; acctDlg.showPwd = true;
		acctDlg.form = { headImg: '', username: '', name: '', nickName: '', password: '', phone: '', email: '', remark: '', roleIdList: [], brandIds: [], status: 1, id: null };
	}
	acctDlg.visible = true;
	loadRoles();
}

async function loadRoles() {
	try { roleOptions.value = await service.base.sys.role.list() || []; } catch (_) { }
}

async function submitAccount() {
	const valid = await acctFormRef.value?.validate().catch(() => false);
	if (!valid) return;
	acctDlg.submitting = true;
	try {
		const d: any = { ...acctDlg.form, dealerId: dealerId.value, dealerName: dealerInfo.value?.name || '', departmentId: 1 };
		if (d.brandIds && Array.isArray(d.brandIds)) d.brandIds = d.brandIds.join(',');
		if (!d.nickName) d.nickName = d.name;
		if (acctDlg.isEdit) {
			if (!d.password) delete d.password;
			await service.base.sys.user.update(d);
		} else {
			await service.base.sys.user.add(d);
		}
		ElMessage.success(acctDlg.isEdit ? '更新成功' : '新增成功');
		acctDlg.visible = false;
		await fetchAccountList();
	} catch (err: any) { ElMessage.error(err.message || '操作失败'); } finally { acctDlg.submitting = false; }
}

async function deleteSysUser(row: any) {
	try {
		await ElMessageBox.confirm(t('确定删除该账号？'), t('提示'), { type: 'warning' });
		await service.base.sys.user.delete({ ids: [row.id] });
		ElMessage.success('删除成功'); await fetchAccountList();
	} catch (_) { }
}

async function toggleAccountStatus(row: any) {
	try {
		await service.base.sys.user.update({ id: row.id, status: row.status === 1 ? 0 : 1 });
		ElMessage.success('状态已更新'); await fetchAccountList();
	} catch (err: any) { ElMessage.error(err.message || '操作失败'); }
}

// ============ 美导管理 ============
const guideList = ref<any[]>([]);
const guideLoading = ref(false);
const guidePage = ref(1);
const guideSize = ref(20);
const guideTotal = ref(0);
const guideFormRef = ref<FormInstance>();
const guideDlg = reactive({
	visible: false, isEdit: false, submitting: false,
	form: { name: '', phone: '', id: null as number | null }
});

async function fetchGuideList() {
	guideLoading.value = true;
	try {
		const r = await service.user.guide.page({ dealerId: dealerId.value, page: guidePage.value, size: guideSize.value });
		guideList.value = r.list || [];
		guideTotal.value = r.pagination?.total || 0;
	} catch (err: any) { ElMessage.error(err.message || '获取美导列表失败'); } finally { guideLoading.value = false; }
}

function openGuideDialog(row?: any) {
	guideDlg.isEdit = !!row;
	guideDlg.form = row ? { name: row.name, phone: row.phone, id: row.id } : { name: '', phone: '', id: null };
	guideDlg.visible = true;
}

async function submitGuide() {
	const valid = await guideFormRef.value?.validate().catch(() => false);
	if (!valid) return;
	guideDlg.submitting = true;
	try {
		const d: any = { ...guideDlg.form, dealerId: dealerId.value, dealerName: dealerInfo.value?.name || '' };
		if (guideDlg.isEdit) await service.user.guide.update(d);
		else await service.user.guide.add(d);
		ElMessage.success(guideDlg.isEdit ? '更新成功' : '新增成功');
		guideDlg.visible = false; await fetchGuideList();
	} catch (err: any) { ElMessage.error(err.message || '操作失败'); } finally { guideDlg.submitting = false; }
}

async function deleteGuide(row: any) {
	try {
		await ElMessageBox.confirm(t('确定删除该美导？'), t('提示'), { type: 'warning' });
		await service.user.guide.delete({ ids: [row.id] });
		ElMessage.success('删除成功'); await fetchGuideList();
	} catch (_) { }
}

async function toggleGuideStatus(row: any) {
	try {
		await service.user.guide.update({ id: row.id, status: row.status === 1 ? 0 : 1 });
		ElMessage.success('状态已更新'); await fetchGuideList();
	} catch (err: any) { ElMessage.error(err.message || '操作失败'); }
}

// ============ 产品专家管理 ============
const expertList = ref<any[]>([]);
const expertLoading = ref(false);
const expertPage = ref(1);
const expertSize = ref(20);
const expertTotal = ref(0);
const expertFormRef = ref<FormInstance>();
const expertDlg = reactive({
	visible: false, isEdit: false, submitting: false,
	form: { name: '', phone: '', storeName: '', id: null as number | null }
});

async function fetchExpertList() {
	expertLoading.value = true;
	try {
		const r = await service.user.expert.page({ dealerId: dealerId.value, page: expertPage.value, size: expertSize.value });
		expertList.value = r.list || [];
		expertTotal.value = r.pagination?.total || 0;
	} catch (err: any) { ElMessage.error(err.message || '获取产品专家列表失败'); } finally { expertLoading.value = false; }
}

function openExpertDialog(row?: any) {
	expertDlg.isEdit = !!row;
	expertDlg.form = row ? { name: row.name, phone: row.phone, storeName: row.storeName || '', id: row.id } : { name: '', phone: '', storeName: '', id: null };
	expertDlg.visible = true;
}

async function submitExpert() {
	const valid = await expertFormRef.value?.validate().catch(() => false);
	if (!valid) return;
	expertDlg.submitting = true;
	try {
		const d: any = { ...expertDlg.form, dealerId: dealerId.value, dealerName: dealerInfo.value?.name || '' };
		if (expertDlg.isEdit) await service.user.expert.update(d);
		else await service.user.expert.add(d);
		ElMessage.success(expertDlg.isEdit ? '更新成功' : '新增成功');
		expertDlg.visible = false; await fetchExpertList();
	} catch (err: any) { ElMessage.error(err.message || '操作失败'); } finally { expertDlg.submitting = false; }
}

async function deleteExpert(row: any) {
	try {
		await ElMessageBox.confirm(t('确定删除该产品专家？'), t('提示'), { type: 'warning' });
		await service.user.expert.delete({ ids: [row.id] });
		ElMessage.success('删除成功'); await fetchExpertList();
	} catch (_) { }
}

async function toggleExpertStatus(row: any) {
	try {
		await service.user.expert.update({ id: row.id, status: row.status === 1 ? 0 : 1 });
		ElMessage.success('状态已更新'); await fetchExpertList();
	} catch (err: any) { ElMessage.error(err.message || '操作失败'); }
}

// ============ Tab 切换 ============
async function handleTabChange(tabName: string | number) {
	if (tabName === 'basic') return;
	await nextTick();
	const key = tabName as 'account' | 'guide' | 'expert';
	if (key === 'account') await fetchAccountList();
	else if (key === 'guide') await fetchGuideList();
	else if (key === 'expert') await fetchExpertList();
}

onMounted(async () => {
	await loadBrandList();
	await loadDealerInfo();
});
</script>

<style scoped>
.dealer-detail {
	background-color: var(--el-bg-color);
	height: 100%;
	box-sizing: border-box;
	border-radius: 6px;
	overflow: hidden;
}

.detail-body {
	padding: 20px;
}

.detail-header {
	display: flex;
	align-items: center;
	gap: 12px;
	padding-bottom: 16px;
	border-bottom: 1px solid var(--el-border-color-light);
	margin-bottom: 8px;
}

.header-info {
	display: flex;
	align-items: center;
	gap: 8px;
}

.dealer-name {
	font-size: 16px;
	font-weight: 600;
	color: var(--el-text-color-primary);
}

.dealer-code {
	font-size: 13px;
	color: var(--el-text-color-secondary);
}

.tab-content {
	padding-top: 8px;
	min-height: 200px;
}

.tab-toolbar {
	margin-bottom: 12px;
	display: flex;
	gap: 8px;
}

.tab-pagination {
	margin-top: 16px;
	display: flex;
	justify-content: flex-end;
}
</style>
