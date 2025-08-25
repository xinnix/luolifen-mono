<template>
	<div
		class="app-slider"
		:class="{
			'is-collapse': app.isFold
		}"
	>
		<div class="app-slider__logo">
			<img src="/logo.png" />
			<span v-if="!app.isFold || browser.isMini">{{ app.info.name }}</span>
		</div>

		<!-- 用户信息卡片 -->
		<div class="user-info-card" v-if="!app.isFold">
			<div class="user-info-card__header">
				<div class="user-avatar">
					<el-icon>
						<avatar />
					</el-icon>
				</div>
				<div class="user-details">
					<div class="user-name">{{ user.info?.name || '用户' }}</div>
					<div class="user-role" v-if="user.info?.roleName">
						<span>{{ user.info.roleName }}</span>
					</div>
				</div>
			</div>

			<div
				class="user-info-card__company"
				v-if="user.info?.dealerName || !user.info?.dealerName"
			>
				<div class="company-info" :class="{ 'is-headquarters': !user.info?.dealerName }">
					<el-icon>
						<shop />
					</el-icon>
					<span>{{ user.info?.dealerName || '总部' }}</span>
				</div>
			</div>
		</div>

		<!-- 折叠状态下的简化显示 -->
		<div class="user-info-mini" v-else>
			<div class="mini-avatar">
				<el-icon>
					<avatar />
				</el-icon>
			</div>
		</div>

		<div class="app-slider__search">
			<el-input
				v-model="keyWord"
				:placeholder="$t('搜索关键字')"
				clearable
				@focus="app.fold(false)"
			>
				<template #prefix>
					<cl-svg name="search" :size="16" />
				</template>
			</el-input>
		</div>

		<div class="app-slider__container">
			<el-scrollbar>
				<b-menu :keyWord="keyWord" />
			</el-scrollbar>
		</div>
	</div>
</template>

<script lang="ts" setup>
defineOptions({
	name: 'app-slider'
});

import { useBase } from '/$/base';
import { useBrowser } from '/@/cool';
import BMenu from './bmenu';
import { ref } from 'vue';
import { useUserStore } from '../../../store/user';
import { Connection, Shop, Avatar } from '@element-plus/icons-vue';

const user = useUserStore();
const { browser } = useBrowser();
const { app } = useBase();

const keyWord = ref('');
</script>

