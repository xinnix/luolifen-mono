<template>
	<page-meta
		:page-style="themeStore.pageStyle"
		background-color="#FAF8F5"
		background-text-style="dark"
		background-color-top="#FAF8F5"
		background-color-bottom="#FAF8F5"
	/>
	<view class="privacy-page">
		<!-- 内容区域 -->
		<scroll-view class="content" scroll-y>
			<view class="privacy-content">
				<view class="title">罗丽芬积分商城隐私政策</view>

				<view class="update-time">更新时间：2024年12月10日</view>

				<view class="intro">
					<view class="intro-text">
						罗丽芬公司（以下简称"我们"）深知个人信息对您的重要性，并会尽全力保护您的个人信息安全可靠。我们致力于维持您对我们的信任，恪守以下原则，保护您的个人信息：权责一致原则、目的明确原则、选择同意原则、最少够用原则、确保安全原则、主体参与原则、公开透明原则等。
					</view>
				</view>

				<view class="section">
					<view class="section-title">1. 我们收集的信息</view>
					<view class="section-subtitle">1.1 您主动提供的信息</view>
					<view class="section-content">
						当您注册账户、使用我们的服务时,您可能会向我们提供以下信息:
					</view>
					<view class="list-item">• 基本信息:姓名、手机号码、收货地址</view>
					<view class="list-item">• 账户信息:用户名、密码、头像、昵称</view>
					<view class="list-item">• 交易信息:订单记录、积分兑换记录、收货地址</view>
					<view class="list-item">• 微信授权信息:微信昵称、头像(经您授权后获取)</view>

					<view class="section-subtitle">1.2 我们自动收集的信息</view>
					<view class="section-content">
						在您使用我们的服务时,我们可能会自动收集以下信息:
					</view>
					<view class="list-item">• 设备信息:设备型号、操作系统版本、设备标识符</view>
					<view class="list-item">• 网络信息:IP地址、网络类型、运营商信息</view>
					<view class="list-item">• 使用信息:浏览记录、兑换偏好、操作记录</view>
					<view class="list-item">• 位置信息:用于推荐附近门店(经您授权后获取)</view>
				</view>

				<view class="section">
					<view class="section-title">2. 我们如何使用收集的信息</view>
					<view class="section-content"> 我们会出于以下目的使用收集到的信息: </view>
					<view class="list-item">• 提供积分商城服务,包括商品展示、积分兑换、订单处理</view>
					<view class="list-item">• 验证您的身份和账户安全</view>
					<view class="list-item">• 处理您的兑换订单和发货请求</view>
					<view class="list-item">• 向您发送订单状态、积分变动等重要通知</view>
					<view class="list-item">• 提供客户支持和售后服务</view>
					<view class="list-item">• 进行数据分析以优化商品推荐和用户体验</view>
					<view class="list-item">• 防范安全风险和欺诈行为</view>
					<view class="list-item">• 遵守法律法规要求</view>
				</view>

				<view class="section">
					<view class="section-title">3. 信息的存储和保护</view>
					<view class="section-subtitle">3.1 存储地点和期限</view>
					<view class="section-content">
						• 您的个人信息将存储在中华人民共和国境内的服务器上
					</view>
					<view class="section-content">
						• 我们仅在实现本政策所述目的所需的期间内保留您的个人信息
					</view>
					<view class="section-content">
						• 当您注销账户后，我们将删除或匿名化处理您的个人信息
					</view>

					<view class="section-subtitle">3.2 安全保护措施</view>
					<view class="section-content">
						我们采用多种安全技术和程序来保护您的个人信息：
					</view>
					<view class="list-item">• 数据加密传输和存储</view>
					<view class="list-item">• 访问权限控制和身份验证</view>
					<view class="list-item">• 定期安全审计和漏洞扫描</view>
					<view class="list-item">• 员工信息安全培训和保密协议</view>
				</view>

				<view class="section">
					<view class="section-title">4. 信息的共享和披露</view>
					<view class="section-content">
						我们不会向第三方出售、出租或以其他方式披露您的个人信息，除非：
					</view>
					<view class="list-item">• 获得您的明确同意</view>
					<view class="list-item">• 根据法律法规要求或政府部门要求</view>
					<view class="list-item">• 为保护我们或他人的合法权益</view>
					<view class="list-item">• 与我们的关联公司共享（仅限业务需要）</view>
					<view class="list-item">• 与授权的服务提供商共享（仅限提供服务）</view>
				</view>

				<view class="section">
					<view class="section-title">5. 您的权利</view>
					<view class="section-content"> 根据相关法律法规，您享有以下权利： </view>
					<view class="list-item"
						>• 访问权：您有权了解我们收集、使用您个人信息的情况</view
					>
					<view class="list-item">• 更正权：您有权要求我们更正或补充您的个人信息</view>
					<view class="list-item"
						>• 删除权：在特定情况下，您有权要求我们删除您的个人信息</view
					>
					<view class="list-item">• 撤回同意：您有权撤回之前给予的授权同意</view>
					<view class="list-item"
						>• 投诉举报：您有权向有关部门投诉举报违法处理个人信息的行为</view
					>
				</view>

				<view class="section">
					<view class="section-title">6. 第三方服务</view>
					<view class="section-content">
						我们的应用可能包含第三方服务的链接或集成,包括但不限于:
					</view>
					<view class="list-item">• 微信小程序平台</view>
					<view class="list-item">• 物流服务提供商</view>
					<view class="list-item">• 地图服务提供商(用于门店定位)</view>
					<view class="section-content">
						这些第三方服务有自己的隐私政策,我们建议您仔细阅读其隐私政策。
					</view>
				</view>

				<view class="section">
					<view class="section-title">7. 未成年人保护</view>
					<view class="section-content">
						我们重视未成年人的个人信息保护。如果您是未满18周岁的未成年人,请在监护人的陪同下阅读本政策,并在监护人同意后使用我们的服务。我们不会故意收集未成年人的个人信息,若发现我们在未获监护人同意的情况下收集了未成年人的个人信息,我们会尽快删除相关数据。
					</view>
				</view>

				<view class="section">
					<view class="section-title">8. 政策更新</view>
					<view class="section-content">
						我们可能会不时更新本隐私政策。当我们对本政策进行重大变更时，我们会通过应用内通知、邮件或其他方式通知您。继续使用我们的服务即表示您同意更新后的政策。
					</view>
				</view>

				<view class="section">
					<view class="section-title">9. 联系我们</view>
					<view class="section-content">
						如果您对本隐私政策有任何疑问、意见或建议，请通过以下方式联系我们：
					</view>
					<view class="contact-info">
						<view class="contact-item">隐私保护专员邮箱：privacy@luolifen.com</view>
						<view class="contact-item">客服电话：400-xxx-xxxx</view>
						<view class="contact-item">通信地址：[公司地址]</view>
						<view class="contact-item">邮政编码：[邮编]</view>
					</view>
					<view class="section-content">
						我们将在收到您的反馈后尽快回复并妥善处理。
					</view>
				</view>

				<view class="footer">
					<view class="footer-text">本政策自发布之日起生效</view>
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
.privacy-page {
	min-height: 100vh;
	background: $app-bg-page;
}

.content {
	height: calc(100vh - 88rpx);
}

/* 内容卡片 */
.privacy-content {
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
	margin-bottom: 40rpx;
}

/* 引言提示块：归品牌暖色系 */
.intro {
	margin-bottom: 48rpx;
	padding: 24rpx;
	background: $app-color-primary-bg;
	border-radius: $app-radius-sm;
	border-left: 4rpx solid $app-color-primary-border;
}

.intro-text {
	font-size: $app-font-body;
	color: $app-text-2;
	line-height: 1.6;
	text-align: justify;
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

/* 条款子标题 */
.section-subtitle {
	font-size: $app-font-body;
	font-weight: bold;
	color: $app-text-1;
	margin: 20rpx 0 16rpx 0;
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
	margin: 20rpx 0;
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
