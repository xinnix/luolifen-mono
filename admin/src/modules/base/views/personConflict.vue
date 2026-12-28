<template>
	<div class="conflict-page">
		<!-- 顶部工具栏 -->
		<div class="conflict-toolbar">
			<el-input
				v-model="query.keyword"
				placeholder="搜索来源行 / 姓名 / 手机号 / 冲突说明"
				clearable
				:prefix-icon="Search"
				class="keyword-input"
				@keyup.enter="search" />
			<el-button type="primary" :icon="Search" @click="search">查询</el-button>
			<el-button @click="reset">重置</el-button>
			<div class="flex-spacer" />
			<el-button :icon="Refresh" @click="loadList">刷新</el-button>
			<el-button-group>
				<el-button @click="go('/person/master')">人员主档</el-button>
				<el-button @click="go('/user/expertForAdmin')">全局美容师</el-button>
				<el-button @click="go('/user/guideForAdmin')">美导管理</el-button>
			</el-button-group>
		</div>

		<div class="conflict-tip">
			身份对账按批 1 回填脚本的冲突分类与已挂接后的全局异常汇总待人工处理条目（同号异名、共用号、占位 unionid、无主档源表行、标识重复等）。每条冲突均可直接指定/新建人员主档、合并、设置公用号、解绑标识、改挂源表行或离职停用；操作前二次确认，成功后自动刷新并写入审计日志。
		</div>

		<div class="conflict-layout">
			<!-- 左侧：按原因分组 -->
			<div class="reason-panel">
				<div class="reason-panel-title">冲突原因分组</div>
				<div
					class="reason-item"
					:class="{ active: query.reason === 'all' }"
					@click="selectReason('all')">
					<div class="reason-top">
						<span class="reason-name">全部原因</span>
						<el-tag size="small" round type="info">{{ total }}</el-tag>
					</div>
					<div class="reason-desc">按严重级别（高→中→低）与原因排序</div>
				</div>
				<el-empty
					v-if="reasons.length === 0 && !loading"
					description="暂无待处理冲突"
					:image-size="56" />
				<div
					v-for="r in reasons"
					:key="r.reasonCode"
					class="reason-item"
					:class="{ active: query.reason === r.reasonCode }"
					@click="selectReason(r.reasonCode)">
					<div class="reason-top">
						<el-tag :type="severityTag(r.severity)" size="small">
							{{ SEVERITY_LABEL[r.severity] || r.severity }}
						</el-tag>
						<span class="reason-name">{{ r.label }}</span>
						<el-tag size="small" round type="info">{{ r.count }}</el-tag>
					</div>
					<div class="reason-desc">{{ r.description }}</div>
				</div>
			</div>

			<!-- 右侧：筛选说明 + 冲突列表 -->
			<div class="conflict-main">
				<div class="reason-header">
					<template v-if="selectedReason">
						<div class="reason-header-title">
							<el-tag :type="severityTag(selectedReason.severity)" size="small">
								{{ SEVERITY_LABEL[selectedReason.severity] || selectedReason.severity }}风险
							</el-tag>
							<span class="title-text">{{ selectedReason.label }}</span>
							<span class="text-muted">（{{ selectedReason.reasonCode }} · {{ selectedReason.count }} 条）</span>
						</div>
						<div class="reason-header-line">说明：{{ selectedReason.description || '-' }}</div>
						<div class="reason-header-line">建议：{{ selectedReason.suggestedAction || '-' }}</div>
						<div v-if="selectedReason.actionTypes?.length" class="reason-header-line">
							建议动作：
							<el-tag
								v-for="a in selectedReason.actionTypes"
								:key="a"
								size="small"
								type="info"
								class="inline-tag">
								{{ actionTypeLabel(a) }}
							</el-tag>
						</div>
					</template>
					<template v-else>
						<div class="reason-header-title">
							<span class="title-text">全部原因</span>
							<span class="text-muted">（共 {{ total }} 条冲突 / 待人工条目）</span>
						</div>
						<div class="reason-header-line">
							点击左侧原因可按分类筛选；展开行可查看冲突详情、建议动作与涉及主档，涉及主档可跳转人员主档详情。
						</div>
					</template>
				</div>

				<div class="conflict-table-wrap">
					<el-table
						:data="list"
						v-loading="loading"
						border
						stripe
						size="small"
						row-key="id"
						height="100%"
						class="conflict-table">
						<el-table-column type="expand" width="38">
							<template #default="{ row }">
								<div class="expand-box">
									<div class="detail-line"><span class="detail-label">冲突说明：</span>{{ row.detail }}</div>
									<div class="detail-line"><span class="detail-label">建议处理：</span>{{ row.suggestedAction }}</div>
									<div v-if="row.actionTypes?.length" class="detail-line">
										<span class="detail-label">可用动作：</span>
										<el-tag
											v-for="a in row.actionTypes"
											:key="a"
											size="small"
											type="info"
											class="inline-tag">
											{{ actionTypeLabel(a) }}
										</el-tag>
									</div>
									<div class="detail-line">
										<span class="detail-label">主档ID：</span>
										涉及 {{ (row.personIds || []).map((id: number) => '#' + id).join('、') || '-' }}
										<span class="detail-sep">·</span>
										候选 {{ (row.candidatePersonIds || []).map((id: number) => '#' + id).join('、') || '-' }}
									</div>
									<div class="involved-persons">
										<div class="involved-title">涉及 / 候选人员主档</div>
										<div v-if="!row.persons?.length" class="text-muted">未关联人员主档</div>
										<div v-for="p in row.persons || []" :key="p.personId" class="person-row">
											<el-link type="primary" :underline="false" @click="goPerson(p.personId)">
												#{{ p.personId }} {{ p.name || '（无姓名）' }} {{ p.phoneMasked || '' }}
											</el-link>
											<el-tag :type="personStatusTag(p.status)" size="small" class="inline-tag">
												{{ p.statusLabel }}
											</el-tag>
											<el-tag
												v-if="p.phoneKind && p.phoneKind !== 'unknown'"
												:type="phoneKindTag(p.phoneKind)"
												size="small"
												class="inline-tag">
												{{ PHONE_KIND_LABEL[p.phoneKind] || p.phoneKind }}
											</el-tag>
											<el-tag v-if="p.mergedIntoId" type="info" size="small" class="inline-tag">
												已合并 → #{{ p.mergedIntoId }}
											</el-tag>
											<el-button
												v-if="can('changeStatus') && p.status !== 2"
												:type="p.status === 1 ? 'danger' : 'success'"
												link
												size="small"
												@click="doChangeStatus(p, p.status === 1 ? 0 : 1)">
												{{ p.status === 1 ? '离职停用' : '设为在职' }}
											</el-button>
										</div>
									</div>
								</div>
							</template>
						</el-table-column>

						<el-table-column label="冲突原因" min-width="145">
							<template #default="{ row }">
								<el-tag :type="severityTag(row.severity)" size="small">{{ row.reasonLabel }}</el-tag>
								<div class="reason-code">{{ row.reasonCode }}</div>
							</template>
						</el-table-column>

						<el-table-column label="级别" width="56" align="center">
							<template #default="{ row }">
								<el-tag :type="severityTag(row.severity)" size="small" effect="plain">
									{{ SEVERITY_LABEL[row.severity] || row.severity }}
								</el-tag>
							</template>
						</el-table-column>

						<el-table-column label="来源" min-width="140">
							<template #default="{ row }">
								<template v-if="row.sourceTable || row.sourceId">
									<div>{{ sourceTableShortLabel(row.sourceTable) }}#{{ row.sourceId ?? '-' }}</div>
									<div v-if="row.sourceName" class="sub-line">{{ row.sourceName }}</div>
								</template>
								<span v-else class="text-muted">-</span>
							</template>
						</el-table-column>

						<el-table-column label="手机号" min-width="105">
							<template #default="{ row }">
								{{ row.phoneMasked || '-' }}
							</template>
						</el-table-column>

						<el-table-column label="涉及 / 候选主档" min-width="150">
							<template #default="{ row }">
								<template v-if="row.persons?.length">
									<div v-for="p in row.persons" :key="p.personId" class="person-tag-line">
										<el-link type="primary" :underline="false" @click="goPerson(p.personId)">
											#{{ p.personId }} {{ p.name || '（无姓名）' }} {{ p.phoneMasked || '' }}
										</el-link>
										<el-tag
											v-if="p.status === 2"
											type="info"
											size="small"
											class="inline-tag">
											已合并
										</el-tag>
									</div>
								</template>
								<span v-else class="text-muted">-</span>
							</template>
						</el-table-column>

						<el-table-column label="操作" width="210" fixed="right">
							<template #default="{ row }">
								<div class="row-actions">
									<el-button
										v-for="btn in actionButtons(row)"
										:key="btn.key"
										:type="btn.type"
										size="small"
										link
										@click="btn.handler()">
										{{ btn.label }}
									</el-button>
									<el-button
										v-if="can('changeStatus') && firstActivePerson(row)"
										type="danger"
										size="small"
										link
										@click="doChangeStatus(firstActivePerson(row), 0)">
										离职停用 #{{ firstActivePerson(row).personId }}
									</el-button>
									<el-button
										v-if="row.persons?.length"
										type="info"
										size="small"
										link
										@click="goPerson(row.persons[0].personId)">
										主档详情
									</el-button>
								</div>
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
						@current-change="loadList"
						@size-change="onSizeChange" />
				</div>
			</div>
		</div>

		<!-- 人工操作弹窗（与人员主档页复用） -->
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
	name: 'base-person-conflict'
});

