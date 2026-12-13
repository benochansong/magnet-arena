import { defineConfig } from '@playwright/test';
const executablePath=process.env.CHROMIUM_EXECUTABLE||undefined;
export default defineConfig({
  testDir:'./tests',testMatch:'**/*.spec.js',workers:1,timeout:45000,
  expect:{timeout:12000},
  use:{
    browserName:'chromium',headless:true,viewport:{width:1280,height:800},
    baseURL:'http://127.0.0.1:4177',
    launchOptions:{executablePath,args:process.env.ARENA_GPU==='1'?[]:['--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']},
  },
  webServer:{command:'npm run dev -- --port 4177 --strictPort --bypass-lock',url:'http://127.0.0.1:4177',timeout:30000,reuseExistingServer:false},
});
