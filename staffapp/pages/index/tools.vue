<template>
	<cl-page background-color="#F6F5F8" status-bar-background="#F6F5F8">
		<view class="lf-page">
			<experience-bar />
			<view class="lf-page-head">
				<text class="lf-h1">工具</text>
				<text class="lf-page-head__desc">到店核销、收发货、库存这些照常在这里办</text>
			</view>

			<view class="lf-body tools-body">
				<!-- 1204 演示层：VITE_STAFF_MOCK=1 才动态加载 /@/mock/* -->
				<template v-if="MOCK && mock">
					<view class="tools-grid">
						<view v-for="(t, i) in demoTools" :key="i" class="tool" @tap="onTool(t)">
							<view class="tool__ico" :class="'is-' + t.tint">
								<ui-icon :name="t.icon" :size="40" :color="iconColor(t.tint)" />
							</view>
							<text class="tool__title">{{ t.title }}</text>
							<text class="tool__desc">{{ displayDesc(t) }}</text>
						</view>
					</view>
					<view class="note">
						<text class="note__title">原有能力保留</text>
						<text class="note__text">收货、发货、退货、库存仍在这里办理。完整仓储流程沿用现有能力，本页是入口，不改变原有收发货页面。</text>
					</view>
				</template>

				<!-- 产线入口清单：到店核销真接口 + 旧货页面 + B-X 灰置 -->
				<template v-else>
					<template v-if="primaryToolsView.length">
						<view class="lf-sec tools-sec"><text class="lf-sec__title">到店服务</text></view>
						<view class="tools-grid">
							<view
								v-for="t in primaryToolsView"
								:key="t.title"
								class="tool"
								:class="{ 'is-disabled': isExpPlaceholder(t) }"
								@tap="onTool(t)"
							>
								<view class="tool__ico" :class="'is-' + t.tint">
									<ui-icon :name="t.icon" :size="40" :color="iconColor(t.tint)" />
								</view>
								<text class="tool__title">{{ t.title }}</text>
								<text class="tool__desc">{{ displayDesc(t) }}</text>
								<text v-if="!expActive" class="tool__tag">真接口</text>
							</view>
						</view>
					</template>

					<template v-if="storeToolsView.length">
						<view class="lf-sec tools-sec"><text class="lf-sec__title">门店服务</text></view>
						<view class="tools-grid">
							<view
								v-for="t in storeToolsView"
								:key="t.title"
								class="tool"
								:class="{ 'is-disabled': isExpPlaceholder(t) }"
								@tap="onTool(t)"
							>
								<view class="tool__ico" :class="'is-' + t.tint">
									<ui-icon :name="t.icon" :size="40" :color="iconColor(t.tint)" />
								</view>
								<text class="tool__title">{{ t.title }}</text>
								<text class="tool__desc">{{ displayDesc(t) }}</text>
								<text v-if="!expActive" class="tool__tag">真接口</text>
							</view>
						</view>
					</template>

					<template v-if="legacyToolsView.length">
						<view class="lf-sec tools-sec"><text class="lf-sec__title">货与门店</text></view>
						<view class="tools-grid">
							<view
								v-for="t in legacyToolsView"
								:key="t.title"
								class="tool"
								:class="{ 'is-disabled': isExpPlaceholder(t) }"
								@tap="onTool(t)"
							>
								<view class="tool__ico" :class="'is-' + t.tint">
									<ui-icon :name="t.icon" :size="40" :color="iconColor(t.tint)" />
								</view>
								<text class="tool__title">{{ t.title }}</text>
								<text class="tool__desc">{{ displayDesc(t) }}</text>
								<text v-if="isExpPlaceholder(t)" class="tool__tag tool__tag--off">体验模式不含此功能</text>
							</view>
						</view>
					</template>

					<view class="note">
						<text class="note__title">原有能力保留</text>
						<text class="note__text">收货、发货、退货、扫码、库存和美容师管理沿用现有页面；本页只做入口，不改动原有流程。</text>
					</view>

					<!-- 退出登录：仅真实登录态显示；体验模式/MOCK 演示不暴露真实登出（与 my 页口径一致） -->
					<view v-if="showLogoutEntry" class="logout" @tap="onLogout">
						<view class="logout__ico">
							<ui-icon name="exit" :size="34" color="#8A8A92" />
						</view>
						<text class="logout__text">退出登录</text>
					</view>
				</template>

				<!-- 关于我们：只读版本信息，不涉及登录态；体验模式/未登录同样可进入 -->
				<view v-if="footer.aboutVisible" class="about" @tap="onAbout">
					<view class="about__ico">
						<ui-icon name="news" :size="34" color="#8A8A92" />
					</view>
					<text class="about__text">{{ footer.aboutTitle }}</text>
					<ui-icon name="right" :size="26" color="#B4B4BC" />
				</view>

				<!-- 当前版本一行：与「我的」页底部共用 formatVersionLine 口径，点击查看详情 -->
				<view class="version-line" @tap="onShowVersion">
					<text class="version-text">{{ footer.versionLine }}</text>
				</view>
			</view>

			<tabbar current="tools" />
		</view>
	</cl-page>
</template>

<script lang="ts" setup>
import ExperienceBar from "/@/components/experience-bar.vue";
import { computed, ref, shallowRef } from "vue";
import { onShow } from "@dcloudio/uni-app";
import { useCool, useStore } from "/@/cool";
import UiIcon from "/@/components/ui-icon.vue";
import Tabbar from "./components/tabbar.vue";
import { MOCK } from "/@/config/mock";
import { getMallStaff } from "/@/cool/service/mall";
import { useStaffBadgeRefresh } from "/@/hooks/staff-badge";
import { toast } from "/@/utils/feedback";
import { resolveStaffForma, type StaffForma } from "/@/utils/staff-roles";
import {
	experience,
	getExperiencePersona,
	isExperienceActive,
} from "/@/mock/experience/state";
import {
	formatFenGrouped,
	resolveSettlementRole,
	sumUnsettledFen,
	type SettlementBatchSummary,
	type SettlementRoleKind,
} from "/@/utils/settlement";
import { loadSettlementSummary } from "/@/utils/settlement-summary";
import { performLogout, shouldShowLogoutEntry } from "/@/utils/logout";
import { resolveToolsFooter } from "/@/utils/tools-footer";
import { APP_VERSION, formatVersionDetail } from "/@/utils/app-version";

/** 角色形态(scope × identities 推导);null = 形态未知/总部,全量展示 */
type Forma = StaffForma;

