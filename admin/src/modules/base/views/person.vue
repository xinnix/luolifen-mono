<template>
	<div class="person-page">
		<!-- 顶部工具栏 -->
		<div class="person-toolbar">
			<el-input
				v-model="query.keyword"
				placeholder="搜索姓名 / 手机号 / 企微 userid / 标识值"
				clearable
				:prefix-icon="Search"
				class="keyword-input"
				@keyup.enter="search" />
			<el-select v-model="query.status" placeholder="全部状态" clearable class="status-select" @change="search">
				<el-option
					v-for="item in PERSON_STATUS_OPTIONS"
					:key="item.value"
					:label="item.label"
					:value="item.value" />
			</el-select>
			<el-select v-model="query.type" class="type-select" @change="search">
				<el-option
					v-for="item in typeOptions"
					:key="item.value"
					:label="item.label"
					:value="item.value" />
			</el-select>
			<el-button type="primary" :icon="Search" @click="search">查询</el-button>
			<el-button @click="reset">重置</el-button>
			<div class="flex-spacer" />
			<el-button :icon="Refresh" @click="loadData">刷新</el-button>
			<el-button-group>
				<el-button v-if="can('conflictList')" @click="go('/person/conflict')">身份对账</el-button>
				<el-button @click="go('/user/expertForAdmin')">全局美容师</el-button>
				<el-button @click="go('/user/guideForAdmin')">美导管理</el-button>
			</el-button-group>
		</div>

		<div class="person-tip">
			人员主档汇总后台账号、员工端账号、美导与美容师档案。美容师配对、门店指认请前往「全局美容师」；美导档案维护请前往「美导管理」。本页负责身份标识对账、合并与改挂。
		</div>

		<!-- 统计概览（点击可切换类型筛选） -->
		<div class="stat-row">
			<div
				v-for="item in statCards"
				:key="item.value"
				class="stat-card"
				:class="{ active: query.type === item.value }"
				@click="setType(item.value)">
				<div class="stat-num">{{ item.count }}</div>
				<div class="stat-label">{{ item.label }}</div>
			</div>
		</div>

		<!-- 列表 -->
		<div class="person-table-wrap">
			<el-table
				:data="list"
				v-loading="loading"
				border
				stripe
				size="small"
				row-key="personId"
				height="100%"
				class="person-table">
				<el-table-column type="expand" width="38">
					<template #default="{ row }">
						<div class="expand-box">
							<el-descriptions :column="2" size="small" border>
								<el-descriptions-item label="外部标识">
									<template v-if="row.wecomUserids?.length || row.unionids?.length || row.openids?.length">
										<div v-if="row.wecomUserids?.length" class="tag-line">
											<span class="tag-label">企微：</span>
											<el-tag v-for="v in row.wecomUserids" :key="v" size="small" class="inline-tag">{{ v }}</el-tag>
										</div>
										<div v-if="row.unionids?.length" class="tag-line">
											<span class="tag-label">unionid：</span>
											<el-tag v-for="v in row.unionids" :key="v" size="small" type="info" class="inline-tag">{{ v }}</el-tag>
										</div>
										<div v-if="row.openids?.length" class="tag-line">
											<span class="tag-label">openid：</span>
											<el-tag v-for="v in row.openids" :key="v" size="small" type="info" class="inline-tag">{{ v }}</el-tag>
										</div>
									</template>
									<span v-else class="text-muted">无外部标识</span>
								</el-descriptions-item>
								<el-descriptions-item label="关联档案">
									{{ relatedSummary(row) }}
								</el-descriptions-item>
								<el-descriptions-item label="冲突原因" :span="2">
									<template v-if="row.conflictReasons?.length">
										<el-tag
											v-for="c in row.conflictReasons"
											:key="c.reasonCode"
											:type="severityTag(c.severity)"
											size="small"
											class="inline-tag">
											{{ c.reasonLabel }}（{{ c.count }}）
										</el-tag>
									</template>
									<span v-else class="text-muted">无</span>
								</el-descriptions-item>
							</el-descriptions>
							<div class="expand-actions">
								<el-button type="primary" link size="small" @click="openDetail(row.personId)">
									查看完整详情 / 标识与审计
								</el-button>
							</div>
						</div>
					</template>
				</el-table-column>
				<el-table-column prop="personId" label="主档ID" width="78" align="center" />
				<el-table-column label="姓名" min-width="110">
					<template #default="{ row }">
						<el-link type="primary" :underline="false" @click="openDetail(row.personId)">
							{{ row.name || '（无姓名）' }}
						</el-link>
					</template>
				</el-table-column>
				<el-table-column label="手机号" min-width="135">
					<template #default="{ row }">
						<span>{{ row.phoneMasked || '-' }}</span>
						<el-tag
							v-if="row.phoneKind && row.phoneKind !== 'unknown'"
							:type="phoneKindTag(row.phoneKind)"
							size="small"
							class="inline-tag">
							{{ row.phoneKindLabel }}
						</el-tag>
					</template>
				</el-table-column>
				<el-table-column label="状态" width="92" align="center">
					<template #default="{ row }">
						<el-tag :type="personStatusTag(row.status)" size="small">{{ row.statusLabel }}</el-tag>
					</template>
				</el-table-column>
				<el-table-column label="合并指向" width="100" align="center">
					<template #default="{ row }">
						<el-link
							v-if="row.mergedIntoId"
							type="warning"
							:underline="false"
							@click="openDetail(row.mergedIntoId)">
							→ #{{ row.mergedIntoId }}
						</el-link>
						<span v-else class="text-muted">-</span>
					</template>
				</el-table-column>
				<el-table-column label="外部标识" min-width="160">
					<template #default="{ row }">
						<div v-if="row.wecomUserids?.length" class="id-line">
							<span class="tag-label">企微：</span>
							<el-tag v-for="v in row.wecomUserids.slice(0, 2)" :key="v" size="small">{{ v }}</el-tag>
							<span v-if="row.wecomUserids.length > 2" class="text-muted">+{{ row.wecomUserids.length - 2 }}</span>
						</div>
						<div v-if="row.unionids?.length" class="id-line">
							<span class="tag-label">unionid：</span>
							<span class="mono-text" :title="row.unionids.join(', ')">{{ shortText(row.unionids[0], 14) }}</span>
							<span v-if="row.unionids.length > 1" class="text-muted">+{{ row.unionids.length - 1 }}</span>
						</div>
						<div v-if="row.openids?.length" class="id-line">
							<span class="tag-label">openid：</span>
							<span class="mono-text" :title="row.openids.join(', ')">{{ shortText(row.openids[0], 14) }}</span>
							<span v-if="row.openids.length > 1" class="text-muted">+{{ row.openids.length - 1 }}</span>
						</div>
						<span v-if="!row.wecomUserids?.length && !row.unionids?.length && !row.openids?.length" class="text-muted">
							-
						</span>
					</template>
				</el-table-column>
				<el-table-column label="关联档案 / 账号" min-width="170">
					<template #default="{ row }">
						<div class="role-line">
							<el-tag v-for="role in row.roles" :key="role" size="small" type="info" class="inline-tag">
								{{ role }}
							</el-tag>
							<span v-if="!row.roles?.length" class="text-muted">无关联档案</span>
						</div>
						<div class="count-line">{{ relatedSummary(row) }}</div>
					</template>
				</el-table-column>
				<el-table-column label="冲突 / 待人工" min-width="150">
					<template #default="{ row }">
						<template v-if="row.conflictReasons?.length">
							<el-tag
								v-for="c in row.conflictReasons.slice(0, 2)"
								:key="c.reasonCode"
								:type="severityTag(c.severity)"
								size="small"
								class="inline-tag">
								{{ c.reasonLabel }}（{{ c.count }}）
							</el-tag>
							<span v-if="row.conflictReasons.length > 2" class="text-muted">
								等 {{ row.conflictReasons.length }} 类
							</span>
						</template>
						<el-tag v-else-if="row.pending" type="warning" size="small">待人工</el-tag>
						<el-tag v-else-if="row.isMerged" type="info" size="small">已合并</el-tag>
						<el-tag v-else type="success" size="small">正常</el-tag>
					</template>
				</el-table-column>
				<el-table-column label="操作" width="190" fixed="right">
					<template #default="{ row }">
						<el-button type="primary" link size="small" @click="openDetail(row.personId)">详情</el-button>
						<el-button
							v-if="can('mergePersons') && !row.isMerged"
							type="warning"
							link
							size="small"
							@click="openMerge({ sourcePersonId: row.personId })">
							合并
						</el-button>
						<el-button
							v-if="can('changeStatus') && !row.isMerged"
							:type="row.status === 1 ? 'danger' : 'success'"
							link
							size="small"
							@click="doChangeStatus(row, row.status === 1 ? 0 : 1)">
							{{ row.status === 1 ? '离职停用' : '设为在职' }}
						</el-button>
					</template>
				</el-table-column>
			</el-table>
		</div>

		<div class="pager">
			<el-pagination
				v-model:current-page="pagination.page"
				v-model:page-size="pagination.size"
				:total="pagination.total"
				:page-sizes="[10, 20, 50, 100]"
				layout="total, sizes, prev, pager, next, jumper"
				@current-change="loadData"
				@size-change="onSizeChange" />
		</div>

		<!-- 详情抽屉 -->
		<el-drawer
			v-model="detailVisible"
			:title="drawerTitle"
			size="64%"
			destroy-on-close
			@closed="onDetailClosed">
			<div v-loading="detailLoading" class="detail-body">
				<template v-if="detail">
					<el-alert
						v-if="detail.isMerged"
						type="warning"
						show-icon
						:closable="false"
						class="detail-alert"
						:title="`该主档已合并到 #${detail.mergedIntoId}${
							detail.mergedInto?.name ? ' ' + detail.mergedInto.name : ''
						}，标识与关联档案请到保留主档处理`">
						<el-button
							v-if="detail.mergedInto && !detail.mergedInto.missing"
							size="small"
							@click="openDetail(detail.mergedInto.personId)">
							查看目标主档
						</el-button>
					</el-alert>

					<el-alert
						v-if="detail.conflicts?.length"
						type="error"
						show-icon
						:closable="false"
						class="detail-alert"
						:title="`该主档存在 ${detail.conflicts.length} 项冲突 / 待人工提示，请核对后处理`" />

					<div class="detail-actions">
						<el-button
							v-if="can('mergePersons') && !detail.isMerged"
							type="warning"
							size="small"
							@click="openMerge({ sourcePersonId: detail.personId })">
							合并主档
						</el-button>
						<el-button
							v-if="can('bindIdentityManual') && !detail.isMerged"
							type="primary"
							size="small"
							@click="openBindForPerson(detail)">
							绑定标识
						</el-button>
						<el-button
							v-if="can('setPhoneShared') && !detail.isMerged && detail.phone"
							size="small"
							@click="openPhoneSharedForPerson(detail)">
							{{ detail.phoneKind === 'shared' ? '恢复个人号' : '标记公用号' }}
						</el-button>
						<el-button
							v-if="can('changeStatus') && !detail.isMerged && detail.status !== 1"
							type="success"
							size="small"
							@click="doChangeStatus(detail, 1)">
							设为在职
						</el-button>
						<el-button
							v-if="can('changeStatus') && !detail.isMerged && detail.status !== 0"
							type="danger"
							size="small"
							@click="doChangeStatus(detail, 0)">
							离职停用
						</el-button>
					</div>

					<el-descriptions title="基本信息" :column="2" border size="small">
						<el-descriptions-item label="主档ID">#{{ detail.personId }}</el-descriptions-item>
						<el-descriptions-item label="姓名">{{ detail.name || '（无姓名）' }}</el-descriptions-item>
						<el-descriptions-item label="手机号">
							{{ detail.phoneMasked || '-' }}
							<el-tag
								v-if="detail.phoneKind && detail.phoneKind !== 'unknown'"
								:type="phoneKindTag(detail.phoneKind)"
								size="small"
								class="inline-tag">
								{{ detail.phoneKindLabel }}
							</el-tag>
						</el-descriptions-item>
						<el-descriptions-item label="状态">
							<el-tag :type="personStatusTag(detail.status)" size="small">{{ detail.statusLabel }}</el-tag>
						</el-descriptions-item>
						<el-descriptions-item label="合并指向">
							<template v-if="detail.mergedIntoId">
								<el-link
									v-if="detail.mergedInto && !detail.mergedInto.missing"
									type="warning"
									:underline="false"
									@click="openDetail(detail.mergedIntoId)">
									#{{ detail.mergedIntoId }} {{ detail.mergedInto.name }} {{ detail.mergedInto.phoneMasked }}
								</el-link>
								<span v-else class="text-muted">#{{ detail.mergedIntoId }}（目标主档不存在）</span>
							</template>
							<span v-else class="text-muted">-</span>
						</el-descriptions-item>
						<el-descriptions-item label="被合并至此的主档">
							<template v-if="detail.mergedFrom?.length">
								<el-link
									v-for="m in detail.mergedFrom"
									:key="m.personId"
									type="primary"
									:underline="false"
									class="inline-link"
									@click="openDetail(m.personId)">
									#{{ m.personId }} {{ m.name }} {{ m.phoneMasked }}
								</el-link>
							</template>
							<span v-else class="text-muted">-</span>
						</el-descriptions-item>
						<el-descriptions-item label="备注" :span="2">{{ detail.remark || '-' }}</el-descriptions-item>
						<el-descriptions-item label="创建时间">{{ detail.createTime || '-' }}</el-descriptions-item>
						<el-descriptions-item label="更新时间">{{ detail.updateTime || '-' }}</el-descriptions-item>
					</el-descriptions>

					<!-- 冲突与建议动作 -->
					<el-divider content-position="left">冲突与异常提示（{{ detail.conflicts?.length || 0 }}）</el-divider>
					<el-empty
						v-if="!detail.conflicts?.length"
						description="暂无冲突与异常提示"
						:image-size="56" />
					<div v-else>
						<div v-for="c in detail.conflicts" :key="c.id" class="conflict-card">
							<div class="conflict-head">
								<el-tag :type="severityTag(c.severity)" size="small">{{ c.reasonLabel }}</el-tag>
								<span class="conflict-text">{{ c.detail }}</span>
							</div>
							<div class="conflict-meta">
								<span v-if="c.sourceTable || c.sourceId">来源：{{ conflictSourceText(c) }} · </span>
								<span>涉及主档：{{ (c.personIds?.length ? c.personIds : c.candidatePersonIds)?.map((id: number) => '#' + id).join('、') || '-' }}</span>
								<span v-if="c.suggestedAction"> · 建议：{{ c.suggestedAction }}</span>
							</div>
							<div v-if="conflictButtons(c).length" class="conflict-actions">
								<el-button
									v-for="btn in conflictButtons(c)"
									:key="btn.key"
									:type="btn.type"
									size="small"
									link
									@click="btn.handler()">
									{{ btn.label }}
								</el-button>
							</div>
						</div>
					</div>

					<!-- 标识 / 关联档案 / 审计 -->
					<el-tabs v-model="detailTab" class="detail-tabs">
						<el-tab-pane :label="`身份标识（${detail.identities?.length || 0}）`" name="identities">
							<el-table
								:data="detail.identities || []"
								size="small"
								border
								empty-text="该主档暂无身份标识">
								<el-table-column label="类型" width="120">
									<template #default="{ row }">{{ row.identityTypeLabel }}</template>
								</el-table-column>
								<el-table-column label="标识值" min-width="160" show-overflow-tooltip>
									<template #default="{ row }">
										<span :title="row.identityType === 'phone' ? '' : row.identityValue">
											{{ row.identityValueMasked }}
										</span>
									</template>
								</el-table-column>
								<el-table-column label="来源" min-width="180">
									<template #default="{ row }">
										{{ sourceTableLabel(row.sourceTable) }}#{{ row.sourceId }}
										<span v-if="row.sourceName" class="text-muted"> {{ row.sourceName }}</span>
									</template>
								</el-table-column>
								<el-table-column label="标记" width="160">
									<template #default="{ row }">
										<el-tag v-if="row.isPrimary" size="small" type="primary" class="inline-tag">主标识</el-tag>
										<el-tag v-if="row.isShared" size="small" type="warning" class="inline-tag">公用</el-tag>
										<el-tag :type="row.verified ? 'success' : 'danger'" size="small" class="inline-tag">
											{{ row.verified ? '已验证' : '未验证' }}
										</el-tag>
									</template>
								</el-table-column>
								<el-table-column label="操作" width="74" fixed="right">
									<template #default="{ row }">
										<el-button
											v-if="can('unbindIdentity')"
											type="danger"
											link
											size="small"
											@click="doUnbind(row)">
											解绑
										</el-button>
									</template>
								</el-table-column>
							</el-table>
						</el-tab-pane>

						<el-tab-pane :label="`关联档案（${relatedTotal(detail)}）`" name="sources">
							<div v-for="g in sourceGroups" :key="g.key" class="source-group">
								<div class="source-group-title">
									{{ g.title }}
									<el-tag size="small" type="info">{{ g.rows.length }}</el-tag>
								</div>
								<el-table
									v-if="g.rows.length"
									:data="g.rows"
									size="small"
									border
									style="margin-bottom: 12px">
									<el-table-column prop="id" label="ID" width="68" />
									<el-table-column
										v-for="f in g.fields"
										:key="f.prop"
										:label="f.label"
										:min-width="f.minWidth || 100"
										show-overflow-tooltip>
										<template #default="{ row }">
											{{ f.format ? f.format(row) : row[f.prop] ?? '-' }}
										</template>
									</el-table-column>
									<el-table-column label="操作" width="72" fixed="right">
										<template #default="{ row }">
											<el-button
												v-if="can('moveSourceRow')"
												type="primary"
												link
												size="small"
												@click="openMoveForSource(g.table, row)">
												改挂
											</el-button>
										</template>
									</el-table-column>
								</el-table>
								<div v-else class="source-empty">暂无关联记录</div>
							</div>
						</el-tab-pane>

						<el-tab-pane v-if="can('opLogs')" :label="`操作审计（${detail.opLogs?.length || 0}）`" name="logs">
							<el-table
								:data="detail.opLogs || []"
								size="small"
								border
								empty-text="暂无人工操作审计">
								<el-table-column type="expand" width="38">
									<template #default="{ row }">
										<div class="log-json-grid">
											<div>
												<div class="log-json-title">操作前</div>
												<pre class="json-pre">{{ prettyJson(row.before) }}</pre>
											</div>
											<div>
												<div class="log-json-title">操作后</div>
												<pre class="json-pre">{{ prettyJson(row.after) }}</pre>
											</div>
										</div>
									</template>
								</el-table-column>
								<el-table-column prop="createTime" label="时间" width="168" />
								<el-table-column label="操作人" width="120">
									<template #default="{ row }">
										{{ row.operatorName || (row.operatorId ? '#' + row.operatorId : '-') }}
									</template>
								</el-table-column>
								<el-table-column label="动作" width="110">
									<template #default="{ row }">
										<el-tag size="small" type="primary">{{ opActionLabel(row.action) }}</el-tag>
									</template>
								</el-table-column>
								<el-table-column label="对象" min-width="150">
									<template #default="{ row }">
										<template v-if="row.sourceTable">
											{{ sourceTableLabel(row.sourceTable) }}#{{ row.sourceId ?? '-' }}
										</template>
										<template v-else>主档 #{{ row.personId ?? '-' }}</template>
									</template>
								</el-table-column>
								<el-table-column prop="remark" label="备注" min-width="150" show-overflow-tooltip />
							</el-table>
						</el-tab-pane>
					</el-tabs>
				</template>
				<el-empty v-else-if="!detailLoading" description="未找到人员主档" />
			</div>
		</el-drawer>

		<!-- 人工操作弹窗 -->
		<merge-dialog
			v-model="mergeVisible"
			:source-person-id="mergeDefaults.sourcePersonId"
			:target-person-id="mergeDefaults.targetPersonId"
			:initial-persons="mergeDefaults.initialPersons"
			@done="onOpDone" />
		<bind-identity-dialog
			v-model="bindVisible"
			:person-id="bindDefaults.personId"
			:person-label="bindDefaults.personLabel"
			@done="onOpDone" />
		<move-source-dialog
			v-model="moveVisible"
			:source-table="moveDefaults.sourceTable"
			:source-id="moveDefaults.sourceId"
			:source-name="moveDefaults.sourceName"
			:phone-masked="moveDefaults.phoneMasked"
			:current-person-id="moveDefaults.currentPersonId"
			:candidate-person-ids="moveDefaults.candidatePersonIds"
			:initial-persons="moveDefaults.initialPersons"
			@done="onOpDone" />
		<phone-shared-dialog
			v-model="sharedVisible"
			:person-id="sharedDefaults.personId"
			:persons="sharedDefaults.persons"
			:default-shared="sharedDefaults.defaultShared"
			@done="onOpDone" />
		<unbind-identity-dialog
			v-model="unbindVisible"
			:person-id="unbindDefaults.personId"
			:persons="unbindDefaults.persons"
			@done="onOpDone" />
	</div>
</template>

<script lang="ts" setup>
defineOptions({
	name: 'base-person'
});

import { computed, onMounted, reactive, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ElMessage, ElMessageBox } from 'element-plus';
import { Search, Refresh } from '@element-plus/icons-vue';
import { useCool } from '/@/cool';
import MergeDialog from '../components/person/merge-dialog.vue';
import BindIdentityDialog from '../components/person/bind-identity-dialog.vue';
import MoveSourceDialog from '../components/person/move-source-dialog.vue';
import PhoneSharedDialog from '../components/person/phone-shared-dialog.vue';
import UnbindIdentityDialog from '../components/person/unbind-identity-dialog.vue';
import {
	PERSON_STATUS_OPTIONS,
	actionTypeLabel,
	conflictActionAvailable,
	conflictSourceText,
	opActionLabel,
	personBrief,
	personStatusTag,
	phoneKindTag,
	prettyJson,
	severityTag,
	sourceTableLabel,
	type PersonOption
} from '../utils/person';

const { service } = useCool();
const route = useRoute();
const router = useRouter();

type Person = any;
type Conflict = any;

function can(action: string): boolean {
	return Boolean((service.base.person as any)?._permission?.[action]);
}

// ---------- 列表 ----------
const query = reactive({
	keyword: '',
	status: '',
	type: 'all'
});
const pagination = reactive({
	page: 1,
	size: 20,
	total: 0
});
const list = ref<Person[]>([]);
const loading = ref(false);
const counts = ref({
	total: 0,
	conflict: 0,
	pending: 0,
	merged: 0,
	normal: 0
});

const typeOptions = computed(() => [
	{ value: 'all', label: `全部类型（${counts.value.total}）` },
	{ value: 'conflict', label: `有冲突（${counts.value.conflict}）` },
	{ value: 'pending', label: `待人工（${counts.value.pending}）` },
	{ value: 'merged', label: `已合并（${counts.value.merged}）` },
	{ value: 'normal', label: `正常（${counts.value.normal}）` }
]);

const statCards = computed(() => [
	{ value: 'all', label: '全部主档', count: counts.value.total },
	{ value: 'pending', label: '待人工', count: counts.value.pending },
	{ value: 'conflict', label: '有冲突', count: counts.value.conflict },
	{ value: 'merged', label: '已合并', count: counts.value.merged },
	{ value: 'normal', label: '正常', count: counts.value.normal }
]);

async function loadData() {
	loading.value = true;
	try {
		const res: any = await service.base.person.personPage({
			page: pagination.page,
			size: pagination.size,
			keyword: query.keyword?.trim() || undefined,
			status: query.status === '' || query.status == null ? undefined : Number(query.status),
			type: query.type || 'all'
		});
		list.value = res?.list || [];
		pagination.total = Number(res?.pagination?.total ?? 0);
		counts.value = {
			total: Number(res?.counts?.total ?? 0),
			conflict: Number(res?.counts?.conflict ?? 0),
			pending: Number(res?.counts?.pending ?? 0),
			merged: Number(res?.counts?.merged ?? 0),
			normal: Number(res?.counts?.normal ?? 0)
		};
		// 当前页因筛选/操作后无数据时回退一页
		if (list.value.length === 0 && pagination.total > 0 && pagination.page > 1) {
			pagination.page = 1;
			await loadData();
		}
	} catch (e: any) {
		ElMessage.error(e?.message || '加载人员主档列表失败');
		list.value = [];
		pagination.total = 0;
	} finally {
		loading.value = false;
	}
}

function search() {
	pagination.page = 1;
	loadData();
}

function reset() {
	query.keyword = '';
	query.status = '';
	query.type = 'all';
	search();
}

function setType(type: string) {
	query.type = type;
	search();
}

function onSizeChange() {
	pagination.page = 1;
	loadData();
}

function relatedSummary(row: any): string {
	const c = row?.relatedCounts || {};
	const parts = [
		`后台账号 ${c.baseSysUser ?? 0}`,
		`员工端 ${c.staffStaff ?? 0}`,
		`美导 ${c.guide ?? 0}`,
		`美容师 ${c.expert ?? 0}`,
		`C端用户 ${c.userInfo ?? 0}`,
		`标识 ${c.identities ?? 0}`
	];
	return parts.join(' · ');
}

function relatedTotal(detail: any): number {
	const c = detail?.relatedCounts || {};
	return (
		Number(c.baseSysUser || 0) +
		Number(c.staffStaff || 0) +
		Number(c.guide || 0) +
		Number(c.expert || 0) +
		Number(c.userInfo || 0)
	);
}

function shortText(value: unknown, max = 16): string {
	const text = String(value ?? '');
	if (text.length <= max) return text;
	return `${text.slice(0, max)}…`;
}

function go(path: string) {
	router.push(path);
}

// ---------- 详情 ----------
const detailVisible = ref(false);
const detailLoading = ref(false);
const detail = ref<Person | null>(null);
const detailTab = ref('identities');

const drawerTitle = computed(() =>
	detail.value
		? `人员主档 #${detail.value.personId} · ${detail.value.name || '（无姓名）'}`
		: '人员主档详情'
);

