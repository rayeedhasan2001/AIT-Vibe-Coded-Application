// Optional: start the app, install Playwright and Chromium, then run node test/browser.cjs.
const {chromium}=require('playwright');const assert=require('node:assert/strict');
(async()=>{const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox','--disable-dev-shm-usage']});
try{
const staff=await browser.newContext({viewport:{width:1360,height:900}}),g=await browser.newContext({viewport:{width:390,height:844}}),p=await staff.newPage(),b=await g.newPage();
let errors=[];for(const page of [p,b])page.on('pageerror',e=>errors.push(e.message));
await p.goto(process.env.DESK_TEST_URL||'http://localhost:3000');await p.getByText('Mira Vale · Walk-in',{exact:true}).waitFor();
const href=await p.locator('#publicLink').getAttribute('href');await b.goto(new URL(href,p.url()).href);await b.locator('.row').first().waitFor();assert.equal(await b.locator('#formPanel').isVisible(),false);assert.ok(!(await b.locator('body').innerText()).includes('Mira Vale'));

await p.getByLabel('Guest name').fill('Test Fern');await p.getByRole('button',{name:'Add to queue'}).click();await p.getByText('Test Fern',{exact:true}).waitFor();await b.getByText('A-105',{exact:true}).waitFor({timeout:15000});
await p.locator('#action').click();await p.getByRole('button',{name:'Call next'}).waitFor();await p.locator('#action').click();await p.waitForFunction(()=>document.querySelector('#current').textContent==='A-102');await b.waitForFunction(()=>document.querySelector('#current').textContent==='A-102',{},{timeout:15000});
await p.getByRole('radio',{name:'Appointment',exact:true}).check();await p.getByLabel('Guest name').fill('Test Birch');const when=new Date(Date.now()+3600000);when.setMinutes(when.getMinutes()-when.getTimezoneOffset());await p.locator('#slot').fill(when.toISOString().slice(0,16));await p.locator('#submit').click();const row=p.locator('.row').filter({hasText:'Test Birch'});await row.getByRole('button',{name:'Check in'}).click();await row.getByText('Appointment · Upcoming').waitFor();
await p.reload();await p.getByText('Test Birch',{exact:true}).waitFor();
assert.equal(await b.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);await p.setViewportSize({width:360,height:800});assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);assert.deepEqual(errors,[]);console.log('PASS: independent browser sync, fictional names hidden, both booking types, check-in, finish/call, reload, two mobile widths, no browser errors');
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exit(1)});
