<template>
	<div class="page-login">
		<div class="box">
			<div class="logo">
				<span>{{ app.info.name }}</span>
			</div>

			<p class="desc">{{ $t('让世界看到罗丽芬') }}</p>

			<div class="form">
				<div class="login-mode">
					<span
						class="login-mode__item"
						:class="{ active: loginMode === 'password' }"
						@click="switchMode('password')"
					>
						{{ $t('密码登录') }}
					</span>
					<span
						class="login-mode__item"
						:class="{ active: loginMode === 'sms' }"
						@click="switchMode('sms')"
					>
						{{ $t('短信验证码登录') }}
					</span>
				</div>

				<el-form v-if="loginMode === 'password'" label-position="top" class="form" :disabled="saving">
					<el-form-item :label="$t('用户名')">
						<el-input v-model="form.username" :placeholder="$t('请输入用户名')" maxlength="20" />
					</el-form-item>

					<el-form-item :label="$t('密码')">
						<el-input
v-model="form.password" type="password" :placeholder="$t('请输入密码')" maxlength="20"
							show-password autocomplete="new-password" />
					</el-form-item>

					<el-form-item :label="$t('验证码')">
						<el-input
v-model="form.verifyCode" :placeholder="$t('验证码')" maxlength="4"
							@keyup.enter="toLogin">
							<template #suffix>
								<pic-captcha
:ref="setRefs('picCaptcha')" v-model="form.captchaId" @change="
									() => {
										form.verifyCode = '';
									}
								" />
							</template>
						</el-input>
					</el-form-item>

					<div class="op">
						<el-button type="primary" :loading="saving" @click="toLogin">
							{{ $t('登录') }}
						</el-button>
					</div>
				</el-form>

				<el-form v-else label-position="top" class="form" :disabled="saving">
					<el-form-item :label="$t('手机号')">
						<el-input
v-model="smsForm.phone" :placeholder="$t('请输入手机号')" maxlength="11"
							@keyup.enter="toSmsLogin" />
					</el-form-item>

					<el-form-item :label="$t('短信验证码')">
						<el-input
v-model="smsForm.code" :placeholder="$t('请输入短信验证码')" maxlength="6"
							@keyup.enter="toSmsLogin">
							<template #suffix>
								<el-button
class="sms-send-btn" link type="primary" :disabled="smsCountdown > 0 || smsSending"
									@click="sendSmsCode">
									{{ smsCountdown > 0 ? `${smsCountdown}s` : $t('获取验证码') }}
								</el-button>
							</template>
						</el-input>
					</el-form-item>

					<div class="op">
						<el-button type="primary" :loading="saving" @click="toSmsLogin">
							{{ $t('登录') }}
						</el-button>
					</div>
				</el-form>
			</div>
		</div>

		<div class="bg">
			<cl-svg name="bg"></cl-svg>
		</div>

		<div class="copyright">copyright @ 罗丽芬集团</div>
	</div>
</template>

<script lang="ts" setup>
defineOptions({
	name: 'login'
});

import { onUnmounted, reactive, ref } from 'vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import { useCool } from '/@/cool';
import { useBase } from '/$/base';
import { storage } from '/@/cool/utils';
import { useI18n } from 'vue-i18n';
import PicCaptcha from './components/pic-captcha.vue';

const { refs, setRefs, router, service } = useCool();
const { user, app } = useBase();
const { t } = useI18n();

// 状态
const saving = ref(false);

// 表单数据
const form = reactive({
	username: storage.get('username') || '',
	password: '',
	captchaId: '',
	verifyCode: ''
});

// 演示模式
if (import.meta.env.MODE == 'demo') {
	form.username = 'admin';
	form.password = '123456';
}

// 登录方式：password 密码登录 / sms 短信验证码登录
const loginMode = ref<'password' | 'sms'>('password');

// 短信登录表单
const smsForm = reactive({
	phone: '',
	code: ''
});
const smsSending = ref(false);
const smsCountdown = ref(0);
let smsTimer: any = null;

function switchMode(mode: 'password' | 'sms') {
	if (saving.value || loginMode.value === mode) {
		return;
	}
	loginMode.value = mode;
}

// 手机号格式校验（11 位大陆手机号）
function isValidPhone(phone: string) {
	return /^1[3-9]\d{9}$/.test(String(phone || '').trim());
}

// 登录成功统一收尾：保存登录态/身份信息并按需跳转改密/选身份/首页
async function afterLogin(res: any) {
	// 保存登录态与身份信息
	user.setToken(res);
	user.setIdentities(res.identities || []);
	user.setIdentity(res.identity || null);

	// 需要先改密或选择身份
	if (res.mustChangePassword) {
		router.push('/change-password');
		return;
	}

	if (!res.legacy && !res.identity && (res.identities?.length || 0) > 1) {
		router.push('/select-identity');
		return;
	}

	// token 事件
	await Promise.all(app.events.hasToken.map(e => e()));

	// 跳转首页
	router.push('/');
}

