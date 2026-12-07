/**
 * 员工端演示层开关（编译期常量，默认关闭）。
 *
 * 构建时由 vite.config.ts 的 VITE_STAFF_MOCK=1 注入 __MOCK__。
 * 产线包里这个值是 false，页面走 /api/staff 真接口；/@/mock/* 只在
 * VITE_STAFF_MOCK=1 时由动态 import 加载，角色切换不会进入产线渲染路径。
 */
export const MOCK = __MOCK__;