<style lang="scss">
.app-slider {
	$slider-menu-height: 50px;
	--slider-bg-color: #2c3147;
	--slider-text-color: #e5eaf3;

	height: 100%;
	background-color: var(--slider-bg-color);
	border-right: 1px solid var(--el-border-color-extra-light);
	display: flex;
	flex-direction: column;

	// 用户信息卡片
	.user-info-card {
		margin: 8px 12px;
		padding: 10px;
		background: rgba(255, 255, 255, 0.03);
		border-radius: 6px;
		border: 1px solid rgba(255, 255, 255, 0.05);
		transition: background-color 0.2s;
		flex-shrink: 0;

		&:hover {
			background: rgba(255, 255, 255, 0.05);
		}

		&__header {
			display: flex;
			align-items: flex-start;
			margin-bottom: 8px;

			.user-avatar {
				width: 28px;
				height: 28px;
				border-radius: 50%;
				background: rgba(255, 255, 255, 0.1);
				display: flex;
				align-items: center;
				justify-content: center;
				margin-right: 8px;
				flex-shrink: 0;

				.el-icon {
					font-size: 14px;
					color: rgba(255, 255, 255, 0.7);
				}
			}

			.user-details {
				flex: 1;
				min-width: 0;

				.user-name {
					color: rgba(255, 255, 255, 0.9);
					font-size: 13px;
					font-weight: 500;
					line-height: 1.2;
					margin-bottom: 3px;
					white-space: nowrap;
					overflow: hidden;
					text-overflow: ellipsis;
				}

				.user-role {
					display: flex;
					align-items: center;
					color: rgba(255, 255, 255, 0.6);
					font-size: 11px;
					font-weight: 400;
					line-height: 1.2;

					.el-icon {
						font-size: 10px;
						margin-right: 3px;
						opacity: 0.7;
					}

					span {
						white-space: nowrap;
						overflow: hidden;
						text-overflow: ellipsis;
					}
				}
			}
		}

		&__company {
			border-top: 1px solid rgba(255, 255, 255, 0.05);
			padding-top: 6px;
			margin-top: 2px;

			.company-info {
				display: flex;
				align-items: center;
				padding: 4px 6px;
				background: rgba(255, 255, 255, 0.03);
				border-radius: 4px;
				// border-left: 2px solid rgba(64, 158, 255, 0.5);
				transition: all 0.2s;

				&.is-headquarters {
					border-left-color: rgba(255, 193, 7, 0.6);
					background: rgba(255, 193, 7, 0.05);
				}

				&:hover {
					background: rgba(255, 255, 255, 0.06);
				}

				.el-icon {
					font-size: 11px;
					margin-right: 5px;
					color: rgba(255, 255, 255, 0.6);
				}

				span {
					color: rgba(255, 255, 255, 0.7);
					font-size: 12px;
					font-weight: 400;
					white-space: nowrap;
					overflow: hidden;
					text-overflow: ellipsis;
				}
			}
		}
	}

	// 折叠状态下的用户信息
	.user-info-mini {
		display: flex;
		justify-content: center;
		margin: 8px 0;
		flex-shrink: 0;

		.mini-avatar {
			width: 28px;
			height: 28px;
			border-radius: 50%;
			background: rgba(255, 255, 255, 0.1);
			display: flex;
			align-items: center;
			justify-content: center;
			transition: background-color 0.2s;

			&:hover {
				background: rgba(255, 255, 255, 0.15);
			}

			.el-icon {
				font-size: 14px;
				color: rgba(255, 255, 255, 0.7);
			}
		}
	}

	&__logo {
		display: flex;
		align-items: center;
		height: 66px;
		padding: 0 21px;
		user-select: none;
		flex-shrink: 0;

		img {
			height: 24px;
			width: 24px;
		}

		span {
			color: #fff;
			font-weight: bold;
			font-size: 20px;
			margin-left: 10px;
			white-space: nowrap;
			letter-spacing: 1px;
		}
	}

	&__search {
		margin: 0 12px 12px 12px;
		overflow: hidden;
		border-radius: 8px;
		flex-shrink: 0;

		.el-input__wrapper {
			background-color: rgba(255, 255, 255, 0.08);
			border: 1px solid rgba(255, 255, 255, 0.1);
			box-shadow: none;
			height: 40px;
			padding: 0 16px;
			transition: all 0.3s;

			&:hover {
				background-color: rgba(255, 255, 255, 0.12);
				border-color: rgba(255, 255, 255, 0.2);
			}

			&.is-focus {
				background-color: rgba(255, 255, 255, 0.15);
				border-color: var(--el-color-primary);
				box-shadow: 0 0 0 2px rgba(64, 158, 255, 0.2);
			}

			.el-input__inner {
				color: var(--slider-text-color);

				&::placeholder {
					color: rgba(229, 234, 243, 0.6);
				}
			}
		}
	}

	&__container {
		flex: 1;
		min-height: 0;
		overflow: hidden;
	}

	&__menu {
		user-select: none;

		.b-menu__badge {
			display: flex;
			align-items: center;
			justify-content: center;
			height: $slider-menu-height;
			font-size: 10px;
			height: 14px;
			min-width: 14px;
			padding: 0 3px;
			border-radius: 4px;
			background-color: rgba(255, 255, 255, 0.2);
			font-weight: bold;
			color: #fff;
			transition: background-color 0.3s;
		}

		.el-menu {
			width: 100%;
			border-right: 0;
			background-color: transparent;

			&--popup {
				border-radius: 6px;
				padding: 5px;

				&-container {
					padding: 0;
				}

				.el-menu-item,
				.el-sub-menu__title {
					height: $slider-menu-height;
					border-radius: 6px;

					&:hover {
						background-color: var(--el-fill-color-light);
					}
				}
			}

			&:not(&--popup) {
				--el-menu-base-level-padding: 24px;

				.el-menu-item,
				.el-sub-menu__title {
					height: $slider-menu-height;
					color: var(--slider-text-color);

					.cl-svg {
						flex-shrink: 0;
					}

					&.is-active,
					&:hover {
						background-color: rgba(0, 0, 0, 0.25);
						color: #fff;
					}

					&.is-active {
						background-color: var(--el-color-primary);
					}
				}
			}
		}
	}

	&.is-collapse {
		.app-slider__search {
			.el-input__inner {
				opacity: 0;
			}
		}

		.app-slider__menu {
			.el-sub-menu {
				&.is-active {
					background-color: rgba(0, 0, 0, 0.25);
				}
			}
		}
	}
}
</style>
