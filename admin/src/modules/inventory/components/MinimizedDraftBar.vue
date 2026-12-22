<template>
	<div v-if="visibleDrafts.length" class="minimized-draft-bar">
		<transition-group name="slide-right">
			<div v-for="draft in visibleDrafts" :key="draft.draftId" class="draft-card" @click="handleRestore(draft)">
				<div class="card-row card-top">
					<span class="card-order-no">{{ draft.transferOrderNumber || '-' }}</span>
					<span class="card-count">{{ draft.itemCount }}件</span>
				</div>
				<div class="card-row card-middle">
					<span class="card-label">{{ draft.flow === 'quick-return' ? '来源：' : '目标：' }}</span>
					<span class="card-value">{{ draft.dealerName || '-' }}</span>
				</div>
				<div v-if="draft.brandName" class="card-row card-bottom">
					<span class="card-label">品牌：</span>
					<span class="card-value brand-value">{{ draft.brandName }}</span>
				</div>
				<div class="card-actions">
					<el-button size="small" type="primary" @click.stop="handleRestore(draft)" :loading="loadingId === draft.draftId">
						恢复
					</el-button>
					<el-button size="small" @click.stop="handleDismiss(draft)">
						<el-icon><close /></el-icon>
					</el-button>
				</div>
			</div>
		</transition-group>
	</div>
</template>

