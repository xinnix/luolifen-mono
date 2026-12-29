import { service } from "./index";
import { isExperienceActive } from "/@/mock/experience/state";
import { experienceLegacyRequest } from "./experience";

/**
 * 员工端企微会话刷新接口（mono 员工路由 POST /app/staff/qywx/session）。
 *
 * 走员工 token（request.ts 自动带 AuthorizationStaff），不经商城会话。
 * 注意：url 不能写前导斜杠——base.ts 无条件 `baseUrl + "/" + url`，
 * 手写 /app/... 会拼成 //app/... 双斜杠 404（见 staff-guide.ts / mall.ts 先例）。
 * request.ts 在 code===1000 时 resolve 的是 data；失败 reject { message, code, status }。
 */
export const STAFF_QYWX_SESSION_PATH = "app/staff/qywx/session";

export interface StaffQywxSessionResponse {
	ok: boolean;
	userid?: string;
}

/** 把 wx.qy.login 的 code 送服务端换 session_key（建立/刷新企微小程序会话） */
export async function staffQywxRefreshSession(
	code: string
): Promise<StaffQywxSessionResponse> {
	const payload = { code };
	const raw: any = isExperienceActive()
		? await experienceLegacyRequest(STAFF_QYWX_SESSION_PATH, payload, "POST")
		: await service.request({
				url: STAFF_QYWX_SESSION_PATH,
				method: "POST",
				data: payload,
			});
	const body = raw && typeof raw === "object" ? raw : {};
	return {
		ok: body.ok !== false,
		userid:
			typeof body.userid === "string" && body.userid.trim()
				? body.userid.trim()
				: undefined,
	};
}
