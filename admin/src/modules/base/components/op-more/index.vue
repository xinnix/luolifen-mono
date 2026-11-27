<script lang="ts" setup>
import { ArrowDown } from "@element-plus/icons-vue";

defineOptions({
	name: "op-more"
});

interface OpMoreItem {
	label: string;
	type?: string;
	disabled?: boolean;
	onClick?: (row: any) => void;
}

const props = defineProps<{
	scope: any;
	items: OpMoreItem[];
}>();

function handle(command: number) {
	const item = props.items[command];
	item?.onClick?.(props.scope?.row);
}
</script>

<template>
	<el-dropdown trigger="click" :disabled="!items || items.length === 0" @command="handle">
		<el-button text type="primary" @click.stop>
			{{ $t("更多") }}
			<el-icon class="el-icon--right"><arrow-down /></el-icon>
		</el-button>

		<template #dropdown>
			<el-dropdown-menu class="op-more-menu">
				<el-dropdown-item
					v-for="(it, i) in items"
					:key="i"
					:command="i"
					:class="it.type ? `is-${it.type}` : ''"
					:disabled="it.disabled"
				>
					{{ it.label }}
				</el-dropdown-item>
			</el-dropdown-menu>
		</template>
	</el-dropdown>
</template>