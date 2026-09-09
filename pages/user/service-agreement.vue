<template>
	<page-meta
		:page-style="themeStore.pageStyle"
		background-color="#FAF8F5"
		background-text-style="dark"
		background-color-top="#FAF8F5"
		background-color-bottom="#FAF8F5"
	/>
	<view class="agreement-page">
		<!-- 内容区域 -->
		<scroll-view class="content" scroll-y>
			<view class="agreement-content">
				<view class="title">罗丽芬积分商城服务协议</view>

				<view class="update-time">更新时间：2024年12月10日</view>

				<view class="section">
					<view class="section-title">1. 服务条款的确认和接纳</view>
					<view class="section-content">
						欢迎使用罗丽芬积分商城!本服务协议(以下简称“协议”)是您与罗丽芬公司(以下简称“我们”或“公司”)之间关于使用罗丽芬积分商城小程序及相关服务的法律协议。
					</view>
					<view class="section-content">
						通过访问、使用本小程序或点击“同意”按钮,您表示已阅读、理解并同意受本协议的约束。如果您不同意本协议的任何条款,请不要使用本服务。
					</view>
				</view>

				<view class="section">
					<view class="section-title">2. 服务描述</view>
					<view class="section-content">
						罗丽芬积分商城是一款专为罗丽芬品牌用户设计的积分兑换小程序,提供以下主要功能:
					</view>
					<view class="list-item">• 积分商品浏览和查询</view>
					<view class="list-item">• 积分兑换和订单处理</view>
					<view class="list-item">• 订单跟踪和物流查询</view>
					<view class="list-item">• 积分余额查询和明细</view>
					<view class="list-item">• 收货地址管理</view>
					<view class="list-item">• 门店信息和位置服务</view>
				</view>

				<view class="section">
					<view class="section-title">3. 用户资格和账户</view>
					<view class="section-content">
						3.1
						本服务向所有罗丽芬品牌的消费者开放。使用本服务需要注册成为会员。
					</view>
					<view class="section-content">
						3.2 您需要提供真实、准确、完整的注册信息,并及时更新这些信息以保持其准确性。
					</view>
					<view class="section-content">
						3.3 您有责任保护您的账户安全,包括但不限于保护登录凭据的机密性。
					</view>
					<view class="section-content">
						3.4 您的积分仅限本人使用,不得转让、出售或以其他方式转移。
					</view>
				</view>

				<view class="section">
					<view class="section-title">4. 使用规则</view>
					<view class="section-content"> 在使用本服务时,您同意: </view>
					<view class="list-item">• 遵守所有适用的法律法规</view>
					<view class="list-item">• 不得将账户转让给他人使用</view>
					<view class="list-item">• 不得进行任何可能损害系统安全的行为</view>
					<view class="list-item">• 不得上传或传播违法、有害的内容</view>
					<view class="list-item">• 尊重他人的知识产权和隐私权</view>
					<view class="list-item">• 不得利用积分进行任何违规或欺诈行为</view>
					<view class="list-item">• 不得恶意刺客或使用外挂等不正当手段获取积分</view>
				</view>

				<view class="section">
					<view class="section-title">5. 知识产权</view>
					<view class="section-content">
						5.1
						本小程序及其所有内容(包括但不限于文字、图片、音频、视频、软件、程序、版面设计)的知识产权均归罗丽芬公司所有。
					</view>
					<view class="section-content">
						5.2
						未经公司书面许可,您不得复制、修改、传播、销售或以其他方式使用本小程序的任何内容。
					</view>
				</view>

				<view class="section">
					<view class="section-title">6. 隐私保护</view>
					<view class="section-content">
						我们重视您的隐私保护。关于我们如何收集、使用和保护您的个人信息，请参阅我们的《隐私政策》。
					</view>
				</view>

				<view class="section">
					<view class="section-title">7. 服务的变更和终止</view>
					<view class="section-content">
						7.1 我们保留随时修改、暂停或终止本服务的权利,我们会提前通过小程序通知您。
					</view>
					<view class="section-content">
						7.2
						在以下情况下,我们可能终止您的账户:违反本协议、从事非法活动、恶意刷积分、长期未使用账户等。
					</view>
					<view class="section-content">
						7.3 积分可能有有效期限制,请您及时使用。过期未使用的积分将自动清零。
					</view>
				</view>

				<view class="section">
					<view class="section-title">8. 免责声明</view>
					<view class="section-content">
						8.1 本服务按"现状"提供，我们不对服务的连续性、准确性、可靠性作出保证。
					</view>
					<view class="section-content">
						8.2 因不可抗力、系统维护、网络故障等原因导致的服务中断，我们不承担责任。
					</view>
				</view>

				<view class="section">
					<view class="section-title">9. 协议的修改</view>
					<view class="section-content">
						我们保留随时修改本协议的权利。修改后的协议将在应用程序内公布，继续使用本服务即表示您接受修改后的协议。
					</view>
				</view>

				<view class="section">
					<view class="section-title">10. 联系我们</view>
					<view class="section-content">
						如果您对本协议有任何疑问，请通过以下方式联系我们：
					</view>
					<view class="contact-info">
						<view class="contact-item">客服电话：400-xxx-xxxx</view>
						<view class="contact-item">邮箱：service@luolifen.com</view>
						<view class="contact-item">地址：[公司地址]</view>
					</view>
				</view>

				<view class="footer">
					<view class="footer-text">本协议自发布之日起生效</view>
					<view class="footer-text">罗丽芬公司保留最终解释权</view>
				</view>
			</view>
		</scroll-view>
	</view>
