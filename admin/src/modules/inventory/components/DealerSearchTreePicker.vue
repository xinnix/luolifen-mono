<template>
	<div
		ref="rootRef"
		class="dealer-search-tree-picker"
		:class="{ 'is-disabled': disabled }"
		@keydown.esc.stop.prevent="closePanel"
	>
		<el-popover
			:visible="panelVisible"
			:width="panelWidth"
			placement="bottom-start"
			:show-arrow="false"
			:teleported="true"
			:disabled="disabled"
			popper-class="dealer-search-tree-popper"
			:persistent="true"
		>
			<div class="picker-panel">
				<!-- 已有关键字：平铺检索结果 -->
				<template v-if="searching">
					<div v-if="searchLoading" class="picker-status picker-status-loading">
						<el-icon class="is-loading"><loading /></el-icon>
						<span>搜索中...</span>
					</div>
					<template v-else-if="searchResults.length > 0">
						<div class="picker-result-count">
							{{ searchResults.length }} 条匹配结果（已跨层级平铺）
						</div>
						<el-scrollbar max-height="240px" class="picker-scroll">
							<div
								v-for="r in searchResults"
								:key="r.id"
								class="picker-option"
								:class="{ 'is-selected': r.id === modelValue }"
								@click="selectRow(r)"
							>
								<div class="picker-option-main">
									<span class="picker-option-name">{{ r.name }}</span>
									<span v-if="r.dealerCode" class="picker-option-code">{{ r.dealerCode }}</span>
								</div>
								<div class="picker-option-side">
									<span v-if="levelLabel(r.level)" class="picker-option-level">{{ levelLabel(r.level) }}</span>
									<el-icon v-if="r.id === modelValue" class="picker-option-check"><check /></el-icon>
								</div>
							</div>
						</el-scrollbar>
					</template>
					<div v-else class="picker-status">未找到匹配的经销商</div>
				</template>
				<!-- 无关键字：懒加载树状选择 -->
				<template v-else>
					<el-scrollbar max-height="240px" class="picker-scroll">
						<!-- 固定快捷口径项(如 全部/总部):仅树视图顶部展示,不参与关键字检索 -->
						<div
							v-for="opt in extraOptions"
							:key="opt.id"
							class="picker-option"
							:class="{ 'is-selected': opt.id === modelValue }"
							@click="selectRow(opt)"
						>
							<div class="picker-option-main">
								<span class="picker-option-name">{{ opt.label }}</span>
							</div>
							<div class="picker-option-side">
								<el-icon v-if="opt.id === modelValue" class="picker-option-check">
									<check />
								</el-icon>
							</div>
						</div>
						<!-- 根层加载中指示：懒加载树首次渲染时根层请求在途，
						     避免空白/「暂无数据」被误认为没有经销商 -->
						<div v-if="treeLoading" class="picker-status picker-status-loading">
							<el-icon class="is-loading"><loading /></el-icon>
							<span>加载中...</span>
						</div>
						<el-tree
							v-show="!treeLoading"
							node-key="id"
							lazy
							:load="wrappedLoad"
							:props="treeProps"
							highlight-current
							:current-node-key="modelValue ?? undefined"
							:expand-on-click-node="false"
							empty-text="暂无数据"
							@node-click="selectRow"
						/>
					</el-scrollbar>
				</template>
			</div>
			<template #reference>
				<el-input
					:model-value="inputDisplay"
					:placeholder="placeholder"
					:disabled="disabled"
					class="picker-input"
					@focus="onFocus"
					@click="onClickTrigger"
					@input="onKeywordInput"
					@blur="onBlur"
				>
					<template #prefix>
						<el-icon><user /></el-icon>
					</template>
					<template #suffix>
						<el-icon
							v-if="showClear"
							class="picker-suffix-icon picker-clear"
							@mousedown.prevent.stop="noop"
							@click.stop="clearValue"
						>
							<circle-close />
						</el-icon>
						<el-icon
							v-else
							class="picker-suffix-icon picker-arrow"
							@mousedown.prevent.stop="noop"
							@click.stop="togglePanel"
						>
							<arrow-down />
						</el-icon>
					</template>
				</el-input>
			</template>
		</el-popover>
	</div>
</template>

<script lang="ts" setup>
import { computed, onBeforeUnmount, onMounted, ref, watch, type PropType } from 'vue';
import { ArrowDown, Check, CircleClose, Loading, User } from '@element-plus/icons-vue';

defineOptions({
	name: 'dealer-search-tree-picker'
});