interface ToolEntry {
	icon: string;
	title: string;
	desc: string;
	tint: string;
	/** 过滤矩阵键(design §5);缺省 = 不参与过滤,始终展示 */
	key?: string;
	path?: string;
	action?: string;
}

/**
 * 形态推导(与 meiliclub resolveForma 同规则的客户端镜像,design §1,单一实现见 utils/staff-roles):
 * 推导不出(会话缺失/identities 缺省/新形态)一律返回 null → 全量展示,
 * 过滤失败方向必须是「多看」而不是「少看」。
 */
function resolveForma(): Forma {
	// getMallStaff 返回原始会话身份(进件页共用);scope 缺失按形态未知处理
	return resolveStaffForma(getMallStaff());
}

/**
 * 工具页过滤矩阵(design §5):key → 可见形态全集。
 * 形态未知(null)或矩阵没有该 key 时不过滤;矩阵之外的形态(未来新增)同样全量。
 */
const TOOL_MATRIX: Record<string, Exclude<Forma, null>[]> = {
	storeVisit: ["beautician", "manager"],
	guideVisit: ["trainer"],
	storeHealth: ["manager", "owner"],
	bxPerformance: ["trainer", "manager"],
	bxPoints: ["beautician", "manager"],
	bxCoupon: ["beautician", "manager"],
	bxExpert: ["manager"],
	bxManual: ["beautician", "trainer", "manager"],
	inbound: ["manager"],
	outbound: ["manager"],
	returnList: ["manager", "owner"],
	scan: ["manager"],
	stockData: ["manager", "owner"],
	expertManage: ["manager"],
	merchantApply: ["manager", "owner"],
	myAccount: ["beautician", "trainer", "manager", "owner"],
	settlementBatches: ["beautician", "trainer", "manager", "owner"],
};

