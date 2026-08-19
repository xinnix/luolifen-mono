<template>
	<div class="resetdb-container">
		<el-card class="resetdb-card">
			<template #header>
				<div class="card-header">
					<span>{{ t("数据重置") }}</span>
					<el-button
						type="danger"
						:loading="resetting"
						:disabled="selectedTables.length === 0"
						@click="handleReset"
					>
						{{ t("执行重置") }}
					</el-button>
				</div>
			</template>

			<el-alert
				type="warning"
				:closable="false"
				show-icon
				class="resetdb-alert"
				:title="t('即将上线生产前的数据清理：勾选数据表后执行重置，将清空所选表数据并将自增ID归零。')"
				:description="
					t(
						'系统权限表、全局配置、品牌密钥等关键表不在可重置范围内；回收站数据将随重置一并清空。该操作不可恢复，请谨慎执行。'
					)
				"
			/>

			<template v-if="loading">
				<el-skeleton :rows="6" animated />
			</template>

			<template v-else>
				<div v-for="group in groups" :key="group.key" class="group-card">
					<div class="group-header">
						<el-checkbox
							:model-value="isGroupAllChecked(group)"
							@change="(val: any) => toggleGroup(group, val)"
						>
							<span class="group-name">{{ group.name }}</span>
							<el-tag size="small" type="info" class="group-tag">
								{{ group.tables.length }} {{ t("张表") }}
							</el-tag>
						</el-checkbox>
						<span class="group-desc">{{ group.desc }}</span>
					</div>
					<el-divider class="group-divider" />
					<div class="table-grid">
						<div
							v-for="table in group.tables"
							:key="table.name"
							class="table-item"
						>
							<el-checkbox
								:model-value="selectedTables.includes(table.name)"
								@change="(val: any) => toggleTable(table.name, val)"
								class="table-checkbox"
							>
								<div class="table-meta">
									<span class="table-name">{{ table.name }}</span>
									<span
										class="table-rows"
										:class="{ 'has-data': table.rows > 0 }"
									>
										{{ table.rows }} 条
									</span>
								</div>
							</el-checkbox>
							<div class="table-comment">{{ table.comment }}</div>
						</div>
					</div>
				</div>

				<el-empty
					v-if="groups.length === 0"
					:description="t('暂无数据')"
				/>
			</template>

			<el-divider v-if="!loading && groups.length > 0" />
			<div v-if="!loading && groups.length > 0" class="footer-bar">
				<el-button @click="selectAll(true)">{{ t("全选") }}</el-button>
				<el-button @click="selectAll(false)">{{ t("全不选") }}</el-button>
				<span class="footer-info">
					{{ t("已选") }} {{ selectedTables.length }} {{ t("张表，共约") }}
					{{ selectedTotalRows }} {{ t("条数据") }}
				</span>
			</div>
		</el-card>
	</div>
</template>

<script lang="ts" setup>
import { ref, computed, onMounted } from 'vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import { useCool } from '/@/cool';
import { useI18n } from 'vue-i18n';

defineOptions({
	name: 'resetdb-db',
});

const { service } = useCool();
const { t } = useI18n();

interface TableItem {
	name: string;
	comment: string;
	rows: number;
	resettable: boolean;
}

interface TableGroup {
	key: string;
	name: string;
	desc: string;
	tables: TableItem[];
}

const groups = ref<TableGroup[]>([]);
const selectedTables = ref<string[]>([]);
const loading = ref(false);
const resetting = ref(false);

// 已选行的总数
const selectedTotalRows = computed(() => {
	let total = 0;
	for (const g of groups.value) {
		for (const table of g.tables) {
			if (selectedTables.value.includes(table.name)) {
				total += table.rows;
			}
		}
	}
	return total;
});

// 组内是否全部勾选
function isGroupAllChecked(group: TableGroup) {
	const names = group.tables.map(x => x.name);
	return (
		names.length > 0 && names.every(n => selectedTables.value.includes(n))
	);
}

// 切换单张表勾选
function toggleTable(name: string, checked: any) {
	if (checked) {
		if (!selectedTables.value.includes(name)) {
			selectedTables.value = [...selectedTables.value, name];
		}
	} else {
		selectedTables.value = selectedTables.value.filter(n => n !== name);
	}
}