import { computed, onMounted, reactive, ref } from 'vue';
import { useRouter } from 'vue-router';
import { ElMessage, ElMessageBox } from 'element-plus';
import { Search, Refresh } from '@element-plus/icons-vue';
import { useCool } from '/@/cool';
import MergeDialog from '../components/person/merge-dialog.vue';
import BindIdentityDialog from '../components/person/bind-identity-dialog.vue';
import MoveSourceDialog from '../components/person/move-source-dialog.vue';
import PhoneSharedDialog from '../components/person/phone-shared-dialog.vue';
import UnbindIdentityDialog from '../components/person/unbind-identity-dialog.vue';
import {
	PHONE_KIND_LABEL,
	SEVERITY_LABEL,
	actionTypeLabel,
	conflictActionAvailable,
	personBrief,
	personStatusTag,
	phoneKindTag,
	severityTag,
	sourceTableLabel,
	sourceTableShortLabel,
	type PersonOption
} from '../utils/person';

const { service } = useCool();
const router = useRouter();

type Conflict = any;

function can(action: string): boolean {
	return Boolean((service.base.person as any)?._permission?.[action]);
}

// ---------- 列表 ----------
const query = reactive({
	reason: 'all',
	keyword: ''
});
const pagination = reactive({
	page: 1,
	size: 20,
	total: 0
});
const list = ref<Conflict[]>([]);
const reasons = ref<any[]>([]);
const total = ref(0);
const loading = ref(false);

