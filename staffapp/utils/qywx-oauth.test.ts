import { describe, expect, it, vi } from "vitest";
import {
	QYWX_BIND_TOKEN_TTL_MS,
	QYWX_OAUTH_PENDING_KEY,
	QYWX_OAUTH_RETURNED_KEY,
	buildQywxOauthPageUrl,
	clearQywxOauthMarkers,
	consumeQywxOauthReturn,
	createQywxOauthFlow,
	markQywxOauthPending,
	markQywxOauthReturned,
	resolveQywxNotBoundAction,
	type QywxOauthFlowDeps,
	type QywxOauthStorage,
} from "./qywx-oauth";

function notBoundError(overrides: any = {}) {
	const { data, ...rest } = overrides;
	return {
		code: "QYWX_NOT_BOUND",
		message: "企业微信账号未绑定员工账号，请使用微信或账号密码登录",
		status: 200,
		...rest,
		data: { bindToken: "bind-1", oauthEnabled: true, ...(data || {}) },
	};
}

function createFakeStorage(): QywxOauthStorage & { map: Map<string, any> } {
	const map = new Map<string, any>();
	return {
		map,
		get: (key) => (map.has(key) ? map.get(key) : ""),
		set: (key, value) => {
			map.set(key, value);
		},
		remove: (key) => {
			map.delete(key);
		},
	};
}

function setupFlow(options: {
	loginImpl: (code: string, wxCode?: string) => Promise<any>;
	inWorkEnv?: boolean;
	now?: () => number;
	getWxCode?: () => Promise<string>;
	getCode?: () => Promise<string>;
}) {
	let clock = 1000;
	let codeSeq = 0;
	const redirects: string[] = [];
	const successes: any[] = [];
	const errors: string[] = [];
	const legacy: string[] = [];
	const legacyMetas: any[] = [];
	const bindTokens: string[] = [];
	const getCode = vi.fn(options.getCode ?? (async () => `code-${++codeSeq}`));
	const loginQywx = vi.fn(options.loginImpl);
	const deps: QywxOauthFlowDeps = {
		inWorkEnv: () => options.inWorkEnv ?? true,
		getCode,
		getWxCode: options.getWxCode,
		loginQywx,
		now: options.now || (() => clock),
		onBindToken: (t) => bindTokens.push(t),
		onSuccess: (r) => {
			successes.push(r);
		},
		onError: (m) => errors.push(m),
		onLegacyFallback: (t, meta) => {
			legacy.push(t);
			legacyMetas.push(meta);
		},
		onOauthRedirect: (t) => redirects.push(t),
	};
	const flow = createQywxOauthFlow(deps);
	return {
		flow,
		deps,
		redirects,
		successes,
		errors,
		legacy,
		legacyMetas,
		bindTokens,
		getCode,
		loginQywx,
		setClock: (v: number) => {
			clock = v;
		},
		getClock: () => clock,
	};
}