const props = defineProps({
	modelValue: { type: Number, default: undefined },
	placeholder: { type: String, default: '' },
	disabled: { type: Boolean, default: false },
	/** 懒加载树 loader（与 el-tree 的 lazy + load 一致） */
	load: {
		type: Function as unknown as PropType<(node: any, resolve: (data: any[]) => void) => void>,
		required: true
	},
	/** 已加载节点缓存，用于恢复选中名称 */
	cacheData: { type: Array, default: () => [] },
	/** 树视图顶部固定快捷项(如 全部/总部口径),可选;不传则不渲染 */
	extraOptions: { type: Array as PropType<{ id: number; label: string }[]>, default: () => [] },
	/** 远程检索函数：返回平铺的经销商行 [{ id, name, dealerCode, level, label, ... }] */
	search: { type: Function, required: true },
	treeProps: {
		type: Object,
		default: () => ({ isLeaf: 'isLeaf', label: 'label' })
	}
});

const emit = defineEmits(['update:modelValue', 'change']);

const rootRef = ref<HTMLElement>();

const panelVisible = ref(false);
const panelWidth = ref(220);
const focused = ref(false);
const keyword = ref('');
const searching = ref(false);
const searchLoading = ref(false);
const searchResults = ref<any[]>([]);
const lastLabel = ref('');
// 根层加载中状态：懒加载树首次渲染（首次打开面板）时根层请求在途的指示。
// el-tree 懒加载根层请求期间面板为空白并显示「暂无数据」，容易误导为没有经销商
const treeLoading = ref(false);
// 关闭后的短窗口时间戳：防止隐藏过渡/回焦导致面板再次自动弹出
let reopenGuardUntil = 0;

const LEVEL_LABELS: Record<number, string> = { 0: '总部', 1: '区域', 2: '门店' };

function levelLabel(level: number | undefined): string {
	return level == null ? '' : LEVEL_LABELS[level] || '';
}

// 当前选中的展示名：优先缓存（带编号），其次最近一次选择或占位
const selectedLabel = computed(() => {
	const v = props.modelValue;
	if (v == null) return '';
	const row = (props.cacheData as any[]).find((x: any) => x.id === v);
	if (row) return row.label || row.name || '';
	return lastLabel.value;
});

// 输入框展示：聚焦搜索时显示关键字（无关键字则占位），否则显示选中名称
const inputDisplay = computed(() => (focused.value ? keyword.value : selectedLabel.value));

// 有可清除内容时显示清除按钮（代替下拉箭头）
const showClear = computed(() => !props.disabled && (!!keyword.value || props.modelValue != null));

function noop() {}

// 包装外部 load：仅跟踪根层（level 0）加载状态；子层展开由 el-tree 节点自带 loading 指示
async function wrappedLoad(node: any, resolve: (data: any[]) => void) {
	const isRoot = node.level === 0;
	if (isRoot) treeLoading.value = true;
	try {
		await props.load(node, resolve);
	} finally {
		if (isRoot) treeLoading.value = false;
	}
}

function syncPanelWidth() {
	const w = rootRef.value?.offsetWidth;
	if (w && w > 0) panelWidth.value = w;
}

function openPanel() {
	if (props.disabled) return;
	// 每次打开都回到全新状态：清空关键字/检索结果，进入树状选择
	resetSearch();
	syncPanelWidth();
	panelVisible.value = true;
	focused.value = true;
}

function closePanel() {
	panelVisible.value = false;
	focused.value = false;
	// 选择/关闭后短暂忽略焦点回放，避免隐藏过渡期间或回焦再次弹开
	reopenGuardUntil = Date.now() + 250;
}

function togglePanel() {
	if (props.disabled) return;
	if (panelVisible.value) {
		closePanel();
	} else {
		openPanel();
	}
}

function onFocus() {
	if (panelVisible.value) return;
	// 关闭后的短暂窗口内（隐藏过渡/回焦触发）不自动重开
	if (Date.now() < reopenGuardUntil) return;
	openPanel();
}

// 输入框已聚焦但面板已关闭时（如选择后），点击本体重新打开
function onClickTrigger() {
	if (panelVisible.value) return;
	if (Date.now() < reopenGuardUntil) return;
	openPanel();
}

// 焦点移出（Tab、点其它可聚焦元素）时关闭面板；点击面板内部不触发 blur 故不受影响
function onBlur(e: FocusEvent) {
	window.setTimeout(() => {
		if (!panelVisible.value) return;
		const rel = e.relatedTarget as Node | null;
		const root = rootRef.value;
		const popper = document.querySelector('.dealer-search-tree-popper');
		if (rel && ((root && root.contains(rel)) || (popper && popper.contains(rel)))) return;
		closePanel();
	}, 0);
}

function clearValue() {
	// 正在检索时，清除按钮仅清空关键字，回到树状选择
	if (keyword.value) {
		keyword.value = '';
		searching.value = false;
		searchResults.value = [];
		searchLoading.value = false;
		return;
	}
	// 非检索状态下，清除已选经销商
	if (props.modelValue != null) {
		emit('update:modelValue', undefined);
		emit('change', undefined);
	}
}