async function openDetail(personId: number | string) {
	const id = Number(personId);
	if (!Number.isInteger(id) || id <= 0) return;
	detailVisible.value = true;
	detailLoading.value = true;
	detail.value = null;
	detailTab.value = 'identities';
	try {
		detail.value = await service.base.person.personDetail({ personId: id });
	} catch (e: any) {
		ElMessage.error(e?.message || '加载人员主档详情失败');
		detailVisible.value = false;
	} finally {
		detailLoading.value = false;
	}
}

async function reloadDetail() {
	const id = Number(detail.value?.personId);
	if (!Number.isInteger(id) || id <= 0) return;
	try {
		detail.value = await service.base.person.personDetail({ personId: id });
	} catch (e: any) {
		ElMessage.error(e?.message || '刷新人员主档详情失败');
	}
}

function onDetailClosed() {
	detail.value = null;
	if (route.query.personId) {
		const nextQuery = { ...route.query };
		delete nextQuery.personId;
		router.replace({ path: route.path, query: nextQuery });
	}
}

async function handleRouteQuery() {
	const id = Number(route.query.personId);
	if (Number.isInteger(id) && id > 0) {
		await openDetail(id);
	}
}

function detailSummary(d: Person): PersonOption {
	return {
		personId: Number(d.personId),
		name: d.name,
		phoneMasked: d.phoneMasked,
		status: Number(d.status),
		phoneKind: d.phoneKind
	};
}

