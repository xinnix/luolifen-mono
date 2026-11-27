/**
 * useMinimizedDraft
 * 缩小草稿的 localStorage key —— 按当前管理员隔离
 *
 * 缩小卡片（__minimized_draft__）和恢复标记（__restore_draft__）都使用当前
 * 登录管理员的 id 做命名空间隔离，避免 A 管理员缩小出库单后退出登录、B 管理员
 * 登录时还能看到 A 的缩小卡片。
 */
import { useUserStore } from '../../base/store/user';

// 当前管理员的唯一标识；未登录时兜底，隔离到独立命名空间
function getUserScope(): string {
	const user = useUserStore();
	const uid = user.info?.id;
	return uid != null ? String(uid) : 'anonymous';
}

/** 当前管理员的缩小草稿列表 key */
export function getMinimizedDraftKey(): string {
	return `__minimized_draft__:${getUserScope()}`;
}

/** 当前管理员的恢复草稿标记 key */
export function getRestoreDraftKey(): string {
	return `__restore_draft__:${getUserScope()}`;
}