let searchTimer: ReturnType<typeof setTimeout> | undefined;
function onKeywordInput(value: string) {
	keyword.value = value || '';
	searching.value = value.trim().length > 0;
	if (!searching.value) {
		searchResults.value = [];
		searchLoading.value = false;
		if (searchTimer) clearTimeout(searchTimer);
		return;
	}
	if (searchTimer) clearTimeout(searchTimer);
	searchTimer = setTimeout(runSearch, 300);
}

async function runSearch() {
	const kw = keyword.value.trim();
	if (!kw) return;
	searchLoading.value = true;
	try {
		const rows = await props.search(kw);
		if (keyword.value.trim() !== kw) return; // 过期结果丢弃
		searchResults.value = rows || [];
	} catch (err) {
		console.error('检索经销商失败:', err);
		if (keyword.value.trim() === kw) searchResults.value = [];
	} finally {
		if (keyword.value.trim() === kw) searchLoading.value = false;
	}
}

function selectRow(row: any) {
	const id = row.id;
	lastLabel.value = row.label || row.name || '';
	if (id !== props.modelValue) {
		emit('update:modelValue', id);
		emit('change', id);
	}
	closePanel();
}

// 受控 popover：自行处理外部点击/ESC 关闭
function onDocPointerDown(e: PointerEvent) {
	if (!panelVisible.value) return;
	const root = rootRef.value;
	if (root && root.contains(e.target as Node)) return; // 点击触发器内部（输入/箭头等），不关闭
	const popper = document.querySelector('.dealer-search-tree-popper');
	if (popper && popper.contains(e.target as Node)) return; // 点击下拉面板内部，不关闭
	closePanel();
}

function resetSearch() {
	focused.value = false;
	keyword.value = '';
	searching.value = false;
	searchResults.value = [];
	searchLoading.value = false;
}

watch(panelVisible, (v) => {
	if (v) {
		document.addEventListener('pointerdown', onDocPointerDown);
	} else {
		document.removeEventListener('pointerdown', onDocPointerDown);
		// 注意：关闭时不做内容重置，保持检索结果/树结构原样隐藏过渡；
		// 全部重置在下次 openPanel 时统一执行，避免隐藏动画期间误切回树状
	}
});

onMounted(() => {
	syncPanelWidth();
});

onBeforeUnmount(() => {
	document.removeEventListener('pointerdown', onDocPointerDown);
	if (searchTimer) clearTimeout(searchTimer);
});
</script>

<style lang="scss" scoped>
.dealer-search-tree-picker {
	width: 100%;

	&.is-disabled {
		cursor: not-allowed;
	}

	.picker-input {
		width: 100%;
	}

	.picker-suffix-icon {
		cursor: pointer;
		color: var(--el-text-color-secondary);
		transition: color 0.2s;

		&:hover {
			color: var(--el-text-color-primary);
		}
	}

	.picker-clear:hover {
		color: var(--el-color-danger);
	}
}

// popover 面板（teleport 到 body，scoped 样式需用 :deep）
.picker-panel {
	:deep(.picker-result-count) {
		padding: 4px 12px 6px;
		font-size: 12px;
		color: var(--el-text-color-secondary);
		border-bottom: 1px solid var(--el-border-color-lighter);
	}

	:deep(.picker-scroll) {
		width: 100%;
	}

	:deep(.picker-option) {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
		padding: 7px 12px;
		cursor: pointer;
		transition: background-color 0.15s;

		&:hover {
			background-color: var(--el-color-primary-light-9);
		}

		&.is-selected {
			background-color: var(--el-color-primary-light-8);
		}
	}

	:deep(.picker-option-main) {
		display: flex;
		align-items: baseline;
		gap: 8px;
		min-width: 0;
	}

	:deep(.picker-option-name) {
		font-size: 13px;
		color: var(--el-text-color-primary);
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}

	:deep(.picker-option-code) {
		font-size: 12px;
		color: var(--el-text-color-secondary);
		flex-shrink: 0;
	}

	:deep(.picker-option-side) {
		display: flex;
		align-items: center;
		gap: 6px;
		flex-shrink: 0;
	}

	:deep(.picker-option-level) {
		font-size: 11px;
		color: var(--el-color-primary);
		background: var(--el-color-primary-light-9);
		border-radius: 3px;
		padding: 1px 5px;
	}

	:deep(.picker-option-check) {
		color: var(--el-color-primary);
		font-size: 13px;
	}

	:deep(.picker-status) {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 6px;
		padding: 28px 12px;
		font-size: 13px;
		color: var(--el-text-color-secondary);
	}

	:deep(.el-tree) {
		--el-tree-node-content-height: 30px;
		font-size: 13px;
	}

	// 全局：移除 popover 默认留白，面板贴边
}
</style>

<style lang="scss">
// teleport 到 body 的 popper，需全局样式
.dealer-search-tree-popper {
	.el-popover__content {
		padding: 6px 0;
	}
}
</style>