// 关联档案分组表格
const sourceGroups = computed(() => {
	const d = detail.value;
	if (!d) return [];
	const statusText = (row: any) => (Number(row?.status) === 1 ? '启用' : Number(row?.status) === 0 ? '停用' : row?.status ?? '-');
	return [
		{
			key: 'baseSysUser',
			table: 'base_sys_user',
			title: '后台账号 base_sys_user',
			rows: d.baseSysUsers || [],
			fields: [
				{ prop: 'username', label: '账号', minWidth: 120 },
				{ prop: 'name', label: '姓名', minWidth: 100 },
				{ prop: 'phoneMasked', label: '手机号', minWidth: 120 },
				{ prop: 'status', label: '状态', minWidth: 80, format: statusText },
				{ prop: 'dealerName', label: '经销商', minWidth: 120 }
			]
		},
		{
			key: 'staffStaff',
			table: 'staff_staff',
			title: '员工端账号 staff_staff',
			rows: d.staffStaffs || [],
			fields: [
				{ prop: 'nickname', label: '昵称', minWidth: 110 },
				{ prop: 'phoneMasked', label: '手机号', minWidth: 120 },
				{ prop: 'status', label: '状态', minWidth: 80, format: statusText },
				{ prop: 'adminId', label: '后台账号ID', minWidth: 100 }
			]
		},
		{
			key: 'guide',
			table: 'user_guide',
			title: '美导档案 user_guide',
			rows: d.guides || [],
			fields: [
				{ prop: 'name', label: '姓名', minWidth: 100 },
				{ prop: 'phoneMasked', label: '手机号', minWidth: 120 },
				{ prop: 'guideCode', label: '美导编号', minWidth: 110 },
				{ prop: 'status', label: '状态', minWidth: 80, format: statusText },
				{ prop: 'adminUserId', label: '后台账号ID', minWidth: 100 }
			]
		},
		{
			key: 'expert',
			table: 'user_expert',
			title: '美容师档案 user_expert',
			rows: d.experts || [],
			fields: [
				{ prop: 'name', label: '姓名', minWidth: 100 },
				{ prop: 'phoneMasked', label: '手机号', minWidth: 120 },
				{ prop: 'salerCode', label: '美容师编号', minWidth: 110 },
				{ prop: 'status', label: '状态', minWidth: 80, format: statusText },
				{ prop: 'dealerName', label: '经销商', minWidth: 120 },
				{ prop: 'storeName', label: '门店', minWidth: 120 }
			]
		},
		{
			key: 'userInfo',
			table: 'user_info',
			title: 'C端用户 user_info',
			rows: d.userInfos || [],
			fields: [
				{ prop: 'realName', label: '姓名', minWidth: 100 },
				{ prop: 'nickName', label: '昵称', minWidth: 100 },
				{ prop: 'phoneMasked', label: '手机号', minWidth: 120 },
				{ prop: 'identity', label: '身份', minWidth: 90 },
				{ prop: 'unionid', label: 'unionid', minWidth: 160 }
			]
		}
	];
});

