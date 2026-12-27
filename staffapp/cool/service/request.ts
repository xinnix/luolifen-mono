import { useStore } from "../store";
import { router } from "../router";
import { isDev, config } from "../../config";
import { storage } from "../utils";
import { getLocale, t } from "/@/locale";
import { isExperienceActive } from "/@/mock/experience/state";
import { experienceLegacyRequest } from "./experience";

// 请求队列（排队项携带各自的 reject，便于切换账号时整队取消）
let requests: { run: (token: string) => void; reject: (err: any) => void }[] = [];

// Token 是否刷新中
let isRefreshing = false;

// 取消所有排队中的静默刷新并复位刷新锁（切换账号时调用，防止旧会话的刷新结果串写新会话）
export function cancelPendingRefresh(reason = "切换账号，请求已取消") {
	requests.forEach(({ reject }) => reject({ message: reason }));
	requests = [];
	isRefreshing = false;
}

export default function request(options: any) {
	const { user } = useStore();

	// 标识
	let AuthorizationStaff = user.token || "";

	// 忽略标识
	config.ignore.token.forEach((e) => {
		if (options.url.includes(e)) {
			AuthorizationStaff = "";
		}
	});

	if (isDev) {
		console.log(`[${options.method || "GET"}] ${options.url}`);
	}

	return new Promise(async (resolve, reject) => {
		// 体验模式：旧接口全部走本地分发，绝不发真实请求、绝不触发 401 登出
		if (isExperienceActive()) {
			Promise.resolve()
				.then(() =>
					experienceLegacyRequest(
						String(options.url || ""),
						options.data,
						String(options.method || "POST").toUpperCase()
					)
				)
				.then((data) => resolve(data))
				.catch((err: any) =>
					reject({
						message: err?.message || "体验模式：该功能暂未包含",
						code: err?.code || "EXPERIENCE_UNSUPPORTED",
						status: 200,
					})
				);
			return;
		}

		// 继续请求
		function next() {
			uni.request({
				...options,

				header: {
					AuthorizationStaff,
					language: getLocale(),
					...options.header,
				},

				success(res: any) {
					const { code, data, message } = res.data as {
						code: number;
						message: string;
						data: any;
					};

					// 无权限
					if (res.statusCode === 401) {
						if (router.info()?.path == router.pages.login) {
							return reject({ message });
						} else {
							user.logout();
							// 登出后仍需 reject，让等待方（如账号切换的校验）能感知失败
							return reject({ message });
						}
					}

					// 服务异常（网关/后端不可用，通常为 502 Bad Gateway）
					if (res.statusCode === 502) {
						return reject({
							message: t("服务异常"),
							status: res.statusCode,
							type: "network",
						});
					}

					// 未找到
					if (res.statusCode === 404) {
						return reject({
							message: `[404] ${options.url}`,
							status: res.statusCode,
						});
					}

					// 服务端返回其他 5xx（500/503 等）也属于服务异常
					if (res.statusCode >= 500) {
						return reject({
							message: t("服务异常"),
							status: res.statusCode,
							type: "network",
						});
					}

					// 成功
					if (res.statusCode === 200) {
						switch (code) {
							case 1000:
								resolve(data);
								break;
							default:
								// 业务失败体可能携带 data（如 QYWX_NOT_BOUND 的 bindToken），透传给调用方
								reject({ message, code, status: res.statusCode, data });
						}
					} else {
						reject({
							message: t("服务异常"),
							status: res.statusCode,
							type: "network",
						});
					}
				},

				fail(err: any) {
					reject({ message: err.errMsg, type: "network" });
				},
			});
		}

		// 刷新token处理
		if (!options.url.includes("refreshToken")) {
			if (AuthorizationStaff) {
				// 判断 token 是否过期
				if (storage.isExpired("token")) {
					// 判断 refreshToken 是否过期
					if (storage.isExpired("refreshToken")) {
						// 退出登录
						return user.logout();
					}

					// 是否在刷新中
					if (!isRefreshing) {
						isRefreshing = true;
						// 记录发起刷新时的会话凭据，用于判断刷新期间是否发生了账号切换
						const rt = storage.get("refreshToken");
						user.refreshToken()
							.then((token) => {
								requests.forEach(({ run }) => run(token));
								requests = [];
								isRefreshing = false;
							})
							.catch((err) => {
								isRefreshing = false;
								// 刷新期间发生了账号切换（refreshToken 已变化）则不再登出，由切换流程接管
								if (storage.get("refreshToken") === rt) {
									user.logout();
								}
								requests.forEach(({ reject }) => reject(err));
								requests = [];
								reject(err);
							});
					}

					return new Promise((resolve, reject) => {
						// 继续请求
						requests.push({
							run: (token: string) => {
								// 重新设置 token
								AuthorizationStaff = token;
								next();
								resolve();
							},
							reject,
						});
					});
				}
			}
		}

		next();
	});
}
