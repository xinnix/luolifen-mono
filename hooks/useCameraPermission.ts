import { ref, computed } from "vue";

/**
 * 摄像头权限状态：
 * - checking：正在检测/申请中（页面可先显示中性占位，避免闪烁）
 * - granted：已授权，可渲染 <camera>
 * - denied：被拒绝，展示引导占位，点击后引导去设置页开启
 */
export type CameraPermissionStatus = "checking" | "granted" | "denied";

/**
 * 摄像头权限管理 Hook
 *
 * 解决痛点：微信小程序中，用户首次拒绝摄像头授权后，再次调用 uni.authorize
 * 不会重新弹出授权框，而是直接失败，导致用户永远无法再开启摄像头扫码。
 *
 * 处理策略（小程序平台）：
 *   1. 先用 uni.getSetting 查询当前授权状态：
 *      - scope.camera === true  → 已授权，直接放行
 *      - scope.camera === false → 曾拒绝，无法再通过 authorize 弹窗，引导去 uni.openSetting 开启
 *      - 未包含该字段           → 从未询问，调用 uni.authorize 弹出授权框
 *   2. uni.authorize 本次被拒绝时，同样引导用户去 uni.openSetting 开启。
 *
 * 其他平台：
 *   - App(Android)：通过 plus.android.requestPermissions 申请原生 CAMERA 权限，
 *     被永久拒绝（勾选"不再询问"）时引导去系统设置页开启。
 *   - App(iOS)：系统会在 <camera> 首次使用时自动弹窗，被拒后由页面错误处理引导。
 *   - H5：浏览器通过 getUserMedia 自行弹窗，无需额外处理。
 */
export function useCameraPermission() {
	// 当前摄像头授权状态
	const status = ref<CameraPermissionStatus>("checking");
	// 是否已获得摄像头权限（status 的布尔快捷方式）
	const cameraAuthorized = computed(() => status.value === "granted");
	// 是否正在处理授权（避免重复弹窗）
	const requesting = ref(false);

	/**
	 * 请求摄像头权限（含被拒后的设置页引导）
	 * @returns 是否已获得摄像头权限
	 */
	function requestCameraPermission(): Promise<boolean> {
		if (requesting.value) {
			return Promise.resolve(cameraAuthorized.value);
		}
		requesting.value = true;
		status.value = "checking";

		const finish = (granted: boolean) => {
			status.value = granted ? "granted" : "denied";
			requesting.value = false;
		};

		return new Promise<boolean>((resolve) => {
			// #ifdef H5
			// H5：浏览器自行处理 getUserMedia 授权
			finish(true);
			resolve(true);
			// #endif

			// #ifdef APP-PLUS
			requestAppPermission().then((granted) => {
				finish(granted);
				resolve(granted);
			});
			// #endif

			// #ifndef H5 || APP-PLUS
			requestMpPermission().then((granted) => {
				finish(granted);
				resolve(granted);
			});
			// #endif
		});
	}

	/**
	 * App 平台（Android/iOS）原生权限处理
	 */
	function requestAppPermission(): Promise<boolean> {
		return new Promise<boolean>((resolve) => {
			// #ifdef APP-PLUS
			if (uni.getSystemInfoSync().platform === "android") {
				plus.android.requestPermissions(
					["android.permission.CAMERA"],
					(resultObj: any) => {
						const granted =
							Array.isArray(resultObj.granted) && resultObj.granted.length > 0;

						if (!granted) {
							// 被永久拒绝（勾选了"不再询问"），引导用户去系统设置页开启
							if (
								Array.isArray(resultObj.deniedAlways) &&
								resultObj.deniedAlways.length > 0
							) {
								openAppSettings();
							}
						}
						resolve(granted);
					},
					(error: any) => {
						console.error("申请摄像头权限失败:", error);
						resolve(false);
					}
				);
			} else {
				// iOS：系统在 <camera> 首次使用时自动弹窗，直接放行
				resolve(true);
			}
			// #endif
		});
	}

	/**
	 * App 平台：跳转应用详情系统设置页（用户可手动开启摄像头权限）
	 */
	function openAppSettings() {
		// #ifdef APP-PLUS
		if (uni.getSystemInfoSync().platform === "android") {
			try {
				const Intent: any = plus.android.importClass("android.content.Intent");
				const Settings: any = plus.android.importClass("android.provider.Settings");
				const Uri: any = plus.android.importClass("android.net.Uri");
				const main: any = plus.android.runtimeMainActivity();
				const intent: any = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS);
				intent.setData(Uri.parse("package:" + main.getPackageName()));
				main.startActivity(intent);
			} catch (error) {
				console.error("打开系统设置失败:", error);
			}
		}
		// #endif
	}

	/**
	 * 小程序平台：getSetting + authorize + openSetting
	 */
	function requestMpPermission(): Promise<boolean> {
		return new Promise<boolean>((resolve) => {
			uni.getSetting({
				success: (res: any) => {
					const setting = res.authSetting["scope.camera"];

					if (setting === true) {
						// 已授权
						resolve(true);
					} else if (setting === false) {
						// 曾拒绝：无法再通过 authorize 弹窗，直接引导去设置页开启
						guideToOpenSetting().then(resolve);
					} else {
						// 从未询问：调用 authorize 弹出授权框
						uni.authorize({
							scope: "scope.camera",
							success: () => resolve(true),
							fail: () => {
								// 本次被拒绝：引导去设置页开启
								guideToOpenSetting().then(resolve);
							},
						});
					}
				},
				fail: () => {
					// 查询失败时兜底尝试 authorize
					uni.authorize({
						scope: "scope.camera",
						success: () => resolve(true),
						fail: () => resolve(false),
					});
				},
			});
		});
	}

	/**
	 * 弹窗引导用户去设置页开启摄像头权限
	 * @returns 设置后是否已获得权限
	 */
	function guideToOpenSetting(): Promise<boolean> {
		return new Promise<boolean>((resolve) => {
			uni.showModal({
				title: "需要摄像头权限",
				content: "扫描条码需要使用摄像头，请在设置中开启「摄像头」权限",
				confirmText: "去设置",
				cancelText: "取消",
				success: (res: any) => {
					if (!res.confirm) {
						resolve(false);
						return;
					}
					uni.openSetting({
						success: (settingRes: any) => {
							const granted = settingRes.authSetting["scope.camera"] === true;
							if (!granted) {
								uni.showToast({
									title: "未开启摄像头权限，扫码功能不可用",
									icon: "none",
								});
							}
							resolve(granted);
						},
						fail: () => resolve(false),
					});
				},
				fail: () => resolve(false),
			});
		});
	}

	return {
		status,
		cameraAuthorized,
		requesting,
		requestCameraPermission,
	};
}
