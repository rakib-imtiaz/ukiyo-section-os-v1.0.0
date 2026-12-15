import 'dotenv/config';
import path from 'node:path';
import express from 'express';
import { createApiRouter } from './api';
import { beginShopifyAuth, completeShopifyAuth } from './auth';
import { config, validateProductionConfig } from './config';
import { db, flushFactoryState } from './db';
import { createFactoryRouter } from './factory/routes';
import { ensureWorkspaceRoot } from './factory/scaffolder';
import { factoryScheduler } from './factory/scheduler';
import { stopAllPreviews } from './factory/intake';
import { handleLocalMcp, requireLocalMcp } from './browser-mcp';
import { createOnboardingRouter } from './onboarding-routes';
import { normalizeShop, verifyWebhook } from './security';
import { storeTokens } from './shopify';
import { attachTerminal } from './terminal';
import { attachBrowser, browserManager } from './browser';
import { installWsHub } from './ws-hub';
import { resourcePath } from './runtime-paths';
import { buildsBlockedReason, cloudStatus, handleHostMessage, onCloudChange } from './cloud-client';
import { validateHostedConfig } from './hosted/config';
import { mountHostedApi } from './hosted/mount';
import { startBilling } from './hosted/billing';
import { spendLimitWarning } from './hosted/usage';

validateProductionConfig();
validateHostedConfig();
await db.init();

if(config.shopify.legacyShop&&config.shopify.legacyToken){
  const legacy=normalizeShop(config.shopify.legacyShop);
  if(legacy&&!(await db.getShop(legacy)))await storeTokens(legacy,{access_token:config.shopify.legacyToken,scope:config.shopify.scopes});
}

const app=express();
app.disable('x-powered-by');
app.set('trust proxy',1);

app.use((_request,response,next)=>{
  response.setHeader('X-Content-Type-Options','nosniff');
  response.setHeader('Referrer-Policy','strict-origin-when-cross-origin');
  // Chat v2 (2026-12-16): voice input in the chat composer may use the microphone of this site only.
  // The web app's Caddy header (deploy/app) still says microphone=(); it needs the owner's OK.
  response.setHeader('Permissions-Policy','camera=(), microphone=(self), geolocation=()');
  response.setHeader('X-Frame-Options','DENY');
  response.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' data: https://fonts.gstatic.com; img-src 'self' data: https:; connect-src 'self'; frame-src https://www.youtube-nocookie.com; frame-ancestors 'none'; base-uri 'self'; form-action 'self' https://*.myshopify.com");
  next();
});

app.post('/webhooks/app-uninstalled',express.raw({type:'application/json',limit:'1mb'}),async(request,response)=>{
  const body=request.body as Buffer;if(!verifyWebhook(body,request.header('x-shopify-hmac-sha256')??undefined)){response.status(401).end();return;}
  const shop=normalizeShop(request.header('x-shopify-shop-domain'));if(shop)await db.markUninstalled(shop);response.status(200).end();
});
app.post('/webhooks/compliance',express.raw({type:'application/json',limit:'1mb'}),async(request,response)=>{
  const body=request.body as Buffer;if(!verifyWebhook(body,request.header('x-shopify-hmac-sha256')??undefined)){response.status(401).end();return;}
  const shop=normalizeShop(request.header('x-shopify-shop-domain'));const topic=request.header('x-shopify-topic')??'unknown';
  if(shop&&topic==='shop/redact')await db.purgeShop(shop);else if(shop){const record=await db.getShop(shop);await db.audit(record?.id??null,`compliance.${topic}`,'shopify',{});}response.status(200).end();
});

app.use(express.json({limit:'3mb'}));
app.get('/auth/shopify',beginShopifyAuth);
app.get('/auth/shopify/callback',completeShopifyAuth);
app.post('/auth/logout',(request,response)=>{response.clearCookie('vso_session',{path:'/'});response.status(204).end();});

