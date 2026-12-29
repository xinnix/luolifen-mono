<template>
	<cl-page background-color="#F6F5F8" status-bar-background="#F6F5F8">
		<view class="lf-page">
			<experience-bar />
			<view class="lf-nav">
				<view class="lf-nav__back" @tap="goList">
					<ui-icon name="back" :size="40" color="#2A2A2E" />
				</view>
				<view class="lf-nav__main">
					<text class="lf-nav__title">顾客助手</text>
					<text class="lf-nav__sub">从聊天工具栏打开当前顾客</text>
				</view>
			</view>

			<view class="lf-body from-chat-body">
				<view class="lf-card lf-card--flat state-card">
					<text class="state-card__title">{{ view.title }}</text>
					<text class="state-card__text">{{ view.text }}</text>
					<view
						v-if="view.primaryAction !== 'none'"
						class="lf-btn is-block action-btn"
						@tap="onAction(view.primaryAction)"
					>
						{{ view.primaryLabel }}
					</view>
					<view
						v-if="view.secondaryAction !== 'none'"
						class="lf-btn is-ghost is-block action-btn"
						@tap="onAction(view.secondaryAction)"
					>
						{{ view.secondaryLabel }}
					</view>
				</view>
			</view>
		</view>
	</cl-page>
</template>

<script lang="ts" setup>
import { computed, ref } from "vue";
import { onLoad, onShow } from "@dcloudio/uni-app";
import ExperienceBar from "/@/components/experience-bar.vue";
import UiIcon from "/@/components/ui-icon.vue";
import { router, useStore } from "/@/cool";
import { mallStaffCustomerByExternal } from "/@/cool/service/mall";
import {
	CUSTOMER_LIST_PATH,
	classifyFromChatError,
	detailUrlForCustomer,
	fromChatView,
	hasQyChatToolbarApi,
	resolveChatExternalUserId,
	type FromChatAction,
	type FromChatPhase,
} from "/@/utils/from-chat";
import { currentWx } from "/@/utils/qy-session";

/**
 * 企微聊天工具栏入口页（页面路径 pages/customer/from-chat）。
 *
 * 员工在企业微信客户聊天里从工具栏打开本页：
 * wx.qy.login 取 code → 服务端刷新企微会话（code2Session）→
 * wx.qy.getCurExternalContact 取 external_userid
 * → mallStaffCustomerByExternal 解析小程序顾客 id → redirectTo 顾客详情页。
 * 非企微环境 / 无聊天上下文 / 顾客未匹配时给出文案与「去顾客列表」出口。
 */

const { user } = useStore();

const phase = ref<FromChatPhase>("loading");
const errorMessage = ref("");
const view = computed(() => fromChatView(phase.value, errorMessage.value));

let inFlight = false;
let requestSeq = 0;
let loginPrompted = false;

/** 去现有顾客列表页：redirectTo 替换入口页，返回逻辑沿用列表既有实现 */
function goList() {
	uni.redirectTo({
		url: CUSTOMER_LIST_PATH,
		fail: () => uni.reLaunch({ url: CUSTOMER_LIST_PATH }),
	});
}

/** 走仓库统一登录页（navigateTo）；登录成功后 router.nextLogin 会退回本页 */
function goLogin() {
	router.login();
}

function onAction(action: FromChatAction) {
	if (action === "go-list") {
		goList();
	} else if (action === "retry") {
		void run();
	} else if (action === "login") {
		goLogin();
	}
}

async function run() {
	if (inFlight) return;
	inFlight = true;
	const seq = ++requestSeq;
	phase.value = "loading";
	errorMessage.value = "";
	try {
		if (!hasQyChatToolbarApi(currentWx())) {
			phase.value = "env-unsupported";
			return;
		}
		// 必须先 wx.qy.login 取 code 并送服务端刷新企微会话，再取当前聊天外部联系人
		const externalUserId = await resolveChatExternalUserId();
		const res = await mallStaffCustomerByExternal(externalUserId);
		const detailUrl = detailUrlForCustomer(res.userId);
		// redirectTo 避免页面栈堆叠；详情页返回兜底到顾客列表
		uni.redirectTo({
			url: detailUrl,
			fail: () => uni.reLaunch({ url: detailUrl }),
		});
	} catch (err: any) {
		if (seq !== requestSeq) return;
		if (err?.stage === "env") {
			phase.value = "env-unsupported";
			return;
		}
		const kind = classifyFromChatError(err);
		if (kind === "context") {
			phase.value = "context-error";
		} else if (kind === "not-found") {
			phase.value = "not-found";
		} else {
			phase.value = "error";
			errorMessage.value = String(err?.errMsg || err?.message || "").trim();
		}
	} finally {
		if (seq === requestSeq) inFlight = false;
	}
}

onLoad(() => {
	// 自动流程只在此启动一次；登录返回/重试由 onShow 与按钮触发
	if (user.token) {
		void run();
	} else {
		phase.value = "need-login";
	}
});

onShow(() => {
	if (!user.token) {
		phase.value = "need-login";
		if (!loginPrompted) {
			loginPrompted = true;
			goLogin();
		}
		return;
	}
	// 从登录页返回后继续自动打开当前聊天顾客
	if (phase.value === "need-login") {
		void run();
	}
});
</script>

<style lang="scss" scoped>
.from-chat-body {
	padding-top: 24rpx;
}

.state-card {
	padding: 40rpx 34rpx;
}

.state-card__title {
	display: block;
	font-size: 31rpx;
	font-weight: 500;
	line-height: 1.45;
	margin-bottom: 14rpx;
}

.state-card__text {
	display: block;
	font-size: 24rpx;
	line-height: 1.7;
	color: #8a8a92;
	word-break: break-word;
}

.action-btn {
	margin-top: 28rpx;
}
</style>
