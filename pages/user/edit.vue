<template>
	<cl-page>
		<view class="edit-profile-page">
			<!-- 顶部导航 -->
			<!-- <view class="header">
				<view class="header-left" @click="goBack">
					<uni-icons type="arrowleft" size="24" color="#222" />
				</view>
				<text class="title">修改个人信息</text>
				<view class="header-right"></view>
			</view> -->

			<!-- 表单内容 -->
			<view class="form-container">

				<!-- 头像 -->
				<view class="avatar-section">
					<button class="avatar-select-btn" open-type="chooseAvatar" @chooseavatar="onChooseAvatar">
						<image class="avatar-image" :src="form.avatarUrl || '/static/default-avatar.png'"
							mode="aspectFill" />
						<view class="avatar-mask">
							<uni-icons type="camera" size="24" color="#fff" />
						</view>
					</button>
					<text class="avatar-tip">选择头像</text>
				</view>
				<!-- 姓名 -->
				<view class="form-item">
					<view class="form-label">姓名</view>
					<input class="form-input" v-model="form.nickName" type="nickname" placeholder="请输入您的姓名"
						placeholder-class="input-placeholder" @input="onNicknameInput" @confirm="onNicknameConfirm" />
				</view>
				<view class="form-item" @click="showGenderPicker">
					<view class="form-label">性别</view>
					<view class="form-select">
						<text class="select-text" :class="{ placeholder: !form.gender }">
							{{ getGenderText(form.gender) || '请选择性别' }}
						</text>
						<uni-icons type="right" size="16" color="#ccc" />
					</view>
				</view>

				<!-- 生日 -->
				<view class="form-item" @click="showDatePicker">
					<view class="form-label">生日</view>
					<view class="form-select">
						<text class="select-text" :class="{ placeholder: !form.birthday }">
							{{ form.birthday || '填写完不可修改' }}
						</text>
						<uni-icons type="right" size="16" color="#ccc" />
					</view>
				</view>
				<!-- 手机号 -->
				<view class="form-item phone-item">
					<view class="form-label">手机号</view>
					<view class="form-phone-content">
						<text class="phone-text" :class="{ placeholder: !userPhone }">{{ userPhone || '未绑定' }}</text>
						<button class="bind-phone-btn" open-type="getPhoneNumber" @getphonenumber="getPhoneNumber">
							{{ userPhone ? '重新绑定' : '绑定手机号' }}
						</button>
					</view>
				</view>

				<!-- 身份展示（产品专家/导购，由后端绑定） -->
				<view class="form-item identity-item" v-if="identityText">
					<view class="form-label">身份</view>
					<view class="identity-content">
						<text class="identity-badge" :class="{ 'is-guide': identityText === '导购' }">{{ identityText
							}}</text>
						<text v-if="identityText === '产品专家' && expertInfo" class="identity-detail">
							编号：{{ expertInfo.salerCode }}　所属门店：{{ expertInfo.storeName || expertInfo.dealerName }}
						</text>
					</view>
				</view>

				<view class="form-item">
					<view class="form-label">宣言</view>
					<input class="form-input" v-model="form.slogan" type="slogan" placeholder="请输入您的美丽宣言"
						placeholder-class="input-placeholder" />
				</view>
			</view>

			<!-- 底部保存按钮 -->
			<view class="footer">
				<button class="save-btn" :loading="loading" @click="save">保存</button>
			</view>

			<!-- 性别选择器 -->
			<cl-popup ref="genderPopup" direction="bottom">
				<view class="picker-container">
					<view class="picker-header">
						<text @click="cancelGender">取消</text>
						<text class="picker-title">选择性别</text>
						<text @click="confirmGender">确定</text>
					</view>
					<picker-view class="picker-view" :value="[genderIndex]" @change="onGenderChange">
						<picker-view-column>
							<view class="picker-item" v-for="(item, index) in genderOptions" :key="index">
								{{ item.label }}
							</view>
						</picker-view-column>
					</picker-view>
				</view>
			</cl-popup>

			<!-- 日期选择器 -->
			<cl-popup ref="datePopup" direction="bottom">
				<view class="picker-container">
					<view class="picker-header">
						<text @click="cancelDate">取消</text>
						<text class="picker-title">选择生日</text>
						<text @click="confirmDate">确定</text>
					</view>
					<picker-view class="picker-view" :value="dateIndex" @change="onDateChange">
						<picker-view-column>
							<view class="picker-item" v-for="year in years" :key="year">{{ year }}年</view>
						</picker-view-column>
						<picker-view-column>
							<view class="picker-item" v-for="month in months" :key="month">{{ month }}月</view>
						</picker-view-column>
						<picker-view-column>
							<view class="picker-item" v-for="day in days" :key="day">{{ day }}日</view>
						</picker-view-column>
					</picker-view>
				</view>
			</cl-popup>
		</view>
	</cl-page>