describe("未绑定动作判定", () => {
	it("企微环境 + oauthEnabled + bindToken：首跳授权页，返回后停留提示", () => {
		const base = { oauthEnabled: true, inWorkEnv: true, bindToken: "bind-1" };
		expect(resolveQywxNotBoundAction({ ...base, fromOauthReturn: false })).toBe("oauth");
		expect(resolveQywxNotBoundAction({ ...base, fromOauthReturn: true })).toBe(
			"oauth-prompt"
		);
	});

	it("oauthEnabled 关闭/非企微环境/缺 bindToken 回落旧微信登录", () => {
		expect(
			resolveQywxNotBoundAction({
				oauthEnabled: false,
				inWorkEnv: true,
				bindToken: "bind-1",
				fromOauthReturn: false,
			})
		).toBe("wx-fallback");
		expect(
			resolveQywxNotBoundAction({
				oauthEnabled: true,
				inWorkEnv: false,
				bindToken: "bind-1",
				fromOauthReturn: false,
			})
		).toBe("wx-fallback");
		expect(
			resolveQywxNotBoundAction({
				oauthEnabled: true,
				inWorkEnv: true,
				bindToken: "",
				fromOauthReturn: false,
			})
		).toBe("wx-fallback");
	});

	it("成员未绑定个人微信：oauth 可用时行为不变，oauth 不可用时改为账号登录引导", () => {
		// OAuth 可用：即使 wxNotBound 仍先跳授权页 / 返回后停留态
		expect(
			resolveQywxNotBoundAction({
				oauthEnabled: true,
				inWorkEnv: true,
				bindToken: "bind-1",
				fromOauthReturn: false,
				wxNotBound: true,
			})
		).toBe("oauth");
		expect(
			resolveQywxNotBoundAction({
				oauthEnabled: true,
				inWorkEnv: true,
				bindToken: "bind-1",
				fromOauthReturn: true,
				wxNotBound: true,
			})
		).toBe("oauth-prompt");

		// OAuth 不可用：wxNotBound=true 不再回落微信登录，改走账号登录引导
		expect(
			resolveQywxNotBoundAction({
				oauthEnabled: false,
				inWorkEnv: true,
				bindToken: "bind-1",
				fromOauthReturn: false,
				wxNotBound: true,
			})
		).toBe("wx-not-bound-account");
		expect(
			resolveQywxNotBoundAction({
				oauthEnabled: true,
				inWorkEnv: false,
				bindToken: "bind-1",
				fromOauthReturn: false,
				wxNotBound: true,
			})
		).toBe("wx-not-bound-account");
		expect(
			resolveQywxNotBoundAction({
				oauthEnabled: true,
				inWorkEnv: true,
				bindToken: "",
				fromOauthReturn: false,
				wxNotBound: true,
			})
		).toBe("wx-not-bound-account");

		// wxNotBound=false 保持旧回落
		expect(
			resolveQywxNotBoundAction({
				oauthEnabled: false,
				inWorkEnv: true,
				bindToken: "bind-1",
				fromOauthReturn: false,
				wxNotBound: false,
			})
		).toBe("wx-fallback");
	});
});

describe("授权页路径与一次性返回标记", () => {
	it("授权页路径不再携带 bindToken 查询参数", () => {
		expect(buildQywxOauthPageUrl()).toBe("/pages/user/qywx-oauth");
	});

	it("等待标记与返回标记只消费一次，且消费后同时清空", () => {
		const storage = createFakeStorage();
		markQywxOauthPending(storage);
		expect(storage.map.get(QYWX_OAUTH_PENDING_KEY)).toBe("1");
		expect(consumeQywxOauthReturn(storage)).toBe(true);
		expect(consumeQywxOauthReturn(storage)).toBe(false);
		expect(storage.map.has(QYWX_OAUTH_PENDING_KEY)).toBe(false);

		markQywxOauthPending(storage);
		markQywxOauthReturned(storage);
		expect(consumeQywxOauthReturn(storage)).toBe(true);
		expect(storage.map.has(QYWX_OAUTH_RETURNED_KEY)).toBe(false);
		expect(storage.map.has(QYWX_OAUTH_PENDING_KEY)).toBe(false);

		markQywxOauthReturned(storage);
		clearQywxOauthMarkers(storage);
		expect(consumeQywxOauthReturn(storage)).toBe(false);
	});
});

