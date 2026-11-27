<script setup lang="ts">
import { useStore } from "/@/cool";
import { onLaunch, onShow, onHide } from "@dcloudio/uni-app";

onLaunch((options) => {
	console.log("App Launch");

	const { dict, user } = useStore();

	if (user.token) {
		// 获取登录用户信息
		// user.get();
	}

	// 捕获从其他小程序跳转时的来源 appId（冷启动）
	try {
		if (options?.referrerInfo?.appId) {
			uni.setStorageSync('sourceMiniAppId', options.referrerInfo.appId);
			console.log('[来源检测] 捕获来源小程序 appId (冷启动):', options.referrerInfo.appId);
		} else {
			// 直接打开（本次无来源）：清掉上一次跳转残留的来源 appId 与待处理品牌，
			// 避免未登录点 banner 误跳回上次的来源小程序、登录后被切错品牌卡片
			uni.removeStorageSync('sourceMiniAppId');
			uni.removeStorageSync('pendingBrandId');
		}
	} catch (e) {
		console.error('[来源检测] 保存来源 appId 失败:', e);
	}
});

onShow((options) => {
	console.log("App Show");

	// 热启动时也捕获（如果是从其他小程序切换过来）
	try {
		if (options?.referrerInfo?.appId) {
			uni.setStorageSync('sourceMiniAppId', options.referrerInfo.appId);
			console.log('[来源检测] 捕获来源小程序 appId (热启动):', options.referrerInfo.appId);
		}
	} catch (e) {
		console.error('[来源检测] 保存来源 appId 失败:', e);
	}
});

onHide(() => {
	console.log("App Hide");
});
</script>

<style lang="scss">
@import "/$/cool-ui/index.scss";
@import "/@/static/css/index.scss";

@font-face {
	font-family: CustomFont;
	src: url('/static/iconfont.ttf') format('truetype');
}
</style>