const selectedReason = computed(() =>
	query.reason === 'all' ? null : reasons.value.find(r => r.reasonCode === query.reason) || null
);

async function loadList() {
	loading.value = true;
	try {
		const res: any = await service.base.person.conflictList({
			reason: query.reason === 'all' ? undefined : query.reason,
			keyword: query.keyword?.trim() || undefined,
			page: pagination.page,
			size: pagination.size
		});
		list.value = res?.list || [];
		reasons.value = res?.reasons || [];
		total.value = Number(res?.counts?.total ?? 0);
		pagination.total = Number(res?.pagination?.total ?? 0);
		if (list.value.length === 0 && pagination.total > 0 && pagination.page > 1) {
			pagination.page = 1;
			await loadList();
		}
	} catch (e: any) {
		ElMessage.error(e?.message || '加载身份对账冲突清单失败');
		list.value = [];
		reasons.value = [];
		pagination.total = 0;
	} finally {
		loading.value = false;
	}
}

function search() {
	pagination.page = 1;
	loadList();
}

function reset() {
	query.reason = 'all';
	query.keyword = '';
	search();
}

function selectReason(code: string) {
	query.reason = code;
	pagination.page = 1;
	loadList();
}

function onSizeChange() {
	pagination.page = 1;
	loadList();
}