function sourceRowName(table: string, row: any): string {
	if (!row) return '';
	if (table === 'base_sys_user') return String(row.name || row.nickName || row.username || '').trim();
	if (table === 'staff_staff') return String(row.nickname || '').trim();
	if (table === 'user_info') return String(row.realName || row.nickName || '').trim();
	return String(row.name || '').trim();
}

// ---------- 操作弹窗状态 ----------
const mergeVisible = ref(false);
const mergeDefaults = reactive<{
	sourcePersonId: number | null;
	targetPersonId: number | null;
	initialPersons: PersonOption[];
}>({
	sourcePersonId: null,
	targetPersonId: null,
	initialPersons: []
});

function openMerge(opts: {
	sourcePersonId?: number | null;
	targetPersonId?: number | null;
	initialPersons?: PersonOption[];
}) {
	mergeDefaults.sourcePersonId = opts.sourcePersonId ?? null;
	mergeDefaults.targetPersonId = opts.targetPersonId ?? null;
	mergeDefaults.initialPersons = opts.initialPersons || [];
	mergeVisible.value = true;
}

const bindVisible = ref(false);
const bindDefaults = reactive<{
	personId: number | null;
	personLabel: string;
}>({
	personId: null,
	personLabel: ''
});

function openBindForPerson(person: Person) {
	bindDefaults.personId = Number(person.personId);
	bindDefaults.personLabel = `${person.name || '（无姓名）'} ${person.phoneMasked || ''}`.trim();
	bindVisible.value = true;
}

