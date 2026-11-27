<template>
	<div class="cover">
		<div class="cover__inner">
			<div class="cover__name">
				<span class="cover__bar"></span>
				<span class="cover__title">罗丽芬数字系统</span>
			</div>
			<div class="cover__slogan">决心美丽</div>
		</div>
	</div>
</template>

<script lang="ts" setup>
defineOptions({
	name: 'cover'
});
</script>

<style lang="scss" scoped>
.cover {
	height: 100%;
	display: flex;
	align-items: center;
	justify-content: center;
	background-color: var(--bg-color);

	&__name {
		display: inline-flex;
		align-items: center;
		gap: 16px;
	}

	&__bar {
		width: 5px;
		height: 42px;
		border-radius: 3px;
		background-color: var(--el-color-primary);
	}

	&__title {
		font-size: 40px;
		font-weight: 600;
		letter-spacing: 6px;
		white-space: nowrap;
		color: var(--el-text-color-primary);
	}

	&__slogan {
		margin-top: 24px;
		padding-left: 10px;
		font-size: 16px;
		letter-spacing: 10px;
		color: var(--el-text-color-secondary);
	}
}
</style>