app.get('/api/health',(_request,response)=>{const cloud=cloudStatus();response.json({ok:true,name:'Manasites',version:'1.0.0',database:db.persistent?'postgres':'memory',uptimeSec:Math.round(process.uptime()),cloud:{required:cloud.required,signedIn:cloud.signedIn,offline:cloud.offline}});});
// Setup tutorial video (rendered by Remotion into video/setup-guide/out — gitignored, may be
// absent on fresh clones). sendFile handles Range requests, so seeking works in <video>.
const setupVideoPath=resourcePath('video','setup-guide','out','setup-guide.mp4');
app.get('/api/setup-video',(_request,response)=>{
  response.sendFile(setupVideoPath,(error)=>{if(error&&!response.headersSent)response.status(404).json({error:'The setup video has not been rendered on this machine.'});});
});
if(config.hosted){
  // Hosted mode: sign-in, account-scoped builds and credits only (server/hosted/mount.ts) — no
  // onboarding, workspace, Claude-connection or local-MCP routes on a multi-customer server.
  mountHostedApi(app);
}else{
  app.use('/api',createOnboardingRouter()); // claude/workspace/onboarding — localhost-only, before the session-gated router
  app.use('/api/factory',createFactoryRouter());
  app.use('/api',createApiRouter());
  // Local MCP browser tools — localhost-only, no API key (see browser-mcp.ts).
  const rejectMcpMethod=(_request:express.Request,response:express.Response)=>{response.status(405).json({jsonrpc:'2.0',error:{code:-32000,message:'Method not allowed.'},id:null});};
  app.post('/mcp-local',requireLocalMcp,handleLocalMcp);
  app.get('/mcp-local',rejectMcpMethod);app.delete('/mcp-local',rejectMcpMethod);
}

// The built UI: served in production and by the desktop app (its window loads this server's own
// origin, so every relative /api call, WebSocket and localhost-only check works unchanged).
if(process.env.NODE_ENV==='production'||config.desktop){
  // index.html is checked on every visit (no-cache + ETag), so a deploy shows at once; the hashed
  // bundles under /assets never change under the same name, so they are kept for a year.
  const dist=resourcePath('dist');
  const noCache=(response:express.Response)=>response.setHeader('Cache-Control','no-cache');
  app.use(express.static(dist,{etag:true,setHeaders:(response,file)=>{
    if(/[\\/]assets[\\/]/.test(file))response.setHeader('Cache-Control','public, max-age=31536000, immutable');
    else noCache(response);
  }}));
  app.use((_request,response)=>{noCache(response);response.sendFile(path.join(dist,'index.html'));});
}

app.use((error:unknown,_request:express.Request,response:express.Response,_next:express.NextFunction)=>{
  const message=error instanceof Error?error.message:'Unexpected server error.';if(!config.production)console.error(error);response.status(500).json({error:config.production?'The request could not be completed.':message});
});

if(config.factory.enabled){await ensureWorkspaceRoot();await factoryScheduler.boot();if(config.hosted)startBilling();}
// SEC-12: say it loudly when the service has no daily or no monthly AI spend limit.
if(config.hosted){const warning=await spendLimitWarning().catch(()=>null);if(warning)console.warn(warning);}

const server=app.listen(config.port,config.host,()=>{
  console.log(`Manasites listening on ${config.appUrl} (bound to ${config.host}:${config.port})`);
  process.send?.({type:'ready',port:config.port}); // tells the desktop host the window can open
});
// A busy port must fail loudly with a known exit code: the desktop host retries on another port.
server.on('error',(error:NodeJS.ErrnoException)=>{
  if(error.code==='EADDRINUSE'){console.error(`Port ${config.port} is already in use.`);process.exit(98);}
  throw error;
});
attachTerminal();
attachBrowser();
installWsHub(server);
let shuttingDown=false;
const shutdown=async()=>{
  if(shuttingDown)return;shuttingDown=true;
  server.close();
  if(config.factory.enabled){await stopAllPreviews();await factoryScheduler.shutdown();flushFactoryState();}
  await browserManager.close().catch(()=>{});
  await db.close();process.exit(0);
};
process.on('SIGTERM',shutdown);process.on('SIGINT',shutdown);
// Windows has no SIGTERM for child processes, so the desktop host asks over the IPC channel.
// The same channel carries Manasites Cloud passes from the desktop app's sign-in (cloud-client.ts).
process.on('message',(message)=>{if((message as {type?:string})?.type==='shutdown'){void shutdown();return;}handleHostMessage(message);});
// A fresh pass (back online / signed in) lets builds that waited in the queue start.
onCloudChange(()=>{if(config.factory.enabled&&!buildsBlockedReason())void factoryScheduler.tick();});
process.on('disconnect',()=>void shutdown()); // host gone (crashed or killed) — don't linger