const mock = shallowRef<typeof import("/@/mock/context") | null>(null);
if (MOCK) {
	import("/@/mock/context")
		.then((ctx) => {
			mock.value = ctx;
		})
		.catch(() => undefined);
}

const demoTools = computed<any[]>(() => (mock.value ? mock.value.TOOLS[mock.value.demo.role] : []));
const primaryTools: ToolEntry[] = [
	{
		icon: "check",
		title: "到店核销",
		desc: "扫顾客券码，查单并确认核销",
		tint: "green",
		key: "storeVisit",
		path: "/pages/tools/store-visit",
	},
	// 美导巡店签到(item 103):仅 trainer 形态可见
	{
		icon: "sun",
		title: "巡店签到",
		desc: "到下辖门店定位签到",
		tint: "amber",
		key: "guideVisit",
		path: "/pages/guide/visit",
	},
];
const legacyTools: ToolEntry[] = [
	{ icon: "inbox", title: "收货管理", desc: "查看和处理收货流转单", tint: "blue", key: "inbound", path: "/pages/transfer/inBoundList" },
	{ icon: "plane", title: "发货管理", desc: "扫码发货与发货记录", tint: "green", key: "outbound", path: "/pages/transfer/outBoundList" },
	{ icon: "undo", title: "用户退货", desc: "处理退货与回收记录", tint: "red", key: "returnList", path: "/pages/transfer/returnList" },
	{ icon: "grid", title: "扫码", desc: "打开原有扫码页面", tint: "amber", key: "scan", path: "/pages/transfer/scan" },
	{ icon: "layers", title: "库存数据", desc: "查库存与预警", tint: "violet", key: "stockData", path: "/pages/datapanel/index" },
	{ icon: "staff", title: "美容师管理", desc: "新增、删除美容师", tint: "violet", key: "expertManage", path: "/pages/user/expert" },
	{ icon: "grid", title: "商户进件", desc: "门店微信支付进件", tint: "blue", key: "merchantApply", path: "/pages/merchant/apply" },
	{ icon: "user", title: "我的账户", desc: "账号、门店与退出登录", tint: "violet", key: "myAccount", path: "/pages/index/my" },
	// 分账结算（员工/店长/经销商端入口）：按角色可见，非目标角色不显示；总部可选只读
	{ icon: "layers", title: "分账结算", desc: "分账明细与结算批次", tint: "green", key: "settlementBatches", path: "/pages/settlement/ledgers" },
];
const storeTools: ToolEntry[] = [
	// 门店健康(H4):店长看本店、经销商看辖区,scope 感知在健康页内由服务端响应决定
	{ icon: "sun", title: "门店健康", desc: "五维经营信号与分档", tint: "green", key: "storeHealth", path: "/pages/store/health" },
	// 我的顾客(M3-F,next 合入):未配 key,不参与形态过滤,全量展示(失败方向多看)
	{ icon: "user", title: "我的顾客", desc: "顾客资料、记忆与回访要点", tint: "violet", path: "/pages/customer/list" },
	{ icon: "mic", title: "业绩登记", desc: "扫码/口述登记美导业绩", tint: "amber", key: "bxPerformance", path: "/pages/performance/register" },
	{ icon: "spark", title: "激活积分", desc: "激活本人销售积分", tint: "green", key: "bxPoints", path: "/pages/tools/bx-form?kind=points" },
	{ icon: "check", title: "存量券核销", desc: "门店柜台核销顾客券", tint: "blue", key: "bxCoupon", path: "/pages/tools/bx-form?kind=coupon" },
	{ icon: "staff", title: "美容师注册", desc: "登记本店美容师", tint: "violet", key: "bxExpert", path: "/pages/tools/bx-form?kind=expert" },
	{ icon: "layers", title: "产品手册", desc: "按产品查看手册", tint: "amber", key: "bxManual", path: "/pages/tools/bx-form?kind=manual" },
];