<script lang="ts" setup>
import { computed, onMounted, onUnmounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { ElMessage } from 'element-plus';
import { Box, Close } from '@element-plus/icons-vue';
import { getMinimizedDraftKey, getRestoreDraftKey } from '../composables/useMinimizedDraft';

interface DraftItem {
	draftId: number;
	transferOrderNumber: string;
	dealerName: string;
	itemCount: number;
	brandName?: string;
	flow?: 'outbound' | 'quick-return'; // 出库草稿 / 快捷退货草稿
	timestamp: number;
}

const TIMEOUT_MS = 12 * 60 * 60 * 1000; // 12小时超时

const router = useRouter();
const drafts = ref<DraftItem[]>([]);
const loadingId = ref<number | null>(null);

// 在出库（transferOut）、入库（transferIn）或快捷退货（quickReturn）页面展示缩小恢复卡片
const visible = computed(() => {
	const p = router.currentRoute.value.path;
	return (
		p.startsWith('/inventory/transferOut') ||
		p.startsWith('/inventory/transferIn') ||
		p.startsWith('/inventory/quickReturn')
	);
});

// 按当前页面过滤草稿：出库页只展示出库草稿，入库/快捷退货页只展示快捷退货草稿
const isOutboundPage = computed(() => router.currentRoute.value.path.startsWith('/inventory/transferOut'));

const visibleDrafts = computed(() => {
	if (!visible.value) return [];
	return drafts.value.filter((d) => (isOutboundPage.value ? d.flow !== 'quick-return' : d.flow === 'quick-return'));
});

let eventHandler: ((e: Event) => void) | null = null;
let checkTimer: number | null = null;

// 从 localStorage 读取草稿列表（key 按当前管理员隔离）
function loadDrafts(): DraftItem[] {
	try {
		const raw = localStorage.getItem(getMinimizedDraftKey());
		if (!raw) return [];

		const list = JSON.parse(raw);
		if (!Array.isArray(list)) return [];

		// 过滤过期项
		const now = Date.now();
		const valid = list.filter((d: DraftItem) => d.draftId && (now - d.timestamp) < TIMEOUT_MS);

		// 如果有过期项被过滤，写回
		if (valid.length !== list.length) {
			if (valid.length > 0) {
				localStorage.setItem(getMinimizedDraftKey(), JSON.stringify(valid));
			} else {
				localStorage.removeItem(getMinimizedDraftKey());
			}
		}

		return valid;
	} catch {
		localStorage.removeItem(getMinimizedDraftKey());
		return [];
	}
}

// 同步更新
function refresh() {
	drafts.value = loadDrafts();
}

// 恢复草稿
async function handleRestore(draft: DraftItem) {
	if (loadingId.value !== null) return;

	loadingId.value = draft.draftId;
	try {
		const flow = draft.flow || 'outbound';
		// 先写标记（含 flow，供各页面按类型消费），再发事件通知已挂载的对应页面
		localStorage.setItem(getRestoreDraftKey(), JSON.stringify({ draftId: draft.draftId, flow }));
		window.dispatchEvent(
			new CustomEvent('restore-minimized-draft', { detail: { draftId: draft.draftId, flow } })
		);
		// 快捷退货草稿跳转快捷退货页面，出库草稿跳转出库页面
		const target = draft.flow === 'quick-return' ? '/inventory/quickReturn' : '/inventory/transferOut';
		await router.push(target);
	} catch (error) {
		console.error('导航到对应页面失败:', error);
		ElMessage.error('导航失败，请手动进入对应页面');
	} finally {
		loadingId.value = null;
	}
}

// 关闭单个卡片（仅清除提示，不删除服务端草稿）
function handleDismiss(draft: DraftItem) {
	const list = loadDrafts().filter(d => d.draftId !== draft.draftId);
	if (list.length > 0) {
		localStorage.setItem(getMinimizedDraftKey(), JSON.stringify(list));
	} else {
		localStorage.removeItem(getMinimizedDraftKey());
	}
	drafts.value = list;

	const event = new CustomEvent('minimized-draft:changed', { detail: list });
	window.dispatchEvent(event);
}

onMounted(() => {
	refresh();

	// 监听同页面自定义事件
	eventHandler = () => refresh();
	window.addEventListener('minimized-draft:changed', eventHandler);

	// 跨标签同步（key 按当前管理员隔离）
	window.addEventListener('storage', (e) => {
		if (e.key === getMinimizedDraftKey()) refresh();
	});
});

onUnmounted(() => {
	if (eventHandler) {
		window.removeEventListener('minimized-draft:changed', eventHandler);
		eventHandler = null;
	}
	if (checkTimer !== null) {
		clearInterval(checkTimer);
		checkTimer = null;
	}
});
</script>

<style scoped>
.minimized-draft-bar {
	position: fixed;
	right: 24px;
	bottom: 24px;
	z-index: 2000;
	display: flex;
	flex-direction: column;
	align-items: flex-end;
	gap: 8px;
	pointer-events: none;
}

.draft-card {
	pointer-events: auto;
	width: 220px;
	background: #ffffff;
	border: 1px solid #e5e7eb;
	border-radius: 10px;
	padding: 12px 14px;
	box-shadow: 0 4px 16px rgba(0, 0, 0, 0.1);
	cursor: pointer;
	transition: all 0.2s ease;
	user-select: none;
}

.draft-card:hover {
	border-color: #6366f1;
	box-shadow: 0 6px 24px rgba(99, 102, 241, 0.15);
}

/* 行布局 */
.card-row {
	display: flex;
	align-items: center;
	line-height: 1.4;
	margin-bottom: 2px;
}

.card-top {
	justify-content: space-between;
	margin-bottom: 6px;
}

.card-order-no {
	font-size: 12px;
	font-weight: 600;
	color: #6366f1;
	font-family: 'SF Mono', 'Monaco', 'Menlo', monospace;
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
	max-width: 120px;
}

.card-count {
	font-size: 11px;
	font-weight: 600;
	color: #10b981;
	background: #ecfdf5;
	padding: 1px 6px;
	border-radius: 4px;
	flex-shrink: 0;
}

.card-label {
	font-size: 11px;
	color: #9ca3af;
	flex-shrink: 0;
}

.card-value {
	font-size: 11px;
	font-weight: 500;
	color: #374151;
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
}

.brand-value {
	color: #059669;
}

.card-actions {
	display: flex;
	justify-content: flex-end;
	gap: 6px;
	margin-top: 8px;
}

.card-actions .el-button {
	padding: 2px 10px;
	min-height: 26px;
	font-size: 12px;
	border-radius: 6px;
}

/* 入场/离场动画 */
.slide-right-enter-active {
	transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
}

.slide-right-leave-active {
	transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1);
}

.slide-right-enter-from {
	transform: translateX(60px);
	opacity: 0;
}

.slide-right-leave-to {
	transform: translateX(60px);
	opacity: 0;
}
</style>