</template>

<script lang="ts" setup>
import { reactive, ref, computed } from "vue";
import { useCool, useStore, useUpload } from "/@/cool";
import { useUi } from "/$/cool-ui";
import { onReady } from "@dcloudio/uni-app";
import { useI18n } from "vue-i18n";

const { router, service } = useCool();
const { user } = useStore();
const ui = useUi();
const { t } = useI18n();
const { upload } = useUpload();
const loading = ref(false);
const genderPopup = ref();
const datePopup = ref();
const userPhone = ref('');

const form = reactive({
	avatarUrl: "",
	nickName: "",
	gender: 0,
	birthday: "",
	slogan: ""
});

// 身份展示：expert-产品专家 / guide-导购，其余不显示
const identityText = computed(() => {
	const identity = (user.info as any)?.identity;
	if (identity === 'expert') return '产品专家';
	if (identity === 'guide') return '导购';
	return '';
});
const expertInfo = ref<any>(null); // 产品专家详情（编号/门店）

// 性别选项 - 统一使用整数
const genderOptions = [{
	label: '男',
	value: 1
}, {
	label: '女',
	value: 2
}, {
	label: '未知',
	value: 3
}];
const genderIndex = ref(0);
const originalGenderIndex = ref(0);

// 性别数字转文字的函数
function getGenderText(genderValue: number): string {
	const option = genderOptions.find(item => item.value === genderValue);
	return option ? option.label : '';
}

// 日期选项
const currentYear = new Date().getFullYear();
const years = Array.from({ length: 80 }, (_, i) => currentYear - i);
const months = Array.from({ length: 12 }, (_, i) => i + 1);
const days = computed(() => {
	const year = years[dateIndex.value[0]];
	const month = months[dateIndex.value[1]];
	const daysInMonth = new Date(year, month, 0).getDate();
	return Array.from({ length: daysInMonth }, (_, i) => i + 1);
});

const dateIndex = ref([0, 0, 0]);
const tempDateIndex = ref([0, 0, 0]);


function onNicknameInput(e: any) {
	form.nickName = e.detail.value;
}

function onNicknameConfirm(e: any) {
	form.nickName = e.detail.value;
}

function showGenderPicker() {
	// 保存当前选择，用于取消时恢复
	const currentOption = genderOptions.find(item => item.value === form.gender);
	genderIndex.value = currentOption ? genderOptions.indexOf(currentOption) : 0;
	originalGenderIndex.value = genderIndex.value;
	console.log('showGenderPicker - 当前性别:', getGenderText(form.gender), '索引:', genderIndex.value);
	genderPopup.value.open();
}

function onGenderChange(e: any) {
	console.log('onGenderChange', e);
	genderIndex.value = e.detail.value[0];
	console.log('onGenderChange - 新索引:', genderIndex.value, '对应选项:', genderOptions[genderIndex.value]);
}

function confirmGender() {
	const selectedOption = genderOptions[genderIndex.value];
	form.gender = selectedOption.value;
	console.log('confirmGender - 确认选择:', selectedOption, '更新后的form.gender:', form.gender);
	genderPopup.value.close();
}

function cancelGender() {
	// 恢复原来的选择
	genderIndex.value = originalGenderIndex.value;
	console.log('cancelGender - 恢复到原始索引:', originalGenderIndex.value);
	genderPopup.value.close();
}

function showDatePicker() {
	// if (form.birthday) {
	// 	// 如果已有生日，则不允许修改
	// 	ui.showToast('生日填写完不可修改');
	// 	return;
	// }
	datePopup.value.open();

}

function onDateChange(e: any) {
	tempDateIndex.value = e.detail.value;
}

function confirmDate() {
	dateIndex.value = [...tempDateIndex.value];
	const year = years[dateIndex.value[0]];
	const month = months[dateIndex.value[1]];
	const day = days.value[dateIndex.value[2]];
	form.birthday = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
	datePopup.value.close();
}

function cancelDate() {
	datePopup.value.close();
}

function goBack() {
	router.back();
}