describe("企微 OAuth 登录状态机", () => {
	it("oauthEnabled=true：未绑定时自动跳转授权页一次", async () => {
		const t = setupFlow({ loginImpl: async () => Promise.reject(notBoundError()) });
		await t.flow.login();

		expect(t.getCode).toHaveBeenCalledTimes(1);
		expect(t.redirects).toEqual(["bind-1"]);
		expect(t.successes).toEqual([]);
		expect(t.legacy).toEqual([]);
		expect(t.errors).toEqual([]);
		const state = t.flow.snapshot();
		expect(state.bindToken).toBe("bind-1");
		expect(state.redirecting).toBe(true);
		expect(state.promptVisible).toBe(false);
	});

	it("从授权页返回自动重试成功并清空状态", async () => {
		let attempt = 0;
		const t = setupFlow({
			loginImpl: async (code: string) => {
				attempt++;
				if (attempt === 1) {
					throw notBoundError();
				}
				return { token: `token-${code}` };
			},
		});

		await t.flow.login();
		expect(t.redirects).toEqual(["bind-1"]);

		await t.flow.handleOauthReturn();

		expect(t.getCode).toHaveBeenCalledTimes(2);
		expect(t.successes).toEqual([{ token: "token-code-2" }]);
		expect(t.redirects).toEqual(["bind-1"]);
		const state = t.flow.snapshot();
		expect(state.bindToken).toBe("");
		expect(state.bindTokenAt).toBe(0);
		expect(state.promptVisible).toBe(false);
		expect(state.redirecting).toBe(false);
		expect(state.busy).toBe(false);
		expect(t.bindTokens[t.bindTokens.length - 1]).toBe("");
	});

	it("返回后仍失败：不再自动跳转，进入停留态展示手动按钮", async () => {
		const t = setupFlow({
			loginImpl: async () => Promise.reject(notBoundError({ data: { bindToken: "bind-2" } })),
		});

		await t.flow.login();
		expect(t.redirects).toEqual(["bind-2"]);

		await t.flow.handleOauthReturn();

		// 不循环跳转：仍只有首次一次跳转
		expect(t.redirects).toEqual(["bind-2"]);
		expect(t.successes).toEqual([]);
		expect(t.errors).toEqual([]);
		const state = t.flow.snapshot();
		expect(state.promptVisible).toBe(true);
		expect(state.redirecting).toBe(false);
		expect(state.bindToken).toBe("bind-2");

		// 再次收到返回事件也不会自动跳转
		await t.flow.handleOauthReturn();
		expect(t.redirects).toEqual(["bind-2"]);
		expect(t.flow.snapshot().promptVisible).toBe(true);
	});

	it("重新授权按钮：bindToken 新鲜时复用当前 token 直接跳转", async () => {
		const t = setupFlow({ loginImpl: async () => Promise.reject(notBoundError()) });
		await t.flow.login();
		await t.flow.handleOauthReturn();
		expect(t.flow.snapshot().promptVisible).toBe(true);

		// 时间仍在有效期内（默认 now() 恒 0）
		await t.flow.reauthorize();

		expect(t.redirects).toEqual(["bind-1", "bind-1"]);
		expect(t.loginQywx).toHaveBeenCalledTimes(2); // 重新授权未额外请求登录接口
		const state = t.flow.snapshot();
		expect(state.promptVisible).toBe(false);
		expect(state.redirecting).toBe(true);
	});

	it("重新授权按钮：bindToken 过期时先重新走 qywxLogin 取新 bindToken 再跳转", async () => {
		let attempt = 0;
		const t = setupFlow({
			loginImpl: async () => {
				attempt++;
				return Promise.reject(
					notBoundError({ data: { bindToken: `bind-${attempt}` } })
				);
			},
		});
		await t.flow.login();
		await t.flow.handleOauthReturn();
		expect(t.redirects).toEqual(["bind-1"]);

		// 超过服务端有效期（10 分钟）后点重新授权
		t.setClock(QYWX_BIND_TOKEN_TTL_MS + 1);
		await t.flow.reauthorize();

		expect(t.loginQywx).toHaveBeenCalledTimes(3);
		expect(t.redirects).toEqual(["bind-1", "bind-3"]);
		expect(t.flow.snapshot().bindToken).toBe("bind-3");
		expect(t.flow.snapshot().redirecting).toBe(true);
	});

	it("wx-fallback 仅回调 onLegacyFallback 进入引导，不自动触发二次登录", async () => {
		const t = setupFlow({
			loginImpl: async () =>
				Promise.reject(notBoundError({ data: { bindToken: "bind-old", oauthEnabled: false } })),
		});
		await t.flow.login();

		// 只回调 onLegacyFallback 更新引导状态，不触发成功/错误/授权跳转或二次 qywx 登录
		expect(t.legacy).toEqual(["bind-old"]);
		expect(t.successes).toEqual([]);
		expect(t.errors).toEqual([]);
		expect(t.redirects).toEqual([]);
		expect(t.getCode).toHaveBeenCalledTimes(1);
		expect(t.loginQywx).toHaveBeenCalledTimes(1);
		const state = t.flow.snapshot();
		expect(state.promptVisible).toBe(false);
		expect(state.redirecting).toBe(false);
		expect(state.busy).toBe(false);
	});

	it("oauthEnabled=false：保持旧行为，回落微信登录（onLegacyFallback）", async () => {
		const t = setupFlow({
			loginImpl: async () =>
				Promise.reject(notBoundError({ data: { bindToken: "bind-old", oauthEnabled: false } })),
		});
		await t.flow.login();

		expect(t.redirects).toEqual([]);
		expect(t.legacy).toEqual(["bind-old"]);
		expect(t.flow.snapshot().bindToken).toBe("bind-old");
		expect(t.flow.snapshot().promptVisible).toBe(false);
		expect(t.flow.snapshot().redirecting).toBe(false);
	});

	it("oauthEnabled 缺省：向后兼容旧服务端，同样回落微信登录", async () => {
		const t = setupFlow({
			loginImpl: async () => {
				const err: any = notBoundError();
				delete err.data.oauthEnabled;
				throw err;
			},
		});
		await t.flow.login();

		expect(t.redirects).toEqual([]);
		expect(t.legacy).toEqual(["bind-1"]);
	});

	it("oauthEnabled=true 但非企微环境：不跳授权页，回落微信登录", async () => {
		const t = setupFlow({
			inWorkEnv: false,
			loginImpl: async () => Promise.reject(notBoundError()),
		});
		await t.flow.login();

		expect(t.redirects).toEqual([]);
		expect(t.legacy).toEqual(["bind-1"]);
	});

	it("未绑定以外的失败：展示错误提示，不跳转不回落", async () => {
		const t = setupFlow({
			loginImpl: async () => Promise.reject({ message: "企业微信登录不可用" }),
		});
		await t.flow.login();

		expect(t.errors).toEqual(["企业微信登录不可用"]);
		expect(t.redirects).toEqual([]);
		expect(t.legacy).toEqual([]);
		expect(t.flow.snapshot().promptVisible).toBe(false);
	});

	it("成功登录后清空 bindToken 与相关状态", async () => {
		const t = setupFlow({
			loginImpl: async () => Promise.reject(notBoundError({ data: { oauthEnabled: false } })),
		});
		// 先进入旧回落，保存 bindToken
		await t.flow.login();
		expect(t.flow.snapshot().bindToken).toBe("bind-1");

		// 之后点击重新授权（过期）走登录并成功
		t.setClock(QYWX_BIND_TOKEN_TTL_MS + 1);
		t.loginQywx.mockImplementationOnce(async () => ({ token: "ok" }));
		await t.flow.reauthorize();

		expect(t.successes).toEqual([{ token: "ok" }]);
		const state = t.flow.snapshot();
		expect(state.bindToken).toBe("");
		expect(state.bindTokenAt).toBe(0);
		expect(state.promptVisible).toBe(false);
		expect(state.redirecting).toBe(false);
		expect(t.bindTokens[t.bindTokens.length - 1]).toBe("");
	});
});

