import {defineConfig} from '@playwright/test';
export default defineConfig({
 testDir:'./tests', fullyParallel:false, workers:1,
 use:{baseURL:'http://127.0.0.1:5176',browserName:'chromium',channel:'msedge',viewport:{width:1440,height:1000}},
 webServer:{command:'npm run preview -- --port 5176',url:'http://127.0.0.1:5176',reuseExistingServer:!process.env.CI,timeout:60000},
 reporter:'list',
});

