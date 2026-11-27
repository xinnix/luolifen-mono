import { type ModuleConfig } from '/@/cool';

export default (): ModuleConfig => {
	return {
		views: [
			{
				path: '/dealer/detail/:id',
				meta: {
					label: '经销商详情'
				},
				component: () => import('./views/dealerDetail.vue')
			}
		]
	};
};
