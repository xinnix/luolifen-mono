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
							<el-descriptions-item label="抖音共管店">{{ dealerInfo.isCoManaged === 1 ? '是' : '否' }}</el-descriptions-item>
							<el-descriptions-item label="战略店">{{ dealerInfo.isStrategicStore === 1 ? '是' : '否' }}</el-descriptions-item>
							<el-descriptions-item label="连锁店">
								{{ dealerInfo.isChainStore === 1 ? '是' : '否' }}
								<el-tag v-if="dealerInfo.isChainStore === 1 && dealerInfo.chainStoreName" size="small" style="margin-left: 4px;">{{ dealerInfo.chainStoreName }}</el-tag>
							</el-descriptions-item>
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

			<!-- Tab 3: 美容师管理 -->
			<el-tab-pane label="美容师管理" name="expert">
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
					<el-table-column label="微信关联" min-width="110" align="center">
						<template #default="{ row }">
							<el-tooltip v-if="row.boundUserId" :content="row.boundUserNickName || ''" placement="top">
								<el-tag type="success" size="small">已关联</el-tag>
							</el-tooltip>
							<el-tag v-else type="info" size="small">未关联</el-tag>
						</template>
					</el-table-column>
						<el-table-column prop="status" label="状态" width="80" align="center">
							<template #default="{ row }">
								<el-switch :model-value="row.status === 1" @change="toggleExpertStatus(row)" />
							</template>
						</el-table-column>
						<el-table-column prop="createTime" label="创建时间" min-width="160" />
						<el-table-column label="操作" width="220" fixed="right">
							<template #default="{ row }">
								<el-button type="primary" link size="small" @click="openExpertDialog(row)">编辑</el-button>
								<el-tooltip v-if="Number(row.status) === 1" content="请先办理离职后再入职新门店" placement="top">
									<span><el-button type="warning" link size="small" disabled>迁移</el-button></span>
								</el-tooltip>
								<el-button v-else type="warning" link size="small" @click="openExpertMigrate(row)">迁移</el-button>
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
			<!-- Tab 4: 客户管理 -->
			<el-tab-pane label="客户管理" name="customer">
				<div class="tab-content">
					<div class="tab-toolbar">
						<el-button type="primary" size="small" @click="openCustomerAddDialog">新增</el-button>
						<el-input
v-model="customerKeyWord" placeholder="手机号/姓名/昵称" clearable size="small"
							style="width: 220px;" @keyup.enter="handleCustomerSearch" @clear="handleCustomerSearch" />
						<el-select v-model="customerBrandId" placeholder="全部品牌" clearable size="small" style="width: 160px;">
							<el-option v-for="b in brandList" :key="b.id" :label="b.name" :value="b.id" />
						</el-select>
						<el-button type="primary" size="small" @click="handleCustomerSearch">搜索</el-button>
						<el-button size="small" @click="fetchCustomerList">刷新</el-button>
						<el-button type="warning" size="small" @click="openCustomerTransfer">客户转移</el-button>
					</div>
					<el-table :data="customerList" v-loading="customerLoading" border stripe size="small" @sort-change="handleCustomerSort">
						<el-table-column prop="userId" label="用户ID" min-width="100" />
						<el-table-column prop="brandName" label="品牌" min-width="120" />
						<el-table-column label="头像" width="60" align="center">
							<template #default="{ row }">
								<el-avatar :size="28" :src="row.avatarUrl" />
							</template>
						</el-table-column>
						<el-table-column label="姓名/昵称" min-width="140">
							<template #default="{ row }">{{ row.name || row.nickName || '-' }}</template>
						</el-table-column>
						<el-table-column label="手机号" min-width="120">
							<template #default="{ row }">{{ row.userPhone || row.phone || '-' }}</template>
						</el-table-column>
						<el-table-column label="关联状态" width="100" align="center">
							<template #default="{ row }">
								<el-tag v-if="row.isBound === 1" type="success" size="small">已关联</el-tag>
								<el-tooltip v-else content="用户注册授权后自动关联" placement="top">
									<el-tag type="info" size="small">未关联</el-tag>
								</el-tooltip>
							</template>
						</el-table-column>
						<el-table-column prop="currentPoints" label="当前积分" min-width="100" />
						<el-table-column prop="totalPoints" label="累计积分" min-width="100" />
						<el-table-column prop="createTime" label="创建时间" min-width="170" sortable="custom" />
					</el-table>
					<div class="tab-pagination">
						<el-pagination
							v-model:current-page="customerPage" v-model:page-size="customerSize"
							:total="customerTotal" :page-sizes="[10, 20, 50]"
							layout="total, sizes, prev, pager, next, jumper"
							@size-change="fetchCustomerList" @current-change="fetchCustomerList"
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
						<el-form-item
