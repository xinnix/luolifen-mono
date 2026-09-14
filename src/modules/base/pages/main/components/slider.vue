<template>
	<div
class="app-slider" :class="{
		'is-collapse': app.isFold
	}">
		<div class="app-slider__logo">
			<span v-if="!app.isFold || browser.isMini">{{ app.info.name }}</span>
		</div>

		<!-- 用户信息卡片 -->
		<div class="user-info-card" v-if="!app.isFold" :class="{ 'collapsed': isUserCardCollapsed }">
			<div class="user-info-card__header" @click="toggleUserCard">
				<div class="user-details">
					<div class="user-name">{{ user.info?.name || '用户' }}</div>
					<div class="user-role" v-if="user.info?.roleName && !isUserCardCollapsed">
						<span>{{ user.info.roleName }}</span>
					</div>
					<!-- 服务品牌信息 -->
					<div class="user-brands" v-if="getUserBrands.length > 0 && !isUserCardCollapsed">
						<div class="brands-list">
							<div v-for="brand in getUserBrands" :key="brand.id" class="brand-item" :title="brand.name">
								<img v-if="brand.logo" :src="brand.logo" :alt="brand.name" class="brand-logo" />
								<div v-else class="brand-logo-placeholder">
									<el-icon>
										<shop />
									</el-icon>
								</div>
								<span class="brand-name">{{ brand.name }}</span>
							</div>
						</div>
					</div>
				</div>
				<div class="collapse-toggle">
					<el-icon class="toggle-icon" :class="{ 'expanded': !isUserCardCollapsed }">
						<arrow-down />
					</el-icon>
				</div>
			</div>

			<div
class="user-info-card__company"
				v-if="(user.info?.dealerName || !user.info?.dealerName) && !isUserCardCollapsed">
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
			<div class="mini-name">
				{{ user.info?.name || '用户' }}
			</div>
		</div>

		<div class="app-slider__search">
			<el-input v-model="keyWord" :placeholder="$t('搜索关键字')" clearable @focus="app.fold(false)">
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
import { ref, onMounted, computed } from 'vue';
import { useUserStore } from '../../../store/user';
import { Connection, Shop, ArrowDown } from '@element-plus/icons-vue';
import { useCool } from '/@/cool';

const user = useUserStore();
const { browser } = useBrowser();
const { app } = useBase();
const { service } = useCool();

const keyWord = ref('');
const brandList = ref<any[]>([]);
const loading = ref(false);
const isUserCardCollapsed = ref(false);

// 获取品牌列表
const loadBrandList = async () => {
	try {
		loading.value = true;
		brandList.value = await service.brand.brand.list();
		console.log('加载品牌列表成功:', brandList.value);
	} catch (error) {
		console.error('获取品牌列表失败:', error);
		brandList.value = [];
	} finally {
		loading.value = false;
	}
};

// 根据用户brandIds获取对应的品牌信息
const getUserBrands = computed(() => {
	if (!user.info?.brandIds || !brandList.value.length) return [];

	// 确保brandIds是数组格式，并转换为数字
	let userBrandIds: number[] = [];
	if (Array.isArray(user.info.brandIds)) {
		// 如果是字符串数组，转换为数字数组
		userBrandIds = user.info.brandIds
			.filter(id => id && id.toString().trim()) // 过滤空值
			.map(id => parseInt(id.toString().trim(), 10)) // 转换为数字
			.filter(id => !isNaN(id)); // 过滤无效数字
	} else if (typeof user.info.brandIds === 'string') {
		// 如果是字符串，按逗号分割
		userBrandIds = (user.info.brandIds as string)
			.split(',')
			.filter(id => id.trim())
			.map(id => parseInt(id.trim(), 10))
			.filter(id => !isNaN(id));
	}

	console.log('用户brandIds:', user.info.brandIds);
	console.log('转换后的userBrandIds:', userBrandIds);
	console.log('品牌列表:', brandList.value);

	// 根据brandId匹配品牌信息
	const matchedBrands = userBrandIds
		.map(brandId => {
			const brand = brandList.value.find(b => b.id === brandId);
			if (!brand) {
				console.log(`未找到ID为${brandId}的品牌`);
			}
			return brand;
		})
		.filter(brand => brand); // 过滤掉未找到的品牌

	console.log('匹配到的品牌:', matchedBrands);
	return matchedBrands;
});