// 头像选择处理函数
async function onChooseAvatar(e: any) {
	console.log('e', e);
	const { avatarUrl } = e.detail;
	console.log('avatarUrl', avatarUrl);
	if (avatarUrl) {
		try {
			ui.showLoading('上传中...');

			// 先更新本地显示
			form.avatarUrl = avatarUrl;

			// TODO: 实际项目中需要上传到服务器
			// 这里可以调用项目的文件上传服务
			const uploadResult = await upload(
				{ path: avatarUrl }
			);
			console.log('uploadResult', uploadResult);
			form.avatarUrl = uploadResult;

			ui.hideLoading();
			ui.showToast('头像选择成功');
		} catch (error) {
			console.log('error', error);
			ui.hideLoading();
			ui.showToast('头像处理失败，请重试');
			console.error('头像处理失败:', error);
		}
	}
}

// 获取手机号
async function getPhoneNumber(e: any) {
	const { detail } = e;

	if (detail.errMsg !== "getPhoneNumber:ok") {
		ui.showToast("获取手机号失败,请重试");
		return;
	}

	try {
		ui.showLoading(userPhone.value ? '更新中...' : '绑定中...');

		// 绑定手机号到用户
		const phoneData = {
			code: detail.code,
			encryptedData: detail.encryptedData,
			iv: detail.iv,
		};

		if (user.info?.id) {
			await service.user.info.bindMiniPhone({
				code: phoneData.code,
				encryptedData: phoneData.encryptedData,
				iv: phoneData.iv,
			});

			ui.showToast(userPhone.value ? "手机号更新成功" : "手机号绑定成功");

			// 重新获取用户信息
			await user.get();
			userPhone.value = user.info?.phone || '';
		} else {
			throw new Error("用户信息获取失败");
		}
	} catch (err: any) {
		ui.showToast(err.message || "手机号绑定失败");
	} finally {
		ui.hideLoading();
	}
}

async function save() {
	console.log('save', form);
	if (!form.nickName) {
		ui.showToast('请输入姓名');
		return;
	}
	if (!form.gender) {
		ui.showToast('请选择性别');
		return;
	}

	ui.showLoading(t("保存中..."));


	// 转换前端性别值到后端格式：前端 1-男，2-女 => 后端 1-男，0-女
	let backendGender;
	if (form.gender === 1) {
		backendGender = 1; // 男
	} else if (form.gender === 2) {
		backendGender = 0; // 女
	} else {
		backendGender = undefined; // 未选择
	}

	const updateData = {
		...form,
		gender: backendGender
	};


	await user.update(updateData).catch((err) => {
		ui.showToast(err.message);
	});

	ui.hideLoading();
	router.back();
}

onReady(() => {
	form.nickName = user.info?.nickName || "";
	form.slogan = user.info?.slogan || "";
	userPhone.value = user.info?.phone || '';

	// 转换后端性别值到新的数字格式：后端 0-女，1-男 => 前端 1-男，2-女
	if (user.info?.gender === 1) {
		form.gender = 1; // 男
	} else if (user.info?.gender === 0) {
		form.gender = 2; // 女
	} else {
		form.gender = 0; // 未选择
	}

	form.birthday = user.info?.birthday || "";
	form.avatarUrl = user.info?.avatarUrl || user.info?.avatar || "";

	// 产品专家：拉取专家详情用于展示编号与所属门店
	if ((user.info as any)?.identity === 'expert' && (user.info as any)?.identityId) {
		service.user.expert
			.info({ id: (user.info as any).identityId })
			.then((res: any) => {
				expertInfo.value = res;
			})
			.catch((err: any) => console.error('[修改个人信息] 获取专家信息失败:', err));
	}

	console.log('onReady - 初始化用户信息:', {
		原始性别值: user.info?.gender,
		转换后性别数字: form.gender,
		转换后性别文字: getGenderText(form.gender),
		完整form: form,
		手机号: userPhone.value
	});
});
</script>

<style lang="scss" scoped>
.edit-profile-page {
	background: #f5f5f5;
	min-height: 100vh;
}

.header {
	display: flex;
	align-items: center;
	justify-content: space-between;
	padding: 32rpx 32rpx 0 32rpx;
	background: #fff;

	.title {
		font-size: 32rpx;
		font-weight: bold;
		color: #222;
	}

	.header-right {
		display: flex;
		align-items: center;
		gap: 16rpx;
	}
}

.form-container {
	background: #fff;
	margin-top: 1rpx;
	padding: 0 32rpx;
}