const moveVisible = ref(false);
const moveDefaults = reactive<{
	sourceTable: string;
	sourceId: number | null;
	sourceName: string;
	phoneMasked: string;
	currentPersonId: number | null;
	candidatePersonIds: number[];
	initialPersons: PersonOption[];
}>({
	sourceTable: '',
	sourceId: null,
	sourceName: '',
	phoneMasked: '',
	currentPersonId: null,
	candidatePersonIds: [],
	initialPersons: []
});

function openMove(opts: Partial<typeof moveDefaults>) {
	moveDefaults.sourceTable = opts.sourceTable || '';
	moveDefaults.sourceId = opts.sourceId ?? null;
	moveDefaults.sourceName = opts.sourceName || '';
	moveDefaults.phoneMasked = opts.phoneMasked || '';
	moveDefaults.currentPersonId = opts.currentPersonId ?? null;
	moveDefaults.candidatePersonIds = opts.candidatePersonIds || [];
	moveDefaults.initialPersons = opts.initialPersons || [];
	moveVisible.value = true;
}

function openMoveForSource(table: string, row: any) {
	openMove({
		sourceTable: table,
		sourceId: Number(row.id),
		sourceName: sourceRowName(table, row),
		phoneMasked: row.phoneMasked || '',
		currentPersonId: detail.value ? Number(detail.value.personId) : null
	});
}

