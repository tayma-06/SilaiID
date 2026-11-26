/** Existing-record B4 acceptance. Uses a genuine reused try-on, never starts GPU jobs. */
import {test,expect} from '@playwright/test';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';

test('B4 connected workspace, all handoffs, snapshots, CRUD and mobile sheet',async({page,context,request})=>{
 test.skip(process.env.RUN_B4_TESTS!=='1','Prepare permissioned local QA records first. No GPU jobs are started.');
  const root=resolve(process.cwd(),'..'),out=resolve(root,'tmp/b4-qa'),final=resolve(out,'final');await mkdir(out,{recursive:true});await mkdir(final,{recursive:true});

  const stamp=Date.now(),beautyName='Permissioned rose preview '+stamp,lookName='B4 evening combination '+stamp;

 const seed=JSON.parse(await readFile(resolve(out,'session.json'),'utf8'));
 const headers={Authorization:'Bearer '+seed.token},errors:string[]=[],external:string[]=[],inference:string[]=[];
 page.on('pageerror',e=>errors.push(e.message));
 await context.route('**/*',async route=>{
  const url=new URL(route.request().url());
  if(/\/(analyze|start)$/.test(url.pathname)&&route.request().method()==='POST'){inference.push(url.pathname);return route.abort()}
  if(['http:','https:'].includes(url.protocol)&&!['127.0.0.1','localhost'].includes(url.hostname)){external.push(url.hostname);return route.abort()}
  return route.continue();
 });
 await context.addInitScript(data=>{sessionStorage.setItem('silai-token',data.token);sessionStorage.setItem('silai-name',data.name);sessionStorage.setItem('silai-tryon-research','1')},seed);
  await page.goto('/');
  await page.setViewportSize({width:1440,height:900});
  await expect(page.getByText('Private workspace')).toBeVisible({timeout:15000});
  await page.getByRole('button',{name:'Complete My Look',exact:true}).click();
  await expect(page.getByRole('button',{name:'Save complete look',exact:true})).toBeDisabled();
  await page.evaluate(()=>window.scrollTo(0,0));
  await page.screenshot({path:resolve(final,'desktop-empty.png'),animations:'disabled'});
  await page.getByLabel('Saved garment design').selectOption(seed.design_id);
  await page.getByLabel('Garment version').selectOption('1');
  await expect.poll(()=>page.getByAltText('Selected garment photograph').evaluate((image:HTMLImageElement)=>image.naturalWidth),{timeout:15000}).toBeGreaterThan(0);
  await page.evaluate(()=>window.scrollTo(0,0));
  await page.screenshot({path:resolve(final,'desktop-garment.png'),animations:'disabled'});
  await page.getByRole('button',{name:'Beauty Studio',exact:true}).click();

 await page.locator('.beauty-view input[type=file]').setInputFiles(resolve(root,'data/evaluation/images/commons-06.jpg'));
 await expect(page.getByText(/facial landmarks detected on this device/)).toBeVisible({timeout:60000});
 await page.getByRole('checkbox',{name:'Enable Lipstick',exact:true}).check();
 await page.locator('.beauty-controls').getByLabel('Look name').fill(beautyName);
 const savedBeauty=page.waitForResponse(r=>r.url().endsWith('/beauty/looks')&&r.request().method()==='POST');
 await page.getByRole('button',{name:'Save beauty look'}).click();const beautyResponse=await savedBeauty;expect(beautyResponse.ok()).toBeTruthy();const beauty=await beautyResponse.json();
 expect(beauty.landmarks.length).toBeGreaterThan(400);
 await page.locator('.beauty-look-card').filter({hasText:beautyName}).getByRole('button',{name:'Complete this makeup look'}).click();
 await expect(page.getByRole('heading',{name:'Complete My Look',exact:true})).toBeVisible();
 await page.getByLabel('Saved garment design').selectOption(seed.design_id);
 await page.getByLabel('Garment version').selectOption('1');
  await expect(page.getByLabel('Saved makeup look')).toHaveValue(beauty.id);
  await expect.poll(()=>page.getByAltText('Saved makeup preview').evaluate((image:HTMLImageElement)=>image.naturalWidth),{timeout:15000}).toBeGreaterThan(0);
  await page.evaluate(()=>window.scrollTo(0,0));
  await page.screenshot({path:resolve(final,'desktop-makeup.png'),animations:'disabled'});
  await page.getByRole('button',{name:'Use saved color preferences'}).click();

 await page.getByLabel('Associated try-on').selectOption(seed.tryon_id);
 await page.getByRole('button',{name:'Suggest coordinating colors'}).click();
 await expect(page.getByRole('checkbox',{name:'Hijab / scarf'})).not.toBeChecked();
 await page.getByRole('checkbox',{name:'Hijab / scarf'}).check();
  await page.getByLabel('Hijab / scarf color',{exact:true}).fill('#cfaaa1');
  await page.evaluate(()=>window.scrollTo(0,0));
  await page.screenshot({path:resolve(final,'desktop-colors-accessories.png'),animations:'disabled'});
  await page.getByLabel('Look name',{exact:true}).fill(lookName);

 await page.getByLabel('Occasion',{exact:true}).fill('Eid dinner');
 await page.getByLabel('Look notes').fill('Saved original outfit, real makeup overlay and an existing research try-on.');
 const savedEvent=page.waitForResponse(r=>r.url().endsWith('/complete-looks')&&r.request().method()==='POST');
 await page.getByRole('button',{name:'Save complete look',exact:true}).click();const saved=await (await savedEvent).json();expect(saved.id).toBeTruthy();
 await expect(page.getByText('Complete look saved privately.',{exact:true})).toBeVisible();
 for(const alt of ['Selected garment photograph','Saved makeup preview','Attached existing try-on result'])await expect.poll(()=>page.getByAltText(alt).evaluate((image:HTMLImageElement)=>image.naturalWidth),{timeout:15000}).toBeGreaterThan(0);
  await page.evaluate(()=>window.scrollTo(0,0));await page.screenshot({path:resolve(out,'desktop-look.png'),fullPage:true,animations:'disabled'});
  await page.screenshot({path:resolve(final,'desktop-saved.png'),animations:'disabled'});
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);

 // Every return action opens the source record; handoffs preserve the other selections.
 await page.getByRole('button',{name:'Return to Beauty Studio'}).click();
 await expect(page.getByText('Opened “'+beautyName+'”. Landmarks and shade settings came from your saved record.')).toBeVisible();
 await page.locator('.beauty-look-card').filter({hasText:beautyName}).getByRole('button',{name:'Complete this makeup look'}).click();
 await expect(page.getByLabel('Occasion',{exact:true})).toHaveValue('Eid dinner');
 await page.getByRole('button',{name:'Open Personal Color Studio'}).click();
 await page.getByRole('button',{name:'Complete a look with saved colors'}).click();
 await expect(page.getByRole('heading',{name:'Complete My Look',exact:true})).toBeVisible();
 await expect(page.getByLabel('Occasion',{exact:true})).toHaveValue('Eid dinner');
 await page.getByRole('button',{name:'Return to Design Studio'}).click();
 await page.getByRole('button',{name:'Complete this design'}).click();
 await expect(page.getByLabel('Saved garment design')).toHaveValue(seed.design_id);
 // Design handoff intentionally clears a try-on; choose its exact source again.
 await page.getByLabel('Associated try-on').selectOption(seed.tryon_id);
 await page.getByRole('button',{name:'Return to Try-On Studio'}).click();
 await page.getByRole('button',{name:'Complete this try-on'}).click();
 await expect(page.getByLabel('Associated try-on')).toHaveValue(seed.tryon_id);
 await expect(page.getByLabel('Garment version')).toHaveValue('1');
 await page.getByRole('button',{name:'Save look changes'}).click();await expect(page.getByText('Complete look saved privately.',{exact:true})).toBeVisible();
 await page.reload();await page.getByRole('button',{name:'Complete My Look',exact:true}).click();
 await page.getByRole('button',{name:'Open '+lookName,exact:true}).click();
 await expect(page.getByLabel('Occasion',{exact:true})).toHaveValue('Eid dinner');
 await page.setViewportSize({width:390,height:844});await page.evaluate(()=>window.scrollTo(0,0));
  await page.screenshot({path:resolve(out,'mobile-look.png'),fullPage:true,animations:'disabled'});
  await page.screenshot({path:resolve(final,'mobile-look.png'),animations:'disabled'});
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);

 await page.getByRole('button',{name:'Style & save this look'}).click();
 const sheet=page.getByRole('dialog',{name:'Complete look controls'});await expect(sheet).toBeVisible();
 await sheet.getByLabel('Bag color',{exact:true}).fill('#112233');await sheet.getByLabel('Occasion',{exact:true}).fill('Evening reception');
  await page.screenshot({path:resolve(out,'mobile-controls.png'),animations:'disabled'});
  await page.screenshot({path:resolve(final,'mobile-controls.png'),animations:'disabled'});
  expect(await sheet.evaluate(element=>element.scrollWidth<=element.clientWidth)).toBe(true);
  await sheet.getByRole('button',{name:'Save look changes'}).click();await expect(sheet).toHaveCount(0);

 await expect(page.getByText('Complete look saved privately.',{exact:true})).toBeVisible();
 const reopened=await (await request.get('/api/v1/complete-looks/'+saved.id,{headers})).json();expect(reopened.accessories.bag.hex).toBe('#112233');expect(reopened.occasion).toBe('Evening reception');
 await page.getByRole('button',{name:'Duplicate '+lookName,exact:true}).click();
 await expect(page.getByRole('button',{name:'Open '+lookName+' (copy)',exact:true})).toBeVisible();
 page.once('dialog',dialog=>dialog.accept());await page.getByRole('button',{name:'Delete '+lookName+' (copy)',exact:true}).click();
 await expect(page.getByText('Complete look deleted; source records preserved.',{exact:true})).toBeVisible();
 // Deleting a linked preview must show a safe absence, never an old cached image.
 expect((await request.delete(`/api/v1/beauty/looks/${beauty.id}`,{headers})).ok()).toBeTruthy();
 await page.getByRole('button',{name:'Open '+lookName,exact:true}).click();
  await expect(page.getByAltText('Saved makeup preview')).toHaveCount(0);
  await expect(page.getByText('Linked image is unavailable or was deleted.')).toBeVisible();
  expect((await request.get(`/api/v1/complete-looks/${saved.id}/media/makeup`,{headers})).status()).toBe(404);

 expect(errors).toEqual([]);expect(external).toEqual([]);expect(inference).toEqual([]);
 await writeFile(resolve(out,'evidence.json'),JSON.stringify({checks:['real existing records','actual browser makeup landmarks and renderer','reused verified try-on, no new inference','CRUD and duplicate','palette and accessories','four source handoffs','mobile sheet and no overflow','linked preview deletion'],runtime_errors:errors,external_requests:external,inference_requests:inference,complete_look_id:saved.id},null,2));
});
