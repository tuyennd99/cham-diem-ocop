// Run from repository root with the bundled Playwright module on NODE_PATH.
// Uses intercepted fixture APIs only; no real account or database writes.
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const fixturePath = path.resolve('apps/web/test/ui-a11y-density.check.cjs');
const fixtureModule = new Module(fixturePath, module);
fixtureModule.filename = fixturePath;
fixtureModule.paths = Module._nodeModulePaths(path.dirname(fixturePath));
const fixtureSource = fs.readFileSync(fixturePath, 'utf8').split('async function main()')[0];
fixtureModule._compile(fixtureSource + '\nmodule.exports = {makeSession, installApiFixtures};', fixturePath);
const {makeSession, installApiFixtures} = fixtureModule.exports;
const {chromium} = require('playwright');
const out = path.resolve('docs/verification/admin-users-audit-2026-12-06');
fs.mkdirSync(out, {recursive:true});

(async () => {
  const browser = await chromium.launch({channel:'msedge', headless:true});
  const context = await browser.newContext({viewport:{width:1648,height:902}});
  await context.addInitScript(session => localStorage.setItem('ocop-session',JSON.stringify(session)),makeSession('ADMIN'));
  await installApiFixtures(context);
  // Extend existing fixture data with long Vietnamese labels and effective permissions.
  await context.route('**/api/admin/users?*', async route => {
    const session = makeSession('ADMIN');
    const user = {...session.user, isActive:true, createdAt:'2026-12-06T00:00:00Z'};
    user.roles.push({id:'role-judge',code:'JUDGE',name:'Giám khảo',isSystem:true,isActive:true,permissions:['PRODUCT_SCORE']});
    user.organizationUnit.name = 'Sở Văn hóa, Thể thao và Du lịch';
    await route.fulfill({json:{data:[
      {...user,id:'audit-admin',fullName:'Quản trị kiêm Giám khảo (Quản trị + Giám khảo)'},
      {...user,id:'audit-owner',kind:'REGISTRANT',fullName:'Hợp tác xã Thủy sản Sinh thái Rạch Gốc',roles:[],organizationUnitId:null,organizationUnit:null}
    ],meta:{page:1,limit:20,total:2,totalPages:1}}});
  });
  const page = await context.newPage();
  const errors=[]; page.on('pageerror',e=>errors.push(e.message));
  const metrics=[];
  for (const width of [1648,768,414,375,320]) {
    await page.setViewportSize({width,height:902});
    for (const tab of ['users','roles','units']) {
      await page.goto(`http://localhost:5173/admin/users?tab=${tab}`,{waitUntil:'networkidle'});
      await page.locator('table').waitFor();
      await page.evaluate(()=>document.fonts.ready);
      const result=await page.evaluate(()=>{
        const visible=e=>e.getBoundingClientRect().width>0 && e.getBoundingClientRect().height>0;
        const table=document.querySelector('table');
        const wrap=table.closest('.table-wrap');
        const region=table.closest('[role=region]');
        const badges=[...table.querySelectorAll('[data-slot=badge]')].map(e=>({text:e.textContent,width:Math.round(e.getBoundingClientRect().width),height:Math.round(e.getBoundingClientRect().height)}));
        const controls=[...document.querySelectorAll('main button,main input')].filter(visible).map(e=>({text:e.textContent?.trim() || e.getAttribute('aria-label') || e.id,width:Math.round(e.getBoundingClientRect().width),height:Math.round(e.getBoundingClientRect().height)}));
        return {rootWidth:document.documentElement.clientWidth,scrollWidth:document.documentElement.scrollWidth,
          tableWidth:Math.round(table.getBoundingClientRect().width),wrapWidth:wrap.clientWidth,wrapScrollWidth:wrap.scrollWidth,
          scrollHint:!!document.querySelector('.admin-table-scroll-hint'),regionTabIndex:region.tabIndex,wrapTabIndex:wrap.tabIndex,
          rowHeaders:table.querySelectorAll('tbody th[scope=row]').length,
          sortHeaders:[...table.querySelectorAll('thead th')].filter(e=>e.querySelector('button')).map(e=>({text:e.textContent,ariaSort:e.getAttribute('aria-sort')})),
          badges,smallControls:controls.filter(e=>e.height<44 || e.width<44),
          navClipped:[...document.querySelectorAll('.application-sidebar nav a span')].filter(visible).filter(e=>e.scrollWidth>e.clientWidth).map(e=>e.textContent),
          headings:[...document.querySelectorAll('.admin-page-heading')].map(e=>({height:Math.round(e.getBoundingClientRect().height),firstChildHeight:Math.round(e.firstElementChild.getBoundingClientRect().height),direction:getComputedStyle(e).flexDirection,basis:getComputedStyle(e.firstElementChild).flexBasis})),
          font:getComputedStyle(document.body).fontFamily};
      });
      metrics.push({width,tab,...result});
      if(width===1648 || width===320) await page.screenshot({path:path.join(out,`${tab}-${width}.png`),fullPage:true});
      if(width===320) {
        await page.locator('[role=region]').focus();
        await page.keyboard.press('ArrowRight');
        await page.waitForTimeout(250);
        metrics.at(-1).keyboardScroll=await page.evaluate(()=>({outer:document.querySelector('table').closest('[role=region]').scrollLeft,inner:document.querySelector('table').closest('.table-wrap').scrollLeft,active:document.activeElement.getAttribute('aria-label')}));
      }
    }
  }
  await page.setViewportSize({width:1648,height:902});
  await page.goto('http://localhost:5173/admin/users?tab=users',{waitUntil:'networkidle'});
  await page.locator('thead button').first().click();
  const sorted=await page.locator('thead th').first().getAttribute('aria-sort');
  await page.setViewportSize({width:320,height:902});
  const scrollExperiment=[];
  for(const tab of ['users','roles','units']) {
    await page.goto(`http://localhost:5173/admin/users?tab=${tab}`,{waitUntil:'networkidle'});
    await page.evaluate(()=>{const inner=document.querySelector('table').closest('.table-wrap'); inner.tabIndex=0; inner.focus();});
    await page.keyboard.press('ArrowRight');
    await page.waitForTimeout(250);
    scrollExperiment.push({tab,scrollLeft:await page.locator('.table-wrap').evaluate(e=>e.scrollLeft)});
  }
  fs.writeFileSync(path.join(out,'metrics.json'),JSON.stringify({engine:await browser.version(),mockApi:true,errors,sortedAriaSort:sorted,scrollExperiment,metrics},null,2));
  console.log(JSON.stringify({engine:await browser.version(),errors,sortedAriaSort:sorted,checks:metrics.map(x=>({width:x.width,tab:x.tab,overflow:x.scrollWidth>x.rootWidth,table:x.tableWidth,viewport:x.wrapWidth,smallControls:x.smallControls.length,keyboardScroll:x.keyboardScroll}))},null,2));
  await browser.close();
})().catch(e=>{console.error(e);process.exitCode=1});