.form-item {
	display: flex;
	align-items: center;
	padding: 32rpx 0;
	border-bottom: 1rpx solid #f0f0f0;

	&:last-child {
		border-bottom: none;
	}

	.form-label {
		width: 120rpx;
		font-size: 28rpx;
		color: #222;
		margin-right: 32rpx;
	}

	.form-input {
		flex: 1;
		font-size: 28rpx;
		color: #222;

		.input-placeholder {
			color: #ccc;
		}
	}

	.form-select {
		flex: 1;
		display: flex;
		align-items: center;
		justify-content: space-between;
		width: 100%;

		.select-text {
			font-size: 28rpx;
			color: #222;

			&.placeholder {
				color: #ccc;
			}
		}
	}
}

/* 头像选择区域 */
.avatar-section {
	display: flex;
	flex-direction: column;
	align-items: center;
	padding: 48rpx 0;
	background: #fff;
	margin-top: 1rpx;

	.avatar-select-btn {
		position: relative;
		padding: 0 !important;
		margin: 0;
		background: transparent !important;
		border: none !important;
		border-radius: 50% !important;
		overflow: hidden;
		margin-bottom: 24rpx;
		width: 160rpx;
		height: 160rpx;

		&::after {
			border: none !important;
		}

		.avatar-image {
			width: 160rpx !important;
			height: 160rpx !important;
			border-radius: 50% !important;
			background: #f0f0f0;
			display: block;
		}

		.avatar-mask {
			position: absolute;
			top: 0;
			left: 0;
			right: 0;
			bottom: 0;
			background: rgba(0, 0, 0, 0.5);
			border-radius: 50%;
			display: flex;
			align-items: center;
			justify-content: center;
			opacity: 0;
			transition: opacity 0.3s;
		}

		&:active .avatar-mask {
			opacity: 1;
		}
	}

	.avatar-tip {
		font-size: 26rpx;
		color: #666;
	}
}

/* 手机号表单项 */
.phone-item {
	.form-phone-content {
		flex: 1;
		display: flex;
		align-items: center;
		justify-content: space-between;
		width: 100%;

		.phone-text {
			font-size: 28rpx;
			color: #222;

			&.placeholder {
				color: #ccc;
			}
		}

		.bind-phone-btn {
			padding: 12rpx 32rpx;
			height: auto;
			line-height: normal;
			background: linear-gradient(135deg, #C67C5C 0%, #B5695D 100%);
			color: #fff;
			font-size: 26rpx;
			font-weight: 500;
			border-radius: 16rpx;
			border: none;
			box-shadow: 0 4rpx 12rpx rgba(198, 124, 92, 0.2);

			&::after {
				border: none;
			}
		}
	}
}

/* 身份展示 */
.identity-item {
	.identity-content {
		flex: 1;
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: 12rpx;

		.identity-badge {
			padding: 8rpx 24rpx;
			border-radius: 24rpx;
			background: linear-gradient(135deg, #C67C5C 0%, #B5695D 100%);
			/* 品牌金色，产品专家 */
			color: #fff;
			font-size: 24rpx;
			font-weight: 500;

			&.is-guide {
				background: linear-gradient(135deg, #6B7FD7 0%, #5A6BC0 100%);
				/* 导购蓝 */
			}
		}

		.identity-detail {
			font-size: 26rpx;
			color: #999;
		}
	}
}

.footer {
	position: fixed;
	bottom: 0;
	left: 0;
	right: 0;
	padding: 32rpx;
	background: #fff;
	border-top: 1rpx solid #f0f0f0;

	.save-btn {
		width: 100%;
		height: 88rpx;
		background: #C67C5C;
		color: #fff;
		font-size: 32rpx;
		font-weight: bold;
		border-radius: 16rpx;
		border: none;
		line-height: 88rpx;
	}
}

.picker-container {
	background: #fff;
	border-radius: 24rpx 24rpx 0 0;

	.picker-header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 32rpx;
		border-bottom: 1rpx solid #f0f0f0;

		.picker-title {
			font-size: 32rpx;
			font-weight: bold;
			color: #222;
		}

		text {
			font-size: 28rpx;
			color: #007AFF;
		}
	}

	.picker-view {
		height: 400rpx;
	}

	.picker-item {
		display: flex;
		align-items: center;
		justify-content: center;
		height: 80rpx;
		font-size: 28rpx;
		color: #222;
	}
}

button {
	margin: 0;
}
</style>