label="用户名" prop="username" :rules="[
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

		<!-- ====== 美容师对话框 ====== -->
		<el-dialog v-model="expertDlg.visible" :title="expertDlg.isEdit ? '编辑美容师' : '新增美容师'" width="450px">
			<el-form ref="expertFormRef" :model="expertDlg.form" label-width="100px">
				<el-form-item label="美容师姓名" prop="name" :rules="[{ required: true, message: '请输入姓名' }]">
					<el-input v-model="expertDlg.form.name" clearable />
				</el-form-item>
				<el-form-item label="手机号" prop="phone" :rules="[{ required: true, message: '请输入手机号' }]">
					<el-input v-model="expertDlg.form.phone" clearable />
				</el-form-item>
			</el-form>
			<template #footer>
				<el-button @click="expertDlg.visible = false">取消</el-button>
				<el-button type="primary" :loading="expertDlg.submitting" @click="submitExpert">确认</el-button>
			</template>
		</el-dialog>
		<!-- ====== 美容师迁移对话框 ====== -->
		<el-dialog v-model="expertMigrateDlg.visible" title="美容师迁移" width="480px">
			<div style="margin-bottom: 16px; color: var(--el-text-color-regular); line-height: 1.6;">
				将把美容师 <b>{{ expertMigrateDlg.expertName }}</b> 迁移到所选门店，迁移后该美容师的所属门店与所属经销商将同步更新。
			</div>
			<el-form label-width="90px">
				<el-form-item label="目标门店" required>
					<el-tree-select
						v-model="expertMigrateDlg.toDealerId"
						lazy :load="loadDealerTreeLazy" node-key="id"
						:props="{ isLeaf: 'isLeaf', label: 'label' }" :cache-data="dealerTreeCacheData"
						filterable check-strictly clearable highlight-current
						placeholder="搜索或展开选择目标门店" style="width: 100%"
					/>
				</el-form-item>
			</el-form>
			<template #footer>
				<el-button @click="expertMigrateDlg.visible = false">取消</el-button>
				<el-button type="primary" :loading="expertMigrateDlg.submitting" @click="submitExpertMigrate">确认迁移</el-button>
			</template>
		</el-dialog>
		<!-- ====== 客户转移对话框 ====== -->
		<el-dialog v-model="transferDlg.visible" title="客户转移" width="480px">
			<div style="margin-bottom: 16px; color: var(--el-text-color-regular); line-height: 1.6;">
				将把该经销商的全部客户账户（当前共 <b>{{ transferDlg.count }}</b> 个）转移到所选门店，此操作不可撤销。
			</div>
			<el-form label-width="90px">
				<el-form-item label="目标门店" required>
					<el-tree-select
						v-model="transferDlg.toDealerId"
						lazy :load="loadDealerTreeLazy" node-key="id"
						:props="{ isLeaf: 'isLeaf', label: 'label' }" :cache-data="dealerTreeCacheData"
						filterable check-strictly clearable highlight-current
						placeholder="搜索或展开选择目标门店" style="width: 100%"
					/>
				</el-form-item>
			</el-form>
			<template #footer>
				<el-button @click="transferDlg.visible = false">取消</el-button>
				<el-button type="primary" :loading="transferDlg.submitting" @click="submitCustomerTransfer">确认转移</el-button>
			</template>
		</el-dialog>
		<!-- ====== 客户新增对话框 ====== -->
		<el-dialog v-model="customerAddDlg.visible" title="新增客户" width="450px">
			<el-form ref="customerAddFormRef" :model="customerAddDlg.form" label-width="100px">
				<el-form-item label="姓名" prop="name" :rules="[{ required: true, message: '请输入姓名' }]">
					<el-input v-model="customerAddDlg.form.name" clearable />
				</el-form-item>
				<el-form-item
