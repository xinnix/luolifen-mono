<template>
	<div class="page-select-identity">
		<div class="box">
			<div class="logo">
				<span>{{ $t('选择身份') }}</span>
			</div>

			<p class="desc">{{ $t('当前账号有多个可用身份，请选择本次登录使用的身份') }}</p>

			<div v-loading="loading" class="cards">
				<div
					v-for="item in list"
					:key="item.id"
					class="card"
					:class="{ active: item.id === currentId }"
					@click="select(item)"
				>
					<div class="card-label">
						{{ identityLabel(item) }}
					</div>

					<div class="card-org">
						{{ item.dealerName || item.brandName || '—' }}
					</div>

					<div class="card-role">
						<template v-if="item.roleName">
							{{ item.roleName }}
						</template>
						<template v-if="item.brandName">
							· {{ item.brandName }}
						</template>
					</div>
				</div>

				<el-empty v-if="!loading && list.length === 0" :description="$t('暂无可用身份')" />
			</div>

			<div class="op">
				<el-button text @click="logout">{{ $t('退出登录') }}</el-button>
			</div>
		</div>

		<div class="copyright">copyright @ 罗丽芬集团</div>
	</div>
</template>

<script lang="ts" setup>
defineOptions({
	name: 'select-identity'
});

import { onMounted, ref } from 'vue';
import { ElMessage } from 'element-plus';
import { useCool } from '/@/cool';
import { useBase } from '/$/base';
import { useI18n } from 'vue-i18n';
import { enterAfterLogin, identityLabel } from '../../utils/identity';

const { service } = useCool();
const { user } = useBase();
const { t } = useI18n();

const loading = ref(false);
const switching = ref(false);
const list = ref<any[]>([]);
const currentId = ref<number | null>(user.identity?.id || null);

async function load() {
	loading.value = true;

	try {
		const res: any = await service.base.identity.list();
		list.value = Array.isArray(res?.list) ? res.list : [];
		user.setIdentities(list.value);

		const current = list.value.find(e => e.isCurrent);
		currentId.value = current?.id ?? user.identity?.id ?? null;
	} catch (e: any) {
		ElMessage.error(e?.message || t('获取身份列表失败'));
	}

	loading.value = false;
}

async function select(item: any) {
	if (switching.value) {
		return;
	}

	switching.value = true;

	try {
		const res: any = await service.base.identity.select({
			identityId: item.id
		});

		user.setToken(res);
		user.setIdentity(res.identity);
		user.setIdentities(
			list.value.map((e: any) => ({
				...e,
				isCurrent: e.id === item.id
			}))
		);

		await enterAfterLogin();
	} catch (e: any) {
		ElMessage.error(e?.message || t('选择身份失败'));
	}

	switching.value = false;
}

function logout() {
	service.base.comm
		.logout()
		.catch(() => null)
		.then(() => {
			user.logout();
		});
}

onMounted(() => {
	load();
});
</script>

<style lang="scss" scoped>
.page-select-identity {
	display: flex;
	justify-content: center;
	align-items: center;
	height: 100%;
	width: 100%;
	position: relative;
	background-color: #fff;
	color: #2c3142;
	overflow: auto;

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
		padding: 40px 20px;
		box-sizing: border-box;
		z-index: 9;

		.logo {
			height: 50px;
			margin-bottom: 20px;
			display: flex;
			align-items: center;
			user-select: none;

			span {
				font-size: 34px;
				font-weight: bold;
				line-height: 1;
				letter-spacing: 3px;
			}
		}

		.desc {
			font-size: 15px;
			letter-spacing: 1px;
			margin-bottom: 36px;
			user-select: none;
			text-align: center;
		}

		.cards {
			display: flex;
			flex-wrap: wrap;
			justify-content: center;
			gap: 20px;
			max-width: 720px;
			min-height: 140px;
			width: 100%;
		}

		.card {
			width: 220px;
			padding: 22px 20px;
			border-radius: 10px;
			border: 1px solid var(--el-border-color);
			background-color: #fff;
			cursor: pointer;
			transition: all 0.2s ease-in-out;
			box-sizing: border-box;

			&:hover,
			&.active {
				border-color: #c0007b;
				box-shadow: 0 6px 18px rgba(192, 0, 123, 0.12);
				transform: translateY(-2px);
			}

			&-label {
				font-size: 17px;
				font-weight: bold;
				margin-bottom: 10px;
			}

			&-org {
				font-size: 14px;
				color: #666;
				margin-bottom: 6px;
			}

			&-role {
				font-size: 12px;
				color: var(--el-color-info);
			}
		}

		.op {
			margin-top: 24px;
		}
	}
}
</style>