// 形态来源是缓存会话,切 tab(onShow)时刷新;不在本页触发签票/换会话
const forma = ref<Forma>(resolveForma());
// 分账结算入口角色：经销商/店长/美容师(美导)/总部可见，其余不显示
const settlementRole = ref<SettlementRoleKind>(null);
function resolveSettlementEntryRole(): SettlementRoleKind {
	if (MOCK) return "employee";
	if (isExperienceActive()) {
		const p = getExperiencePersona();
		return resolveSettlementRole(p ? { scope: p.scope, identities: p.identities } : null);
	}
	return resolveSettlementRole(getMallStaff());
}
const expActive = computed(() => experience.active);
// 分账入口九宫格描述可展示未结金额（会话级缓存；失败保持静态描述）
const settlementSummary = ref<SettlementBatchSummary | null>(null);
function displayDesc(t: { desc: string; key?: string; action?: string }): string {
	if (
		settlementSummary.value &&
		(t.key === "settlementBatches" || t.action === "settlement")
	) {
		return `未结 ${formatFenGrouped(sumUnsettledFen(settlementSummary.value))}`;
	}
	return t.desc;
}
async function refreshSettlementSummary() {
	if (!MOCK && settlementRole.value === null) return;
	const roleKey = MOCK ? String(mock.value?.demo?.role || "guide") : undefined;
	settlementSummary.value = await loadSettlementSummary({ roleKey });
}
onShow(() => {
	forma.value = resolveForma();
	settlementRole.value = resolveSettlementEntryRole();
	void refreshSettlementSummary();
});

/** 体验模式占位功能：仓储与商户进件，点击进占位页 */
const EXP_PLACEHOLDER_KEYS = ["inbound", "outbound", "returnList", "scan", "stockData", "merchantApply"];

function isExpPlaceholder(t: ToolEntry): boolean {
	return isExperienceActive() && !!t.key && EXP_PLACEHOLDER_KEYS.includes(t.key);
}

/** 按形态过滤:形态未知/未配 key/矩阵无该项 → 展示(多看) */
function byForma(t: ToolEntry): boolean {
	const f = forma.value;
	// 分账结算入口按角色精确区分：非目标角色不显示（MOCK 演示全角色可点）
	if (t.key === "settlementBatches") {
		if (MOCK) return true;
		return settlementRole.value !== null;
	}
	// 体验模式：总部/经销商不展示「我的顾客」（与角色×页面矩阵一致）
	if (isExperienceActive() && !t.key && t.path === "/pages/customer/list") {
		return experience.role !== "hq" && experience.role !== "dealer";
	}
	if (f === null || !t.key) return true;
	const allowed = TOOL_MATRIX[t.key];
	return !allowed || allowed.includes(f);
}

const primaryToolsView = computed(() => primaryTools.filter(byForma));
const storeToolsView = computed(() => storeTools.filter(byForma));
const legacyToolsView = computed(() => legacyTools.filter(byForma));

const COLORS: Record<string, string> = {
	blue: "#2563EB",
	green: "#059669",
	red: "#DC2626",
	amber: "#D97706",
	violet: "#7C3AED",
};

const DEMO_ROUTES: Record<string, string> = {
	inBoundList: "/pages/transfer/inBoundList",
	outBoundList: "/pages/transfer/outBoundList",
	returnList: "/pages/transfer/returnList",
	expert: "/pages/user/expert",
	datapanel: "/pages/datapanel/index",
	my: "/pages/index/my",
	settlement: "/pages/settlement/ledgers",
};

function iconColor(tint: string) {
	return COLORS[tint] || "#6E47B0";
}

useStaffBadgeRefresh();

const { router } = useCool();
const { user } = useStore();

/** 退出登录入口显隐：体验模式与 MOCK 演示分支不显示真实登出 */
const showLogoutEntry = computed(() =>
	shouldShowLogoutEntry({ mock: MOCK, experienceActive: experience.active })
);

/** 底部「关于我们」入口与当前版本一行（关于页只读，不依赖登录态） */
const footer = computed(() =>
	resolveToolsFooter({
		mock: MOCK,
		experienceActive: experience.active,
		loggedIn: !!user.info,
	})
);

function onAbout() {
	router.push(footer.value.aboutRoute);
}

function onShowVersion() {
	uni.showModal({
		title: "版本信息",
		content: formatVersionDetail(APP_VERSION),
		showCancel: false,
		confirmText: "知道了",
	});
}

/** 退出登录：二次确认后调用 store logout（与 my.vue 完全同口径：清会话并 reLaunch 登录页） */
async function onLogout() {
	// 体验模式绝不走 logout（会清掉真实登录态）；MOCK 演示也不触发真实登出
	if (MOCK || isExperienceActive()) return;
	await performLogout(() => user.logout());
}

