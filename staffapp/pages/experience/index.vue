<template>
	<cl-page background-color="#F6F5F8" status-bar-background="#F6F5F8">
		<view class="exp-page">
			<view class="exp-head">
				<text class="exp-wordmark">LUOLIH-FEN</text>
				<text class="exp-sub">罗丽芬经销商助手 · 员工端体验</text>
				<text class="exp-title">选择体验角色</text>
				<text class="exp-desc">
					无需登录，以演示数据体验各角色的真实工作台与主链路；所有提交仅本地模拟，不会写入系统。
				</text>
			</view>

			<view v-if="resumePersona" class="resume" @tap="resume">
				<view class="resume__left">
					<text class="resume__text">继续上次体验</text>
					<text class="resume__role">
						上次角色：{{ resumePersona.roleLabel }}·{{ resumePersona.name }}
					</text>
				</view>
				<text class="resume__go">继续 ›</text>
			</view>

			<view class="cards">
				<view
					v-for="item in cards"
					:key="item.key"
					class="card"
					:class="{ 'is-current': currentRole === item.key }"
					@tap="pick(item)"
				>
					<view
						class="card__ava"
						:style="{ background: item.bg, color: item.fg }"
					>
						{{ item.avatarText }}
					</view>
					<view class="card__main">
						<view class="card__row">
							<text class="card__role">{{ item.roleLabel }}·{{ item.name }}</text>
							<text v-if="currentRole === item.key" class="card__badge">当前</text>
						</view>
						<text class="card__where">{{ item.store }}<template v-if="item.brandName">（{{ item.brandName }}）</template></text>
						<text class="card__desc">{{ item.desc }}</text>
					</view>
					<text class="card__chev">›</text>
				</view>
			</view>

			<view class="foot">
				<text class="foot__btn" @tap="backLogin">{{
					currentRole ? "退出体验 · 返回登录" : "返回登录"
				}}</text>
			</view>
		</view>
	</cl-page>
</template>

<script lang="ts" setup>
import { computed } from "vue";
import {
	EXPERIENCE_PERSONAS,
	EXPERIENCE_ROLE_ORDER,
	STAFF_LOGIN_URL,
	experience,
	exitExperience,
	getExperiencePersona,
	startExperience,
	type ExperiencePersona,
} from "/@/mock/experience/state";

const cards = computed(() =>
	EXPERIENCE_ROLE_ORDER.map((k) => EXPERIENCE_PERSONAS[k])
);

const currentRole = computed(() => (experience.active ? experience.role : ""));
const resumePersona = computed(() =>
	experience.active ? getExperiencePersona(experience.role) : null
);

function enter(p: ExperiencePersona) {
	// 体验态下切换角色会重置演示数据；从首页进入后清空页面栈回到今天页
	startExperience(p.key);
	uni.reLaunch({ url: "/pages/index/today" });
}

function pick(p: ExperiencePersona) {
	enter(p);
}

function resume() {
	// 继续上次体验：体验态已恢复，直接回到今天页
	uni.reLaunch({ url: "/pages/index/today" });
}

function backLogin() {
	// 返回登录即退出体验：清掉 experience_session，避免残留体验态拦截真实账号登录请求
	exitExperience();
	uni.reLaunch({ url: STAFF_LOGIN_URL });
}
</script>

<style lang="scss" scoped>
.exp-page {
	min-height: 100vh;
	padding: 80rpx 40rpx 80rpx;
	background: $lf-bg;
	color: $lf-ink;
	font-family: $lf-sans;
	box-sizing: border-box;
}

.exp-head {
	margin-bottom: 36rpx;
}

.exp-wordmark {
	display: block;
	font-family: $lf-serif;
	font-size: 34rpx;
	letter-spacing: 8rpx;
	color: $lf-ink;
}

.exp-sub {
	display: block;
	margin-top: 8rpx;
	font-size: 22rpx;
	letter-spacing: 1rpx;
	color: $lf-mute;
}

.exp-title {
	display: block;
	margin-top: 44rpx;
	font-family: $lf-serif;
	font-size: 52rpx;
	line-height: 1.2;
}

.exp-desc {
	display: block;
	margin-top: 16rpx;
	font-size: 25rpx;
	line-height: 1.65;
	color: $lf-ink-2;
}

.resume {
	display: flex;
	align-items: center;
	justify-content: space-between;
	gap: 20rpx;
	margin-bottom: 28rpx;
	padding: 26rpx 30rpx;
	border-radius: $lf-radius-sm;
	background: $lf-lilac;
	border: 1rpx solid $lf-lilac-line;
}

.resume__left {
	display: flex;
	flex-direction: column;
	gap: 6rpx;
	min-width: 0;
}

.resume__text {
	font-size: 28rpx;
	font-weight: 600;
	color: $lf-ink;
}

.resume__role {
	font-size: 22rpx;
	color: $lf-ink-2;
}

.resume__go {
	flex: none;
	font-size: 24rpx;
	font-weight: 500;
	color: $lf-purple;
}

.cards {
	display: flex;
	flex-direction: column;
	gap: 20rpx;
}

.card {
	display: flex;
	align-items: center;
	gap: 24rpx;
	padding: 28rpx 26rpx;
	border-radius: $lf-radius-sm;
	background: $lf-paper;
	box-shadow: $lf-shadow;
	border: 2rpx solid transparent;
}

.card.is-current {
	border-color: $lf-purple;
}

.card__ava {
	flex: none;
	width: 92rpx;
	height: 92rpx;
	border-radius: 50%;
	display: flex;
	align-items: center;
	justify-content: center;
	font-family: $lf-serif;
	font-size: 36rpx;
	font-weight: 600;
}

.card__main {
	flex: 1;
	min-width: 0;
	display: flex;
	flex-direction: column;
	gap: 6rpx;
}

.card__row {
	display: flex;
	align-items: center;
	gap: 12rpx;
}

.card__role {
	font-size: 30rpx;
	font-weight: 600;
	color: $lf-ink;
}

.card__badge {
	padding: 2rpx 12rpx;
	border-radius: 999rpx;
	background: $lf-lilac;
	color: $lf-purple;
	font-size: 19rpx;
	font-weight: 600;
}

.card__where {
	font-size: 23rpx;
	color: $lf-ink-2;
}

.card__desc {
	font-size: 22rpx;
	line-height: 1.55;
	color: $lf-mute;
}

.card__chev {
	flex: none;
	font-size: 40rpx;
	color: #c2c2ca;
	line-height: 1;
}

.foot {
	margin-top: 48rpx;
	display: flex;
	justify-content: center;
}

.foot__btn {
	padding: 18rpx 60rpx;
	border-radius: 999rpx;
	font-size: 26rpx;
	color: $lf-ink-2;
	border: 1rpx solid $lf-rule;
	background: $lf-paper;
}
</style>