label="手机号" prop="phone" :rules="[
					{ required: true, message: '请输入手机号' },
					{ pattern: /^1\d{10}$/, message: '手机号格式不正确' }
				]">
					<el-input v-model="customerAddDlg.form.phone" clearable maxlength="11" />
				</el-form-item>
				<!-- 仅一个可选品牌时默认选中并隐藏选择项 -->
				<el-form-item v-if="agentBrandOptions.length > 1" label="品牌" prop="brandId" :rules="[{ required: true, message: '请选择品牌' }]">
					<el-select v-model="customerAddDlg.form.brandId" filterable placeholder="请选择品牌" style="width: 100%">
						<el-option v-for="b in agentBrandOptions" :key="b.id" :label="b.name" :value="b.id" />
					</el-select>
				</el-form-item>
			</el-form>
			<div class="customer-add-tip">手机号已注册的用户将立即关联，未注册的在用户注册授权后自动关联。</div>
			<template #footer>
				<el-button @click="customerAddDlg.visible = false">取消</el-button>
				<el-button type="primary" :loading="customerAddDlg.submitting" @click="submitCustomerAdd">确认</el-button>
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
import { useUserStore } from '/@/modules/base/store/user';

const props = defineProps({
	id: { type: String, required: true }
});

const { service } = useCool();
const { t } = useI18n();
const router = useRouter();
const user = useUserStore();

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
	// address 为唯一权威地址字段（detailAddress 已废弃）
	const parts = [info.province, info.city, info.district, info.address].filter(Boolean);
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
	try {
		// 按当前经销商的级别（level）获取对应级别的角色，并排除超级管理员（id=1）
		const params: any = {};
		if (dealerInfo.value?.level !== undefined) params.level = dealerInfo.value.level;
		const list = await service.base.sys.role.list(params) || [];
		roleOptions.value = list.filter((e: any) => e.id !== 1);
	} catch (_) { roleOptions.value = []; }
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

// ============ 美容师管理 ============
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
	} catch (err: any) { ElMessage.error(err.message || '获取美容师列表失败'); } finally { expertLoading.value = false; }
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
		const d: any = { ...expertDlg.form };
		if (expertDlg.isEdit) {
			// 编辑仅提交表单字段，避免携带 dealerName 等触发在职门店不可变校验
			await service.user.expert.update(d);
		} else {
			d.dealerId = dealerId.value;
			d.dealerName = dealerInfo.value?.name || '';
			await service.user.expert.add(d);
		}
		ElMessage.success(expertDlg.isEdit ? '更新成功' : '新增成功');
		expertDlg.visible = false; await fetchExpertList();
	} catch (err: any) { ElMessage.error(err.message || '操作失败'); } finally { expertDlg.submitting = false; }
}