</template>

<script lang="ts" setup>
import { useThemeStore } from "/@/cool/store/theme";

const themeStore = useThemeStore();

function goBack() {
	uni.navigateBack();
}
</script>

<style lang="scss" scoped>
.agreement-page {
	min-height: 100vh;
	background: $app-bg-page;
}

.content {
	height: calc(100vh - 88rpx);
}

/* 内容卡片 */
.agreement-content {
	padding: 40rpx $app-page-padding;
	background: $app-bg-card;
	margin: 20rpx;
	border-radius: $app-radius-md;
	box-shadow: $app-shadow-sm;
}

/* 文档大标题 */
.title {
	font-size: $app-font-title-lg;
	font-weight: bold;
	color: $app-text-1;
	text-align: center;
	margin-bottom: 20rpx;
	line-height: 1.4;
}

/* 生效/更新说明：辅助信息 */
.update-time {
	font-size: $app-font-caption;
	color: $app-text-3;
	text-align: center;
	margin-bottom: 60rpx;
}

.section {
	margin-bottom: 48rpx;
}

/* 条款标题 */
.section-title {
	font-size: $app-font-body;
	font-weight: bold;
	color: $app-text-1;
	margin-bottom: 24rpx;
	line-height: 1.4;
}

/* 条款正文 */
.section-content {
	font-size: $app-font-body;
	color: $app-text-2;
	line-height: 1.6;
	margin-bottom: 20rpx;
	text-align: justify;
}

.list-item {
	font-size: $app-font-body;
	color: $app-text-2;
	line-height: 1.6;
	margin-bottom: 12rpx;
	padding-left: 20rpx;
}

/* 联系方式块：卡内次级块填充 */
.contact-info {
	background: $app-bg-fill;
	padding: 24rpx;
	border-radius: $app-radius-sm;
	margin-top: 20rpx;
}

.contact-item {
	font-size: $app-font-body;
	color: $app-text-2;
	line-height: 1.6;
	margin-bottom: 8rpx;
}

.footer {
	margin-top: 60rpx;
	padding-top: 40rpx;
	border-top: 1rpx solid $app-border-color;
	text-align: center;
}

.footer-text {
	font-size: $app-font-caption;
	color: $app-text-3;
	line-height: 1.5;
	margin-bottom: 8rpx;
}
</style>