const sharedVisible = ref(false);
const sharedDefaults = reactive<{
	personId: number | null;
	persons: PersonOption[];
	defaultShared: boolean | null;
}>({
	personId: null,
	persons: [],
	defaultShared: null
});

function openPhoneShared(opts: {
	personId?: number | null;
	persons?: PersonOption[];
	defaultShared?: boolean | null;
}) {
	sharedDefaults.personId = opts.personId ?? null;
	sharedDefaults.persons = opts.persons || [];
	sharedDefaults.defaultShared = opts.defaultShared ?? null;
	sharedVisible.value = true;
}

function openPhoneSharedForPerson(person: Person) {
	openPhoneShared({
		personId: Number(person.personId),
		persons: [detailSummary(person)],
		defaultShared: person.phoneKind === 'shared' ? false : true
	});
}

const unbindVisible = ref(false);
const unbindDefaults = reactive<{
	personId: number | null;
	persons: PersonOption[];
}>({
	personId: null,
	persons: []
});

function openUnbind(opts: { personId?: number | null; persons?: PersonOption[] }) {
	unbindDefaults.personId = opts.personId ?? null;
	unbindDefaults.persons = opts.persons || [];
	unbindVisible.value = true;
}

// ---------- 冲突项操作 ----------
function conflictPersons(c: Conflict): PersonOption[] {
	const map = new Map<number, PersonOption>();
	for (const p of c.persons || []) {
		if (p && Number(p.personId) > 0) map.set(Number(p.personId), p);
	}
	const ids = [...(c.personIds || []), ...(c.candidatePersonIds || [])];
	for (const rawId of ids) {
		const id = Number(rawId);
		if (!Number.isInteger(id) || id <= 0 || map.has(id)) continue;
		if (detail.value && Number(detail.value.personId) === id) {
			map.set(id, detailSummary(detail.value));
		} else {
			map.set(id, { personId: id });
		}
	}
	return Array.from(map.values());
}

