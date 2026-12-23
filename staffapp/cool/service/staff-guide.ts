import { service } from "./index";
import { isExperienceActive } from "/@/mock/experience/state";
import { experienceLegacyRequest } from "./experience";

/**
 * 美导巡店签到接口（item 103，mono 员工端路由 /app/staff/guide/*）。
 *
 * 走员工 token（request.ts 自动带 AuthorizationStaff），不经商城会话。
 * 范围全部由服务端从员工 token 解析：仅美导身份可调，非美导报错。
 * 注意：url 不能写前导斜杠——base.ts 无条件 `baseUrl + "/" + url`，
 * 手写 /app/... 会拼成 //app/... 双斜杠 404（见 mall.ts issueTicket 先例）。
 * request.ts 在 code===1000 时 resolve 的是 data；失败 reject { message, code, status }。
 */

export interface StaffGuideInfo {
	id: number;
	name: string;
	guideCode: string;
}

export interface StaffGuideStore {
	storeId: number;
	name: string;
	address: string;
	dealerId: number;
	dealerName: string;
	checkedToday: boolean;
	lastVisitAt: string | null;
}

export interface StaffGuideStoreList {
	guide: StaffGuideInfo;
	stores: StaffGuideStore[];
}

export interface StaffGuideCheckinInput {
	storeId: number;
	latitude: number;
	longitude: number;
}

export interface StaffGuideCheckinResult {
	id: number;
	guideId: number;
	storeId: number;
	storeName: string;
	visitDate: string;
	visitedAt: string;
	distanceMeters: number;
	idempotent: boolean;
}

export interface StaffGuideVisit {
	storeId: number;
	storeName: string;
	visitDate: string;
	visitedAt: string;
}

export interface StaffGuideVisits {
	days: number;
	items: StaffGuideVisit[];
}

function numOf(value: any): number {
	const n = Number(value);
	return Number.isFinite(n) ? n : 0;
}

function strOf(value: any): string {
	return value === null || value === undefined ? "" : String(value);
}

function nullableStr(value: any): string | null {
	const s = strOf(value).trim();
	return s ? s : null;
}

function normalizeGuideStore(raw: any): StaffGuideStore | null {
	if (!raw || typeof raw !== "object") return null;
	const storeId = Number(raw.storeId);
	if (!Number.isFinite(storeId)) return null;
	return {
		storeId,
		name: strOf(raw.name) || "未命名门店",
		address: strOf(raw.address).trim(),
		dealerId: numOf(raw.dealerId),
		dealerName: strOf(raw.dealerName).trim(),
		checkedToday: raw.checkedToday === true,
		lastVisitAt: nullableStr(raw.lastVisitAt),
	};
}

function normalizeGuideVisit(raw: any): StaffGuideVisit | null {
	if (!raw || typeof raw !== "object") return null;
	const storeName = strOf(raw.storeName).trim();
	const visitedAt = strOf(raw.visitedAt).trim();
	const visitDate = strOf(raw.visitDate).trim();
	if (!storeName && !visitedAt && !visitDate) return null;
	return {
		storeId: numOf(raw.storeId),
		storeName: storeName || "未命名门店",
		visitDate: visitDate || visitedAt.slice(0, 10),
		visitedAt: visitedAt || visitDate,
	};
}

/** 美导下辖门店列表（含今日签到状态）；非美导身份/失败抛错由页面处理。 */
export async function staffGuideStores(): Promise<StaffGuideStoreList> {
	const raw: any = isExperienceActive()
		? await experienceLegacyRequest("app/staff/guide/stores", {}, "GET")
		: await service.request({
				url: "app/staff/guide/stores",
				method: "GET",
				params: {},
			});
	const body = raw && typeof raw === "object" ? raw : {};
	const guideRaw = body.guide && typeof body.guide === "object" ? body.guide : {};
	return {
		guide: {
			id: numOf(guideRaw.id),
			name: strOf(guideRaw.name),
			guideCode: strOf(guideRaw.guideCode),
		},
		stores: (Array.isArray(body.stores) ? body.stores : [])
			.map(normalizeGuideStore)
			.filter((s: StaffGuideStore | null): s is StaffGuideStore => !!s),
	};
}

/** 门店定位签到；重复签到由服务端幂等返回 idempotent=true。 */
export async function staffGuideCheckin(
	input: StaffGuideCheckinInput
): Promise<StaffGuideCheckinResult> {
	const payload = {
		storeId: input.storeId,
		latitude: input.latitude,
		longitude: input.longitude,
	};
	const raw: any = isExperienceActive()
		? await experienceLegacyRequest("app/staff/guide/checkin", payload, "POST")
		: await service.request({
				url: "app/staff/guide/checkin",
				method: "POST",
				data: payload,
			});
	const body = raw && typeof raw === "object" ? raw : {};
	return {
		id: numOf(body.id),
		guideId: numOf(body.guideId),
		storeId: numOf(body.storeId),
		storeName: strOf(body.storeName),
		visitDate: strOf(body.visitDate),
		visitedAt: strOf(body.visitedAt),
		distanceMeters: numOf(body.distanceMeters),
		idempotent: body.idempotent === true,
	};
}

/** 近 N 天签到记录（缺省 30 天）。 */
export async function staffGuideVisits(days = 30): Promise<StaffGuideVisits> {
	const d = Math.min(Math.max(Math.round(Number(days)) || 30, 1), 90);
	const raw: any = isExperienceActive()
		? await experienceLegacyRequest("app/staff/guide/visits", { days: d }, "GET")
		: await service.request({
				url: "app/staff/guide/visits",
				method: "GET",
				params: { days: d },
			});
	const body = raw && typeof raw === "object" ? raw : {};
	return {
		days: Number.isFinite(Number(body.days)) ? Number(body.days) : d,
		items: (Array.isArray(body.items) ? body.items : [])
			.map(normalizeGuideVisit)
			.filter((v: StaffGuideVisit | null): v is StaffGuideVisit => !!v),
	};
}

/** 签到/列表错误文案：服务端中文 message 原样透出，网络类错误转友好提示。 */
export function staffGuideErrorMessage(err: any): string {
	const message = String(err?.message || "").trim();
	if (
		err?.type === "network" ||
		/^request:fail|timeout|网络|Failed to fetch/i.test(message)
	) {
		return "网络异常，请检查网络后重试";
	}
	return message || "操作失败，请稍后重试";
}
