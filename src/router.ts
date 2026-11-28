import { createRouter, createWebHashHistory } from 'vue-router'
import HomeView from './views/HomeView.vue'
import SoftwareView from './views/SoftwareView.vue'
import SoftwareDetailView from './views/SoftwareDetailView.vue'
import AccountDetailView from './views/AccountDetailView.vue'
import RelationsView from './views/RelationsView.vue'
import TodosView from './views/TodosView.vue'
import MeView from './views/MeView.vue'
import VaultView from './views/VaultView.vue'

const router = createRouter({
  history: createWebHashHistory(),
  routes: [
    { path: '/', name: 'home', component: HomeView, meta: { title: '首页' } },
    { path: '/software', name: 'software', component: SoftwareView, meta: { title: '软件' } },
    { path: '/software/:id', name: 'software-detail', component: SoftwareDetailView, meta: { title: '软件详情' } },
    { path: '/account/:id', name: 'account-detail', component: AccountDetailView, meta: { title: '账号详情' } },
    { path: '/relations', name: 'relations', component: RelationsView, meta: { title: '关系' } },
    { path: '/todos', name: 'todos', component: TodosView, meta: { title: '待办' } },
    { path: '/me', name: 'me', component: MeView, meta: { title: '我的' } },
    { path: '/vault', name: 'vault', component: VaultView, meta: { title: '保险库', hideNav: true } },
    { path: '/:pathMatch(.*)*', redirect: '/' }
  ]
})

router.afterEach((to) => {
  document.title = to.meta.title ? `${String(to.meta.title)} · Account Atlas` : 'Account Atlas'
})

export default router
