<template>
	<div class="app-topbar">
		<div class="cl-comm__icon mr-[10px]" @click="app.fold()">
			<cl-svg name="fold" v-if="app.isFold" />
			<cl-svg name="expand" v-else />
		</div>

		<!-- 路由导航 -->
		<a-menu v-if="app.info.menu.isGroup" />
		<route-nav v-else />

		<div class="flex1"></div>

		<!-- 工具栏 -->
		<ul class="app-topbar__tools">
			<li v-for="(item, index) in toolbarComponents" :key="index">
				<component :is="item.component" />
			</li>
		</ul>

		<!-- 用户信息 -->
		<template v-if="user.info">
			<el-dropdown
				hide-on-click
				popper-class="app-topbar__user-popper"
				:popper-options="{}"
				@command="onCommand"
			>
				<div class="app-topbar__user">
					<div class="app-topbar__user-info">
						<el-text>{{ user.info.nickName }}</el-text>

						<el-text v-if="currentIdentity" size="small" type="info" class="identity">
							{{ identityLabel(currentIdentity) }}
							<template v-if="currentIdentity.dealerName">
								· {{ currentIdentity.dealerName }}
							</template>
						</el-text>
					</div>

					<cl-avatar :size="26" :src="user.info.headImg" />
				</div>

				<template #dropdown>
					<div class="user">
						<cl-avatar :size="34" :src="user.info.headImg" />

						<div class="det">
							<el-text size="small" tag="p">{{ user.info.nickName }}</el-text>
							<el-text size="small" type="info">{{ user.info.email }}</el-text>
						</div>
					</div>

					<el-dropdown-menu>
						<!-- 统一身份：多身份切换 -->
						<template v-if="identities.length > 0">
							<div class="identity-title">{{ t('当前身份') }}</div>

							<el-dropdown-item
								v-for="item in identities"
								:key="item.id"
								:disabled="switching"
								@click="switchIdentity(item)"
							>
								<cl-svg name="my" />
								<span class="identity-item" :class="{ active: item.id === currentIdentity?.id }">
									{{ identityLabel(item) }}
									<em v-if="item.dealerName">{{ item.dealerName }}</em>
								</span>
							</el-dropdown-item>
						</template>

						<el-dropdown-item command="my">
							<cl-svg name="my" />
							<span>{{ t('个人中心') }}</span>
						</el-dropdown-item>
						<el-dropdown-item command="exit">
							<cl-svg name="exit" />
							<span>{{ t('退出登录') }}</span>
						</el-dropdown-item>
					</el-dropdown-menu>
				</template>
			</el-dropdown>
		</template>
	</div>
</template>

<script lang="ts" setup>
defineOptions({
	name: 'app-topbar'
});

import { computed, markRaw, onMounted, reactive, ref } from 'vue';
import { isFunction, orderBy } from 'lodash-es';
import { useBase } from '/$/base';
import { module, useCool } from '/@/cool';
import { ElMessage, ElMessageBox } from 'element-plus';
import { useI18n } from 'vue-i18n';
import RouteNav from './route-nav.vue';
import AMenu from './amenu.vue';
import { identityLabel } from '/$/base/utils/identity';

const { router, service, browser } = useCool();
const { user, app, menu, process } = useBase();
const { t } = useI18n();

// 当前身份与可选身份
const currentIdentity = computed(() => user.identity);
const identities = computed(() => user.identities || []);
const switching = ref(false);

// 切换身份：换新 token → 重新加载用户信息/菜单 → 清空动态路由并回首页
async function switchIdentity(item: any) {
	if (switching.value || item.id === currentIdentity.value?.id) {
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
			identities.value.map((e: any) => ({
				...e,
				isCurrent: e.id === item.id
			}))
		);

		await Promise.all([user.get(), menu.get()]);

		process.clear();
		(router as any).clear();
		await router.push('/');
	} catch (err: any) {
		ElMessage.error(err?.message || t('切换身份失败'));
	}

	switching.value = false;
}

// 命令事件
async function onCommand(name: string) {
	switch (name) {
		case 'my':
			router.push('/my/info');
			break;
		case 'exit':
			ElMessageBox.confirm(t('确定退出登录吗？'), t('提示'), {
				type: 'warning'
			})
				.then(async () => {
					await service.base.comm.logout();
					user.logout();
				})
				.catch(() => null);
			break;
	}
}

// 工具栏
const toolbar = reactive({
	list: [] as any[],

	async init() {
		const arr = orderBy(
			module.list.filter(e => e.enable !== false && !!e.toolbar).map(e => e.toolbar),
			'order'
		);

		this.list = await Promise.all(
			arr
				.filter(e => e?.component)
				.map(async e => {
					if (e) {
						const c = await (isFunction(e.component) ? e.component() : e.component);

						return {
							...e,
							component: markRaw(c.default || c)
						};
					}
				})
		);
	}
});

// 工具栏组件
const toolbarComponents = computed(() => {
	return toolbar.list.filter(e => {
		if (browser.isMini) {
			return e?.h5 ?? true;
		}

		return e?.pc ?? true;
	});
});

onMounted(() => {
	toolbar.init();
});
</script>

<style lang="scss" scoped>
.app-topbar {
	display: flex;
	align-items: center;
	height: 46px;
	padding: 0 10px;
	background-color: var(--el-bg-color);
	border-bottom: 1px solid var(--el-border-color-extra-light);
	box-sizing: border-box;
	transition: height 0.2s ease-in-out;

	.flex1 {
		flex: 1;
	}

	// 折叠按钮不被压缩
	.cl-comm__icon {
		flex-shrink: 0;
	}

	&__tools {
		display: flex;
		margin-right: 10px;
		// 工具栏不被菜单挤出屏幕
		flex-shrink: 0;

		& > li {
			display: flex;
			justify-content: center;
			align-items: center;
			list-style: none;
			height: 45px;
			cursor: pointer;
			margin-left: 10px;
		}
	}

	&__user {
		display: flex;
		align-items: center;
		outline: none;
		cursor: pointer;
		white-space: nowrap;
		padding: 5px 5px 5px 10px;
		border-radius: 6px;
		// 用户信息不被压缩
		flex-shrink: 0;

		&:hover {
			background-color: var(--el-fill-color-light);
		}

		&-info {
			display: flex;
			flex-direction: column;
			align-items: flex-end;
			margin-right: 10px;
			line-height: 1.2;

			.identity {
				font-size: 11px;
			}
		}
	}

	:deep(.cl-comm__icon) {
		&:hover {
			border-color: var(--el-color-primary);
			background-color: transparent;
		}
	}
}
</style>

<style lang="scss">
.app-topbar__user-popper {
	.el-dropdown-menu__item {
		padding: 6px 12px;
		font-size: 12px;
	}

	.user {
		display: flex;
		align-items: center;
		padding: 10px 10px;
		width: 200px;
		border-bottom: 1px solid var(--el-color-info-light-9);

		.det {
			margin-left: 10px;
			flex: 1;
			font-size: 12px;
		}
	}

	.identity-title {
		padding: 6px 12px 4px;
		font-size: 12px;
		color: var(--el-color-info);
	}

	.identity-item {
		display: inline-flex;
		flex-direction: column;
		line-height: 1.3;

		em {
			font-style: normal;
			font-size: 11px;
			color: var(--el-color-info);
		}

		&.active {
			color: var(--el-color-primary);
			font-weight: bold;
		}
	}

	.cl-svg {
		margin-right: 8px;
		font-size: 16px;
	}
}
</style>
