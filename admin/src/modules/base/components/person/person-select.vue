<template>
	<el-select
		:model-value="modelValue ?? undefined"
		:placeholder="placeholder"
		:loading="loading"
		:disabled="disabled"
		filterable
		remote
		clearable
		style="width: 100%"
		:remote-method="remoteSearch"
		@update:model-value="onChange"
		@visible-change="onVisible">
		<el-option
			v-for="item in options"
			:key="item.personId"
			:label="optionLabel(item)"
			:value="item.personId"
			:disabled="disabledIds.includes(item.personId)" />
		<template #empty>
			<div class="person-select-empty">
				{{ emptyText }}
			</div>
		</template>
	</el-select>
</template>

<script lang="ts" setup>
import { computed, ref, watch } from 'vue';
import { useCool } from '/@/cool';
import type { PersonOption } from '../../utils/person';

defineOptions({
	name: 'person-select'
});

const props = withDefaults(
	defineProps<{
		modelValue?: number | null;
		placeholder?: string;
		disabled?: boolean;
		allowMerged?: boolean;
		/** 冲突解决上下文：仅允许从 initialPersons（当前冲突涉及/候选主档）中选择，不再返回全量人员 */
		restrictCandidates?: boolean;
		disabledIds?: number[];
		initialPersons?: PersonOption[];
	}>(),
	{
		modelValue: null,
		placeholder: '输入姓名或手机号搜索人员主档',
		disabled: false,
		allowMerged: false,
		restrictCandidates: false,
		disabledIds: () => [],
		initialPersons: () => []
	}
);

const emit = defineEmits<{
	(e: 'update:modelValue', value: number | null): void;
	(e: 'change', value: number | null, option?: PersonOption): void;
}>();

const { service } = useCool();

const options = ref<PersonOption[]>([]);
const loading = ref(false);
let loadedDefault = false;

/** 受限模式下允许选择的主档 ID 集合（取自当前冲突涉及/候选主档） */
const scopedIds = computed(() => {
	const ids = (props.initialPersons || [])
		.map(p => Number(p.personId))
		.filter(id => Number.isInteger(id) && id > 0);
	return Array.from(new Set(ids));
});

const emptyText = computed(() => {
	if (loading.value) return '加载中...';
	if (props.restrictCandidates) {
		return scopedIds.value.length === 0
			? '当前冲突暂无可选人员主档'
			: '无匹配的冲突相关人员主档';
	}
	return '无匹配人员主档（可输入姓名/手机号搜索）';
});

function normalizePersons(list: PersonOption[]): PersonOption[] {
	const map = new Map<number, PersonOption>();
	for (const p of list || []) {
		const personId = Number(p?.personId);
		if (!Number.isInteger(personId) || personId <= 0) continue;
		map.set(personId, {
			personId,
			name: p.name,
			phoneMasked: p.phoneMasked,
			status: p.status != null ? Number(p.status) : undefined
		});
	}
	return Array.from(map.values()).sort((a, b) => b.personId - a.personId);
}

function optionLabel(item: PersonOption): string {
	const name = item.name || '（无姓名）';
	const phone = item.phoneMasked ? ` ${item.phoneMasked}` : '';
	const status = item.status === 2 ? '（已合并）' : item.status === 0 ? '（离职/停用）' : '';
	return `#${item.personId} ${name}${phone}${status}`;
}

function mergeOptions(list: PersonOption[]) {
	const map = new Map<number, PersonOption>();
	for (const item of options.value) map.set(Number(item.personId), item);
	for (const item of list) map.set(Number(item.personId), item);
	options.value = Array.from(map.values()).sort((a, b) => Number(b.personId) - Number(a.personId));
}

function acceptOption(item: PersonOption): boolean {
	if (!item || !Number.isFinite(Number(item.personId))) return false;
	if (!props.allowMerged && Number(item.status) === 2) return false;
	return true;
}

async function remoteSearch(keyword: string) {
	loading.value = true;
	try {
		const params: any = {
			page: 1,
			size: 20,
			type: 'all',
			keyword: keyword || undefined
		};
		if (props.restrictCandidates) {
			const ids = scopedIds.value;
			if (ids.length === 0) {
				// 冲突无候选主档时不请求全量人员，直接展示空态
				options.value = [];
				loadedDefault = true;
				return;
			}
			params.personIds = ids;
			params.size = Math.min(100, Math.max(ids.length, 20));
		}
		const res: any = await service.base.person.personPage(params);
		const list = (res?.list || [])
			.map((row: any) => ({
				personId: Number(row.personId),
				name: row.name,
				phoneMasked: row.phoneMasked,
				status: Number(row.status)
			}))
			.filter(acceptOption);
		if (!keyword) {
			// 首次/空搜索仅补充默认选项，避免把之前搜索到的选项清掉导致已选值丢标签
			mergeOptions(list);
			loadedDefault = true;
		} else {
			const selected = options.value.find(o => Number(o.personId) === Number(props.modelValue));
			options.value = selected ? [...list.filter(o => o.personId !== selected.personId), selected] : list;
		}
	} catch (e: any) {
		// 受限模式下请求失败时保留当前冲突候选，避免误显示为空
		options.value = props.restrictCandidates ? normalizePersons(props.initialPersons || []) : [];
	} finally {
		loading.value = false;
	}
}

function onVisible(visible: boolean) {
	if (visible && !loadedDefault) {
		remoteSearch('');
	}
}

async function ensureOption(personId: number | null | undefined) {
	const id = Number(personId);
	if (!Number.isInteger(id) || id <= 0) return;
	if (options.value.some(o => Number(o.personId) === id)) return;
	const preset = (props.initialPersons || []).find(p => Number(p.personId) === id);
	if (preset) {
		mergeOptions([
			{
				personId: Number(preset.personId),
				name: preset.name,
				phoneMasked: preset.phoneMasked,
				status: preset.status
			}
		]);
		return;
	}
	if (props.restrictCandidates) return;
	try {
		const detail: any = await service.base.person.personDetail({ personId: id });
		mergeOptions([
			{
				personId: Number(detail.personId),
				name: detail.name,
				phoneMasked: detail.phoneMasked,
				status: Number(detail.status)
			}
		]);
	} catch {
		// 主档不存在或已删除时不阻塞下拉；保留原始值显示
	}
}

function onChange(value: number | null) {
	const normalized = value === undefined || value === null || (value as any) === '' ? null : Number(value);
	emit('update:modelValue', normalized);
	emit(
		'change',
		normalized,
		options.value.find(o => Number(o.personId) === normalized)
	);
}

watch(
	() => props.modelValue,
	val => {
		ensureOption(val);
	},
	{ immediate: true }
);

let wasRestricted = props.restrictCandidates;
watch(
	[() => props.restrictCandidates, () => props.initialPersons],
	([restrict, list]) => {
		const valid = normalizePersons(list || []);
		if (restrict || wasRestricted) {
			// 受限上下文（或退出受限）时整体替换选项，避免残留上一次冲突的候选主档
			options.value = valid;
			loadedDefault = false;
		} else if (valid.length > 0) {
			mergeOptions(valid);
		}
		wasRestricted = restrict;
	},
	{ immediate: true }
);
</script>

<style scoped>
.person-select-empty {
	padding: 8px 12px;
	font-size: 12px;
	color: var(--el-text-color-secondary);
}
</style>
