const {spawnSync,spawn}=require('node:child_process');
for(const key of ['FIREBASE_AUTH_EMULATOR_HOST','FIRESTORE_EMULATOR_HOST','FIREBASE_STORAGE_EMULATOR_HOST'])if(!process.env[key]){console.error(`Missing ${key}. Run the suite through npm run test:firebase.`);process.exit(1);}
const env={...process.env,NEXT_DIST_DIR:'.next-verify',APP_URL:'http://localhost:3100',COOKIE_SECURE:'false',FIREBASE_PROJECT_ID:'demo-fablab',FIREBASE_WEB_API_KEY:'demo-key',FIREBASE_STORAGE_BUCKET:'demo-fablab.appspot.com',ADMIN_EMAILS:'staff@example.test',ADMIN_EMAIL:'staff@example.test',ADMIN_PASSWORD:'Test-staff-password-2026'};
const result=spawnSync(process.execPath,['scripts/create-admin.cjs'],{env,stdio:'inherit'});if(result.status)process.exit(result.status);
const server=spawn(process.execPath,['node_modules/next/dist/bin/next','start','-p','3100'],{env,stdio:'inherit'});
process.on('SIGTERM',()=>server.kill());process.on('SIGINT',()=>server.kill());server.on('exit',code=>process.exit(code || 0));
