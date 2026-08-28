import { ref, onUnmounted, watch } from "vue";
import type { Ref } from "vue";
import type { H5CameraErrorCode } from "./useH5Scanner";

/**
 * 摄像区域折叠控制（H5）
 *
 * 页面在摄像区域上方渲染一条常驻工具条（展开/收起按钮），本 hook 只负责状态：
 *
 * - cameraCollapsed：是否折叠（true 时页面把整个摄像区域隐藏，只留工具条）
 * - toggleCameraCollapse：切换折叠状态
 * - onCollapse：折叠瞬间回调（页面用它释放正在运行的摄像头，避免隐藏后仍占用/耗电）
 *
 * 自动折叠：当失败原因是"真的用不上摄像头"（无摄像头 / 非安全环境）时，
 * 让用户先看清提示文案，约 3.5s 后自动折叠；可随时通过工具条重新展开。
 *
 * 用法：const { cameraCollapsed, toggleCameraCollapse } = useCameraCollapse(h5.errorCode, onCollapse);
 */
export function useCameraCollapse(
	errorCode: Ref<H5CameraErrorCode | "">,
	onCollapse?: () => void
) {
	const cameraCollapsed = ref(false);

	function collapse() {
		if (cameraCollapsed.value) return;
		onCollapse?.();
		cameraCollapsed.value = true;
	}

	function toggleCameraCollapse() {
		if (cameraCollapsed.value) {
			cameraCollapsed.value = false;
		} else {
			collapse();
		}
	}

	let timer: ReturnType<typeof setTimeout> | null = null;
	watch(errorCode, (code) => {
		if (timer) {
			clearTimeout(timer);
			timer = null;
		}
		// 无摄像头 / 非安全环境为"永久不可用"：提示后自动折叠
		if (code === "no-camera" || code === "insecure-context") {
			timer = setTimeout(collapse, 3500);
		}
	});

	onUnmounted(() => {
		if (timer) {
			clearTimeout(timer);
			timer = null;
		}
	});

	return { cameraCollapsed, toggleCameraCollapse };
}