// 发送短信验证码
async function sendSmsCode() {
	const phone = String(smsForm.phone || '').trim();
	if (!isValidPhone(phone)) {
		return ElMessage.error(t('请输入正确的手机号'));
	}
	if (smsCountdown.value > 0 || smsSending.value) {
		return;
	}
	smsSending.value = true;
	try {
		// 多段路径接口：EPS 运行时方法名为去掉首个斜杠后的原始路径
		await (service.base.login as any)['sms/send']({ phone });
		ElMessage.success(t('验证码已发送，请注意查收'));
		smsCountdown.value = 60;
		smsTimer = setInterval(() => {
			smsCountdown.value -= 1;
			if (smsCountdown.value <= 0) {
				clearInterval(smsTimer);
				smsTimer = null;
				smsCountdown.value = 0;
			}
		}, 1000);
	} catch (err: any) {
		ElMessageBox.alert((err as Error).message, {
			title: t('提示'),
			type: 'error'
		});
	}
	smsSending.value = false;
}

// 短信验证码登录
async function toSmsLogin() {
	const phone = String(smsForm.phone || '').trim();
	const code = String(smsForm.code || '').trim();
	if (!isValidPhone(phone)) {
		return ElMessage.error(t('请输入正确的手机号'));
	}
	if (!code) {
		return ElMessage.error(t('短信验证码不能为空'));
	}
	saving.value = true;
	try {
		const res: any = await service.base.login.sms({ phone, code });
		await afterLogin(res);
	} catch (err: any) {
		ElMessageBox.alert((err as Error).message, {
			title: t('提示'),
			type: 'error'
		});
	}
	saving.value = false;
}

onUnmounted(() => {
	if (smsTimer) {
		clearInterval(smsTimer);
		smsTimer = null;
	}
});

// 登录
async function toLogin() {
	if (!form.username) {
		return ElMessage.error(t('用户名不能为空'));
	}

	if (!form.password) {
		return ElMessage.error(t('密码不能为空'));
	}

	if (!form.verifyCode) {
		return ElMessage.error(t('图片验证码不能为空'));
	}

	saving.value = true;

	try {
		// 登录
		const res: any = await service.base.open.login(form);

		// 设置缓存
		storage.set('username', form.username);

		await afterLogin(res);
		saving.value = false;
		return;
	} catch (err) {
		// 刷新验证码
		refs.picCaptcha?.refresh?.();

		// 提示错误
		ElMessageBox.alert((err as Error).message, {
			title: t('提示'),
			type: 'error'
		});
	}

	saving.value = false;
}
</script>

<style lang="scss" scoped>
$color: #2c3142;

// 品牌色（登录页动画背景）
$brand-color: #c0007b;

.page-login {
	display: flex;
	justify-content: center;
	align-items: center;
	height: 100%;
	width: 100%;
	position: relative;
	background-color: #fff;
	color: $color;

	.bg {
		position: absolute;
		left: 0;
		top: 0;
		height: 100%;
		width: 90%;
		pointer-events: none;
		transform: rotate(180deg) scaleY(-1);

		.cl-svg {
			height: 100%;
			width: 100%;
			color: $brand-color;
		}
	}

	.copyright {
		position: absolute;
		bottom: 15px;
		left: 0;
		text-align: center;
		width: 100%;
		color: var(--el-color-info);
		font-size: 14px;
		user-select: none;
	}

	.box {
		display: flex;
		flex-direction: column;
		justify-content: center;
		align-items: center;
		height: 100%;
		width: 50%;
		position: absolute;
		right: 0;
		top: 0;
		z-index: 9;

		.logo {
			height: 50px;
			margin-bottom: 20px;
			display: flex;
			align-items: center;
			user-select: none;

			span {
				font-size: 38px;
				font-weight: bold;
				line-height: 1;
				letter-spacing: 3px;
			}
		}

		.desc {
			font-size: 15px;
			letter-spacing: 1px;
			margin-bottom: 50px;
			user-select: none;
			max-width: 80%;
			text-align: center;
		}

		.form {
			width: 300px;

			.login-mode {
				display: flex;
				justify-content: center;
				gap: 24px;
				margin-bottom: 18px;
				user-select: none;

				&__item {
					font-size: 14px;
					color: var(--el-color-info);
					cursor: pointer;
					padding-bottom: 4px;
					border-bottom: 2px solid transparent;
					transition: all 0.2s;

					&.active {
						color: $brand-color;
						font-weight: 600;
						border-bottom-color: $brand-color;
					}
				}
			}

			.sms-send-btn {
				padding: 0 4px;
				font-size: 14px;
			}

			:deep(.el-form) {
				.el-form-item {
					margin-bottom: 20px;
				}

				.el-form-item__label {
					color: var(--el-color-info);
					padding-left: 5px;
					user-select: none;
				}

				.el-input {
					box-sizing: border-box;
					font-size: 15px;
					border: 0;
					border-radius: 0;
					background-color: #f8f8f8;
					padding: 0 5px;
					border-radius: 8px;
					position: relative;

					&__wrapper {
						box-shadow: none;
						background-color: transparent;
					}

					&__inner {
						height: 45px;
						color: #333;
					}

					&:-webkit-autofill {
						-webkit-box-shadow: 0 0 0 1000px #f8f8f8 inset;
						box-shadow: 0 0 0 1000px #f8f8f8 inset;
					}
				}
			}

			:deep(.pic-captcha) {
				position: absolute;
				right: -5px;
				top: 0;
			}
		}

		.op {
			display: flex;
			justify-content: center;
			margin-top: 40px;

			:deep(.el-button) {
				height: 45px;
				width: 100%;
				font-size: 16px;
				border-radius: 8px;
				letter-spacing: 1px;
			}
		}
	}
}

@media screen and (max-width: 1024px) {
	.page-login {
		.box {
			width: 100%;
		}
	}
}
</style>
