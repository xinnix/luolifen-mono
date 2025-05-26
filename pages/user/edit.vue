<template>
	<view class="edit-profile-page">
		<!-- 顶部导航 -->


		<!-- 表单内容 -->
		<view class="form-container">

			<!-- 头像 -->
			<view class="form-item">
				<view class="form-label">头像</view>
				<view class="form-select">
					<button class="avatar-select-btn" open-type="chooseAvatar" @chooseavatar="onChooseAvatar">
						<image class="avatar-image" :src="form.avatar || '/static/default-avatar.png'"
							mode="aspectFill" />
						<view class="avatar-mask">
							<uni-icons type="camera" size="24" color="#fff" />
							<text class="avatar-tip">点击更换</text>
						</view>
					</button>
				</view>
			</view>
			<!-- 姓名 -->
			<view class="form-item">
				<view class="form-label">姓名</view>
				<input class="form-input" v-model="form.realName" type="nickname" placeholder="请输入您的姓名"
					placeholder-class="input-placeholder" @input="onNicknameInput" @confirm="onNicknameConfirm" />
			</view>

			<!-- 性别 -->
			<view class="form-item" @click="showGenderPicker">
				<view class="form-label">性别</view>
				<view class="form-select">
					<text class="select-text" :class="{ placeholder: !form.gender }">
						{{ form.gender || '请选择性别' }}
					</text>
					<uni-icons type="right" size="16" color="#ccc" />
				</view>
			</view>

			<!-- 手机号 -->
			<view class="form-item">
				<view class="form-label">手机号</view>
				<input class="form-input" v-model="form.phone" placeholder="请输入正确手机号"
					placeholder-class="input-placeholder" type="number" />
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
				<picker-view class="picker-view" :value="genderIndex" @change="onGenderChange">
					<picker-view-column>
						<view class="picker-item" v-for="(item, index) in genderOptions" :key="index">
							{{ item }}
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
</template>

<script lang="ts" setup>
import { reactive, ref, computed } from "vue";
import { useCool, useStore } from "/@/cool";
import { useUi } from "/$/cool-ui";
import { onReady } from "@dcloudio/uni-app";
import { useI18n } from "vue-i18n";

const { router } = useCool();
const { user } = useStore();
const ui = useUi();
const { t } = useI18n();

const loading = ref(false);
const genderPopup = ref();
const datePopup = ref();

const form = reactive({
	avatar: "",
	nickName: "",
	realName: "",
	gender: "",
	phone: "",
	birthday: ""
});

// 性别选项
const genderOptions = ['女', '男'];
const genderIndex = ref(0);
const tempGenderIndex = ref(0);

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
	form.realName = e.detail.value;
}

function onNicknameConfirm(e: any) {
	form.realName = e.detail.value;
}

function showGenderPicker() {
	console.log(form.gender);
	genderIndex.value = form.gender ? genderOptions.indexOf(form.gender) : 0;
	tempGenderIndex.value = genderIndex.value;
	genderPopup.value.open();
}

function onGenderChange(e: any) {
	tempGenderIndex.value = e.detail.value[0];
	console.log(tempGenderIndex.value);
}

function confirmGender() {
	genderIndex.value = tempGenderIndex.value;
	form.gender = genderOptions[genderIndex.value];
	console.log(form.gender);
	genderPopup.value.close();
}

function cancelGender() {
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

// 头像选择处理函数
async function onChooseAvatar(e: any) {
	const { avatarUrl } = e.detail;
	if (avatarUrl) {
		try {
			ui.showLoading('上传中...');

			// 先更新本地显示
			form.avatar = avatarUrl;

			// TODO: 实际项目中需要上传到服务器
			// 这里可以调用项目的文件上传服务
			const { service } = useCool();
			const uploadResult = await service.base.comm.upload({
				filePath: avatarUrl,
				type: 'avatar'
			});
			form.avatar = uploadResult.url;

			ui.hideLoading();
			ui.showToast('头像选择成功');
		} catch (error) {
			ui.hideLoading();
			ui.showToast('头像处理失败，请重试');
			console.error('头像处理失败:', error);
		}
	}
}

async function save() {
	if (!form.realName) {
		ui.showToast('请输入姓名');
		return;
	}
	if (!form.gender) {
		ui.showToast('请选择性别');
		return;
	}
	if (!form.phone) {
		ui.showToast('请输入手机号');
		return;
	}

	ui.showLoading(t("保存中..."));

	// 转换性别为数字类型：0-女，1-男
	const updateData = {
		...form,
		gender: form.gender === '男' ? 1 : 0
	};

	await user.update(updateData).catch((err) => {
		ui.showToast(err.message);
	});

	ui.hideLoading();
	router.back();

}

onReady(() => {
	form.nickName = user.info?.nickName || "";
	form.realName = user.info?.realName || "";
	// 转换数字性别为字符串：0-女，1-男
	form.gender = user.info?.gender === 1 ? '男' : user.info?.gender === 0 ? '女' : "";
	form.phone = user.info?.phone || "";
	form.birthday = user.info?.birthday || "";
	form.avatar = user.info?.avatar || "";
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

		.select-text {
			font-size: 28rpx;
			color: #222;

			&.placeholder {
				color: #ccc;
			}
		}

		.avatar-select-btn {
			position: relative;
			padding: 0;
			margin: 0;
			background: transparent;
			border: none;
			border-radius: 50%;
			overflow: hidden;

			&::after {
				border: none;
			}

			.avatar-image {
				width: 120rpx;
				height: 120rpx;
				border-radius: 50%;
				background: #f0f0f0;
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
				flex-direction: column;
				align-items: center;
				justify-content: center;
				opacity: 0;
				transition: opacity 0.3s;

				.avatar-tip {
					font-size: 20rpx;
					color: #fff;
					margin-top: 8rpx;
				}
			}

			&:active .avatar-mask {
				opacity: 1;
			}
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
		background: #222;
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
</style>
