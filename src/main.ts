import { registerSW } from 'virtual:pwa-register'
import { createPinia } from 'pinia'
import { createApp } from 'vue'
import App from '@/App.vue'
import '@/style.css'

if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  registerSW({ immediate: true })
}

const app = createApp(App)
app.use(createPinia())
app.mount('#app')