async function deleteExpert(row: any) {
	try {
		await ElMessageBox.confirm(t('确定删除该美容师？'), t('提示'), { type: 'warning' });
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

// ============ 美容师迁移 ============
const expertMigrateDlg = reactive({
	visible: false,
	submitting: false,
	expertId: undefined as number | undefined,
	expertName: '',
	fromDealerId: undefined as number | undefined,
	toDealerId: undefined as number | undefined
});

async function openExpertMigrate(row: any) {
	if (Number(row?.status) === 1) {
		ElMessage.warning('请先办理离职后再入职新门店');
		return;
	}
	expertMigrateDlg.visible = true;
	expertMigrateDlg.expertId = row.id;
	expertMigrateDlg.expertName = row.name || '';
	expertMigrateDlg.fromDealerId = row.dealerId;
	expertMigrateDlg.toDealerId = undefined;
	expertMigrateDlg.submitting = false;
	// 重置懒加载经销商树缓存
	dealerTreeCacheData.value = [];
	// 确保管理员信息已加载（树根为用户所属经销商）
	if (!user.info) {
		try { await user.get(); } catch (_) { }
	}
}

async function submitExpertMigrate() {
	if (!expertMigrateDlg.toDealerId) { ElMessage.warning('请选择目标门店'); return; }
	if (expertMigrateDlg.toDealerId === expertMigrateDlg.fromDealerId) { ElMessage.warning('目标门店不能与原门店相同'); return; }
	try {
		await ElMessageBox.confirm(
			`确定将美容师「${expertMigrateDlg.expertName}」迁移到所选门店？`,
			'美容师迁移',
			{ type: 'warning', confirmButtonText: '确认迁移', cancelButtonText: '取消' }
		);
	} catch (_) { return; }
	expertMigrateDlg.submitting = true;
	try {
		await (service.user.expert as any).migrate({
			id: expertMigrateDlg.expertId,
			toDealerId: expertMigrateDlg.toDealerId
		});
		ElMessage.success('迁移成功');
		expertMigrateDlg.visible = false;
		await fetchExpertList();
	} catch (err: any) { ElMessage.error(err.message || '迁移失败'); } finally { expertMigrateDlg.submitting = false; }
}

// ============ 客户管理 ============
const customerList = ref<any[]>([]);
const customerLoading = ref(false);
const customerPage = ref(1);
const customerSize = ref(20);
const customerTotal = ref(0);
const customerKeyWord = ref('');
const customerBrandId = ref<number | undefined>(undefined);
const customerSort = ref<{ prop: string; order: string } | null>(null);

async function fetchCustomerList() {
	customerLoading.value = true;
	try {
		const params: any = {
			dealerId: dealerId.value,
			page: customerPage.value,
			size: customerSize.value
		};
		if (customerKeyWord.value.trim()) params.keyWord = customerKeyWord.value.trim();
		if (customerBrandId.value) params.brandId = customerBrandId.value;
		if (customerSort.value) {
			params.order = customerSort.value.prop;
			params.sort = customerSort.value.order === 'ascending' ? 'asc' : 'desc';
		}
		const r = await service.user.account.page(params);
		customerList.value = r.list || [];
		customerTotal.value = r.pagination?.total || 0;
	} catch (err: any) { ElMessage.error(err.message || '获取客户列表失败'); } finally { customerLoading.value = false; }
}

function handleCustomerSearch() {
	customerPage.value = 1;
	fetchCustomerList();
}

function handleCustomerSort({ prop, order }: { prop: string; order: string }) {
	customerSort.value = order ? { prop, order } : null;
	customerPage.value = 1;
	fetchCustomerList();
}

// ============ 客户新增 ============
// 可选品牌为当前经销商代理的品牌（brandIds 为 simple-array，可能是 string[] 或逗号分隔字符串，须转数字）
const agentBrandOptions = computed(() => {
	const raw = dealerInfo.value?.brandIds;
	if (!raw) return [];
	const arr = Array.isArray(raw) ? raw : String(raw).split(',');
	const ids = arr.map((s: any) => Number(String(s).trim())).filter((n: number) => Number.isFinite(n) && n > 0);
	return brandList.value.filter((b: any) => ids.includes(Number(b.id)));
});

const customerAddFormRef = ref<FormInstance>();
const customerAddDlg = reactive({
	visible: false, submitting: false,
	form: { name: '', phone: '', brandId: undefined as number | undefined }
});

function openCustomerAddDialog() {
	const opts = agentBrandOptions.value;
	if (opts.length === 0) {
		ElMessage.warning('该经销商未配置代理品牌，无法新增客户');
		return;
	}
	customerAddDlg.form = { name: '', phone: '', brandId: opts[0].id };
	customerAddDlg.visible = true;
}

async function submitCustomerAdd() {
	const valid = await customerAddFormRef.value?.validate().catch(() => false);
	if (!valid) return;
	customerAddDlg.submitting = true;
	try {
		await service.user.account.add({
			name: customerAddDlg.form.name.trim(),
			phone: customerAddDlg.form.phone.trim(),
			brandId: customerAddDlg.form.brandId,
			// 显式指认门店为当前查看的经销商（后端 addBrandCustomer 支持显式 dealerId）
			dealerId: dealerId.value
		});
		ElMessage.success('新增成功');
		customerAddDlg.visible = false;
		await fetchCustomerList();
	} catch (err: any) { ElMessage.error(err.message || '操作失败'); } finally { customerAddDlg.submitting = false; }
}

// ============ 客户转移 ============
// 懒加载经销商树：仅在展开时按需获取子级（参考 OutboundPanel）
const dealerTreeCacheData = ref<any[]>([]);
const transferDlg = reactive({
	visible: false,
	submitting: false,
	count: 0,
	toDealerId: undefined as number | undefined
});

async function loadDealerTreeLazy(node: any, resolve: (data: any[]) => void) {
	try {
		const parentId = node.level === 0 ? user.info?.dealerId : node.data.id;
		const res = await service.dealer.dealer.list({ parentId, status: 1 });
		const children = (res || []).map((d: any) => ({
			id: d.id,
			label: d.name,
			value: d.id,
			parentId: d.parentId,
			level: d.level,
			isLeaf: d.level >= 2 || d.isStore === 1
		}));
		children.forEach((c: any) => {
			if (!dealerTreeCacheData.value.some((x: any) => x.id === c.id)) {
				dealerTreeCacheData.value.push(c);
			}
		});
		resolve(children);
	} catch (error) {
		console.error('加载经销商树失败:', error);
		resolve([]);
	}
}

async function openCustomerTransfer() {
	transferDlg.visible = true;
	transferDlg.toDealerId = undefined;
	transferDlg.submitting = false;
	// 重置懒加载经销商树缓存
	dealerTreeCacheData.value = [];
	// 确保管理员信息已加载（树根为用户所属经销商）
	if (!user.info) {
		try { await user.get(); } catch (_) { }
	}
	// 统计当前经销商客户账户数
	try {
		const r = await service.user.account.page({ dealerId: dealerId.value, page: 1, size: 1 });
		transferDlg.count = r.pagination?.total || 0;
	} catch (_) { transferDlg.count = 0; }
}

async function submitCustomerTransfer() {
	if (!transferDlg.toDealerId) { ElMessage.warning('请选择目标门店'); return; }
	if (transferDlg.toDealerId === dealerId.value) { ElMessage.warning('目标门店不能与原经销商相同'); return; }
	try {
		await ElMessageBox.confirm(
			`确定将当前经销商的全部客户账户转移到所选门店？此操作不可撤销。`,
			'客户转移',
			{ type: 'warning', confirmButtonText: '确认转移', cancelButtonText: '取消' }
		);
	} catch (_) { return; }
	transferDlg.submitting = true;
	try {
		const res = await (service.user.account as any).transfer({
			fromDealerId: dealerId.value,
			toDealerId: transferDlg.toDealerId
		});
		ElMessage.success(`成功转移 ${res?.count ?? 0} 个客户账户`);
		transferDlg.visible = false;
		await fetchCustomerList();
	} catch (err: any) { ElMessage.error(err.message || '客户转移失败'); } finally { transferDlg.submitting = false; }
}

// ============ Tab 切换 ============
async function handleTabChange(tabName: string | number) {
	if (tabName === 'basic') return;
	await nextTick();
	const key = tabName as 'account' | 'expert' | 'customer';
	if (key === 'account') await fetchAccountList();
	else if (key === 'expert') await fetchExpertList();
	else if (key === 'customer') await fetchCustomerList();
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

.customer-add-tip {
	margin-top: 4px;
	font-size: 12px;
	line-height: 1.6;
	color: var(--el-text-color-secondary);
}
</style>