describe("企微登录并发获取普通微信 code（wxCode）", () => {
	it("login 并发取企微 code 与微信 code，并透传 wxCode 给 loginQywx", async () => {
		const order: string[] = [];
		const t = setupFlow({
			getCode: async () => {
				order.push("qy-code-start");
				await new Promise((r) => setTimeout(r, 0));
				order.push("qy-code-end");
				return "qy-code-1";
			},
			getWxCode: async () => {
				order.push("wx-code-start");
				await new Promise((r) => setTimeout(r, 0));
				order.push("wx-code-end");
				return "  wx-code-1  ";
			},
			loginImpl: async () => ({ token: "ok" }),
		});
		await t.flow.login();
		// 并发发起：两个 code 的 start 都先于任一个 end
		expect(order.slice(0, 2).sort()).toEqual(["qy-code-start", "wx-code-start"]);
		expect(t.loginQywx).toHaveBeenCalledWith("qy-code-1", "wx-code-1");
		expect(t.successes).toEqual([{ token: "ok" }]);
	});

	it("wxCode 获取失败或返回空串不阻断企微登录（wxCode 为 undefined）", async () => {
		const fail = setupFlow({
			getWxCode: async () => {
				throw new Error("uni.login:fail");
			},
			loginImpl: async () => ({ token: "ok-fail" }),
		});
		await fail.flow.login();
		expect(fail.loginQywx).toHaveBeenCalledWith("code-1", undefined);
		expect(fail.successes).toEqual([{ token: "ok-fail" }]);
		expect(fail.errors).toEqual([]);
		// 登录成功 clear() 后 wxNotBound 复位
		expect(fail.flow.snapshot().wxNotBound).toBe(false);

		const empty = setupFlow({
			getWxCode: async () => "   ",
			loginImpl: async () => ({ token: "ok-empty" }),
		});
		await empty.flow.login();
		expect(empty.loginQywx).toHaveBeenCalledWith("code-1", undefined);
		expect(empty.successes).toEqual([{ token: "ok-empty" }]);
		expect(empty.flow.snapshot().wxNotBound).toBe(false);
	});

	it("未注入 getWxCode 时保持旧调用兼容（wxCode 为 undefined）", async () => {
		const t = setupFlow({ loginImpl: async () => ({ token: "ok" }) });
		await t.flow.login();
		expect(t.loginQywx).toHaveBeenCalledWith("code-1", undefined);
		expect(t.flow.snapshot().wxNotBound).toBe(false);
	});
});