function onTool(t: ToolEntry) {
	if (MOCK && mock.value) {
		const url = t.action ? DEMO_ROUTES[t.action] : t.path;
		if (url) {
			uni.navigateTo({ url });
			return;
		}
		if (t.title === "业绩登记") {
			toast("演示：按住说一句话，出草稿");
			return;
		}
		toast("演示：正式版进入「" + t.title + "」");
		return;
	}
	if (!t.path) return;
	// 体验模式：仓储/商户进件走占位页
	if (isExpPlaceholder(t)) {
		uni.navigateTo({
			url: "/pages/experience/placeholder?title=" + encodeURIComponent(t.title),
		});
		return;
	}
	uni.navigateTo({ url: t.path });
}
</script>

<style lang="scss" scoped>
.tools-body {
	padding-top: 8rpx;
}

.tools-sec {
	margin: 34rpx 0 18rpx;
}

.tools-grid {
	display: grid;
	grid-template-columns: 1fr 1fr;
	gap: 23rpx;
}

.tool {
	position: relative;
	background: #fff;
	border-radius: 35rpx;
	padding: 30rpx;
	border: 1rpx solid #e6e6ec;
	box-sizing: border-box;
}

.tool:active {
	transform: scale(0.98);
	opacity: 0.94;
}

.tool__ico {
	width: 72rpx;
	height: 72rpx;
	border-radius: 36rpx;
	display: flex;
	align-items: center;
	justify-content: center;
	margin-bottom: 18rpx;
}

.tool__ico.is-blue { background: #eff6ff; }
.tool__ico.is-green { background: #ecfdf5; }
.tool__ico.is-red { background: #fef2f2; }
.tool__ico.is-amber { background: #fffbeb; }
.tool__ico.is-violet { background: #f5f3ff; }

.tool__title {
	display: block;
	font-size: 27rpx;
	font-weight: 500;
	line-height: 1.35;
}

.tool__desc {
	display: block;
	margin-top: 7rpx;
	font-size: 22rpx;
	line-height: 1.45;
	color: #8a8a92;
}

.tool.is-disabled {
	opacity: 0.5;
}

.tool__tag {
	display: inline-block;
	margin-top: 16rpx;
	padding: 5rpx 14rpx;
	border-radius: 999rpx;
	background: #e8edc8;
	color: #4a5530;
	font-size: 19rpx;
	line-height: 1.3;
}

.tool__tag--off {
	background: #e6e6ec;
	color: #5c5c64;
}

.note {
	margin-top: 24rpx;
	padding: 28rpx 32rpx;
	border-radius: 35rpx;
	background: #f0f0f4;
}

.note__title {
	display: block;
	font-size: 25rpx;
	font-weight: 500;
	color: #2a2a2e;
	margin-bottom: 7rpx;
}

.note__text {
	display: block;
	font-size: 22rpx;
	line-height: 1.55;
	color: #8a8a92;
}

.logout {
	margin-top: 24rpx;
	display: flex;
	align-items: center;
	justify-content: center;
	gap: 12rpx;
	padding: 28rpx;
	border-radius: 35rpx;
	background: #fff;
	border: 1rpx solid #e6e6ec;
}

.logout:active {
	transform: scale(0.98);
	opacity: 0.94;
}

.logout__ico {
	display: flex;
	align-items: center;
	justify-content: center;
}

.logout__text {
	font-size: 25rpx;
	color: #8a8a92;
}

.about {
	margin-top: 24rpx;
	display: flex;
	align-items: center;
	justify-content: center;
	gap: 12rpx;
	padding: 28rpx;
	border-radius: 35rpx;
	background: #fff;
	border: 1rpx solid #e6e6ec;
}

.about:active {
	transform: scale(0.98);
	opacity: 0.94;
}

.about__ico {
	display: flex;
	align-items: center;
	justify-content: center;
}

.about__text {
	font-size: 25rpx;
	color: #2a2a2e;
}

.version-line {
	margin-top: 32rpx;
	text-align: center;
}

.version-text {
	font-size: 22rpx;
	color: #8a8a92;
}
</style>
