import {defineConfig} from 'vite'
export default defineConfig({worker:{format:'es'},base:'/muse-web-apps/english-practice/release/',build:{outDir:'release',rollupOptions:{input:'app.html'}}})


