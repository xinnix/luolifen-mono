<template>
	<view class="ui-icon" :style="style" />
</template>

<script lang="ts" setup>
import { computed } from "vue";

const props = defineProps({
	// 图标名
	name: { type: String, required: true },
	// 尺寸，单位 rpx
	size: { type: [Number, String], default: 40 },
	// 颜色
	color: { type: String, default: "#2A2A2E" },
	// 线宽
	stroke: { type: [Number, String], default: 1.7 },
	// 实心
	fill: { type: Boolean, default: false },
});

/** 图标路径来自演示 Demo 的 SVG symbol 定义 */
const PATHS: Record<string, string> = {
	back: '<path d="M15 5l-7 7 7 7"/>',
	right: '<path d="M9 5l7 7-7 7"/>',
	chev: '<path d="M9 5l7 7-7 7"/>',
	down: '<path d="M6 9l6 6 6-6"/>',
	play: '<path d="M8 5.5v13l10.5-6.5z"/>',
	pause: '<path d="M8.5 5.5v13M15.5 5.5v13"/>',
	check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
	close: '<path d="M6 6l12 12M18 6L6 18"/>',
	sun:
		'<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5.2 5.2l1.8 1.8M17 17l1.8 1.8M5.2 18.8L7 17M17 7l1.8-1.8"/>',
	tasks:
		'<rect x="4.5" y="4.5" width="15" height="15" rx="3"/><path d="M8 12l2.5 2.5L16 9"/>',
	mega:
		'<path d="M4 10v4h3l6 4V6L7 10z"/><path d="M17.5 9.5a4 4 0 0 1 0 5"/>',
	news:
		'<path d="M6 5.5h9.5A2.5 2.5 0 0 1 18 8v11H7.5A2.5 2.5 0 0 1 5 16.5v-9A2 2 0 0 1 7 5.5"/><path d="M9 10h6M9 13.5h6M9 17h4"/>',
	grid:
		'<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/>',
	spark:
		'<path d="M12 3l1.6 5.4L19 10l-5.4 1.6L12 17l-1.6-5.4L5 10l5.4-1.6z"/>',
	phone:
		'<path d="M7 3.5h3l1.5 4-2 1.5a11 11 0 0 0 5.5 5.5l1.5-2 4 1.5v3a2 2 0 0 1-2.2 2A16.5 16.5 0 0 1 5 5.7 2 2 0 0 1 7 3.5z"/>',
	mic: '<rect x="9" y="3.5" width="6" height="11" rx="3"/><path d="M6.5 11.5a5.5 5.5 0 0 0 11 0M12 17v3.5"/>',
	keyboard:
		'<rect x="3.5" y="6" width="17" height="12" rx="2"/><path d="M7 10h.01M10 10h.01M13 10h.01M16 10h.01M7 13.5h.01M10 13.5h.01M13 13.5h.01M16 13.5h.01M8.5 16h7"/>',
	send: '<path d="M4.5 19.5L20 12 4.5 4.5 7.5 12z"/><path d="M7.5 12H20"/>',
	inbox:
		'<path d="M3.5 13.5l2.2-7.2A2 2 0 0 1 7.6 5h8.8a2 2 0 0 1 1.9 1.3l2.2 7.2"/><path d="M3.5 13.5H9l1.2 2h3.6l1.2-2h5.5v5a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z"/>',
	plane: '<path d="M21 3L3 10.5l7.2 2.3L21 3z"/><path d="M10.2 12.8L12 21l1.2-7.5L21 3"/>',
	undo: '<path d="M9 8H5V4"/><path d="M5 8a8 8 0 1 1 2.3 7.5"/>',
	staff:
		'<circle cx="9" cy="9" r="3"/><circle cx="16" cy="10" r="2.5"/><path d="M3.5 19c.7-3 3-4.5 5.5-4.5s4.8 1.5 5.5 4.5"/><path d="M14 14.8c1.8-.2 3.7.8 4.5 3.2"/>',
	layers:
		'<path d="M12 4.5l8 4.5-8 4.5-8-4.5z"/><path d="M4 13.5l8 4.5 8-4.5"/><path d="M4 17l8 4.5 8-4.5"/>',
	image:
		'<rect x="3.5" y="5" width="17" height="14" rx="2"/><circle cx="9" cy="10" r="1.6"/><path d="M3.5 16l4.5-4 4 3.5 3-2.5 5.5 4"/>',
	user:
		'<circle cx="12" cy="8" r="3.2"/><path d="M5 19.5c.8-3.6 3.5-5.5 7-5.5s6.2 1.9 7 5.5"/>',
	lock: '<rect x="5.5" y="10.5" width="13" height="9.5" rx="2.5"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5"/>',
	edit: '<path d="M4 20h4L20 8l-4-4L4 16z"/><path d="M14.5 5.5l4 4"/>',
	menu: '<path d="M4 7h16M4 12h16M4 17h12"/>',
	plus: '<path d="M12 5v14M5 12h14"/>',
	expand: '<path d="M14 4h6v6M10 20H4v-6M20 4l-6.5 6.5M4 20l6.5-6.5"/>',
	collapse: '<path d="M4 14h6v6M20 10h-6V4M10 14l-6 6M14 10l6-6"/>',
	copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
	refresh: '<path d="M20 11a8 8 0 1 0 2 5.3"/><path d="M20 4v7h-7"/>',
	stop: '<rect x="6" y="6" width="12" height="12" rx="2"/>',
	trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3"/>',
	exit: '<path d="M10 4H5.5A1.5 1.5 0 0 0 4 5.5v13A1.5 1.5 0 0 0 5.5 20H10"/><path d="M15 8l4 4-4 4M19 12H9"/>',
};

/**
 * 微信小程序 <image> 不支持 SVG data URI（尤其 iOS），
 * 因此图标改用 background-image 渲染：WXSS 背景没有格式白名单，base64 最稳。
 */
const B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

function toBase64(str: string) {
	let out = "";
	for (let i = 0; i < str.length; i += 3) {
		const c1 = str.charCodeAt(i);
		const c2 = i + 1 < str.length ? str.charCodeAt(i + 1) : NaN;
		const c3 = i + 2 < str.length ? str.charCodeAt(i + 2) : NaN;
		const e1 = c1 >> 2;
		const e2 = ((c1 & 3) << 4) | (isNaN(c2) ? 0 : c2 >> 4);
		const e3 = isNaN(c2) ? 64 : ((c2 & 15) << 2) | (isNaN(c3) ? 0 : c3 >> 6);
		const e4 = isNaN(c3) ? 64 : c3 & 63;
		out += B64[e1] + B64[e2] + (e3 === 64 ? "=" : B64[e3]) + (e4 === 64 ? "=" : B64[e4]);
	}
	return out;
}

const style = computed(() => {
	const color = props.color || "#2A2A2E";
	const body = PATHS[props.name] || "";
	const fill = props.fill ? color : "none";
	const stroke = props.fill ? "none" : color;
	const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="${fill}" stroke="${stroke}" stroke-width="${props.stroke}" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
	const n = String(props.size);

	return {
		width: /^[0-9.]+$/.test(n) ? `${n}rpx` : n,
		height: /^[0-9.]+$/.test(n) ? `${n}rpx` : n,
		backgroundImage: `url("data:image/svg+xml;base64,${toBase64(svg)}")`,
		backgroundSize: "contain",
		backgroundPosition: "center",
		backgroundRepeat: "no-repeat",
	};
});
</script>

<style lang="scss" scoped>
.ui-icon {
	display: block;
	flex: none;
}
</style>
