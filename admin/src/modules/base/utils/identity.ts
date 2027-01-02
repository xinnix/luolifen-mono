import { router } from '/@/cool';
import { useBase } from '/$/base';

/**
 * 统一身份 P1（后台）：
 * 登录/选身份后写用户态，并给出下一步路由；
 * 登录态就绪后触发 hasToken 事件（加载用户信息/菜单）并回首页。
 */

export const PASSWORD_CHANGE_REQUIRED = 'PASSWORD_CHANGE_REQUIRED';
export const IDENTITY_SELECT_REQUIRED = 'IDENTITY_SELECT_REQUIRED';

export interface LoginIdentity {
	id: number;
	identityType: string;
	label: string;
	dealerId: number;
	dealerName: string;
	brandId: number;
	brandName: string;
	roleId: number | null;
	roleName: string;
	isDefault?: boolean;
	isCurrent?: boolean;
}

/** 身份展示名：label 优先，其次角色名/身份类型 */
export function identityLabel(item: any): string {
	if (!item) {
		return '';
	}

	return item.label || item.roleName || item.identityType || '';
}

/** 登录/选身份接口返回后写入用户态，返回下一步路由 */
export function applyLoginResult(res: any): string {
	const { user } = useBase();

	if (Array.isArray(res?.identities)) {
		user.setIdentities(res.identities);
	}

	if (res?.identity) {
		user.setIdentity(res.identity);

		// 选身份接口不返回 identities：同步更新列表的 isCurrent
		if (Array.isArray(res?.identities) && res.identities.length === 0) {
			user.setIdentities([
				{
					...res.identity,
					isCurrent: true
				}
			]);
		}
	} else if (Array.isArray(res?.identities)) {
		user.setIdentity(null);
	}

	return nextRouteAfterLogin(res);
}

/** 登录后下一步路由 */
export function nextRouteAfterLogin(res: any): string {
	if (res?.mustChangePassword) {
		return '/change-password';
	}

	if (res?.identity) {
		return '/';
	}

	if ((res?.identities?.length || 0) > 1) {
		return '/select-identity';
	}

	return '/';
}

/** 登录态就绪：触发 token 事件（加载用户信息/菜单）并进入首页 */
export async function enterAfterLogin() {
	const { app, user, menu, process } = useBase();

	if (app.events.hasToken.length > 0) {
		await Promise.all(app.events.hasToken.map((e: any) => e()));
	} else {
		await Promise.all([user.get(), menu.get()]);
	}

	process.clear();
	router.push('/');
}
