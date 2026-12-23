import { service } from "./index";
import { isExperienceActive } from "/@/mock/experience/state";
import { experienceLegacyRequest } from "./experience";

/** 体验模式拦截：命中本地分发器，未命中抛错，绝不发真实请求 */
async function guard<T>(path: string, input: any, method = "POST"): Promise<T> {
	if (isExperienceActive()) {
		return (await experienceLegacyRequest(path, input, method)) as T;
	}
	return null as unknown as T;
}

function isExp() {
	return isExperienceActive();
}

/**
 * 员工端接住清单接口(D4,拆分方案 §5.5)。
 *
 * 这些是 mono server 的员工路由(/app/staff/bx/*),走员工 token(AuthorizationStaff),
 * 不经商城会话。范围全部由服务端从员工 token 解析,页面不传门店、美导或美容师 id。
 */

export interface StaffPerformanceResult {
	id: number;
	code: string;
	productName?: string;
	guideId: number;
}

export interface StaffExpert {
	id: number;
	name: string;
	phone: string;
	salerCode: string;
	storeName?: string;
	status: number;
}

export interface StaffCouponVerifyResult {
	id: number;
	status: number;
	usedAt?: string;
	verifyStaffId?: number;
	verifyDealerId?: number;
}

export interface StaffProductManual {
	id: number;
	name: string;
	brandId: number;
	brandName?: string;
	mainImage?: string;
	manual?: string;
}

/** 业绩登记(美导):按码登记,美导身份与门店范围由服务端解析 */
export async function staffAddPerformance(input: {
	code: string;
	latitude?: number;
	longitude?: number;
}): Promise<StaffPerformanceResult> {
	if (isExp()) return guard<StaffPerformanceResult>("app/staff/bx/performance/add", input);
	return (await service.staff.bx.add(input)) as StaffPerformanceResult;
}

/** 激活销售积分(美容师):码须属于本人可领范围,规则与 userapp 旧入口一致 */
export async function staffActivateSalePoints(code: string) {
	if (isExp()) return guard<any>("app/staff/bx/sale-points/activate", { code });
	return await service.staff.bx.activate({ code });
}

/** 存量券到店核销(门店柜台):带核销码,服务端校验门店身份并行锁核销 */
export async function staffVerifyCoupon(input: {
	userCouponId: number;
	verifyCode: string;
}): Promise<StaffCouponVerifyResult> {
	if (isExp()) return guard<StaffCouponVerifyResult>("app/staff/bx/coupon/verify", input);
	return (await service.staff.bx.verify(input)) as StaffCouponVerifyResult;
}

/** 美容师注册(门店):门店由员工范围决定,只传姓名和手机号 */
export async function staffRegisterExpert(input: {
	name: string;
	phone: string;
}): Promise<StaffExpert> {
	if (isExp()) return guard<StaffExpert>("app/staff/bx/expert/register", input);
	return (await service.staff.bx.register(input)) as StaffExpert;
}

/** 产品手册:按产品 id 读取,品牌范围由服务端过滤 */
export async function staffProductManual(productId: number): Promise<StaffProductManual> {
	if (isExp()) return guard<StaffProductManual>("app/staff/bx/product/manual", { productId }, "GET");
	return (await service.staff.bx.manual({ productId })) as StaffProductManual;
}