describe("企微成员未绑定个人微信（wx.login 失败）", () => {
	it("wx.login 抛错/返回空串：记下 wxNotBound，仍以 wxCode undefined 继续企微登录", async () => {
		for (const getWxCode of [
			async () => {
				throw new Error("login:fail not bound");
			},
			async () => "",
			async () => undefined as any,
		]) {
			const t = setupFlow({
				getWxCode,
				loginImpl: async () => Promise.reject(notBoundError()),
			});
			await t.flow.login();
			expect(t.loginQywx).toHaveBeenCalledWith("code-1", undefined);
			// oauth 可用时行为不变：仍自动跳授权页
			expect(t.redirects).toEqual(["bind-1"]);
			expect(t.legacy).toEqual([]);
			expect(t.flow.snapshot().wxNotBound).toBe(true);
		}
	});

	it("授权页返回后仍未匹配 + wxNotBound：进入停留态（页面据此隐藏微信登录按钮）", async () => {
		const t = setupFlow({
			getWxCode: async () => {
				throw new Error("login:fail");
			},
			loginImpl: async () => Promise.reject(notBoundError()),
		});
		await t.flow.login();
		expect(t.redirects).toEqual(["bind-1"]);

		await t.flow.handleOauthReturn();
		const state = t.flow.snapshot();
		expect(state.promptVisible).toBe(true);
		expect(state.wxNotBound).toBe(true);
		expect(t.redirects).toEqual(["bind-1"]);
		expect(t.legacy).toEqual([]);
	});

	it("oauth 不可用 + wxNotBound：走账号登录引导（onLegacyFallback meta.wxNotBound=true），不回落微信登录", async () => {
		const t = setupFlow({
			getWxCode: async () => "",
			loginImpl: async () =>
				Promise.reject(notBoundError({ data: { bindToken: "bind-old", oauthEnabled: false } })),
		});
		await t.flow.login();

		expect(t.redirects).toEqual([]);
		expect(t.legacy).toEqual(["bind-old"]);
		expect(t.legacyMetas).toEqual([{ wxNotBound: true }]);
		expect(t.successes).toEqual([]);
		expect(t.errors).toEqual([]);
		const state = t.flow.snapshot();
		expect(state.wxNotBound).toBe(true);
		expect(state.promptVisible).toBe(false);
		expect(state.redirecting).toBe(false);
	});

	it("oauth 不可用但已绑定微信：保持旧 wx-fallback（meta.wxNotBound=false）", async () => {
		const t = setupFlow({
			getWxCode: async () => "wx-code-1",
			loginImpl: async () =>
				Promise.reject(notBoundError({ data: { bindToken: "bind-old", oauthEnabled: false } })),
		});
		await t.flow.login();

		expect(t.loginQywx).toHaveBeenCalledWith("code-1", "wx-code-1");
		expect(t.legacyMetas).toEqual([{ wxNotBound: false }]);
		expect(t.flow.snapshot().wxNotBound).toBe(false);
	});

	it("登录成功后 wxNotBound 复位，之后未绑定时重新探测并按新结果判定", async () => {
		let attempt = 0;
		const t = setupFlow({
			getWxCode: async () => {
				throw new Error("login:fail");
			},
			loginImpl: async () => {
				attempt++;
				if (attempt === 1) {
					return Promise.reject(
						notBoundError({ data: { bindToken: "bind-old", oauthEnabled: false } })
					);
				}
				return { token: "ok" };
			},
		});
		await t.flow.login();
		expect(t.flow.snapshot().wxNotBound).toBe(true);

		// 重新授权按钮触发再次登录并成功 → wxNotBound 复位
		t.setClock(QYWX_BIND_TOKEN_TTL_MS + 1);
		await t.flow.reauthorize();
		expect(t.successes).toEqual([{ token: "ok" }]);
		expect(t.flow.snapshot().wxNotBound).toBe(false);
	});

	it("未注入 getWxCode 时不置 wxNotBound，保持旧回落", async () => {
		const t = setupFlow({
			loginImpl: async () =>
				Promise.reject(notBoundError({ data: { bindToken: "bind-old", oauthEnabled: false } })),
		});
		await t.flow.login();
		expect(t.legacyMetas).toEqual([{ wxNotBound: false }]);
		expect(t.flow.snapshot().wxNotBound).toBe(false);
	});
});
