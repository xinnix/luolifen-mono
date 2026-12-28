/**
 * staffapp 员工端用户信息补充字段：
 * GET /app/staff/info/person 返回 staff_staff 全字段（含 qywxUserId），
 * User.Info 默认继承 Eps.UserInfoEntity，这里补充员工行字段类型。
 */
import "../cool/types";

declare module "../cool/types" {
	namespace User {
		interface Info {
			/** 企业微信 userid（staff_staff.qywxUserId，未绑定为空/缺省） */
			qywxUserId?: string;
		}
	}
}