function conflictButtons(c: Conflict): Array<{ key: string; label: string; type: any; handler: () => void }> {
	const buttons: Array<{ key: string; label: string; type: any; handler: () => void }> = [];
	const actionTypes: string[] = c.actionTypes || [];
	if (can('moveSourceRow') && conflictActionAvailable(c, 'moveSource')) {
		buttons.push({
			key: 'move',
			label: c.sourceTable && c.sourceId ? '指定 / 新建主档' : `改挂（${actionTypeLabel('moveSource')}）`,
			type: 'primary',
			handler: () => openMoveForConflict(c)
		});
	}
	if (can('mergePersons') && conflictActionAvailable(c, 'merge')) {
		buttons.push({
			key: 'merge',
			label: '合并主档',
			type: 'warning',
			handler: () => openMergeForConflict(c)
		});
	}
	if (
		can('setPhoneShared') &&
		(conflictActionAvailable(c, 'markShared') || conflictActionAvailable(c, 'unmarkShared'))
	) {
		const sharedDefault = actionTypes.includes('unmarkShared') && !actionTypes.includes('markShared') ? false : null;
		buttons.push({
			key: 'shared',
			label: actionTypes.includes('unmarkShared') && !actionTypes.includes('markShared') ? '恢复个人号' : '公用号设置',
			type: 'primary',
			handler: () =>
				openPhoneShared({
					personId: conflictPersons(c)[0]?.personId ?? null,
					persons: conflictPersons(c),
					defaultShared: sharedDefault
				})
		});
	}
	if (can('unbindIdentity') && conflictActionAvailable(c, 'unbindIdentity')) {
		buttons.push({
			key: 'unbind',
			label: '解绑标识',
			type: 'danger',
			handler: () => openUnbindForConflict(c)
		});
	}
	if (can('bindIdentityManual') && conflictActionAvailable(c, 'bindIdentity')) {
		buttons.push({
			key: 'bind',
			label: '绑定标识',
			type: 'primary',
			handler: () => openBindForConflict(c)
		});
	}
	return buttons;
}

function openMergeForConflict(c: Conflict) {
	const persons = conflictPersons(c);
	const ids = [...(c.personIds || []), ...(c.candidatePersonIds || [])]
		.map(Number)
		.filter((id, idx, arr) => arr.indexOf(id) === idx);
	let source: number | null = ids[0] ?? null;
	let target: number | null = ids[1] ?? null;
	// 若从某个人主档详情进入该冲突，默认保留当前主档（当前主档作为目标）
	if (detail.value && ids.includes(Number(detail.value.personId)) && ids.length >= 2) {
		target = Number(detail.value.personId);
		source = ids.find(id => id !== target) ?? null;
	}
	openMerge({ sourcePersonId: source, targetPersonId: target, initialPersons: persons });
}

function openMoveForConflict(c: Conflict) {
	openMove({
		sourceTable: c.sourceTable,
		sourceId: Number(c.sourceId),
		sourceName: c.sourceName || '',
		phoneMasked: c.phoneMasked || '',
		currentPersonId: null,
		candidatePersonIds: [...(c.candidatePersonIds || []), ...(c.personIds || [])].map(Number),
		initialPersons: conflictPersons(c)
	});
}

function openUnbindForConflict(c: Conflict) {
	const persons = conflictPersons(c);
	openUnbind({ personId: persons[0]?.personId ?? null, persons });
}

function openBindForConflict(c: Conflict) {
	const persons = conflictPersons(c);
	const first = persons[0];
	if (!first) {
		ElMessage.warning('该冲突项未关联人员主档');
		return;
	}
	bindDefaults.personId = Number(first.personId);
	bindDefaults.personLabel = personBrief(first);
	bindVisible.value = true;
}

// ---------- 状态变更 / 解绑 ----------
async function doChangeStatus(person: Person, targetStatus: 0 | 1) {
	const id = Number(person.personId);
	const name = person.name || '（无姓名）';
	const label = targetStatus === 1 ? '设为在职' : '离职/停用';
	const message =
		targetStatus === 1
			? `确认将人员主档 #${id}（${name}）设为在职？启用仅恢复主档状态，已停用的后台账号与员工端账号需按需单独启用。`
			: `确认将人员主档 #${id}（${name}）设为离职/停用？将联动停用其名下后台账号与员工端账号，并派发员工停用事件。`;
	try {
		await ElMessageBox.confirm(message, `确认${label}`, {
			type: 'warning',
			confirmButtonText: label,
			cancelButtonText: '取消'
		});
	} catch {
		return;
	}
	try {
		const res: any = await service.base.person.changeStatus({ personId: id, status: targetStatus });
		if (res?.ok) {
			ElMessage.success(
				res.changed
					? targetStatus === 1
						? '已设为在职'
						: '已离职/停用，并联动停用名下账号'
					: '状态未变化，无需重复操作'
			);
			if (res.note && res.changed) {
				ElMessage.info({ message: res.note, duration: 5000 });
			}
			await onOpDone();
		} else {
			ElMessage.error(res?.message || '状态变更失败');
		}
	} catch (e: any) {
		ElMessage.error(e?.message || '状态变更失败');
	}
}

