import { createRouter, createWebHistory } from 'vue-router';
import HomeView from './views/HomeView.vue';
import RoomView from './views/RoomView.vue';

export const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/', name: 'home', component: HomeView },
    { path: '/r/:code', name: 'invite', component: HomeView, props: true },
    { path: '/room/:code', name: 'room', component: RoomView, props: true },
    { path: '/:rest(.*)*', redirect: '/' },
  ],
});

/** Invitation links of the old site looked like /#ABCD. */
router.beforeEach((to) => {
  const code = /^#([A-Za-z0-9]{4})$/.exec(to.hash)?.[1];
  if (to.path === '/' && code) return { name: 'invite', params: { code: code.toUpperCase() } };
});
