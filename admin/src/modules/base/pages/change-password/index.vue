<template>
	<div class="page-change-password">
		<div class="box">
			<div class="logo">
				<span>{{ app.info.name }}</span>
			</div>

			<p class="desc">{{ $t('首次登录请先修改初始密码') }}</p>

			<div class="form">
				<el-form label-position="top" :disabled="saving">
					<el-form-item :label="$t('原密码')">
						<el-input
							v-model="form.oldPassword"
							type="password"
							:placeholder="$t('请输入原密码')"
							maxlength="20"
							show-password
							autocomplete="current-password"
						/>
					</el-form-item>

					<el-form-item :label="$t('新密码')">
						<el-input
							v-model="form.newPassword"
							type="password"
							:placeholder="$t('8-20位，需包含字母和数字')"
							maxlength="20"
							show-password
							autocomplete="new-password"
						/>
					</el-form-item>

					<el-form-item :label="$t('确认新密码')">
						<el-input
							v-model="form.confirmPassword"
							type="password"
							:placeholder="$t('请再次输入新密码')"
							maxlength="20"
							show-password
							autocomplete="new-password"
							@keyup.enter="submit"
						/>
					</el-form-item>

					<div class="op">
						<el-button type="primary" :loading="saving" @click="submit">
							{{ $t('确认修改') }}
						</el-button>
					</div>
				</el-form>
			</div>
		</div>

		<div class="copyright">copyright @ 罗丽芬集团</div>
	</div>
</template>

<script lang="ts" setup>
defineOptions({
	name: 'change-password'
});

import { reactive, ref } from 'vue';
import { ElMessage } from 'element-plus';
import { useCool } from '/@/cool';
import { useBase } from '/$/base';
import { useI18n } from 'vue-i18n';
import { enterAfterLogin } from '../../utils/identity';

const { router, service } = useCool();
const { user, app } = useBase();
const { t } = useI18n();

const saving = ref(false);

const form = reactive({
	oldPassword: '',
	newPassword: '',
	confirmPassword: ''
});

function validate(): string {
	const { oldPassword, newPassword, confirmPassword } = form;

	if (!oldPassword) {
		return t('请输入原密码');
	}

	if (!newPassword) {
		return t('请输入新密码');
	}

	if (newPassword.length < 8 || newPassword.length > 20) {
		return t('新密码长度需为8-20位');
	}

	if (!/[A-Za-z]/.test(newPassword) || !/\d/.test(newPassword)) {
		return t('新密码需同时包含字母和数字');
	}

	if (/\s/.test(newPassword)) {
		return t('新密码不能包含空格');
	}

	if (newPassword === oldPassword) {
		return t('新密码不能与原密码相同');
	}

	if (newPassword !== confirmPassword) {
		return t('两次输入的新密码不一致');
	}

	return '';
}

async function submit() {
	const err = validate();

	if (err) {
		return ElMessage.error(err);
	}

	saving.value = true;

	try {
		const res: any = await service.base.comm.changePassword({
			oldPassword: form.oldPassword,
			newPassword: form.newPassword
		});

		// 改密后返回新 token（旧 token 立即失效）
		user.setToken(res);

		// 拉取身份列表，决定进首页还是去选身份
		const listRes: any = await service.base.identity.list();
		const list: any[] = Array.isArray(listRes?.list) ? listRes.list : [];

		user.setIdentities(list);

		if (list.length > 1) {
			user.setIdentity(null);
			router.push('/select-identity');
		} else if (list.length === 1 && list[0].id != null) {
			const sel: any = await service.base.identity.select({
				identityId: list[0].id
			});

			user.setToken(sel);
			user.setIdentity(sel.identity);
			user.setIdentities(
				list.map((e: any) => ({
					...e,
					isCurrent: e.id === list[0].id
				}))
			);

			await enterAfterLogin();
		} else {
			// legacy 账号
			user.setIdentity(null);
			await enterAfterLogin();
		}
	} catch (e: any) {
		ElMessage.error(e?.message || t('修改失败'));
	}

	saving.value = false;
}
</script>

<style lang="scss" scoped>
$brand-color: #c0007b;

.page-change-password {
	display: flex;
	justify-content: center;
	align-items: center;
	height: 100%;
	width: 100%;
	position: relative;
	background-color: #fff;
	color: #2c3142;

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
		min-height: 100%;
		width: 50%;
		padding: 40px 0;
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
			margin-bottom: 40px;
			user-select: none;
			max-width: 80%;
			text-align: center;
		}

		.form {
			width: 340px;

			:deep(.el-input__wrapper) {
				background-color: #f8f8f8;
				box-shadow: none;
				border-radius: 8px;
			}
		}

		.op {
			display: flex;
			justify-content: center;
		}
	}
}
</style>