async function doUnbind(row: any) {
	try {
		await ElMessageBox.confirm(
			`确认解绑「${row.identityTypeLabel}：${row.identityValueMasked}」（来源 ${sourceTableLabel(
				row.sourceTable
			)}#${row.sourceId}）？解绑后不会自动恢复。`,
			'确认解绑标识',
			{
				type: 'warning',
				confirmButtonText: '确认解绑',
				cancelButtonText: '取消'
			}
		);
	} catch {
		return;
	}
	try {
		const res: any = await service.base.person.unbindIdentity({ identityId: Number(row.id) });
		if (res?.ok) {
			ElMessage.success(res.alreadyGone ? '该标识已不存在，无需重复解绑' : '标识解绑成功');
			await onOpDone();
		} else {
			ElMessage.error(res?.message || '解绑失败');
		}
	} catch (e: any) {
		ElMessage.error(e?.message || '解绑失败');
	}
}

async function onOpDone() {
	const tasks: Promise<any>[] = [loadData()];
	if (detailVisible.value && detail.value?.personId) {
		tasks.push(reloadDetail());
	}
	await Promise.all(tasks);
}

onMounted(async () => {
	await loadData();
	await handleRouteQuery();
});

watch(
	() => route.query.personId,
	() => {
		handleRouteQuery();
	}
);
</script>

<style scoped>
.person-page {
	/* 框架 .app-views 是固定高度 + overflow:hidden 的容器，页面必须全高布局，否则内容超高会把分页器裁剪出可视区 */
	height: 100%;
	display: flex;
	flex-direction: column;
	overflow: hidden;
	box-sizing: border-box;
	padding: 12px;
}
.person-toolbar {
	flex-shrink: 0;
	display: flex;
	align-items: center;
	gap: 8px;
	flex-wrap: wrap;
	margin-bottom: 8px;
}
.keyword-input {
	width: 300px;
}
.status-select {
	width: 130px;
}
.type-select {
	width: 170px;
}
.flex-spacer {
	flex: 1;
}
.person-tip {
	flex-shrink: 0;
	margin-bottom: 10px;
	padding: 7px 12px;
	font-size: 12px;
	line-height: 1.6;
	color: var(--el-text-color-secondary);
	background: var(--el-fill-color-light);
	border-radius: 4px;
}
.stat-row {
	flex-shrink: 0;
	display: flex;
	gap: 10px;
	margin-bottom: 10px;
	flex-wrap: wrap;
}
.stat-card {
	min-width: 112px;
	padding: 8px 14px;
	border: 1px solid var(--el-border-color-light);
	border-radius: 6px;
	background: var(--el-bg-color);
	cursor: pointer;
	transition: all 0.15s;
}
.stat-card:hover {
	border-color: var(--el-color-primary-light-5);
}
.stat-card.active {
	border-color: var(--el-color-primary);
	background: var(--el-color-primary-light-9);
}
.stat-num {
	font-size: 20px;
	font-weight: 600;
	line-height: 1.2;
	color: var(--el-text-color-primary);
}
.stat-label {
	margin-top: 2px;
	font-size: 12px;
	color: var(--el-text-color-secondary);
}
.person-table-wrap {
	flex: 1;
	min-height: 0;
	overflow: hidden;
}
.person-table {
	width: 100%;
}
.expand-box {
	padding: 4px 8px;
}
.expand-actions {
	margin-top: 8px;
	text-align: right;
}
.tag-line {
	line-height: 1.9;
	word-break: break-all;
}
.tag-label {
	color: var(--el-text-color-secondary);
}
.inline-tag {
	margin-right: 4px;
	margin-bottom: 2px;
}
.id-line {
	line-height: 1.9;
}
.mono-text {
	font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
	font-size: 12px;
}
.role-line {
	line-height: 1.8;
}
.count-line {
	font-size: 12px;
	color: var(--el-text-color-secondary);
}
.text-muted {
	color: var(--el-text-color-secondary);
}
.pager {
	flex-shrink: 0;
	display: flex;
	justify-content: flex-end;
	margin-top: 12px;
}
.detail-body {
	min-height: 200px;
}
.detail-alert {
	margin-bottom: 10px;
}
.detail-actions {
	display: flex;
	gap: 8px;
	flex-wrap: wrap;
	margin-bottom: 12px;
}
.conflict-card {
	padding: 10px 12px;
	margin-bottom: 8px;
	border: 1px solid var(--el-border-color-lighter);
	border-radius: 6px;
	background: var(--el-fill-color-blank);
}
.conflict-head {
	display: flex;
	align-items: flex-start;
	gap: 8px;
}
.conflict-text {
	font-size: 13px;
	line-height: 1.5;
	color: var(--el-text-color-primary);
}
.conflict-meta {
	margin-top: 5px;
	font-size: 12px;
	line-height: 1.6;
	color: var(--el-text-color-secondary);
}
.conflict-actions {
	margin-top: 4px;
	display: flex;
	gap: 6px;
	flex-wrap: wrap;
}
.detail-tabs {
	margin-top: 14px;
}
.source-group-title {
	margin: 4px 0 6px;
	font-size: 13px;
	font-weight: 600;
	color: var(--el-text-color-primary);
}
.source-empty {
	margin-bottom: 12px;
	font-size: 12px;
	color: var(--el-text-color-secondary);
}
.log-json-grid {
	display: grid;
	grid-template-columns: 1fr 1fr;
	gap: 10px;
	padding: 6px 10px;
}
.log-json-title {
	margin-bottom: 4px;
	font-size: 12px;
	font-weight: 600;
	color: var(--el-text-color-secondary);
}
.json-pre {
	margin: 0;
	padding: 8px;
	max-height: 260px;
	overflow: auto;
	font-size: 12px;
	line-height: 1.5;
	white-space: pre-wrap;
	word-break: break-all;
	background: var(--el-fill-color-light);
	border-radius: 4px;
}
.inline-link {
	margin-right: 8px;
}
</style>
