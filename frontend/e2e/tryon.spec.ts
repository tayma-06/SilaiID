/** Opt-in browser acceptance using real local FASHN. No API/model result mocks.
 * Samples are already permissioned public evaluation files, not private photos.
 */
import {test,expect} from '@playwright/test';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';

test('B3 real local inference, comparison, save, reload, download, cancellation and erasure',async({page,context,request})=>{
 test.skip(process.env.RUN_REAL_TRYON_TESTS!=='1','Requires explicitly enabled installed local CUDA worker and running app.');
 const root=resolve(process.cwd(),'..'),out=resolve(root,'tmp/b3-playwright');await mkdir(out,{recursive:true});
 const errors:string[]=[],external:string[]=[];
 page.on('pageerror',error=>errors.push(error.message));
 await context.route('**/*',async route=>{
  const url=new URL(route.request().url());
  if(['http:','https:'].includes(url.protocol)&&!['127.0.0.1','localhost'].includes(url.hostname)){external.push(url.hostname);await route.abort();}
  else await route.continue();
 });
 await page.goto('/');
 await page.locator('.header-avatar').click();
 await page.getByLabel('Your name').fill('B3 local browser evaluation');
 await page.getByLabel('Email',{exact:true}).fill(`b3-browser-${Date.now()}@example.test`);
 await page.getByLabel('Password',{exact:true}).fill('Local-research-only-2026!');
 await page.getByRole('button',{name:'Create my workspace'}).click();
 await expect(page.getByRole('dialog')).toHaveCount(0);
 const token=await page.evaluate(()=>sessionStorage.getItem('silai-token'));
 const headers={Authorization:'Bearer '+token};
 const upload=await request.post('/api/v1/inspirations',{headers,multipart:{file:{name:'permitted-commons-03.jpg',mimeType:'image/jpeg',buffer:await readFile(resolve(root,'data/evaluation/images/commons-03.jpg'))}}});
 expect(upload.ok()).toBeTruthy();const source=await upload.json();
 const designResponse=await request.post('/api/v1/designs',{headers,data:{name:'B3 permissioned original garment',inspiration_id:source.id}});
 expect(designResponse.ok()).toBeTruthy();const design=await designResponse.json();
 await page.getByRole('button',{name:'Enable local try-on research'}).click();
 await page.getByRole('button',{name:'Virtual Try-On',exact:true}).click();
 await page.getByLabel('Saved garment').selectOption(design.id);
 await page.locator('.tryon-controls input[type=file]').setInputFiles(resolve(root,'data/evaluation/images/commons-09.jpg'));
 const consent=page.getByRole('checkbox',{name:/I approve local-only processing/});
 await expect(consent).toBeEnabled({timeout:20000});
 await page.getByLabel('Processing basis').fill('Local non-commercial research with CC BY-SA 4.0 Commons samples 09 and 03; attribution and permission records in data/evaluation/sources.json.');
 await expect(page.getByRole('button',{name:'Generate real try-on'})).toBeDisabled();
 await consent.check();
 await page.screenshot({path:resolve(out,'desktop-inputs.png'),fullPage:true,animations:'disabled'});
 const createdResponse=page.waitForResponse(r=>r.url().endsWith('/api/v1/try-on/jobs')&&r.request().method()==='POST');
 await page.getByRole('button',{name:'Generate real try-on'}).click();
 const created=await (await createdResponse).json();expect(created.mode).toBe('original');
 await expect(page.getByRole('progressbar',{name:'Local try-on progress'})).toBeVisible({timeout:20000});
 await page.screenshot({path:resolve(out,'desktop-progress.png'),fullPage:true,animations:'disabled'});
 await expect(page.getByText('Genuine local inference verified.',{exact:true})).toBeVisible({timeout:180000});
 const generated=page.getByAltText('Generated virtual try-on result');
 await expect(generated).toBeVisible();
 await expect.poll(()=>generated.evaluate((image:HTMLImageElement)=>image.naturalWidth),{timeout:15000}).toBeGreaterThan(0);
 const resultResponse=await request.get(`/api/v1/try-on/jobs/${created.id}`,{headers});const result=await resultResponse.json();
 expect(result.real_inference).toBe(true);expect(result.report.device).toContain('RTX 5050');expect(result.report.inference_seconds).toBeGreaterThan(0);
 expect(result.report.finite_sampling_steps).toBe(20);expect(Math.max(...result.report.output_channel_stddev)).toBeGreaterThan(.5);
 await page.getByRole('button',{name:'Save result',exact:true}).click();await expect(page.getByRole('button',{name:'Saved result',exact:true})).toBeDisabled();
 const downloadEvent=page.waitForEvent('download');await page.getByRole('button',{name:'Download result'}).click();const download=await downloadEvent;
 await download.saveAs(resolve(out,'downloaded-result.png'));
 expect(createHash('sha256').update(await readFile(resolve(out,'downloaded-result.png'))).digest('hex')).toBe(result.output_sha256);
 await page.reload();await expect(page.getByText('Genuine local inference verified.',{exact:true})).toBeVisible({timeout:20000});
 await expect(page.getByRole('button',{name:'Saved result',exact:true})).toBeDisabled();
 await page.evaluate(()=>window.scrollTo(0,0));
 await page.screenshot({path:resolve(out,'desktop-result.png'),fullPage:true,animations:'disabled'});
 await page.setViewportSize({width:390,height:844});
 await page.evaluate(()=>window.scrollTo(0,0));
 await page.screenshot({path:resolve(out,'mobile-result.png'),fullPage:true,animations:'disabled'});
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 // Start a second real worker, then cancel through the UI before any result is published.
 const queued=await request.post('/api/v1/try-on/jobs',{headers,data:{garment_design_id:design.id,person_photo_id:created.person_photo_id,mode:'original',category:'one-pieces',steps:20,basis:'Permissioned Commons local research cancellation test',consent:true,person_sha256:created.person_sha256,garment_sha256:created.garment_sha256}});
 expect(queued.ok()).toBeTruthy();const queuedJob=await queued.json();
 expect((await request.post(`/api/v1/try-on/jobs/${queuedJob.id}/start`,{headers})).ok()).toBeTruthy();
 await expect.poll(async()=>((await (await request.get(`/api/v1/try-on/jobs/${queuedJob.id}`,{headers})).json()).status),{timeout:20000}).toBe('running');
 await page.reload();await page.getByRole('button',{name:'Cancel worker',exact:true}).click();
 await expect(page.locator('.tryon-status strong')).toHaveText('cancelled',{timeout:15000});
 expect((await request.get(`/api/v1/try-on/jobs/${queuedJob.id}/result`,{headers})).status()).toBe(409);
 // Reopen the genuine result and delete only that job, then erase the source photo.
 await page.locator('.tryon-job-grid button').filter({hasText:'Saved · succeeded'}).click();
 page.once('dialog',dialog=>dialog.accept());await page.getByRole('button',{name:'Delete',exact:true}).click();
 await expect(page.getByText('Genuine local inference verified.',{exact:true})).toHaveCount(0);
 expect((await request.get(`/api/v1/try-on/jobs/${created.id}/result`,{headers})).status()).toBe(404);
 page.once('dialog',dialog=>dialog.accept());await page.getByRole('button',{name:'Delete selected photo and its try-ons'}).click();
 await expect(page.getByText('Photo and its derived try-ons deleted.',{exact:true})).toBeVisible();
 expect(await (await request.get('/api/v1/try-on/photos',{headers})).json()).toEqual([]);
 expect(await (await request.get('/api/v1/try-on/jobs',{headers})).json()).toEqual([]);
 expect(errors).toEqual([]);expect(external).toEqual([]);
 await writeFile(resolve(out,'evidence.json'),JSON.stringify({real_inference:true,mode:result.mode,report:result.report,sha256:result.output_sha256,checks:['preview consent','worker progress','real CUDA and nonblank output','save','reload','download hash','mobile overflow','real worker cancellation','result deletion','source and derivatives deletion'],sample_person:'commons-09 (cropped, not a full-body quality benchmark)',sample_garment:'commons-03',runtime_errors:errors,external_requests:external,sms_sent:false},null,2));
});
