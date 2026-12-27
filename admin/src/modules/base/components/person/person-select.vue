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
				{{ loading ? '加载中...' : '无匹配人员主档（可输入姓名/手机号搜索）' }}
			</div>
		</template>
	</el-select>
</template>

<script lang="ts" setup>
import { ref, watch } from 'vue';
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
		disabledIds?: number[];
		initialPersons?: PersonOption[];
	}>(),
	{
		modelValue: null,
		placeholder: '输入姓名或手机号搜索人员主档',
		disabled: false,
		allowMerged: false,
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
		const res: any = await service.base.person.personPage({
			page: 1,
			size: 20,
			type: 'all',
			keyword: keyword || undefined
		});
		const list = (res?.list || [])
			.map((row: any) => ({
				personId: Number(row.personId),
				name: row.name,
				phoneMasked: row.phoneMasked,
				status: Number(row.status),
				phoneKind: row.phoneKind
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
		options.value = [];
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
				status: preset.status,
				phoneKind: preset.phoneKind
			}
		]);
		return;
	}
	try {
		const detail: any = await service.base.person.personDetail({ personId: id });
		mergeOptions([
			{
				personId: Number(detail.personId),
				name: detail.name,
				phoneMasked: detail.phoneMasked,
				status: Number(detail.status),
				phoneKind: detail.phoneKind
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

watch(
	() => props.initialPersons,
	list => {
		const valid = (list || [])
			.map(p => ({
				personId: Number(p.personId),
				name: p.name,
				phoneMasked: p.phoneMasked,
				status: p.status != null ? Number(p.status) : undefined,
				phoneKind: p.phoneKind
			}))
			.filter(p => Number.isInteger(p.personId) && p.personId > 0);
		if (valid.length > 0) mergeOptions(valid);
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