// 切换用户信息卡片的展开/收缩状态
const toggleUserCard = () => {
	isUserCardCollapsed.value = !isUserCardCollapsed.value;
};


onMounted(() => {
	loadBrandList();
});
</script>

<style lang="scss">
.app-slider {
	$slider-menu-height: 50px;

	// 底色与品牌强调色
	--slider-bg-color: #f9fafc;
	--slider-text-color: #303133;
	--slider-active-color: #bf1785;

	// 文字层级
	--slider-text-secondary: rgba(0, 0, 0, 0.6);
	--slider-text-tertiary: rgba(0, 0, 0, 0.45);

	// 卡片 / 浮层
	--slider-card-bg: #fff;
	--slider-card-border: rgba(0, 0, 0, 0.06);
	--slider-surface-bg: rgba(0, 0, 0, 0.03);
	--slider-border-color: rgba(0, 0, 0, 0.06);
	--slider-hover-bg: rgba(0, 0, 0, 0.05);

	// 搜索框
	--slider-search-bg: #fff;
	--slider-search-border: rgba(0, 0, 0, 0.08);
	--slider-search-hover-border: rgba(0, 0, 0, 0.16);
	--slider-search-placeholder: rgba(0, 0, 0, 0.35);

	height: 100%;
	background-color: var(--slider-bg-color);
	border-right: 1px solid var(--el-border-color-extra-light);
	display: flex;
	flex-direction: column;

	// 用户信息卡片
	.user-info-card {
		margin: 8px 12px;
		padding: 10px;
		background: var(--slider-card-bg);
		border-radius: 6px;
		border: 1px solid var(--slider-card-border);
		transition: all 0.3s ease;
		flex-shrink: 0;
		cursor: pointer;

		&:hover {
			background: var(--slider-surface-bg);
		}

		&.collapsed {
			padding: 8px 10px;

			.user-info-card__header {
				margin-bottom: 0;

				.user-details {
					.user-name {
						font-size: 12px;
					}
				}
			}
		}

		&__header {
			display: flex;
			align-items: flex-start;
			margin-bottom: 8px;
			transition: all 0.3s ease;
			position: relative;

			.collapse-toggle {
				position: absolute;
				right: 0;
				top: 0;
				display: flex;
				align-items: center;
				justify-content: center;
				width: 20px;
				height: 20px;
				border-radius: 3px;
				transition: background-color 0.2s;

				&:hover {
					background: var(--slider-hover-bg);
				}

				.toggle-icon {
					font-size: 12px;
					color: var(--slider-text-tertiary);
					transition:
						transform 0.3s ease,
						color 0.2s;

					&.expanded {
						transform: rotate(180deg);
					}

					&:hover {
						color: var(--slider-text-color);
					}
				}
			}

			.user-avatar {
				width: 28px;
				height: 28px;
				border-radius: 50%;
				background: var(--slider-surface-bg);
				display: flex;
				align-items: center;
				justify-content: center;
				margin-right: 8px;
				flex-shrink: 0;

				.el-icon {
					font-size: 14px;
					color: var(--slider-text-secondary);
				}
			}

			.user-details {
				flex: 1;
				min-width: 0;

				.user-name {
					color: var(--slider-text-color);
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
					color: var(--slider-text-secondary);
					font-size: 11px;
					font-weight: 400;
					line-height: 1.2;
					margin-bottom: 2px;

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

				.user-brands {
					display: flex;
					flex-direction: column;
					gap: 4px;
					margin-top: 4px;

					.brands-list {
						display: flex;
						flex-wrap: wrap;
						gap: 4px;
						width: 100%;

						.brand-item {
							display: flex;
							align-items: center;
							padding: 2px 6px;
							background: var(--slider-surface-bg);
							border-radius: 3px;
							transition: background-color 0.2s;
							flex-shrink: 0;

							&:hover {
								background: var(--slider-hover-bg);
							}

							.brand-logo {
								width: 14px;
								height: 14px;
								border-radius: 2px;
								margin-right: 4px;
								object-fit: cover;
								border: 1px solid var(--slider-border-color);
							}

							.brand-logo-placeholder {
								width: 14px;
								height: 14px;
								border-radius: 2px;
								margin-right: 4px;
								background: var(--slider-surface-bg);
								display: flex;
								align-items: center;
								justify-content: center;

								.el-icon {
									font-size: 9px;
									color: var(--slider-text-tertiary);
								}
							}

							.brand-name {
								color: var(--slider-text-secondary);
								font-size: 11px;
								font-weight: 400;
								white-space: nowrap;
							}
						}
					}
				}
			}
		}

		&__company {
			border-top: 1px solid var(--slider-border-color);
			padding-top: 6px;
			margin-top: 2px;

			.company-info {
				display: flex;
				align-items: center;
				padding: 4px 6px;
				background: var(--slider-surface-bg);
				border-radius: 4px;
				// border-left: 2px solid rgba(64, 158, 255, 0.5);
				transition: all 0.2s;

				&.is-headquarters {
					border-left-color: rgba(240, 173, 20, 0.9);
					background: rgba(255, 193, 7, 0.14);
				}

				&:hover {
					background: var(--slider-hover-bg);
				}

				.el-icon {
					font-size: 11px;
					margin-right: 5px;
					color: var(--slider-text-secondary);
				}

				span {
					color: var(--slider-text-secondary);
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
		margin: 8px 12px;
		flex-shrink: 0;
		padding: 8px;
		background: var(--slider-surface-bg);
		border-radius: 6px;
		border: 1px solid var(--slider-card-border);
		transition: background-color 0.2s;

		&:hover {
			background: var(--slider-surface-bg);
		}

		.mini-name {
			color: var(--slider-text-color);
			font-size: 13px;
			font-weight: 500;
			text-align: center;
			white-space: nowrap;
			overflow: hidden;
			text-overflow: ellipsis;
		}
	}

	&__logo {
		display: flex;
		align-items: center;
		height: 66px;
		padding: 0 21px;
		user-select: none;
		flex-shrink: 0;

		span {
			color: var(--slider-text-color);
			font-weight: bold;
			font-size: 20px;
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
			background-color: var(--slider-search-bg);
			border: 1px solid var(--slider-search-border);
			box-shadow: none;
			height: 40px;
			padding: 0 16px;
			transition: all 0.3s;

			&:hover {
				background-color: var(--slider-search-bg);
				border-color: var(--slider-search-hover-border);
			}

			&.is-focus {
				background-color: var(--slider-search-bg);
				border-color: var(--slider-active-color);
				box-shadow: 0 0 0 2px rgba(191, 23, 133, 0.15);
			}

			.el-input__inner {
				color: var(--slider-text-color);

				&::placeholder {
					color: var(--slider-search-placeholder);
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
			background-color: var(--slider-hover-bg);
			font-weight: bold;
			color: var(--slider-text-secondary);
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

					&.is-active {
						color: var(--slider-active-color);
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

					&:hover {
						background-color: var(--slider-hover-bg);
					}

					&.is-active {
						background-color: var(--slider-active-color);
						color: #fff;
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
					background-color: var(--slider-active-color);

					.el-sub-menu__title {
						color: #fff;
					}
				}
			}
		}
	}
}
</style>
