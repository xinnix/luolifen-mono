/** 轻反馈：产线页面复用，避免为一句 toast 引入演示 store。 */
export function toast(title: string, duration = 2200) {
	uni.showToast({ title, icon: "none", duration });
}

/** 复制文本并给出结果提示。 */
export function copyText(text: string, tip = "已复制") {
	if (!text) {
		toast("暂无可复制的内容");
		return;
	}
	uni.setClipboardData({
		data: text,
		success: () => toast(tip),
		fail: () => toast("复制失败"),
	});
}