function go(path: string) {
	router.push(path);
}

function goPerson(personId: number | string) {
	const id = Number(personId);
	if (!Number.isInteger(id) || id <= 0) return;
	router.push({ path: '/person/master', query: { personId: String(id) } });
}

function conflictPersons(c: Conflict): PersonOption[] {
	const map = new Map<number, PersonOption>();
	for (const p of c.persons || []) {
		if (p && Number(p.personId) > 0) {
			map.set(Number(p.personId), {
				personId: Number(p.personId),
				name: p.name,
				phoneMasked: p.phoneMasked,
				status: p.status != null ? Number(p.status) : undefined,
				phoneKind: p.phoneKind
			});
		}
	}
	for (const rawId of [...(c.personIds || []), ...(c.candidatePersonIds || [])]) {
		const id = Number(rawId);
		if (Number.isInteger(id) && id > 0 && !map.has(id)) {
			map.set(id, { personId: id });
		}
	}
	return Array.from(map.values());
}

function firstActivePerson(c: Conflict): any {
	return (c.persons || []).find((p: any) => Number(p.status) === 1) || null;
}

function actionButtons(c: Conflict): Array<{ key: string; label: string; type: any; handler: () => void }> {
	const buttons: Array<{ key: string; label: string; type: any; handler: () => void }> = [];
	const actionTypes: string[] = c.actionTypes || [];
	if (can('moveSourceRow') && conflictActionAvailable(c, 'moveSource')) {
		buttons.push({
			key: 'move',
			label: '指定/新建主档',
			type: 'primary',
			handler: () => openMoveForConflict(c)
		});
	}
	if (can('mergePersons') && conflictActionAvailable(c, 'merge')) {
		buttons.push({
			key: 'merge',
			label: '合并',
			type: 'warning',
			handler: () => openMergeForConflict(c)
		});
	}
	if (
		can('setPhoneShared') &&
		(conflictActionAvailable(c, 'markShared') || conflictActionAvailable(c, 'unmarkShared'))
	) {
		const unmarkOnly = actionTypes.includes('unmarkShared') && !actionTypes.includes('markShared');
		buttons.push({
			key: 'shared',
			label: unmarkOnly ? '恢复个人号' : '公用号设置',
			type: 'primary',
			handler: () => openPhoneSharedForConflict(c)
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

function openMergeForConflict(c: Conflict) {
	const persons = conflictPersons(c);
	const ids = [...(c.personIds || []), ...(c.candidatePersonIds || [])]
		.map(Number)
		.filter((id, idx, arr) => arr.indexOf(id) === idx);
	openMerge({
		sourcePersonId: ids[0] ?? null,
		targetPersonId: ids[1] ?? null,
		initialPersons: persons
	});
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

function openPhoneSharedForConflict(c: Conflict) {
	const actionTypes: string[] = c.actionTypes || [];
	const unmarkOnly = actionTypes.includes('unmarkShared') && !actionTypes.includes('markShared');
	const persons = conflictPersons(c);
	openPhoneShared({
		personId: persons[0]?.personId ?? null,
		persons,
		defaultShared: unmarkOnly ? false : null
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

// ---------- 状态变更 ----------
async function doChangeStatus(person: any, targetStatus: 0 | 1) {
	const id = Number(person?.personId ?? person?.id);
	if (!Number.isInteger(id) || id <= 0) {
		ElMessage.warning('人员主档不合法');
		return;
	}
	const name = person?.name || '（无姓名）';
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
			await loadList();
		} else {
			ElMessage.error(res?.message || '状态变更失败');
		}
	} catch (e: any) {
		ElMessage.error(e?.message || '状态变更失败');
	}
}

async function onOpDone() {
	await loadList();
}

onMounted(() => {
	loadList();
});
</script>

<style scoped>
.conflict-page {
	/* 框架 .app-views 是固定高度 + overflow:hidden 的容器，页面必须全高布局，否则内容超高会把分页器裁剪出可视区 */
	height: 100%;
	display: flex;
	flex-direction: column;
	overflow: hidden;
	box-sizing: border-box;
	padding: 12px;
}
.conflict-toolbar {
	flex-shrink: 0;
	display: flex;
	align-items: center;
	gap: 8px;
	flex-wrap: wrap;
	margin-bottom: 8px;
}
.keyword-input {
	width: 320px;
}
.flex-spacer {
	flex: 1;
}
.conflict-tip {
	flex-shrink: 0;
	margin-bottom: 10px;
	padding: 7px 12px;
	font-size: 12px;
	line-height: 1.6;
	color: var(--el-text-color-secondary);
	background: var(--el-fill-color-light);
	border-radius: 4px;
}
.conflict-layout {
	flex: 1;
	min-height: 0;
	display: flex;
	gap: 12px;
	align-items: stretch;
}
.reason-panel {
	width: 224px;
	flex-shrink: 0;
	padding: 8px;
	border: 1px solid var(--el-border-color-light);
	border-radius: 6px;
	background: var(--el-bg-color);
	min-height: 0;
	overflow-y: auto;
}
.reason-panel-title {
	padding: 4px 6px 8px;
	font-size: 13px;
	font-weight: 600;
	color: var(--el-text-color-primary);
}
.reason-item {
	padding: 8px 8px;
	margin-bottom: 4px;
	border: 1px solid transparent;
	border-radius: 5px;
	cursor: pointer;
	transition: all 0.15s;
}
.reason-item:hover {
	background: var(--el-fill-color-light);
}
.reason-item.active {
	border-color: var(--el-color-primary-light-5);
	background: var(--el-color-primary-light-9);
}
.reason-top {
	display: flex;
	align-items: center;
	gap: 5px;
}
.reason-name {
	flex: 1;
	font-size: 13px;
	font-weight: 500;
	line-height: 1.4;
	color: var(--el-text-color-primary);
	word-break: break-all;
}
.reason-desc {
	margin-top: 4px;
	font-size: 11px;
	line-height: 1.45;
	color: var(--el-text-color-secondary);
	display: -webkit-box;
	-webkit-line-clamp: 2;
	-webkit-box-orient: vertical;
	overflow: hidden;
}
.conflict-main {
	flex: 1;
	min-width: 0;
	min-height: 0;
	display: flex;
	flex-direction: column;
}
.reason-header {
	flex-shrink: 0;
	padding: 9px 12px;
	margin-bottom: 10px;
	border: 1px solid var(--el-border-color-light);
	border-radius: 6px;
	background: var(--el-fill-color-blank);
}
.reason-header-title {
	display: flex;
	align-items: center;
	gap: 6px;
	flex-wrap: wrap;
}
.title-text {
	font-size: 14px;
	font-weight: 600;
	color: var(--el-text-color-primary);
}
.reason-header-line {
	margin-top: 4px;
	font-size: 12px;
	line-height: 1.6;
	color: var(--el-text-color-regular);
}
.conflict-table-wrap {
	flex: 1;
	min-height: 0;
	overflow: hidden;
}
.conflict-table {
	width: 100%;
}
.reason-code {
	margin-top: 2px;
	font-size: 11px;
	color: var(--el-text-color-secondary);
	font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
}
.sub-line {
	margin-top: 2px;
	font-size: 12px;
	color: var(--el-text-color-secondary);
}
.person-tag-line {
	line-height: 1.8;
}
.inline-tag {
	margin-left: 4px;
}
.row-actions {
	display: flex;
	flex-wrap: wrap;
	gap: 2px 6px;
}
.expand-box {
	padding: 4px 8px;
}
.detail-line {
	margin-bottom: 4px;
	font-size: 12px;
	line-height: 1.6;
	color: var(--el-text-color-regular);
}
.detail-label {
	color: var(--el-text-color-secondary);
}
.detail-sep {
	margin: 0 8px;
	color: var(--el-border-color);
}
.involved-persons {
	margin-top: 8px;
	padding: 8px 10px;
	border-radius: 5px;
	background: var(--el-fill-color-light);
}
.involved-title {
	margin-bottom: 4px;
	font-size: 12px;
	font-weight: 600;
	color: var(--el-text-color-secondary);
}
.person-row {
	display: flex;
	align-items: center;
	flex-wrap: wrap;
	gap: 4px;
	line-height: 1.9;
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
</style>