// 切换整组勾选
function toggleGroup(group: TableGroup, checked: boolean) {
	const names = group.tables.map(x => x.name);
	if (checked) {
		const set = new Set(selectedTables.value);
		names.forEach(n => set.add(n));
		selectedTables.value = [...set];
	} else {
		selectedTables.value = selectedTables.value.filter(
			n => !names.includes(n)
		);
	}
}

// 全选 / 全不选
function selectAll(checked: boolean) {
	if (checked) {
		selectedTables.value = groups.value.flatMap(g => g.tables.map(x => x.name));
	} else {
		selectedTables.value = [];
	}
}

// 加载表清单
async function loadTables() {
	loading.value = true;
	try {
		const res: any = await service.resetdb.db.list();
		groups.value = res?.groups || [];
		// 默认清空选择
		selectedTables.value = [];
	} catch (e: any) {
		console.error('加载数据表清单失败:', e);
		ElMessage.error(e?.message || t('加载数据表清单失败'));
	} finally {
		loading.value = false;
	}
}

// 执行重置
async function handleReset() {
	const names = selectedTables.value;
	if (names.length === 0) {
		ElMessage.warning(t('请至少选择一张表'));
		return;
	}

	// 强确认：需输入确认词
	let value: string | null = null;
	try {
		const res = await ElMessageBox.prompt(
			t(`即将重置 ${names.length} 张表，共约 ${selectedTotalRows.value} 条数据，且自增ID会归零。此操作不可恢复！请输入「确认重置」以继续：`),
			t('危险操作'),
			{
				confirmButtonText: t('确认重置'),
				cancelButtonText: t('取消'),
				inputPlaceholder: t('请输入「确认重置」'),
				type: 'warning',
			}
		);
		value = res?.value;
	} catch {
		return; // 用户取消
	}

	if (value !== '确认重置') {
		ElMessage.error(t('输入内容不匹配，已取消操作'));
		return;
	}

	resetting.value = true;
	try {
		const result = await service.resetdb.db.reset({ tables: names });
		const failed = result?.failed || [];
		if (failed.length === 0) {
			ElMessage.success(
				t(`重置完成：成功清空 ${result?.success?.length ?? 0} 张表`)
			);
		} else {
			const msg = failed
				.map((f: any) => `${f.name}: ${f.message}`)
				.join('；');
			ElMessageBox.alert(
				t(`部分表重置失败：${msg}`),
				t('重置结果'),
				{ type: 'warning' }
			);
		}
		// 刷新清单以更新行数
		await loadTables();
	} catch (e: any) {
		console.error('重置失败:', e);
		ElMessage.error(e?.message || t('重置失败'));
	} finally {
		resetting.value = false;
	}
}

onMounted(() => {
	loadTables();
});
</script>

<style scoped>
.resetdb-container {
	padding: 20px;
	overflow-y: auto;
	max-height: calc(100vh - 100px);
}

.resetdb-card {
	max-width: 1200px;
	margin: 0 auto;
}

.card-header {
	display: flex;
	justify-content: space-between;
	align-items: center;
	font-size: 16px;
	font-weight: 500;
}

.resetdb-alert {
	margin-bottom: 16px;
}

.group-card {
	border: 1px solid var(--el-border-color-light);
	border-radius: 6px;
	padding: 12px 16px;
	margin-bottom: 12px;
}

.group-header {
	display: flex;
	align-items: center;
	gap: 8px;
}

.group-name {
	font-weight: 600;
}

.group-tag {
	margin-left: 4px;
}

.group-desc {
	color: var(--el-text-color-secondary);
	font-size: 12px;
	margin-left: 12px;
}

.group-divider {
	margin: 8px 0 12px;
}

.table-grid {
	display: grid;
	grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
	gap: 4px 16px;
}

.table-item {
	padding: 4px 0;
}

.table-checkbox {
	display: flex;
	align-items: flex-start;
}

.table-meta {
	display: flex;
	flex-direction: column;
	line-height: 1.15;
}

.table-name {
	font-family: monospace;
	font-size: 13px;
}

.table-rows {
	font-size: 12px;
	color: var(--el-text-color-secondary);
	margin-top: 2px;
}

.table-rows.has-data {
	color: var(--el-color-warning);
	font-weight: 600;
}

.table-comment {
	color: var(--el-text-color-secondary);
	font-size: 12px;
	padding-left: 26px;
	margin-top: 2px;
}

.footer-bar {
	display: flex;
	align-items: center;
	gap: 12px;
}

.footer-info {
	color: var(--el-text-color-secondary);
	font-size: 13px;
}
</style>
