import { computed, getCurrentInstance, onUnmounted, reactive } from "vue";
import { onPullDownRefresh, onReachBottom, onUnload } from "@dcloudio/uni-app";
import { useUi } from "/$/cool-ui";

interface Res {
	list: any[];
	pagination: {
		total: number;
		page: number;
		size: number;
		[key: string]: any;
	};
	[key: string]: any;
}

export function usePager<T = any>(data: T[] = []) {
	const { proxy }: any = getCurrentInstance();
	const ui = useUi();

	// 分页信息
	const pager = reactive({
		params: {},
		pagination: {
			page: 1,
			size: 20,
			total: 0,
		},
		list: data,
		loading: false,
		finished: false,
	});

	// 事件
	const events: any = {};

	// 请求代际计数：用于丢弃并发时的过期响应
	let refreshSeq = 0;

	// 列表
	const list = computed(() => pager.list);

	// 刷新
	async function refresh(params?: any) {
		if (pager.loading) {
			return false;
		}

		if (proxy.refresh) {
			await proxy.refresh(params);
		} else if (proxy.$.exposed.refresh) {
			await proxy.$.exposed.refresh(params);
		} else {
			console.log("use defineExpose({ refresh })");
		}
	}

	// 数据
	function onData(cb: (list: T[]) => void) {
		events.onData = cb;
	}

	// 刷新
	function onRefresh(params: any = {}, options?: { clear?: boolean; loading?: boolean }) {
		const { clear, loading = true } = options || {};

		// 是否清空
		if (clear) {
			if (params.page == 1) {
				pager.list = [];
				pager.finished = false;
				// 同步重置页码，避免重置请求失败后残留旧页码（下次翻页跳页）
				pager.pagination = { ...pager.pagination, page: 1 };
			}
		}

		// 合并请求参数
		Object.assign(pager.params, params);

		const data = {
			...pager.pagination,
			...pager.params,
			total: undefined,
		};

		// 是否显示加载动画
		if (data.page == 1 && loading) {
			ui.showLoading();
		}

		pager.loading = true;

		// 请求代际：新请求发出后，在途旧响应（如翻页途中切换了筛选）直接丢弃，
		// 防止过期数据追加进列表或覆盖分页信息
		const seq = ++refreshSeq;

		// 完成
		function done() {
			ui.hideLoading();
			// 仅最新一代请求负责复位 loading（旧请求完成时可能仍有新请求在途）
			if (seq === refreshSeq) {
				pager.loading = false;
			}
		}

		return {
			data,
			done,
			next: (req: Promise<Res>) => {
				return new Promise((resolve, reject) => {
					req.then((res: Res) => {
						// 过期响应：已被更新的请求取代，静默丢弃
						if (seq !== refreshSeq) {
							resolve(res);
							return;
						}

						// 设置列表数据
						if (data.page == 1) {
							pager.list = res.list;
						} else {
							// 追加时按 id 去重：浏览期间数据漂移（他端撤回/新增使排序边界移动）
							// 可能让相邻两页出现同一条记录，去重防止列表重复卡片
							const existIds = new Set(
								pager.list.map((x: any) => x?.id).filter((v) => v != null)
							);
							const fresh = res.list.filter(
								(x: any) => x?.id == null || !existIds.has(x.id)
							);
							pager.list.push(...fresh);
						}

						// 追加事件
						if (events.onData) {
							events.onData(res.list);
						}

						// 是否加载完成：本页不满（返回条数<每页条数）即无下一页；
						// 兼用总数兜底，避免他端增删导致 total 漂移时触底反复发空请求
						pager.finished =
							res.list.length < data.size ||
							pager.list.length >= res.pagination.total;
						// 分页信息
						pager.pagination = res.pagination;

						done();
						resolve(res);
					}).catch((err) => {
						// 过期请求失败不提示，也不影响最新请求的 loading 态
						if (seq !== refreshSeq) {
							reject(err);
							return;
						}

						done();
						ui.showToast(err.message);
						reject(err);
					});
				});
			},
		};
	}

	// 关闭
	function close() {
		isReg = false;
		ui.hideLoading();
	}

	// 下拉刷新
	async function onDown(end?: () => void) {
		await refresh({ page: 1 });
		end?.();
	}

	// 上拉加载
	function onUp() {
		if (!pager.finished) {
			refresh({ page: pager.pagination.page + 1 });
		}
	}

	// 是否注册，避免在组件中重复注入事件问题
	let isReg = true;

	// 上拉加载
	onReachBottom(() => {
		if (isReg) {
			onUp();
		}
	});

	// 下拉刷新
	onPullDownRefresh(() => {
		if (isReg) {
			onDown(uni.stopPullDownRefresh);
		}
	});

	// 组件销毁
	onUnmounted(close);

	// 离开页面
	onUnload(close);

	return {
		pager,
		list,
		onData,
		onRefresh,
		onPullDownRefresh,
		onReachBottom,
		onDown,
		onUp,
	};
}
